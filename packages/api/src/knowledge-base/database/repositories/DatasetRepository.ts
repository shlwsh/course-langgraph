/**
 * 知识库数据访问层
 * 提供知识库相关的数据库操作
 */

import { db } from '../connection.js';
import type { 
  Dataset, 
  CreateDatasetRequest, 
  UpdateDatasetRequest, 
  DatasetStatistics,
  PaginationInfo
} from '../../types/index.js';
import { AccessLevel } from '../../types/index.js';
import { logger } from '../../../config/index.js';

export class DatasetRepository {
  /**
   * 创建知识库
   */
  async create(data: CreateDatasetRequest & { ownerId: string }): Promise<Dataset> {
    const query = `
      INSERT INTO knowledge_datasets (
        name, description, owner_id, access_level, indexing_config, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    
    const values = [
      data.name,
      data.description || null,
      data.ownerId,
      data.accessLevel,
      JSON.stringify(data.indexingConfig),
      JSON.stringify(data.metadata || {})
    ];

    try {
      const result = await db.query<Dataset>(query, values);
      const dataset = this.mapRowToDataset(result.rows[0]);
      
      logger.info('知识库创建成功', { 
        datasetId: dataset.id, 
        name: dataset.name,
        ownerId: dataset.ownerId 
      });
      
      return dataset;
    } catch (error) {
      logger.error('创建知识库失败', { 
        name: data.name, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 根据ID获取知识库
   */
  async findById(id: string): Promise<Dataset | null> {
    const query = `
      SELECT * FROM knowledge_datasets 
      WHERE id = $1
    `;

    try {
      const result = await db.query<any>(query, [id]);
      return result.rows.length > 0 ? this.mapRowToDataset(result.rows[0]) : null;
    } catch (error) {
      logger.error('查询知识库失败', { id, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  /**
   * 获取用户可访问的知识库列表
   */
  async findByUserId(
    userId: string, 
    options: {
      page?: number;
      limit?: number;
      search?: string;
      accessLevel?: AccessLevel;
    } = {}
  ): Promise<{ datasets: Dataset[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 20, search, accessLevel } = options;
    const offset = (page - 1) * limit;

    let whereConditions = ['(owner_id = $1 OR access_level IN (\'team\', \'public\'))'];
    let queryParams: any[] = [userId];
    let paramIndex = 2;

    // 添加搜索条件
    if (search) {
      whereConditions.push(`(name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`);
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    // 添加访问级别过滤
    if (accessLevel) {
      whereConditions.push(`access_level = $${paramIndex}`);
      queryParams.push(accessLevel);
      paramIndex++;
    }

    const whereClause = whereConditions.join(' AND ');

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM knowledge_datasets 
      WHERE ${whereClause}
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM knowledge_datasets 
      WHERE ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    try {
      const [countResult, dataResult] = await Promise.all([
        db.query<{ total: string }>(countQuery, queryParams),
        db.query<any>(dataQuery, [...queryParams, limit, offset])
      ]);

      const total = parseInt(countResult.rows[0].total);
      const datasets = dataResult.rows.map(row => this.mapRowToDataset(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { datasets, pagination };
    } catch (error) {
      logger.error('查询知识库列表失败', { 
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
  async update(id: string, data: UpdateDatasetRequest): Promise<Dataset | null> {
    const updateFields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (data.name !== undefined) {
      updateFields.push(`name = $${paramIndex}`);
      values.push(data.name);
      paramIndex++;
    }

    if (data.description !== undefined) {
      updateFields.push(`description = $${paramIndex}`);
      values.push(data.description);
      paramIndex++;
    }

    if (data.accessLevel !== undefined) {
      updateFields.push(`access_level = $${paramIndex}`);
      values.push(data.accessLevel);
      paramIndex++;
    }

    if (data.indexingConfig !== undefined) {
      updateFields.push(`indexing_config = $${paramIndex}`);
      values.push(JSON.stringify(data.indexingConfig));
      paramIndex++;
    }

    if (data.metadata !== undefined) {
      updateFields.push(`metadata = $${paramIndex}`);
      values.push(JSON.stringify(data.metadata));
      paramIndex++;
    }

    if (updateFields.length === 0) {
      return await this.findById(id);
    }

    updateFields.push(`updated_at = NOW()`);
    values.push(id);

    const query = `
      UPDATE knowledge_datasets 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    try {
      const result = await db.query<any>(query, values);
      if (result.rows.length === 0) {
        return null;
      }

      const dataset = this.mapRowToDataset(result.rows[0]);
      logger.info('知识库更新成功', { datasetId: id });
      return dataset;
    } catch (error) {
      logger.error('更新知识库失败', { 
        id, 
        data, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除知识库
   */
  async delete(id: string): Promise<boolean> {
    const query = `
      DELETE FROM knowledge_datasets 
      WHERE id = $1
    `;

    try {
      const result = await db.query(query, [id]);
      const deleted = (result.rowCount ?? 0) > 0;
      
      if (deleted) {
        logger.info('知识库删除成功', { datasetId: id });
      } else {
        logger.warn('知识库不存在', { datasetId: id });
      }
      
      return deleted;
    } catch (error) {
      logger.error('删除知识库失败', { 
        id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 检查用户对知识库的访问权限
   */
  async checkAccess(datasetId: string, userId: string): Promise<'owner' | 'read' | 'none'> {
    const query = `
      SELECT owner_id, access_level 
      FROM knowledge_datasets 
      WHERE id = $1
    `;

    try {
      const result = await db.query<{ owner_id: string; access_level: AccessLevel }>(query, [datasetId]);
      
      if (result.rows.length === 0) {
        return 'none';
      }

      const { owner_id, access_level } = result.rows[0];

      // 所有者拥有完全权限
      if (owner_id === userId) {
        return 'owner';
      }

      // 根据访问级别判断权限
      switch (access_level) {
        case AccessLevel.PUBLIC:
        case AccessLevel.TEAM:
          return 'read';
        case AccessLevel.PRIVATE:
        default:
          return 'none';
      }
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
   * 获取知识库统计信息
   */
  async getStatistics(datasetId: string): Promise<DatasetStatistics | null> {
    const query = `
      SELECT 
        d.id,
        d.name,
        d.document_count,
        d.total_size,
        COALESCE(chunk_stats.total_chunks, 0) as total_chunks,
        COALESCE(chunk_stats.total_words, 0) as total_words,
        COALESCE(embedding_stats.embedding_count, 0) as embedding_count,
        COALESCE(pageindex_stats.pageindex_count, 0) as pageindex_count,
        latest_doc.processed_at as last_processed_at
      FROM knowledge_datasets d
      LEFT JOIN (
        SELECT 
          dataset_id,
          COUNT(*) as total_chunks,
          SUM(word_count) as total_words
        FROM document_chunks 
        WHERE enabled = true AND dataset_id = $1
        GROUP BY dataset_id
      ) chunk_stats ON d.id = chunk_stats.dataset_id
      LEFT JOIN (
        SELECT 
          dataset_id,
          COUNT(*) as embedding_count
        FROM document_embeddings
        WHERE dataset_id = $1
        GROUP BY dataset_id
      ) embedding_stats ON d.id = embedding_stats.dataset_id
      LEFT JOIN (
        SELECT 
          dataset_id,
          COUNT(*) as pageindex_count
        FROM page_index_entries
        WHERE dataset_id = $1
        GROUP BY dataset_id
      ) pageindex_stats ON d.id = pageindex_stats.dataset_id
      LEFT JOIN (
        SELECT 
          dataset_id,
          MAX(processed_at) as processed_at
        FROM knowledge_documents
        WHERE dataset_id = $1 AND processed_at IS NOT NULL
        GROUP BY dataset_id
      ) latest_doc ON d.id = latest_doc.dataset_id
      WHERE d.id = $1
    `;

    try {
      const result = await db.query<any>(query, [datasetId]);
      
      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        totalChunks: parseInt(row.total_chunks) || 0,
        totalWords: parseInt(row.total_words) || 0,
        embeddingCount: parseInt(row.embedding_count) || 0,
        pageindexCount: parseInt(row.pageindex_count) || 0,
        lastProcessedAt: row.last_processed_at ? new Date(row.last_processed_at) : undefined
      };
    } catch (error) {
      logger.error('获取知识库统计信息失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 将数据库行映射为 Dataset 对象
   */
  private mapRowToDataset(row: any): Dataset {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      ownerId: row.owner_id,
      accessLevel: row.access_level as AccessLevel,
      indexingConfig: typeof row.indexing_config === 'string' 
        ? JSON.parse(row.indexing_config) 
        : row.indexing_config,
      metadata: typeof row.metadata === 'string' 
        ? JSON.parse(row.metadata) 
        : row.metadata || {},
      documentCount: row.document_count || 0,
      totalSize: parseInt(row.total_size) || 0,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }
}