/**
 * 知识库数据访问层 (Repository)
 * 负责所有数据库操作
 */

import { Pool, PoolClient } from 'pg';
import type {
    Dataset,
    Document,
    DocumentChunk,
    DocumentEmbedding,
    PageIndexEntry,
    CreateDatasetInput,
    UpdateDatasetInput,
    ProcessingStatus,
} from './types';

/**
 * 知识库仓库类
 */
export class KnowledgeRepository {
    constructor(private pool: Pool) { }

    /**
     * 获取数据库连接
     */
    async getClient(): Promise<PoolClient> {
        return this.pool.connect();
    }

    // ============================================
    // 知识库操作
    // ============================================

    /**
     * 创建知识库
     */
    async createDataset(input: CreateDatasetInput, ownerId: string): Promise<Dataset> {
        const client = await this.getClient();
        try {
            const defaultConfig = {
                enableVector: true,
                enablePageIndex: true,
                enableKeyword: true,
                vectorModel: 'text-embedding-ada-002',
                chunkSize: 512,
                chunkOverlap: 50,
                searchWeights: {
                    vectorWeight: 0.4,
                    keywordWeight: 0.3,
                    pageIndexWeight: 0.3,
                },
            };

            const indexingConfig = { ...defaultConfig, ...input.indexingConfig };

            const result = await client.query(
                `INSERT INTO knowledge_datasets 
         (name, description, owner_id, access_level, indexing_config, metadata)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
                [
                    input.name,
                    input.description || null,
                    ownerId,
                    input.accessLevel || 'private',
                    JSON.stringify(indexingConfig),
                    JSON.stringify(input.metadata || {}),
                ]
            );

            return this.mapDatasetRow(result.rows[0]);
        } finally {
            client.release();
        }
    }

    /**
     * 获取知识库列表
     */
    async listDatasets(ownerId: string): Promise<Dataset[]> {
        const client = await this.getClient();
        try {
            const result = await client.query(
                `SELECT * FROM knowledge_datasets 
         WHERE owner_id = $1 
         ORDER BY created_at DESC`,
                [ownerId]
            );

            return result.rows.map(row => this.mapDatasetRow(row));
        } finally {
            client.release();
        }
    }

    /**
     * 获取知识库详情
     */
    async getDataset(id: string): Promise<Dataset | null> {
        const client = await this.getClient();
        try {
            const result = await client.query(
                `SELECT * FROM knowledge_datasets WHERE id = $1`,
                [id]
            );

            if (result.rows.length === 0) {
                return null;
            }

            return this.mapDatasetRow(result.rows[0]);
        } finally {
            client.release();
        }
    }

    /**
     * 更新知识库
     */
    async updateDataset(id: string, input: UpdateDatasetInput): Promise<Dataset | null> {
        const client = await this.getClient();
        try {
            const updates: string[] = [];
            const values: any[] = [];
            let paramIndex = 1;

            if (input.name !== undefined) {
                updates.push(`name = $${paramIndex++}`);
                values.push(input.name);
            }
            if (input.description !== undefined) {
                updates.push(`description = $${paramIndex++}`);
                values.push(input.description);
            }
            if (input.accessLevel !== undefined) {
                updates.push(`access_level = $${paramIndex++}`);
                values.push(input.accessLevel);
            }
            if (input.indexingConfig !== undefined) {
                updates.push(`indexing_config = indexing_config || $${paramIndex++}::jsonb`);
                values.push(JSON.stringify(input.indexingConfig));
            }
            if (input.metadata !== undefined) {
                updates.push(`metadata = metadata || $${paramIndex++}::jsonb`);
                values.push(JSON.stringify(input.metadata));
            }

            if (updates.length === 0) {
                return this.getDataset(id);
            }

            values.push(id);
            const result = await client.query(
                `UPDATE knowledge_datasets 
         SET ${updates.join(', ')}
         WHERE id = $${paramIndex}
         RETURNING *`,
                values
            );

            if (result.rows.length === 0) {
                return null;
            }

            return this.mapDatasetRow(result.rows[0]);
        } finally {
            client.release();
        }
    }

    /**
     * 删除知识库
     */
    async deleteDataset(id: string): Promise<boolean> {
        const client = await this.getClient();
        try {
            const result = await client.query(
                `DELETE FROM knowledge_datasets WHERE id = $1`,
                [id]
            );

            return result.rowCount !== null && result.rowCount > 0;
        } finally {
            client.release();
        }
    }

    /**
     * 检查知识库名称是否存在
     */
    async isDatasetNameExists(name: string, ownerId: string, excludeId?: string): Promise<boolean> {
        const client = await this.getClient();
        try {
            let query = `SELECT COUNT(*) FROM knowledge_datasets WHERE name = $1 AND owner_id = $2`;
            const params: any[] = [name, ownerId];

            if (excludeId) {
                query += ` AND id != $3`;
                params.push(excludeId);
            }

            const result = await client.query(query, params);
            return parseInt(result.rows[0].count) > 0;
        } finally {
            client.release();
        }
    }

    // ============================================
    // 文档操作
    // ============================================

    /**
     * 创建文档记录
     */
    async createDocument(doc: {
        datasetId: string;
        filename: string;
        originalFilename: string;
        fileType: string;
        fileSize: number;
        contentHash: string;
        metadata?: Record<string, any>;
    }): Promise<Document> {
        const client = await this.getClient();
        try {
            const result = await client.query(
                `INSERT INTO knowledge_documents 
         (dataset_id, filename, original_filename, file_type, file_size, content_hash, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
                [
                    doc.datasetId,
                    doc.filename,
                    doc.originalFilename,
                    doc.fileType,
                    doc.fileSize,
                    doc.contentHash,
                    JSON.stringify(doc.metadata || {}),
                ]
            );

            return this.mapDocumentRow(result.rows[0]);
        } finally {
            client.release();
        }
    }

    /**
     * 获取文档列表
     */
    async listDocuments(datasetId: string, status?: ProcessingStatus): Promise<Document[]> {
        const client = await this.getClient();
        try {
            let query = `SELECT * FROM knowledge_documents WHERE dataset_id = $1`;
            const params: any[] = [datasetId];

            if (status) {
                query += ` AND processing_status = $2`;
                params.push(status);
            }

            query += ` ORDER BY created_at DESC`;

            const result = await client.query(query, params);
            return result.rows.map(row => this.mapDocumentRow(row));
        } finally {
            client.release();
        }
    }

    /**
     * 获取文档详情
     */
    async getDocument(id: string): Promise<Document | null> {
        const client = await this.getClient();
        try {
            const result = await client.query(
                `SELECT * FROM knowledge_documents WHERE id = $1`,
                [id]
            );

            if (result.rows.length === 0) {
                return null;
            }

            return this.mapDocumentRow(result.rows[0]);
        } finally {
            client.release();
        }
    }

    /**
     * 更新文档处理状态
     */
    async updateDocumentStatus(
        id: string,
        status: ProcessingStatus,
        error?: string,
        extractedMetadata?: Record<string, any>,
        chunkCount?: number
    ): Promise<void> {
        const client = await this.getClient();
        try {
            const updates: string[] = ['processing_status = $2'];
            const values: any[] = [id, status];
            let paramIndex = 3;

            if (status === 'completed') {
                updates.push(`processed_at = NOW()`);
            }

            if (error !== undefined) {
                updates.push(`processing_error = $${paramIndex++}`);
                values.push(error);
            }

            if (extractedMetadata !== undefined) {
                updates.push(`extracted_metadata = $${paramIndex++}::jsonb`);
                values.push(JSON.stringify(extractedMetadata));
            }

            if (chunkCount !== undefined) {
                updates.push(`chunk_count = $${paramIndex++}`);
                values.push(chunkCount);
            }

            await client.query(
                `UPDATE knowledge_documents SET ${updates.join(', ')} WHERE id = $1`,
                values
            );
        } finally {
            client.release();
        }
    }

    /**
     * 删除文档
     */
    async deleteDocument(id: string): Promise<boolean> {
        const client = await this.getClient();
        try {
            const result = await client.query(
                `DELETE FROM knowledge_documents WHERE id = $1`,
                [id]
            );

            return result.rowCount !== null && result.rowCount > 0;
        } finally {
            client.release();
        }
    }

    // ============================================
    // 文档块操作
    // ============================================

    /**
     * 批量创建文档块
     */
    async createChunks(chunks: Array<{
        documentId: string;
        chunkIndex: number;
        content: string;
        contentHash: string;
        startOffset: number;
        endOffset: number;
        chunkType: string;
        metadata?: Record<string, any>;
        tokenCount?: number;
    }>): Promise<void> {
        const client = await this.getClient();
        try {
            await client.query('BEGIN');

            for (const chunk of chunks) {
                await client.query(
                    `INSERT INTO document_chunks 
           (document_id, chunk_index, content, content_hash, start_offset, end_offset, chunk_type, metadata, token_count)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                    [
                        chunk.documentId,
                        chunk.chunkIndex,
                        chunk.content,
                        chunk.contentHash,
                        chunk.startOffset,
                        chunk.endOffset,
                        chunk.chunkType,
                        JSON.stringify(chunk.metadata || {}),
                        chunk.tokenCount || null,
                    ]
                );
            }

            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * 获取文档的所有块
     */
    async getDocumentChunks(documentId: string): Promise<DocumentChunk[]> {
        const client = await this.getClient();
        try {
            const result = await client.query(
                `SELECT * FROM document_chunks 
         WHERE document_id = $1 
         ORDER BY chunk_index ASC`,
                [documentId]
            );

            return result.rows.map(row => this.mapChunkRow(row));
        } finally {
            client.release();
        }
    }

    // ============================================
    // PageIndex 操作
    // ============================================

    /**
     * 批量创建 PageIndex 条目
     */
    async createPageIndexEntries(entries: Array<{
        documentId: string;
        chunkId?: string;
        sectionPath: string[];
        content: string;
        structureType: string;
        semanticTags?: string[];
        relationships?: Record<string, any>;
        metadata?: Record<string, any>;
    }>): Promise<void> {
        const client = await this.getClient();
        try {
            await client.query('BEGIN');

            for (const entry of entries) {
                await client.query(
                    `INSERT INTO page_index_entries 
           (document_id, chunk_id, section_path, content, structure_type, semantic_tags, relationships, metadata)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                    [
                        entry.documentId,
                        entry.chunkId || null,
                        entry.sectionPath,
                        entry.content,
                        entry.structureType,
                        entry.semanticTags || [],
                        JSON.stringify(entry.relationships || {}),
                        JSON.stringify(entry.metadata || {}),
                    ]
                );
            }

            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    // ============================================
    // 辅助方法
    // ============================================

    private mapDatasetRow(row: any): Dataset {
        return {
            id: row.id,
            name: row.name,
            description: row.description,
            ownerId: row.owner_id,
            accessLevel: row.access_level,
            indexingConfig: row.indexing_config,
            metadata: row.metadata,
            documentCount: row.document_count,
            totalSize: row.total_size,
            createdAt: row.created_at.toISOString(),
            updatedAt: row.updated_at.toISOString(),
        };
    }

    private mapDocumentRow(row: any): Document {
        return {
            id: row.id,
            datasetId: row.dataset_id,
            filename: row.filename,
            originalFilename: row.original_filename,
            fileType: row.file_type,
            fileSize: row.file_size,
            contentHash: row.content_hash,
            processingStatus: row.processing_status,
            processingError: row.processing_error,
            metadata: row.metadata,
            extractedMetadata: row.extracted_metadata,
            chunkCount: row.chunk_count,
            createdAt: row.created_at.toISOString(),
            processedAt: row.processed_at?.toISOString(),
        };
    }

    private mapChunkRow(row: any): DocumentChunk {
        return {
            id: row.id,
            documentId: row.document_id,
            chunkIndex: row.chunk_index,
            content: row.content,
            contentHash: row.content_hash,
            startOffset: row.start_offset,
            endOffset: row.end_offset,
            chunkType: row.chunk_type,
            metadata: row.metadata,
            tokenCount: row.token_count,
            createdAt: row.created_at.toISOString(),
        };
    }
}
