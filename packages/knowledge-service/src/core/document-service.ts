/**
 * 文档服务
 * 负责文档的上传、处理和管理
 */

import crypto from 'crypto';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';
import { DocumentChunker, createDefaultChunker } from './chunker';
import { DocumentParserFactory, createParserFactory } from './parser';
import { KnowledgeRepository } from './repository';
import type { BatchUploadResult, Document, ProcessingStatus } from './types';
import { getKnowledgeLogger } from './utils/knowledge-logger';
import { progressManager } from './utils/progress-manager';

export interface UploadOptions {
    datasetId: string;
    file: File | Blob;
    filename: string;
    metadata?: Record<string, any>;
}

/**
 * 文档服务类
 */
export class DocumentService {
    private repository: KnowledgeRepository;
    private parserFactory: DocumentParserFactory;
    private uploadDir: string;
    private fileServiceAdapter: FileServiceAdapter;
    private fallbackEnabled: boolean;

    constructor(
        private pool: Pool,
        uploadDir = './data/uploads'
    ) {
        this.repository = new KnowledgeRepository(pool);
        this.parserFactory = createParserFactory();
        this.uploadDir = uploadDir;

        // 初始化文件服务适配器
        this.fileServiceAdapter = new FileServiceAdapter({
            baseURL: process.env.FILE_SERVICE_URL || 'http://localhost:8914',
            timeout: parseInt(process.env.FILE_SERVICE_TIMEOUT || '30000'),
            retryCount: parseInt(process.env.FILE_SERVICE_RETRY_COUNT || '3')
        });

        // 是否启用降级模式
        this.fallbackEnabled = process.env.FILE_SERVICE_FALLBACK === 'true';

        // 确保上传目录存在
        if (!existsSync(this.uploadDir)) {
            mkdirSync(this.uploadDir, { recursive: true });
        }
    }

    /**
     * 上传单个文档
     */
    async uploadDocument(options: UploadOptions): Promise<Document> {
        const { datasetId, file, filename, metadata } = options;
        const logger = getKnowledgeLogger();
        let documentId = '';

        try {
            // 阶段1: 开始上传
            logger.info('开始上传文档', { filename, datasetId });

            // 验证知识库是否存在
            const dataset = await this.repository.getDataset(datasetId);
            if (!dataset) {
                throw new Error(`Dataset not found: ${datasetId}`);
            }

            // 获取文件内容
            logger.startTimer('upload');
            const buffer = Buffer.from(await file.arrayBuffer());
            const contentHash = this.calculateHash(buffer);
            const uploadMetrics = logger.endTimer('upload');

            // 检查文件是否已存在
            const existingDocs = await this.repository.listDocuments(datasetId);
            const duplicate = existingDocs.find(doc => doc.contentHash === contentHash);
            if (duplicate) {
                logger.info('文档已存在', { documentId: duplicate.id, filename });
                return duplicate;
            }

            // 获取文件类型
            const fileType = this.getFileExtension(filename);

            // 检查是否支持该文件类型
            if (!this.parserFactory.isSupported(fileType)) {
                throw new Error(`Unsupported file type: ${fileType}`);
            }

            // 阶段2: 保存文件
            logger.startTimer('save');
            const savedFilename = `${Date.now()}_${contentHash.slice(0, 8)}_${filename}`;
            const filePath = join(this.uploadDir, savedFilename);
            writeFileSync(filePath, buffer);
            const saveMetrics = logger.endTimer('save');

            // 创建文档记录
            const document = await this.repository.createDocument({
                datasetId,
                filename: savedFilename,
                originalFilename: filename,
                fileType,
                fileSize: buffer.length,
                contentHash,
                metadata,
            });

            documentId = document.id;

            // 发送上传完成进度
            progressManager.sendProgress(
                documentId,
                'upload',
                'complete',
                `文件上传完成: ${filename}`,
                {
                    duration: uploadMetrics.duration,
                    metadata: { fileSize: buffer.length, fileType }
                }
            );

            // 发送保存完成进度
            progressManager.sendProgress(
                documentId,
                'save',
                'complete',
                '文件保存成功',
                {
                    duration: saveMetrics.duration,
                    metadata: { filePath: savedFilename }
                }
            );

            logger.info('文档上传成功', {
                documentId,
                filename,
                fileSize: buffer.length,
                uploadDuration: uploadMetrics.duration,
                saveDuration: saveMetrics.duration
            });

            // 异步处理文档
            this.processDocument(document.id, datasetId, filePath, dataset.indexingConfig).catch(error => {
                logger.error('文档处理失败', {
                    documentId: document.id,
                    error: error.message,
                    stack: error.stack
                });
                progressManager.sendProgress(
                    document.id,
                    'error',
                    'error',
                    `处理失败: ${error.message}`
                );
                this.repository.updateDocumentStatus(
                    document.id,
                    'failed',
                    error.message
                );
            });

            return document;
        } catch (error: any) {
            logger.error('文档上传失败', {
                filename,
                error: error.message,
                stack: error.stack
            });
            if (documentId) {
                progressManager.sendProgress(
                    documentId,
                    'error',
                    'error',
                    `上传失败: ${error.message}`
                );
            }
            throw error;
        }
    }

    /**
     * 从内容创建文档 (用于数据源同步)
     */
    async createDocumentFromContent(
        datasetId: string,
        content: string,
        filename: string,
        metadata?: Record<string, any>
    ): Promise<Document> {
        // 验证知识库是否存在
        const dataset = await this.repository.getDataset(datasetId);
        if (!dataset) {
            throw new Error(`Dataset not found: ${datasetId}`);
        }

        const buffer = Buffer.from(content, 'utf-8');
        const contentHash = this.calculateHash(buffer);

        // 检查文件是否已存在
        const existingDocs = await this.repository.listDocuments(datasetId);
        const duplicate = existingDocs.find(doc => doc.contentHash === contentHash);

        // 如果存在且文件名相同，可能是更新
        if (duplicate) {
            if (duplicate.originalFilename === filename) {
                console.log(`Updating existing document: ${duplicate.id}`);
                // 更新文档逻辑比较复杂（涉及删除旧chunks等），这里简单起见，先删除旧文档重新创建
                // 或者返回现有文档（如果只做增量同步）
                // 为了简单起见，这里假设同步服务会处理增量逻辑，这里只负责创建
                return duplicate;
            }
        }

        const fileType = this.getFileExtension(filename) || 'txt';

        // 保存文件
        const savedFilename = `${Date.now()}_${contentHash.slice(0, 8)}_${filename}`;
        const filePath = join(this.uploadDir, savedFilename);
        writeFileSync(filePath, buffer);

        // 创建文档记录
        const document = await this.repository.createDocument({
            datasetId,
            filename: savedFilename,
            originalFilename: filename,
            fileType,
            fileSize: buffer.length,
            contentHash,
            metadata,
        });

        // 异步处理文档
        this.processDocument(document.id, datasetId, filePath, dataset.indexingConfig).catch(error => {
            console.error(`Failed to process document ${document.id}:`, error);
            this.repository.updateDocumentStatus(
                document.id,
                'failed',
                error.message
            );
        });

        return document;
    }
    async batchUpload(
        datasetId: string,
        files: Array<{ file: File | Blob; filename: string }>
    ): Promise<BatchUploadResult> {
        const batchId = crypto.randomUUID();
        const documents: Document[] = [];
        const errors: Array<{ filename: string; error: string }> = [];

        for (const { file, filename } of files) {
            try {
                const doc = await this.uploadDocument({
                    datasetId,
                    file,
                    filename,
                    metadata: { batchId },
                });
                documents.push(doc);
            } catch (error: any) {
                errors.push({
                    filename,
                    error: error.message,
                });
            }
        }

        return {
            batchId,
            documents,
            successful: documents.length,
            failed: errors.length,
            errors,
        };
    }

    /**
     * 处理文档
     */
    private async processDocument(
        documentId: string,
        datasetId: string,
        filePath: string,
        indexingConfig: any
    ): Promise<void> {
        const logger = getKnowledgeLogger();
        logger.setContext({ documentId, datasetId, operation: 'process_document' });

        const startTime = Date.now();

        try {
            // 更新状态为处理中
            await this.repository.updateDocumentStatus(documentId, 'processing');

            // 获取文档信息
            const document = await this.repository.getDocument(documentId);
            if (!document) {
                throw new Error('Document not found');
            }

            progressManager.sendProgress(
                documentId,
                'parse',
                'start',
                `开始处理文档: ${document.originalFilename}`,
                { metadata: { filename: document.originalFilename, fileType: document.fileType, fileSize: document.fileSize } }
            );

            // 阶段3: 解析文档
            progressManager.sendProgress(
                documentId,
                'parse',
                'progress',
                `正在解析 ${document.fileType.toUpperCase()} 文件...`
            );

            logger.startTimer('parse');
            const parser = this.parserFactory.getParser(document.fileType);
            if (!parser) {
                throw new Error(`不支持的文件类型: ${document.fileType}`);
            }

            let parsed;
            try {
                parsed = await parser.parse(filePath, document.filename);
            } catch (parseError: any) {
                throw new Error(`文件解析失败: ${parseError.message}`);
            }

            const parseMetrics = logger.endTimer('parse');

            progressManager.sendProgress(
                documentId,
                'parse',
                'complete',
                `文档解析完成 (${parseMetrics.duration}ms)`,
                {
                    duration: parseMetrics.duration,
                    metadata: {
                        pageCount: parsed.metadata?.pageCount,
                        wordCount: parsed.metadata?.wordCount,
                        contentLength: parsed.content?.length
                    }
                }
            );

            logger.info('文档解析完成', {
                documentId,
                ...parseMetrics,
                pageCount: parsed.metadata?.pageCount
            });

            // 阶段4: 分块文档
            progressManager.sendProgress(
                documentId,
                'chunk',
                'start',
                '开始文档分块...'
            );

            logger.startTimer('chunk');
            const chunker = createDefaultChunker(
                indexingConfig.chunkSize || 512,
                indexingConfig.chunkOverlap || 50
            );

            progressManager.sendProgress(
                documentId,
                'chunk',
                'progress',
                `使用智能分块算法 (块大小: ${indexingConfig.chunkSize || 512}, 重叠: ${indexingConfig.chunkOverlap || 50})...`
            );

            let chunks;
            try {
                chunks = chunker.smartChunk(parsed.content, parsed.structure);
            } catch (chunkError: any) {
                throw new Error(`文档分块失败: ${chunkError.message}`);
            }

            // 保存文档块
            const chunkRecords = chunks.map((chunk, index) => ({
                documentId,
                chunkIndex: index,
                content: chunk.content,
                contentHash: this.calculateHash(Buffer.from(chunk.content)),
                startOffset: chunk.startOffset,
                endOffset: chunk.endOffset,
                chunkType: chunk.chunkType,
                metadata: chunk.metadata,
                tokenCount: DocumentChunker.estimateTokenCount(chunk.content),
            }));

            progressManager.sendProgress(
                documentId,
                'chunk',
                'progress',
                `正在保存 ${chunks.length} 个文档块到数据库...`
            );

            try {
                await this.repository.createChunks(chunkRecords);
            } catch (dbError: any) {
                throw new Error(`保存文档块失败: ${dbError.message}`);
            }

            const chunkMetrics = logger.endTimer('chunk');

            progressManager.sendProgress(
                documentId,
                'chunk',
                'complete',
                `文档分块完成，共 ${chunks.length} 个块 (${chunkMetrics.duration}ms)`,
                {
                    duration: chunkMetrics.duration,
                    metadata: { chunkCount: chunks.length }
                }
            );

            logger.info('文档分块完成', {
                documentId,
                chunkCount: chunks.length,
                ...chunkMetrics
            });

            // 阶段5: 生成向量嵌入（如果启用）
            if (indexingConfig.enableVector) {
                try {
                    await this.generateEmbeddings(
                        chunkRecords,
                        indexingConfig.vectorModel || 'text-embedding-ada-002',
                        documentId,
                        datasetId
                    );
                } catch (embedError: any) {
                    // 向量生成失败不中断流程，已在 generateEmbeddings 中处理
                    logger.warn('向量嵌入生成失败，继续处理', {
                        documentId,
                        error: embedError.message
                    });
                }
            } else {
                progressManager.sendProgress(
                    documentId,
                    'embed',
                    'progress',
                    '⏭️ 向量搜索未启用，跳过嵌入生成'
                );
            }

            // 阶段6: 创建 PageIndex 条目 (如果启用)
            if (indexingConfig.enablePageIndex && parsed.structure && parsed.structure.sections && parsed.structure.sections.length > 0) {
                progressManager.sendProgress(
                    documentId,
                    'index',
                    'start',
                    '开始创建 PageIndex 索引...'
                );

                try {
                    await this.createPageIndexEntries(documentId, parsed);

                    progressManager.sendProgress(
                        documentId,
                        'index',
                        'complete',
                        'PageIndex 索引创建完成'
                    );
                } catch (indexError: any) {
                    logger.error('PageIndex 创建失败', {
                        documentId,
                        error: indexError.message
                    });

                    progressManager.sendProgress(
                        documentId,
                        'index',
                        'error',
                        `PageIndex 创建失败: ${indexError.message}`,
                        { metadata: { error: indexError.message } }
                    );

                    // PageIndex 失败不中断流程
                    progressManager.sendProgress(
                        documentId,
                        'index',
                        'progress',
                        '⚠️ PageIndex 创建失败，文档将继续处理但 PageIndex 搜索不可用'
                    );
                }
            } else {
                progressManager.sendProgress(
                    documentId,
                    'index',
                    'progress',
                    '⏭️ PageIndex 未启用或文档无结构信息，跳过索引创建'
                );
            }

            // 更新文档状态为完成
            await this.repository.updateDocumentStatus(
                documentId,
                'completed',
                undefined,
                parsed.metadata,
                chunks.length
            );

            const totalTime = Date.now() - startTime;

            // 阶段7: 处理完成
            progressManager.sendProgress(
                documentId,
                'complete',
                'complete',
                `✅ 文档处理完成！总耗时 ${(totalTime / 1000).toFixed(2)}秒`,
                {
                    duration: totalTime,
                    metadata: {
                        chunkCount: chunks.length,
                        pageCount: parsed.metadata?.pageCount,
                        wordCount: parsed.metadata?.wordCount,
                        totalTime
                    }
                }
            );

            logger.info('文档处理成功', {
                documentId,
                chunkCount: chunks.length,
                totalTime
            });
        } catch (error: any) {
            const totalTime = Date.now() - startTime;

            logger.error('文档处理失败', {
                documentId,
                error: error.message,
                stack: error.stack,
                totalTime
            });

            // 发送详细的错误信息
            progressManager.sendProgress(
                documentId,
                'error',
                'error',
                `❌ 处理失败: ${error.message}`,
                {
                    duration: totalTime,
                    metadata: {
                        error: error.message,
                        errorType: error.name,
                        stack: error.stack?.split('\n').slice(0, 5).join('\n'),
                        totalTime
                    }
                }
            );

            await this.repository.updateDocumentStatus(
                documentId,
                'failed',
                error.message
            );

            throw error;
        }
    }

    /**
     * 创建 PageIndex 条目
     * 优先使用文件服务，如果失败则降级到本地实现
     */
    private async createPageIndexEntries(
        documentId: string,
        parsed: any
    ): Promise<void> {
        const logger = getKnowledgeLogger();

        // 尝试使用文件服务
        try {
            await this.createPageIndexWithFileService(documentId, parsed);
            logger.info('使用文件服务创建 PageIndex 成功', { documentId });
            return;
        } catch (error: any) {
            logger.error('文件服务 PageIndex 创建失败', {
                documentId,
                error: error.message
            });

            // 如果启用降级模式，使用本地实现
            if (this.fallbackEnabled) {
                logger.warn('降级到本地 PageIndex 实现', { documentId });
                await this.createPageIndexEntriesLocal(documentId, parsed);
            } else {
                throw error;
            }
        }
    }

    /**
     * 使用文件服务创建 PageIndex
     */
    private async createPageIndexWithFileService(
        documentId: string,
        parsed: any
    ): Promise<void> {
        const logger = getKnowledgeLogger();

        // 注意：这里需要文件服务的 fileId
        // 由于当前实现中文档是直接保存到本地的，我们需要先上传到文件服务
        // 这个逻辑应该在 uploadDocument 方法中处理
        // 这里假设文档元数据中已经包含了 fileServiceId

        const document = await this.repository.getDocument(documentId);
        if (!document) {
            throw new Error('Document not found');
        }

        // 检查是否有文件服务 ID
        const fileServiceId = document.metadata?.fileServiceId;
        if (!fileServiceId) {
            throw new Error('文档未上传到文件服务，无法使用文件服务 PageIndex');
        }

        // 调用文件服务构建 PageIndex
        await this.fileServiceAdapter.buildPageIndex(fileServiceId);

        logger.info('文件服务 PageIndex 构建完成', {
            documentId,
            fileServiceId
        });
    }

    /**
     * 本地 PageIndex 实现（降级方案）
     */
    private async createPageIndexEntriesLocal(
        documentId: string,
        parsed: any
    ): Promise<void> {
        const entries = [];

        for (const section of parsed.structure.sections) {
            entries.push({
                documentId,
                sectionPath: this.buildSectionPath(section),
                content: section.title,
                structureType: 'section',
                semanticTags: this.extractSemanticTags(section.title),
                metadata: {
                    level: section.level,
                },
            });
        }

        if (entries.length > 0) {
            await this.repository.createPageIndexEntries(entries);
        }
    }

    /**
     * 构建章节路径
     */
    private buildSectionPath(section: any): string[] {
        const path = [section.title];

        // 如果有父章节,递归构建路径
        if (section.parent) {
            path.unshift(...this.buildSectionPath(section.parent));
        }

        return path;
    }

    /**
     * 提取语义标签
     */
    private extractSemanticTags(text: string): string[] {
        const tags: string[] = [];

        // 简单的关键词提取
        const words = text.toLowerCase().split(/\s+/);
        const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for']);

        for (const word of words) {
            if (word.length > 3 && !stopWords.has(word)) {
                tags.push(word);
            }
        }

        return tags.slice(0, 5); // 最多5个标签
    }

    /**
     * 生成向量嵌入并存储到 LanceDB
     */
    private async generateEmbeddings(
        chunkRecords: Array<{ id?: string; content: string }>,
        model: string,
        documentId: string,
        datasetId: string
    ): Promise<void> {
        const logger = getKnowledgeLogger();
        const totalChunks = chunkRecords.length;

        try {
            // 发送开始进度
            progressManager.sendProgress(
                documentId,
                'embed',
                'start',
                `开始生成向量嵌入 (共 ${totalChunks} 个块)`,
                { metadata: { totalChunks, model } }
            );

            // 动态导入服务
            const { getEmbeddingService } = await import('./embedding-service');
            const { getVectorStore } = await import('./vector-store-factory');

            const embeddingService = getEmbeddingService();
            const vectorStore = getVectorStore();

            // 批量生成嵌入（分批处理，避免超时）
            const BATCH_SIZE = 10;
            const allVectorRecords: any[] = [];

            for (let i = 0; i < chunkRecords.length; i += BATCH_SIZE) {
                const batch = chunkRecords.slice(i, i + BATCH_SIZE);
                const batchNum = Math.floor(i / BATCH_SIZE) + 1;
                const totalBatches = Math.ceil(chunkRecords.length / BATCH_SIZE);

                try {
                    // 发送批次进度
                    progressManager.sendProgress(
                        documentId,
                        'embed',
                        'progress',
                        `正在处理第 ${batchNum}/${totalBatches} 批 (${i + 1}-${Math.min(i + BATCH_SIZE, totalChunks)}/${totalChunks})`,
                        {
                            progress: Math.round((i / totalChunks) * 100),
                            metadata: {
                                currentBatch: batchNum,
                                totalBatches,
                                processedChunks: i,
                                totalChunks
                            }
                        }
                    );

                    const texts = batch.map(chunk => chunk.content);
                    // 使用超时和重试机制（Ollama 首次调用可能较慢）
                    const embeddings = await embeddingService.embedBatch(texts, {
                        timeout: 90000,  // 90秒超时（Ollama 首次加载模型需要时间）
                        maxRetries: 2,   // 最多重试2次
                        retryDelay: 2000 // 重试延迟2秒
                    });

                    // 准备 LanceDB 向量数据
                    const vectorRecords = batch.map((chunk, index) => ({
                        chunk_id: chunk.id!,
                        document_id: documentId,
                        dataset_id: datasetId,
                        content: chunk.content,
                        vector: embeddings[index].embedding,
                        model: model,
                        created_at: Date.now(),
                    }));

                    allVectorRecords.push(...vectorRecords);

                    logger.info(`批次 ${batchNum}/${totalBatches} 嵌入生成完成`, {
                        documentId,
                        batchSize: batch.length,
                        totalProcessed: i + batch.length
                    });
                } catch (batchError: any) {
                    logger.error(`批次 ${batchNum} 嵌入生成失败`, {
                        documentId,
                        error: batchError.message,
                        batchNum,
                        totalBatches
                    });

                    // 发送批次错误进度
                    progressManager.sendProgress(
                        documentId,
                        'embed',
                        'progress',
                        `⚠️ 批次 ${batchNum} 失败: ${batchError.message}，继续处理下一批...`,
                        {
                            metadata: {
                                error: batchError.message,
                                failedBatch: batchNum
                            }
                        }
                    );

                    // 继续处理下一批，不中断整个流程
                    continue;
                }
            }

            // 存储到 LanceDB
            if (allVectorRecords.length > 0) {
                progressManager.sendProgress(
                    documentId,
                    'embed',
                    'progress',
                    `正在保存 ${allVectorRecords.length} 个向量到数据库...`,
                    { metadata: { vectorCount: allVectorRecords.length } }
                );

                await vectorStore.addVectors(allVectorRecords);

                progressManager.sendProgress(
                    documentId,
                    'embed',
                    'complete',
                    `向量嵌入生成完成 (${allVectorRecords.length}/${totalChunks})`,
                    {
                        metadata: {
                            successCount: allVectorRecords.length,
                            totalChunks,
                            model
                        }
                    }
                );

                logger.info('向量嵌入生成并存储完成', {
                    documentId,
                    vectorCount: allVectorRecords.length,
                    totalChunks
                });
            } else {
                throw new Error('所有批次的嵌入生成都失败了');
            }
        } catch (error: any) {
            logger.error('向量嵌入生成失败', {
                documentId,
                error: error.message,
                stack: error.stack
            });

            // 发送详细错误信息
            progressManager.sendProgress(
                documentId,
                'embed',
                'error',
                `向量嵌入生成失败: ${error.message}`,
                {
                    metadata: {
                        error: error.message,
                        errorType: error.name,
                        stack: error.stack?.split('\n').slice(0, 3).join('\n')
                    }
                }
            );

            // 向量生成失败不应阻止文档处理，仅记录错误
            // 但要让用户知道向量搜索功能将不可用
            progressManager.sendProgress(
                documentId,
                'embed',
                'progress',
                '⚠️ 向量生成失败，文档将继续处理但向量搜索功能不可用',
                { metadata: { warning: true } }
            );
        }
    }

    /**
     * 获取文档列表
     */
    async listDocuments(datasetId: string, status?: ProcessingStatus): Promise<Document[]> {
        return this.repository.listDocuments(datasetId, status);
    }

    /**
     * 获取文档详情
     */
    async getDocument(id: string): Promise<Document | null> {
        return this.repository.getDocument(id);
    }

    /**
     * 删除文档
     */
    async deleteDocument(id: string): Promise<boolean> {
        return this.repository.deleteDocument(id);
    }

    /**
     * 重新处理文档
     */
    async reprocessDocument(id: string): Promise<void> {
        const document = await this.repository.getDocument(id);
        if (!document) {
            throw new Error('Document not found');
        }

        const dataset = await this.repository.getDataset(document.datasetId);
        if (!dataset) {
            throw new Error('Dataset not found');
        }

        const filePath = join(this.uploadDir, document.filename);
        await this.processDocument(id, document.datasetId, filePath, dataset.indexingConfig);
    }

    /**
     * 计算文件哈希
     */
    private calculateHash(buffer: Buffer): string {
        return crypto.createHash('sha256').update(buffer).digest('hex');
    }

    /**
     * 获取文件扩展名
     */
    private getFileExtension(filename: string): string {
        const parts = filename.split('.');
        return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
    }
}
