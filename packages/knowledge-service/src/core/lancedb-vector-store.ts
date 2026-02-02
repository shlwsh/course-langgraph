/**
 * LanceDB 向量存储服务
 * 提供高性能的向量存储和相似度搜索功能
 */

import * as lancedb from 'vectordb';
import { logger } from '../config/index';
import path from 'path';

export interface VectorRecord {
    chunk_id: string;
    document_id: string;
    dataset_id: string;
    content: string;
    vector: number[];
    model: string;
    created_at: number;
    [key: string]: unknown; // 添加索引签名以兼容 LanceDB
}

export interface SearchResult {
    chunk_id: string;
    document_id: string;
    dataset_id: string;
    content: string;
    similarity: number;
    metadata?: Record<string, any>;
}

export class LanceDBVectorStore {
    private db: lancedb.Connection | null = null;
    private tableName: string;
    private dbPath: string;
    private initialized: boolean = false;
    private vectorDimension: number = 1024; // 默认使用 bge-m3 的维度

    constructor(vectorDimension?: number) {
        this.dbPath = process.env.LANCEDB_PATH || './data/lancedb';
        this.tableName = process.env.LANCEDB_TABLE_NAME || 'knowledge_embeddings';
        
        // 从环境变量或参数获取向量维度
        if (vectorDimension) {
            this.vectorDimension = vectorDimension;
        } else if (process.env.VECTOR_DIMENSION) {
            this.vectorDimension = parseInt(process.env.VECTOR_DIMENSION, 10);
        }

        // 确保数据目录存在
        const absolutePath = path.resolve(process.cwd(), this.dbPath);
        logger.info('LanceDB 初始化', { path: absolutePath, table: this.tableName, vectorDimension: this.vectorDimension });
    }

    /**
     * 初始化 LanceDB 连接
     */
    async initialize(): Promise<void> {
        if (this.initialized && this.db) {
            return;
        }

        try {
            // 连接到 LanceDB
            this.db = await lancedb.connect(this.dbPath);
            logger.info('LanceDB 连接成功', { path: this.dbPath });

            // 检查表是否存在
            const tableNames = await this.db.tableNames();

            if (!tableNames.includes(this.tableName)) {
                logger.info('创建 LanceDB 表', { table: this.tableName, vectorDimension: this.vectorDimension });
                // 表不存在，创建一个空表（稍后会添加数据）
                // LanceDB 需要至少一条数据来推断 schema
                const sampleData: VectorRecord[] = [{
                    chunk_id: 'sample_init',
                    document_id: 'sample_doc',
                    dataset_id: 'sample_dataset',
                    content: 'Sample content for schema initialization',
                    vector: new Array(this.vectorDimension).fill(0), // 使用配置的向量维度
                    model: 'bge-m3',
                    created_at: Date.now(),
                }];

                await this.db.createTable(this.tableName, sampleData);

                // 删除示例数据
                const table = await this.db.openTable(this.tableName);
                await table.delete('chunk_id = "sample_init"');

                logger.info('LanceDB 表创建成功');
            } else {
                logger.info('LanceDB 表已存在', { table: this.tableName });
            }

            this.initialized = true;
        } catch (error: any) {
            logger.error('LanceDB 初始化失败', { error: error.message, stack: error.stack });
            throw new Error(`Failed to initialize LanceDB: ${error.message}`);
        }
    }

    /**
     * 确保已初始化
     */
    private async ensureInitialized(): Promise<void> {
        if (!this.initialized || !this.db) {
            await this.initialize();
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

        await this.ensureInitialized();

        try {
            const table = await this.db!.openTable(this.tableName);

            // LanceDB 会自动处理重复的 chunk_id（覆盖）
            await table.add(vectors);

            logger.info('向量添加成功', { count: vectors.length });
        } catch (error: any) {
            logger.error('向量添加失败', {
                error: error.message,
                count: vectors.length,
                stack: error.stack
            });
            throw new Error(`Failed to add vectors: ${error.message}`);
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
        await this.ensureInitialized();

        try {
            const table = await this.db!.openTable(this.tableName);

            // 使用 LanceDB 的向量搜索
            // 过滤特定 dataset_id 的记录
            const results = await table
                .search(queryVector)
                .where(`dataset_id = '${datasetId}'`)
                .limit(limit)
                .execute();

            // 转换结果格式
            return results.map((row: any) => ({
                chunk_id: row.chunk_id,
                document_id: row.document_id,
                dataset_id: row.dataset_id,
                content: row.content,
                similarity: 1 - (row._distance || 0), // LanceDB 返回距离，转换为相似度
                metadata: {
                    model: row.model,
                    created_at: row.created_at,
                },
            }));
        } catch (error: any) {
            logger.error('向量搜索失败', {
                error: error.message,
                datasetId,
                limit,
                stack: error.stack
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

        await this.ensureInitialized();

        try {
            const table = await this.db!.openTable(this.tableName);

            // 构建删除条件
            const condition = chunkIds.map(id => `chunk_id = '${id}'`).join(' OR ');
            await table.delete(condition);

            logger.info('向量删除成功', { count: chunkIds.length });
        } catch (error: any) {
            logger.error('向量删除失败', {
                error: error.message,
                count: chunkIds.length,
                stack: error.stack
            });
            throw new Error(`Failed to delete vectors: ${error.message}`);
        }
    }

    /**
     * 根据文档 ID 删除所有相关向量
     */
    async deleteByDocumentId(documentId: string): Promise<void> {
        await this.ensureInitialized();

        try {
            const table = await this.db!.openTable(this.tableName);
            await table.delete(`document_id = '${documentId}'`);

            logger.info('文档向量删除成功', { documentId });
        } catch (error: any) {
            logger.error('文档向量删除失败', {
                error: error.message,
                documentId,
                stack: error.stack
            });
            throw new Error(`Failed to delete document vectors: ${error.message}`);
        }
    }

    /**
     * 根据知识库 ID 删除所有相关向量
     */
    async deleteByDatasetId(datasetId: string): Promise<void> {
        await this.ensureInitialized();

        try {
            const table = await this.db!.openTable(this.tableName);
            await table.delete(`dataset_id = '${datasetId}'`);

            logger.info('知识库向量删除成功', { datasetId });
        } catch (error: any) {
            logger.error('知识库向量删除失败', {
                error: error.message,
                datasetId,
                stack: error.stack
            });
            throw new Error(`Failed to delete dataset vectors: ${error.message}`);
        }
    }

    /**
     * 获取统计信息
     */
    async getStats(datasetId?: string): Promise<{ total: number; byDataset?: Record<string, number> }> {
        await this.ensureInitialized();

        try {
            const table = await this.db!.openTable(this.tableName);

            if (datasetId) {
                // 获取特定知识库的统计
                const results = await table
                    .search(new Array(this.vectorDimension).fill(0)) // 使用配置的向量维度
                    .where(`dataset_id = '${datasetId}'`)
                    .limit(10000) // 设置一个较大的限制
                    .execute();

                return { total: results.length };
            } else {
                // 获取所有统计 - 使用 countRows 或查询
                const results = await table
                    .search(new Array(this.vectorDimension).fill(0))
                    .limit(10000)
                    .execute();

                // 按 dataset_id 分组统计
                const byDataset: Record<string, number> = {};
                results.forEach((row: any) => {
                    byDataset[row.dataset_id] = (byDataset[row.dataset_id] || 0) + 1;
                });

                return {
                    total: results.length,
                    byDataset,
                };
            }
        } catch (error: any) {
            logger.error('获取统计信息失败', { error: error.message });
            return { total: 0 };
        }
    }

    /**
     * 关闭连接
     */
    async close(): Promise<void> {
        if (this.db) {
            // LanceDB 的 Connection 不需要显式关闭
            this.db = null;
            this.initialized = false;
            logger.info('LanceDB 连接已关闭');
        }
    }
}

// 导出单例
export const lanceDBVectorStore = new LanceDBVectorStore();
