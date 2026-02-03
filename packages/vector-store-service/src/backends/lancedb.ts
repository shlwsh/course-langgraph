/**
 * LanceDB 后端实现
 */

import * as lancedb from 'vectordb';
import type {
    IVectorStore,
    AddVectorsRequest,
    AddVectorsResponse,
    SearchRequest,
    SearchResponse,
    StatsResponse,
    HealthStatus,
} from '../types';

export class LanceDBBackend implements IVectorStore {
    private db: lancedb.Connection | null = null;
    private tableName: string;
    private dbPath: string;
    private vectorDimension: number;

    constructor(dbPath: string, tableName: string, vectorDimension: number) {
        this.dbPath = dbPath;
        this.tableName = tableName;
        this.vectorDimension = vectorDimension;
        
        console.log(`[LanceDB] 初始化: path=${dbPath}, table=${tableName}, dimension=${vectorDimension}`);
    }

    async initialize(): Promise<void> {
        try {
            // 连接到 LanceDB
            this.db = await lancedb.connect(this.dbPath);
            console.log(`[LanceDB] 连接成功`);

            // 检查表是否存在
            const tableNames = await this.db.tableNames();

            if (!tableNames.includes(this.tableName)) {
                console.log(`[LanceDB] 创建表: ${this.tableName}`);
                // 创建表（需要至少一条数据来推断 schema）
                const sampleData = [{
                    chunk_id: 'sample_init',
                    document_id: 'sample_doc',
                    dataset_id: 'sample_dataset',
                    content: 'Sample content',
                    vector: new Array(this.vectorDimension).fill(0),
                    model: 'init',
                    created_at: Date.now(),
                }];

                await this.db.createTable(this.tableName, sampleData);

                // 删除示例数据
                const table = await this.db.openTable(this.tableName);
                await table.delete('chunk_id = "sample_init"');

                console.log(`[LanceDB] 表创建成功`);
            } else {
                console.log(`[LanceDB] 表已存在: ${this.tableName}`);
            }
        } catch (error: any) {
            console.error(`[LanceDB] 初始化失败:`, error);
            throw new Error(`LanceDB 初始化失败: ${error.message}`);
        }
    }

    async addVectors(request: AddVectorsRequest): Promise<AddVectorsResponse> {
        if (!this.db) {
            throw new Error('LanceDB 未初始化');
        }

        if (request.vectors.length === 0) {
            return { count: 0 };
        }

        try {
            const table = await this.db.openTable(this.tableName);

            // 准备数据
            const records = request.vectors.map(v => ({
                chunk_id: v.chunk_id,
                document_id: v.document_id,
                dataset_id: v.dataset_id,
                content: v.content,
                vector: v.embedding,
                model: v.metadata.model || 'unknown',
                created_at: Date.now(),
            }));

            // 添加到表
            await table.add(records);

            console.log(`[LanceDB] 向量添加成功: count=${request.vectors.length}`);

            return { count: request.vectors.length };
        } catch (error: any) {
            console.error(`[LanceDB] 添加向量失败:`, error);
            throw new Error(`添加向量失败: ${error.message}`);
        }
    }

    async search(request: SearchRequest): Promise<SearchResponse> {
        if (!this.db) {
            throw new Error('LanceDB 未初始化');
        }

        try {
            const table = await this.db.openTable(this.tableName);

            // 执行向量搜索
            const results = await table
                .search(request.embedding)
                .where(`dataset_id = '${request.dataset_id}'`)
                .limit(request.limit)
                .execute();

            // 转换结果
            const searchResults = results.map((row: any) => ({
                chunk_id: row.chunk_id,
                document_id: row.document_id,
                dataset_id: row.dataset_id,
                content: row.content,
                similarity: 1 - (row._distance || 0), // 距离转相似度
                metadata: {
                    model: row.model,
                    created_at: row.created_at,
                },
            }));

            console.log(`[LanceDB] 搜索完成: 找到 ${searchResults.length} 个结果`);

            return { results: searchResults };
        } catch (error: any) {
            console.error(`[LanceDB] 搜索失败:`, error);
            // 搜索失败返回空结果
            return { results: [] };
        }
    }

    async deleteByDocument(documentId: string): Promise<void> {
        if (!this.db) {
            throw new Error('LanceDB 未初始化');
        }

        try {
            const table = await this.db.openTable(this.tableName);
            await table.delete(`document_id = '${documentId}'`);

            console.log(`[LanceDB] 文档向量删除成功: document_id=${documentId}`);
        } catch (error: any) {
            console.error(`[LanceDB] 删除文档向量失败:`, error);
            throw new Error(`删除文档向量失败: ${error.message}`);
        }
    }

    async deleteByDataset(datasetId: string): Promise<void> {
        if (!this.db) {
            throw new Error('LanceDB 未初始化');
        }

        try {
            const table = await this.db.openTable(this.tableName);
            await table.delete(`dataset_id = '${datasetId}'`);

            console.log(`[LanceDB] 数据集向量删除成功: dataset_id=${datasetId}`);
        } catch (error: any) {
            console.error(`[LanceDB] 删除数据集向量失败:`, error);
            throw new Error(`删除数据集向量失败: ${error.message}`);
        }
    }

    async getStats(datasetId?: string): Promise<StatsResponse> {
        if (!this.db) {
            throw new Error('LanceDB 未初始化');
        }

        try {
            const table = await this.db.openTable(this.tableName);

            // 查询所有数据
            const results = await table
                .search(new Array(this.vectorDimension).fill(0))
                .limit(10000)
                .execute();

            // 统计
            const datasetCounts: Record<string, number> = {};
            results.forEach((row: any) => {
                datasetCounts[row.dataset_id] = (datasetCounts[row.dataset_id] || 0) + 1;
            });

            const datasets = Object.entries(datasetCounts).map(([dataset_id, vector_count]) => ({
                dataset_id,
                vector_count,
            }));

            return {
                total_vectors: results.length,
                datasets,
            };
        } catch (error: any) {
            console.error(`[LanceDB] 获取统计信息失败:`, error);
            return { total_vectors: 0, datasets: [] };
        }
    }

    async healthCheck(): Promise<HealthStatus> {
        try {
            if (!this.db) {
                return {
                    status: 'unhealthy',
                    backend: 'lancedb',
                    message: '未初始化',
                };
            }

            // 尝试获取表列表
            await this.db.tableNames();

            return {
                status: 'healthy',
                backend: 'lancedb',
                message: '连接正常',
            };
        } catch (error: any) {
            return {
                status: 'unhealthy',
                backend: 'lancedb',
                message: `连接失败: ${error.message}`,
            };
        }
    }
}
