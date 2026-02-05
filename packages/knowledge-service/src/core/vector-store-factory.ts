/**
 * 向量存储工厂
 * 强制使用统一的远程向量存储服务
 */

import { logger } from '../config/index';
import { RemoteVectorStore } from './remote-vector-store';

/**
 * 向量存储接口（统一本地和远程）
 */
export interface IVectorStore {
    initialize(): Promise<void>;
    addVectors(vectors: any[]): Promise<void>;
    search(queryVector: number[], datasetId: string, limit?: number): Promise<any[]>;
    deleteByChunkIds?(chunkIds: string[]): Promise<void>;
    deleteByDocumentId(documentId: string): Promise<void>;
    deleteByDatasetId(datasetId: string): Promise<void>;
    getStats(datasetId?: string): Promise<{ total: number; byDataset?: Record<string, number> }>;
    close(): Promise<void>;
}

/**
 * 向量存储工厂类
 */
export class VectorStoreFactory {
    private static instance: IVectorStore | null = null;

    /**
     * 获取向量存储实例
     */
    static getInstance(): IVectorStore {
        if (!this.instance) {
            this.instance = this.createVectorStore();
        }
        return this.instance;
    }

    /**
     * 创建向量存储实例（强制使用远程模式）
     */
    private static createVectorStore(): IVectorStore {
        const baseUrl = process.env.VECTOR_STORE_SERVICE_URL;

        if (!baseUrl) {
            throw new Error(
                '未配置向量存储服务地址。请在 .env 文件中设置 VECTOR_STORE_SERVICE_URL'
            );
        }

        logger.info('使用统一向量存储服务', { baseUrl });
        return new RemoteVectorStore(baseUrl);
    }

    /**
     * 重置实例（用于测试或重新配置）
     */
    static reset(): void {
        if (this.instance) {
            this.instance.close().catch(err => {
                logger.error('关闭向量存储失败', { error: err.message });
            });
        }
        this.instance = null;
    }
}

/**
 * 获取向量存储实例的便捷函数
 */
export function getVectorStore(): IVectorStore {
    return VectorStoreFactory.getInstance();
}
