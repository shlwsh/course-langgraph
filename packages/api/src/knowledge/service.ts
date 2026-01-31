import { logger } from '../config/index';
import { KnowledgeRepository } from './repository';
import pool from '../config/database';
import type { Dataset, CreateDatasetInput, UpdateDatasetInput } from './types';

/**
 * 知识库服务 - 使用数据库存储
 */
class KnowledgeService {
    private repository: KnowledgeRepository;
    // 默认 owner_id，实际应该从认证系统获取
    private defaultOwnerId: string = '00000000-0000-0000-0000-000000000000';

    constructor() {
        this.repository = new KnowledgeRepository(pool);
        logger.info('知识库服务已初始化（数据库模式）');
    }

    /**
     * 获取所有知识库
     */
    getAllDatasets(): Dataset[] {
        try {
            // 使用同步方式获取，这里需要改为异步
            // 临时解决方案：返回空数组，实际应该重构为异步
            logger.warn('getAllDatasets 需要异步调用，当前返回空数组');
            return [];
        } catch (error: any) {
            logger.error('获取知识库列表失败', { error: error.message });
            return [];
        }
    }

    /**
     * 异步获取所有知识库
     */
    async getAllDatasetsAsync(): Promise<Dataset[]> {
        try {
            return await this.repository.listDatasets(this.defaultOwnerId);
        } catch (error: any) {
            logger.error('获取知识库列表失败', { error: error.message });
            throw error;
        }
    }

    /**
     * 根据 ID 获取知识库
     */
    getDatasetById(id: string): Dataset | null {
        // 临时同步实现，实际应该异步
        logger.warn('getDatasetById 需要异步调用');
        return null;
    }

    /**
     * 异步根据 ID 获取知识库
     */
    async getDatasetByIdAsync(id: string): Promise<Dataset | null> {
        try {
            return await this.repository.getDataset(id);
        } catch (error: any) {
            logger.error('获取知识库失败', { id, error: error.message });
            return null;
        }
    }

    /**
     * 检查名称是否已存在
     */
    isNameExists(name: string, excludeId?: string): boolean {
        // 临时实现，实际应该查询数据库
        return false;
    }

    /**
     * 异步检查名称是否已存在
     */
    async isNameExistsAsync(name: string, excludeId?: string): Promise<boolean> {
        try {
            return await this.repository.isNameExists(name, this.defaultOwnerId, excludeId);
        } catch (error: any) {
            logger.error('检查知识库名称是否存在失败', { name, error: error.message });
            return false;
        }
    }

    /**
     * 创建知识库
     */
    createDataset(input: CreateDatasetInput): Dataset {
        // 临时同步实现
        logger.warn('createDataset 需要异步调用');
        throw new Error('请使用 createDatasetAsync');
    }

    /**
     * 异步创建知识库
     */
    async createDatasetAsync(input: CreateDatasetInput): Promise<Dataset> {
        try {
            const dataset = await this.repository.createDataset(input, this.defaultOwnerId);
            logger.info('知识库创建成功', { id: dataset.id, name: dataset.name });
            return dataset;
        } catch (error: any) {
            logger.error('创建知识库失败', { error: error.message });
            throw error;
        }
    }

    /**
     * 更新知识库
     */
    updateDataset(id: string, input: UpdateDatasetInput): Dataset {
        logger.warn('updateDataset 需要异步调用');
        throw new Error('请使用 updateDatasetAsync');
    }

    /**
     * 异步更新知识库
     */
    async updateDatasetAsync(id: string, input: UpdateDatasetInput): Promise<Dataset> {
        try {
            const updated = await this.repository.updateDataset(id, input);
            if (!updated) {
                throw new Error('知识库不存在');
            }
            logger.info('知识库更新成功', { id });
            return updated;
        } catch (error: any) {
            logger.error('更新知识库失败', { id, error: error.message });
            throw error;
        }
    }

    /**
     * 删除知识库
     */
    deleteDataset(id: string): boolean {
        logger.warn('deleteDataset 需要异步调用');
        return false;
    }

    /**
     * 异步删除知识库
     */
    async deleteDatasetAsync(id: string): Promise<boolean> {
        try {
            const success = await this.repository.deleteDataset(id);
            if (success) {
                logger.info('知识库删除成功', { id });
            }
            return success;
        } catch (error: any) {
            logger.error('删除知识库失败', { id, error: error.message });
            throw error;
        }
    }

    /**
     * 获取知识库统计信息
     */
    getStats() {
        return {
            total: 0,
            byAccessLevel: { private: 0, team: 0, public: 0 }
        };
    }
}

// 导出单例
export const knowledgeService = new KnowledgeService();
