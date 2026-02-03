/**
 * 重新处理所有已上传的文档
 * 用于修复解析错误后批量重新生成知识信息
 */

import { Pool } from 'pg';
import { dbConfig } from '../src/config/database';
import { getKnowledgeLogger } from '../src/core/utils/knowledge-logger';
import { KnowledgeRepository } from '../src/core/repository';
import { createParserFactory } from '../src/core/parser';
import { createDefaultChunker } from '../src/core/chunker';
import { EmbeddingService } from '../src/core/embedding-service';
import { LanceDBVectorStore } from '../src/core/lancedb-vector-store';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const logger = getKnowledgeLogger();

interface DocumentRecord {
    id: string;
    dataset_id: string;
    filename: string;
    original_filename: string;
    file_type: string;
    processing_status: string;
}

async function reprocessAllDocuments() {
    const pool = new Pool(dbConfig);
    
    try {
        logger.info('开始重新处理所有文档');
        
        // 1. 查询所有文档
        const result = await pool.query<DocumentRecord>(`
            SELECT id, dataset_id, filename, original_filename, file_type, processing_status
            FROM knowledge_documents
            ORDER BY created_at DESC
        `);
        
        const documents = result.rows;
        logger.info('找到文档', { total: documents.length });
        
        if (documents.length === 0) {
            logger.info('没有需要处理的文档');
            return;
        }
        
        // 2. 统计信息
        const stats = {
            total: documents.length,
            pending: 0,
            processing: 0,
            completed: 0,
            failed: 0,
            success: 0,
            errors: [] as Array<{ filename: string; error: string }>
        };
        
        documents.forEach(doc => {
            if (doc.processing_status === 'pending') stats.pending++;
            else if (doc.processing_status === 'processing') stats.processing++;
            else if (doc.processing_status === 'completed') stats.completed++;
            else if (doc.processing_status === 'failed') stats.failed++;
        });
        
        logger.info('文档状态统计', stats);
        
        // 3. 创建服务实例
        const repository = new KnowledgeRepository(pool);
        const parserFactory = createParserFactory();
        const embeddingService = new EmbeddingService();
        const vectorStore = new LanceDBVectorStore();
        
        // 4. 处理每个文档
        for (let i = 0; i < documents.length; i++) {
            const doc = documents[i];
            const progress = Math.floor(((i + 1) / documents.length) * 100);
            
            logger.info(`处理文档 [${i + 1}/${documents.length}] (${progress}%)`, {
                documentId: doc.id,
                filename: doc.original_filename,
                status: doc.processing_status
            });
            
            // 检查文件是否存在
            const uploadsDir = path.join(process.cwd(), 'packages', 'knowledge-service', 'data', 'uploads');
            const filePath = path.join(uploadsDir, doc.filename);
            
            if (!fs.existsSync(filePath)) {
                const error = `文件不存在: ${filePath}`;
                logger.error(error, { documentId: doc.id });
                stats.errors.push({ filename: doc.original_filename, error });
                continue;
            }
            
            try {
                // 更新状态为处理中
                await repository.updateDocumentStatus(doc.id, 'processing');
                
                // 删除旧的分块和嵌入
                await pool.query('DELETE FROM document_chunks WHERE document_id = $1', [doc.id]);
                
                // 获取知识库配置
                const dataset = await repository.getDataset(doc.dataset_id);
                if (!dataset) {
                    throw new Error(`知识库不存在: ${doc.dataset_id}`);
                }
                
                const indexingConfig = dataset.indexingConfig;
                
                // 1. 解析文档
                logger.info('开始解析文档', { documentId: doc.id, filename: doc.original_filename });
                const parser = parserFactory.getParser(doc.file_type);
                if (!parser) {
                    throw new Error(`不支持的文件类型: ${doc.file_type}`);
                }
                
                const parsed = await parser.parse(filePath);
                logger.info('文档解析完成', { documentId: doc.id, contentLength: parsed.content.length });
                
                // 2. 分块
                logger.info('开始文档分块', { documentId: doc.id });
                const chunkerInstance = createDefaultChunker(
                    indexingConfig.chunkSize || 512,
                    indexingConfig.chunkOverlap || 50
                );
                const chunks = chunkerInstance.smartChunk(parsed.content, parsed.structure);
                logger.info('文档分块完成', { documentId: doc.id, chunkCount: chunks.length });
                
                // 3. 保存分块
                const chunkRecords = chunks.map((chunk, index) => ({
                    documentId: doc.id,
                    chunkIndex: index,
                    content: chunk.content,
                    contentHash: crypto.createHash('sha256').update(chunk.content).digest('hex'),
                    startOffset: chunk.startOffset,
                    endOffset: chunk.endOffset,
                    chunkType: chunk.chunkType,
                    metadata: chunk.metadata || {},
                    tokenCount: Math.ceil(chunk.content.length / 4), // 简单估算
                }));
                
                await repository.createChunks(chunkRecords);
                
                // 获取保存后的 chunk IDs
                const chunkResult = await pool.query(
                    'SELECT id, content FROM document_chunks WHERE document_id = $1 ORDER BY chunk_index',
                    [doc.id]
                );
                const savedChunks = chunkResult.rows;
                
                // 4. 生成嵌入
                if (indexingConfig.enableVector && savedChunks.length > 0) {
                    logger.info('开始生成嵌入', { documentId: doc.id, chunkCount: savedChunks.length });
                    const texts = savedChunks.map((c: any) => c.content);
                    const embeddings = await embeddingService.embedBatch(texts, {
                        timeout: 90000,
                        maxRetries: 2,
                        retryDelay: 2000
                    });
                    
                    // 5. 保存到向量库
                    const vectorRecords = savedChunks.map((chunk: any, idx: number) => ({
                        chunk_id: chunk.id,
                        document_id: doc.id,
                        dataset_id: doc.dataset_id,
                        content: texts[idx],
                        vector: embeddings[idx].embedding,
                        model: indexingConfig.vectorModel || 'qllama/bge-m3:f16',
                        created_at: Date.now(),
                    }));
                    
                    await vectorStore.addVectors(vectorRecords);
                    logger.info('向量嵌入完成', { documentId: doc.id });
                }
                
                // 6. 更新文档状态
                await repository.updateDocumentStatus(doc.id, 'completed');
                await pool.query(`
                    UPDATE knowledge_documents 
                    SET chunk_count = $1, processed_at = NOW()
                    WHERE id = $2
                `, [chunks.length, doc.id]);
                
                stats.success++;
                logger.info('文档处理成功', {
                    documentId: doc.id,
                    filename: doc.original_filename,
                    chunkCount: chunks.length
                });
                
            } catch (error: any) {
                // 更新文档状态为失败
                await repository.updateDocumentStatus(doc.id, 'failed', error.message);
                
                stats.errors.push({
                    filename: doc.original_filename,
                    error: error.message
                });
                
                logger.error('文档处理失败', {
                    documentId: doc.id,
                    filename: doc.original_filename,
                    error: error.message
                });
            }
            
            // 每处理 5 个文档暂停一下，避免过载
            if ((i + 1) % 5 === 0) {
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
        
        // 5. 输出最终统计
        logger.info('文档重新处理完成', {
            total: stats.total,
            success: stats.success,
            failed: stats.errors.length,
            successRate: `${Math.floor((stats.success / stats.total) * 100)}%`
        });
        
        if (stats.errors.length > 0) {
            logger.warn('处理失败的文档', { count: stats.errors.length });
            stats.errors.forEach(err => {
                console.log(`  ❌ ${err.filename}: ${err.error}`);
            });
        }
        
    } catch (error: any) {
        logger.error('重新处理文档时发生错误', {
            error: error.message,
            stack: error.stack
        });
        throw error;
    } finally {
        await pool.end();
    }
}

// 执行脚本
reprocessAllDocuments()
    .then(() => {
        console.log('\n✅ 文档重新处理完成');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n❌ 文档重新处理失败:', error.message);
        process.exit(1);
    });
