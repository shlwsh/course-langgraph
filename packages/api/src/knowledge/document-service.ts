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

        // 验证知识库是否存在
        const dataset = await this.repository.getDataset(datasetId);
        if (!dataset) {
            throw new Error(`Dataset not found: ${datasetId}`);
        }

        // 获取文件内容
        const buffer = Buffer.from(await file.arrayBuffer());
        const contentHash = this.calculateHash(buffer);

        // 检查文件是否已存在
        const existingDocs = await this.repository.listDocuments(datasetId);
        const duplicate = existingDocs.find(doc => doc.contentHash === contentHash);
        if (duplicate) {
            console.log(`Document already exists: ${duplicate.id}`);
            return duplicate;
        }

        // 获取文件类型
        const fileType = this.getFileExtension(filename);

        // 检查是否支持该文件类型
        if (!this.parserFactory.isSupported(fileType)) {
            throw new Error(`Unsupported file type: ${fileType}`);
        }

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
        this.processDocument(document.id, filePath, dataset.indexingConfig).catch(error => {
            console.error(`Failed to process document ${document.id}:`, error);
            this.repository.updateDocumentStatus(
                document.id,
                'failed',
                error.message
            );
        });

        return document;
    }

    /**
     * 批量上传文档
     */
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
        filePath: string,
        indexingConfig: any
    ): Promise<void> {
        try {
            // 更新状态为处理中
            await this.repository.updateDocumentStatus(documentId, 'processing');

            // 获取文档信息
            const document = await this.repository.getDocument(documentId);
            if (!document) {
                throw new Error('Document not found');
            }

            // 解析文档
            const parser = this.parserFactory.getParser(document.fileType);
            if (!parser) {
                throw new Error(`No parser for file type: ${document.fileType}`);
            }

            const parsed = await parser.parse(filePath);

            // 分块文档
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

            // 创建 PageIndex 条目 (如果启用)
            if (indexingConfig.enablePageIndex && parsed.structure.sections.length > 0) {
                await this.createPageIndexEntries(documentId, parsed);
            }

            // 更新文档状态为完成
            await this.repository.updateDocumentStatus(
                documentId,
                'completed',
                undefined,
                parsed.metadata,
                chunks.length
            );

            console.log(`Document processed successfully: ${documentId}`);
        } catch (error: any) {
            console.error(`Error processing document ${documentId}:`, error);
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
        await this.processDocument(id, filePath, dataset.indexingConfig);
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
