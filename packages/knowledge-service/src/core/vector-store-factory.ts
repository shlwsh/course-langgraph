/**
 * 向量存储工厂
 * 根据配置自动选择本地或远程向量存储
 */

import { LanceDBVectorStore } from './lancedb-vector-store';
import { RemoteVectorStore } from './remote-vector-store';
import { logger } from '../config/index';

export type VectorStoreMode = 'local' | 'remote';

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
    private static mode: VectorStoreMode | null = null;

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
     * 获取当前模式
     */
    static getMode(): VectorStoreMode {
        if (!this.mode) {
            this.mode = this.detectMode();
        }
        return this.mode;
    }

    /**
     * 创建向量存储实例
     */
    private static createVectorStore(): IVectorStore {
        const mode = this.getMode();
        
        logger.info('创建向量存储实例', { mode });

        if (mode === 'remote') {
            const baseUrl = process.env.VECTOR_STORE_SERVICE_URL;
            logger.info('使用远程向量存储服务', { baseUrl });
            return new RemoteVectorStore(baseUrl);
        } else {
            const vectorDimension = process.env.VECTOR_DIMENSION 
                ? parseInt(process.env.VECTOR_DIMENSION, 10) 
                : 1024;
            logger.info('使用本地 LanceDB 向量存储', { vectorDimension });
            return new LanceDBVectorStore(vectorDimension);
        }
    }

    /**
     * 检测向量存储模式
     */
    private static detectMode(): VectorStoreMode {
        // 如果配置了远程服务 URL，使用远程模式
        if (process.env.VECTOR_STORE_SERVICE_URL) {
            return 'remote';
        }
        
        // 如果明确配置了模式
        const configMode = process.env.VECTOR_STORE_MODE?.toLowerCase();
        if (configMode === 'remote' || configMode === 'local') {
            return configMode as VectorStoreMode;
        }

        // 默认使用本地模式
        return 'local';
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
        this.mode = null;
    }
}

/**
 * 获取向量存储实例的便捷函数
 */
export function getVectorStore(): IVectorStore {
    return VectorStoreFactory.getInstance();
}

/**
 * 获取向量存储模式的便捷函数
 */
export function getVectorStoreMode(): VectorStoreMode {
    return VectorStoreFactory.getMode();
}
