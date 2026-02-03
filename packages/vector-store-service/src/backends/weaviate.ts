/**
 * Weaviate 后端实现
 */

import type {
    IVectorStore,
    AddVectorsRequest,
    AddVectorsResponse,
    SearchRequest,
    SearchResponse,
    StatsResponse,
    HealthStatus,
} from '../types';

export class WeaviateBackend implements IVectorStore {
    private baseUrl: string;
    private className: string;

    constructor(baseUrl: string, className: string) {
        this.baseUrl = baseUrl.replace(/\/$/, '');
        this.className = className;
        
        console.log(`[Weaviate] 初始化: url=${baseUrl}, class=${className}`);
    }

    async initialize(): Promise<void> {
        try {
            // 检查 class 是否存在
            const response = await fetch(`${this.baseUrl}/v1/schema/${this.className}`);

            if (response.status === 404) {
                console.log(`[Weaviate] 创建 class: ${this.className}`);
                await this.createClass();
            } else {
                console.log(`[Weaviate] Class 已存在: ${this.className}`);
            }
        } catch (error: any) {
            console.error(`[Weaviate] 初始化失败:`, error);
            throw new Error(`Weaviate 初始化失败: ${error.message}`);
        }
    }

    private async createClass(): Promise<void> {
        const schema = {
            class: this.className,
            description: '向量存储',
            vectorizer: 'none',
            properties: [
                { name: 'chunk_id', dataType: ['string'] },
                { name: 'document_id', dataType: ['string'] },
                { name: 'dataset_id', dataType: ['string'] },
                { name: 'content', dataType: ['text'] },
                { name: 'model', dataType: ['string'] },
                { name: 'created_at', dataType: ['int'] },
            ],
        };

        const response = await fetch(`${this.baseUrl}/v1/schema`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(schema),
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`创建 class 失败: ${error}`);
        }

        console.log(`[Weaviate] Class 创建成功`);
    }

    async addVectors(request: AddVectorsRequest): Promise<AddVectorsResponse> {
        if (request.vectors.length === 0) {
            return { count: 0 };
        }

        try {
            const objects = request.vectors.map(v => ({
                id: v.chunk_id,
                class: this.className,
                properties: {
                    chunk_id: v.chunk_id,
                    document_id: v.document_id,
                    dataset_id: v.dataset_id,
                    content: v.content,
                    model: v.metadata.model || 'unknown',
                    created_at: Date.now(),
                },
                vector: v.embedding,
            }));

            const response = await fetch(`${this.baseUrl}/v1/batch/objects`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ objects }),
            });

            if (!response.ok) {
                const error = await response.text();
                throw new Error(`添加向量失败: ${error}`);
            }

            console.log(`[Weaviate] 向量添加成功: count=${request.vectors.length}`);

            return { count: request.vectors.length };
        } catch (error: any) {
            console.error(`[Weaviate] 添加向量失败:`, error);
            throw new Error(`添加向量失败: ${error.message}`);
        }
    }

    async search(request: SearchRequest): Promise<SearchResponse> {
        try {
            const query = `{
                Get {
                    ${this.className} (
                        nearVector: {
                            vector: ${JSON.stringify(request.embedding)}
                        }
                        where: {
                            path: ["dataset_id"]
                            operator: Equal
                            valueString: "${request.dataset_id}"
                        }
                        limit: ${request.limit}
                    ) {
                        chunk_id
                        document_id
                        dataset_id
                        content
                        _additional {
                            distance
                        }
                    }
                }
            }`;

            const response = await fetch(`${this.baseUrl}/v1/graphql`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query }),
            });

            if (!response.ok) {
                throw new Error(`搜索失败: HTTP ${response.status}`);
            }

            const data = await response.json();
            const objects = data.data?.Get?.[this.className] || [];

            const results = objects.map((obj: any) => ({
                chunk_id: obj.chunk_id,
                document_id: obj.document_id,
                dataset_id: obj.dataset_id,
                content: obj.content,
                similarity: 1 - (obj._additional?.distance || 0),
                metadata: {},
            }));

            console.log(`[Weaviate] 搜索完成: 找到 ${results.length} 个结果`);

            return { results };
        } catch (error: any) {
            console.error(`[Weaviate] 搜索失败:`, error);
            return { results: [] };
        }
    }

    async deleteByDocument(documentId: string): Promise<void> {
        try {
            const deleteRequest = {
                match: {
                    class: this.className,
                    where: {
                        path: ['document_id'],
                        operator: 'Equal',
                        valueString: documentId,
                    },
                },
            };

            const response = await fetch(`${this.baseUrl}/v1/batch/objects`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(deleteRequest),
            });

            if (!response.ok) {
                throw new Error(`删除失败: HTTP ${response.status}`);
            }

            console.log(`[Weaviate] 文档向量删除成功: document_id=${documentId}`);
        } catch (error: any) {
            console.error(`[Weaviate] 删除文档向量失败:`, error);
            throw new Error(`删除文档向量失败: ${error.message}`);
        }
    }

    async deleteByDataset(datasetId: string): Promise<void> {
        try {
            const deleteRequest = {
                match: {
                    class: this.className,
                    where: {
                        path: ['dataset_id'],
                        operator: 'Equal',
                        valueString: datasetId,
                    },
                },
            };

            const response = await fetch(`${this.baseUrl}/v1/batch/objects`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(deleteRequest),
            });

            if (!response.ok) {
                throw new Error(`删除失败: HTTP ${response.status}`);
            }

            console.log(`[Weaviate] 数据集向量删除成功: dataset_id=${datasetId}`);
        } catch (error: any) {
            console.error(`[Weaviate] 删除数据集向量失败:`, error);
            throw new Error(`删除数据集向量失败: ${error.message}`);
        }
    }

    async getStats(datasetId?: string): Promise<StatsResponse> {
        // Weaviate 的统计信息查询比较复杂，这里简化实现
        return {
            total_vectors: 0,
            datasets: [],
        };
    }

    async healthCheck(): Promise<HealthStatus> {
        try {
            const response = await fetch(`${this.baseUrl}/v1/.well-known/ready`);

            if (response.ok) {
                return {
                    status: 'healthy',
                    backend: 'weaviate',
                    message: '连接正常',
                };
            } else {
                return {
                    status: 'unhealthy',
                    backend: 'weaviate',
                    message: `状态码: ${response.status}`,
                };
            }
        } catch (error: any) {
            return {
                status: 'unhealthy',
                backend: 'weaviate',
                message: `连接失败: ${error.message}`,
            };
        }
    }
}
