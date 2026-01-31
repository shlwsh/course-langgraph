/**
 * 文档服务
 * 负责文档的上传、处理和管理
 */

import { Pool } from 'pg';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import crypto from 'crypto';
import { KnowledgeRepository } from './repository';
import { DocumentChunker, createDefaultChunker } from './chunker';
import { DocumentParserFactory, createParserFactory } from './parser';
import type { Document, BatchUploadResult, ProcessingStatus } from './types';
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

    constructor(
        private pool: Pool,
        uploadDir = './data/uploads'
    ) {
        this.repository = new KnowledgeRepository(pool);
        this.parserFactory = createParserFactory();
        this.uploadDir = uploadDir;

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

        try {
            // 更新状态为处理中
            await this.repository.updateDocumentStatus(documentId, 'processing');

            // 获取文档信息
            const document = await this.repository.getDocument(documentId);
            if (!document) {
                throw new Error('Document not found');
            }

            // 阶段3: 解析文档
            progressManager.sendProgress(
                documentId,
                'parse',
                'start',
                '开始解析文档'
            );

            logger.startTimer('parse');
            const parser = this.parserFactory.getParser(document.fileType);
            if (!parser) {
                throw new Error(`No parser for file type: ${document.fileType}`);
            }

            const parsed = await parser.parse(filePath, document.filename);
            const parseMetrics = logger.endTimer('parse');

            progressManager.sendProgress(
                documentId,
                'parse',
                'complete',
                '文档解析完成',
                {
                    duration: parseMetrics.duration,
                    metadata: {
                        pageCount: parsed.metadata?.pageCount,
                        wordCount: parsed.metadata?.wordCount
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
                '开始文档分块'
            );

            logger.startTimer('chunk');
            const chunker = createDefaultChunker(
                indexingConfig.chunkSize || 512,
                indexingConfig.chunkOverlap || 50
            );

            const chunks = chunker.smartChunk(parsed.content, parsed.structure);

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

            await this.repository.createChunks(chunkRecords);
            const chunkMetrics = logger.endTimer('chunk');

            progressManager.sendProgress(
                documentId,
                'chunk',
                'complete',
                `文档分块完成，共 ${chunks.length} 个块`,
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
                progressManager.sendProgress(
                    documentId,
                    'embed',
                    'start',
                    '开始生成向量嵌入'
                );

                await this.generateEmbeddings(
                    chunkRecords,
                    indexingConfig.vectorModel || 'text-embedding-ada-002',
                    documentId,
                    datasetId
                );

                progressManager.sendProgress(
                    documentId,
                    'embed',
                    'complete',
                    '向量嵌入生成完成'
                );
            }

            // 阶段6: 创建 PageIndex 条目 (如果启用)
            if (indexingConfig.enablePageIndex && parsed.structure && parsed.structure.sections && parsed.structure.sections.length > 0) {
                progressManager.sendProgress(
                    documentId,
                    'index',
                    'start',
                    '开始创建 PageIndex'
                );

                await this.createPageIndexEntries(documentId, parsed);

                progressManager.sendProgress(
                    documentId,
                    'index',
                    'complete',
                    'PageIndex 创建完成'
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

            // 阶段7: 处理完成
            progressManager.sendProgress(
                documentId,
                'complete',
                'complete',
                '文档处理完成',
                {
                    metadata: {
                        chunkCount: chunks.length,
                        pageCount: parsed.metadata?.pageCount,
                        wordCount: parsed.metadata?.wordCount
                    }
                }
            );

            logger.info('文档处理成功', {
                documentId,
                chunkCount: chunks.length
            });
        } catch (error: any) {
            logger.error('文档处理失败', {
                documentId,
                error: error.message,
                stack: error.stack
            });

            progressManager.sendProgress(
                documentId,
                'error',
                'error',
                `处理失败: ${error.message}`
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
     */
    private async createPageIndexEntries(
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
        try {
            // 动态导入服务
            const { getEmbeddingService } = await import('./embedding-service');
            const { lanceDBVectorStore } = await import('./lancedb-vector-store');

            const embeddingService = getEmbeddingService();

            // 批量生成嵌入
            const texts = chunkRecords.map(chunk => chunk.content);
            const embeddings = await embeddingService.embedBatch(texts);

            // 准备 LanceDB 向量数据
            const vectorRecords = chunkRecords.map((chunk, index) => ({
                chunk_id: chunk.id!,
                document_id: documentId,
                dataset_id: datasetId,
                content: chunk.content,
                vector: embeddings[index].embedding,
                model: model,
                created_at: Date.now(),
            }));

            // 存储到 LanceDB
            await lanceDBVectorStore.addVectors(vectorRecords);

            console.log(`Generated and stored ${embeddings.length} embeddings in LanceDB`);
        } catch (error: any) {
            console.error('Failed to generate embeddings:', error.message);
            // 向量生成失败不应阻止文档处理，仅记录错误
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
