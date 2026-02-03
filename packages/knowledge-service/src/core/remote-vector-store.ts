/**
 * 远程向量存储客户端
 * 通过 HTTP API 调用独立的向量存储服务
 */

import { logger } from '../config/index';

export interface VectorRecord {
    chunk_id: string;
    document_id: string;
    dataset_id: string;
    content: string;
    vector: number[];
    model: string;
    created_at: number;
}

export interface SearchResult {
    chunk_id: string;
    document_id: string;
    dataset_id: string;
    content: string;
    similarity: number;
    metadata?: Record<string, any>;
}

export interface AddVectorsRequest {
    vectors: Array<{
        chunk_id: string;
        document_id: string;
        dataset_id: string;
        embedding: number[];
        content: string;
        metadata: Record<string, any>;
    }>;
}

export interface SearchRequest {
    embedding: number[];
    dataset_id: string;
    limit: number;
    filter?: Record<string, any>;
}

export interface StatsResponse {
    total_vectors: number;
    datasets: Array<{
        dataset_id: string;
        vector_count: number;
    }>;
}

/**
 * 远程向量存储客户端
 */
export class RemoteVectorStore {
    private baseUrl: string;
    private timeout: number;

    constructor(baseUrl?: string, timeout: number = 30000) {
        this.baseUrl = baseUrl || process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8914';
        this.timeout = timeout;
        
        logger.info('远程向量存储客户端初始化', { baseUrl: this.baseUrl, timeout });
    }

    /**
     * 初始化（兼容本地向量存储接口）
     */
    async initialize(): Promise<void> {
        // 检查服务健康状态
        try {
            await this.healthCheck();
            logger.info('远程向量存储服务连接成功');
        } catch (error: any) {
            logger.error('远程向量存储服务连接失败', { error: error.message });
            throw new Error(`远程向量存储服务不可用: ${error.message}`);
        }
    }

    /**
     * 添加向量记录（批量）
     */
    async addVectors(vectors: VectorRecord[]): Promise<void> {
        if (vectors.length === 0) {
            logger.warn('尝试添加空向量列表');
            return;
        }

        try {
            const request: AddVectorsRequest = {
                vectors: vectors.map(v => ({
                    chunk_id: v.chunk_id,
                    document_id: v.document_id,
                    dataset_id: v.dataset_id,
                    embedding: v.vector,
                    content: v.content,
                    metadata: {
                        model: v.model,
                        created_at: v.created_at,
                    },
                })),
            };

            const response = await this.fetch('/vectors', {
                method: 'POST',
                body: JSON.stringify(request),
            });

            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: response.statusText }));
                throw new Error(error.error || `HTTP ${response.status}`);
            }

            logger.info('向量添加成功', { count: vectors.length });
        } catch (error: any) {
            logger.error('向量添加失败', {
                error: error.message,
                count: vectors.length,
            });
            throw new Error(`向量添加失败: ${error.message}`);
        }
    }

    /**
     * 向量相似度搜索
     */
    async search(
        queryVector: number[],
        datasetId: string,
        limit: number = 10
    ): Promise<SearchResult[]> {
        try {
            const request: SearchRequest = {
                embedding: queryVector,
                dataset_id: datasetId,
                limit,
            };

            const response = await this.fetch('/search', {
                method: 'POST',
                body: JSON.stringify(request),
            });

            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: response.statusText }));
                throw new Error(error.error || `HTTP ${response.status}`);
            }

            const data = await response.json();
            return data.results || [];
        } catch (error: any) {
            logger.error('向量搜索失败', {
                error: error.message,
                datasetId,
                limit,
            });
            // 搜索失败时返回空结果，不抛出异常
            return [];
        }
    }

    /**
     * 根据 chunk_id 列表删除向量
     */
    async deleteByChunkIds(chunkIds: string[]): Promise<void> {
        if (chunkIds.length === 0) {
            return;
        }

        // 注意：当前 API 不支持按 chunk_id 批量删除
        // 这里需要先查询 chunk 对应的 document_id，然后按文档删除
        // 或者扩展 API 支持按 chunk_id 删除
        logger.warn('远程向量存储暂不支持按 chunk_id 删除', { count: chunkIds.length });
    }

    /**
     * 根据文档 ID 删除所有相关向量
     */
    async deleteByDocumentId(documentId: string): Promise<void> {
        try {
            const response = await this.fetch(`/vectors/document/${documentId}`, {
                method: 'DELETE',
            });

            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: response.statusText }));
                throw new Error(error.error || `HTTP ${response.status}`);
            }

            logger.info('文档向量删除成功', { documentId });
        } catch (error: any) {
            logger.error('文档向量删除失败', {
                error: error.message,
                documentId,
            });
            throw new Error(`文档向量删除失败: ${error.message}`);
        }
    }

    /**
     * 根据知识库 ID 删除所有相关向量
     */
    async deleteByDatasetId(datasetId: string): Promise<void> {
        try {
            const response = await this.fetch(`/vectors/dataset/${datasetId}`, {
                method: 'DELETE',
            });

            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: response.statusText }));
                throw new Error(error.error || `HTTP ${response.status}`);
            }

            logger.info('知识库向量删除成功', { datasetId });
        } catch (error: any) {
            logger.error('知识库向量删除失败', {
                error: error.message,
                datasetId,
            });
            throw new Error(`知识库向量删除失败: ${error.message}`);
        }
    }

    /**
     * 获取统计信息
     */
    async getStats(datasetId?: string): Promise<{ total: number; byDataset?: Record<string, number> }> {
        try {
            const response = await this.fetch('/stats', {
                method: 'GET',
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data: StatsResponse = await response.json();

            if (datasetId) {
                const dataset = data.datasets.find(d => d.dataset_id === datasetId);
                return { total: dataset?.vector_count || 0 };
            }

            const byDataset: Record<string, number> = {};
            data.datasets.forEach(d => {
                byDataset[d.dataset_id] = d.vector_count;
            });

            return {
                total: data.total_vectors,
                byDataset,
            };
        } catch (error: any) {
            logger.error('获取统计信息失败', { error: error.message });
            return { total: 0 };
        }
    }

    /**
     * 健康检查
     */
    async healthCheck(): Promise<{ status: string; backend: string; message?: string }> {
        const response = await this.fetch('/health', {
            method: 'GET',
        });

        if (!response.ok) {
            throw new Error(`健康检查失败: HTTP ${response.status}`);
        }

        return await response.json();
    }

    /**
     * 关闭连接（兼容本地向量存储接口）
     */
    async close(): Promise<void> {
        logger.info('远程向量存储客户端关闭');
    }

    /**
     * 发送 HTTP 请求
     */
    private async fetch(path: string, options: RequestInit): Promise<Response> {
        const url = `${this.baseUrl}${path}`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        try {
            const response = await fetch(url, {
                ...options,
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers,
                },
                signal: controller.signal,
            });

            return response;
        } catch (error: any) {
            if (error.name === 'AbortError') {
                throw new Error(`请求超时 (${this.timeout}ms)`);
            }
            throw error;
        } finally {
            clearTimeout(timeoutId);
        }
    }
}

// 导出单例（可选）
let remoteVectorStoreInstance: RemoteVectorStore | null = null;

export function getRemoteVectorStore(): RemoteVectorStore {
    if (!remoteVectorStoreInstance) {
        remoteVectorStoreInstance = new RemoteVectorStore();
    }
    return remoteVectorStoreInstance;
}
