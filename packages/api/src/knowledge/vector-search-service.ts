/**
 * 向量搜索服务
 * 提供基于 LanceDB 的向量相似度搜索功能
 */

import { lanceDBVectorStore } from './lancedb-vector-store';
import { EmbeddingService } from './embedding-service';
import { logger } from '../config/index';

export interface VectorSearchResult {
    chunkId: string;
    documentId: string;
    content: string;
    similarity: number;
    metadata?: Record<string, any>;
}

export class VectorSearchService {
    private embeddingService: EmbeddingService;
    private enableVectorSearch: boolean;

    constructor() {
        this.embeddingService = new EmbeddingService();
        this.enableVectorSearch = process.env.ENABLE_VECTOR_SEARCH !== 'false';
    }

    /**
     * 向量相似度搜索
     */
    async search(
        query: string,
        datasetId: string,
        limit: number = 10
    ): Promise<VectorSearchResult[]> {
        if (!this.enableVectorSearch) {
            logger.warn('向量搜索已禁用');
            return [];
        }

        try {
            // 生成查询向量
            const queryEmbedding = await this.embeddingService.embedText(query);

            // 使用 LanceDB 搜索
            const results = await lanceDBVectorStore.search(
                queryEmbedding.embedding,
                datasetId,
                limit
            );

            // 转换结果格式
            return results.map(result => ({
                chunkId: result.chunk_id,
                documentId: result.document_id,
                content: result.content,
                similarity: result.similarity,
                metadata: result.metadata,
            }));
        } catch (error: any) {
            logger.error('向量搜索失败', {
                error: error.message,
                query,
                datasetId,
                stack: error.stack
            });
            // 搜索失败返回空结果
            return [];
        }
    }

    /**
     * 混合搜索（向量 + 全文）
     * 结合向量相似度和关键词匹配
     */
    async hybridSearch(
        query: string,
        datasetId: string,
        limit: number = 10,
        vectorWeight: number = 0.7,
        keywordWeight: number = 0.3
    ): Promise<VectorSearchResult[]> {
        try {
            // 1. 向量搜索
            const vectorResults = await this.search(query, datasetId, limit * 2);

            // 2. TODO: 全文搜索（从 PostgreSQL）
            // const keywordResults = await this.keywordSearch(query, datasetId, limit * 2);

            // 3. 合并和重排序
            // 简化版：仅使用向量搜索结果
            const combinedResults = vectorResults.map(result => ({
                ...result,
                // 混合评分：向量相似度 * 权重
                similarity: result.similarity * vectorWeight,
            }));

            // 按评分排序并返回 top-k
            combinedResults.sort((a, b) => b.similarity - a.similarity);
            return combinedResults.slice(0, limit);
        } catch (error: any) {
            logger.error('混合搜索失败', { error: error.message });
            return [];
        }
    }

    /**
     * 批量删除文档的向量
     */
    async deleteDocumentVectors(documentId: string): Promise<void> {
        try {
            await lanceDBVectorStore.deleteByDocumentId(documentId);
            logger.info('文档向量删除成功', { documentId });
        } catch (error: any) {
            logger.error('文档向量删除失败', {
                error: error.message,
                documentId
            });
            throw error;
        }
    }

    /**
     * 删除知识库的所有向量
     */
    async deleteDatasetVectors(datasetId: string): Promise<void> {
        try {
            await lanceDBVectorStore.deleteByDatasetId(datasetId);
            logger.info('知识库向量删除成功', { datasetId });
        } catch (error: any) {
            logger.error('知识库向量删除失败', {
                error: error.message,
                datasetId
            });
            throw error;
        }
    }

    /**
     * 获取向量存储统计信息
     */
    async getStats(datasetId?: string): Promise<{ total: number; byDataset?: Record<string, number> }> {
        try {
            return await lanceDBVectorStore.getStats(datasetId);
        } catch (error: any) {
            logger.error('获取统计信息失败', { error: error.message });
            return { total: 0 };
        }
    }
}

// 导出单例
export const vectorSearchService = new VectorSearchService();
