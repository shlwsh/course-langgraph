/**
 * 知识库服务
 * 实现知识库 CRUD 操作和权限管理
 */

import { DatasetRepository } from '../database/repositories/index.js';
import type { 
  Dataset, 
  CreateDatasetRequest, 
  UpdateDatasetRequest,
  DatasetStatistics,
  PaginationInfo,
  AccessLevel
} from '../types/index.js';
import { logger } from '../../config/index.js';

export class DatasetService {
  private datasetRepo: DatasetRepository;

  constructor() {
    this.datasetRepo = new DatasetRepository();
  }

  /**
   * 创建知识库
   */
  async createDataset(
    data: CreateDatasetRequest, 
    ownerId: string
  ): Promise<Dataset> {
    try {
      // 验证数据
      this.validateDatasetData(data);

      const dataset = await this.datasetRepo.create({
        ...data,
        ownerId
      });

      logger.info('知识库创建成功', { 
        datasetId: dataset.id, 
        name: dataset.name,
        ownerId 
      });

      return dataset;
    } catch (error) {
      logger.error('创建知识库失败', { 
        name: data.name, 
        ownerId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取知识库详情
   */
  async getDataset(datasetId: string, userId: string): Promise<Dataset | null> {
    try {
      const dataset = await this.datasetRepo.findById(datasetId);
      
      if (!dataset) {
        return null;
      }

      // 检查访问权限
      const hasAccess = await this.checkAccess(datasetId, userId);
      if (hasAccess === 'none') {
        throw new Error('无权访问此知识库');
      }

      return dataset;
    } catch (error) {
      logger.error('获取知识库失败', { 
        datasetId, 
        userId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取用户的知识库列表
   */
  async listDatasets(
    userId: string,
    options: {
      page?: number;
      limit?: number;
      search?: string;
      accessLevel?: AccessLevel;
    } = {}
  ): Promise<{ datasets: Dataset[]; pagination: PaginationInfo }> {
    try {
      return await this.datasetRepo.findByUserId(userId, options);
    } catch (error) {
      logger.error('获取知识库列表失败', { 
        userId,
        options,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 更新知识库
   */
  async updateDataset(
    datasetId: string, 
    userId: string, 
    data: UpdateDatasetRequest
  ): Promise<Dataset> {
    try {
      // 检查权限
      const access = await this.checkAccess(datasetId, userId);
      if (access !== 'owner') {
        throw new Error('只有所有者可以修改知识库');
      }

      const dataset = await this.datasetRepo.update(datasetId, data);
      
      if (!dataset) {
        throw new Error('知识库不存在');
      }

      logger.info('知识库更新成功', { datasetId, userId });
      return dataset;
    } catch (error) {
      logger.error('更新知识库失败', { 
        datasetId, 
        userId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除知识库
   */
  async deleteDataset(datasetId: string, userId: string): Promise<boolean> {
    try {
      // 检查权限
      const access = await this.checkAccess(datasetId, userId);
      if (access !== 'owner') {
        throw new Error('只有所有者可以删除知识库');
      }

      const deleted = await this.datasetRepo.delete(datasetId);
      
      if (deleted) {
        logger.info('知识库删除成功', { datasetId, userId });
      }

      return deleted;
    } catch (error) {
      logger.error('删除知识库失败', { 
        datasetId, 
        userId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取知识库统计信息
   */
  async getStatistics(datasetId: string, userId: string): Promise<DatasetStatistics | null> {
    try {
      // 检查访问权限
      const hasAccess = await this.checkAccess(datasetId, userId);
      if (hasAccess === 'none') {
        throw new Error('无权访问此知识库');
      }

      return await this.datasetRepo.getStatistics(datasetId);
    } catch (error) {
      logger.error('获取知识库统计信息失败', { 
        datasetId, 
        userId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 检查用户对知识库的访问权限
   */
  async checkAccess(datasetId: string, userId: string): Promise<'owner' | 'read' | 'none'> {
    try {
      return await this.datasetRepo.checkAccess(datasetId, userId);
    } catch (error) {
      logger.error('检查访问权限失败', { 
        datasetId, 
        userId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 验证知识库数据
   */
  private validateDatasetData(data: CreateDatasetRequest | UpdateDatasetRequest): void {
    if ('name' in data && data.name !== undefined) {
      if (data.name.length < 1 || data.name.length > 255) {
        throw new Error('知识库名称长度必须在 1-255 个字符之间');
      }
    }

    if ('description' in data && data.description) {
      if (data.description.length > 1000) {
        throw new Error('知识库描述长度不能超过 1000 个字符');
      }
    }

    if ('indexingConfig' in data && data.indexingConfig) {
      const config = data.indexingConfig;
      
      if ('chunkSize' in config && config.chunkSize) {
        if (config.chunkSize < 100 || config.chunkSize > 5000) {
          throw new Error('分块大小必须在 100-5000 之间');
        }
      }

      if ('chunkOverlap' in config && config.chunkOverlap) {
        if (config.chunkOverlap < 0 || config.chunkOverlap > 1000) {
          throw new Error('分块重叠必须在 0-1000 之间');
        }
      }

      if ('searchWeights' in config && config.searchWeights) {
        const weights = config.searchWeights;
        const total = (weights.vectorWeight || 0) + 
                     (weights.keywordWeight || 0) + 
                     (weights.pageIndexWeight || 0);
        
        if (Math.abs(total - 1.0) > 0.01) {
          throw new Error('搜索权重总和必须等于 1.0');
        }
      }
    }
  }
}
