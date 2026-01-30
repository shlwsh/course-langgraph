/**
 * 向量嵌入数据访问层
 * 提供向量嵌入相关的数据库操作
 */

import { db } from '../connection.js';
import type { 
  DocumentEmbedding,
  PaginationInfo
} from '../../types/index.js';
import { logger } from '../../../config/index.js';

export interface CreateEmbeddingRequest {
  chunkId: string;
  documentId: string;
  datasetId: string;
  embeddingModel: string;
  embedding: number[];
}

export class EmbeddingRepository {
  /**
   * 创建向量嵌入
   */
  async create(data: CreateEmbeddingRequest): Promise<DocumentEmbedding> {
    // 注意：由于 pgvector 扩展未安装，我们暂时将向量存储为 TEXT
    const embeddingText = JSON.stringify(data.embedding);
    
    const query = `
      INSERT INTO document_embeddings (
        chunk_id, document_id, dataset_id, embedding_model, embedding
      ) VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    
    const values = [
      data.chunkId,
      data.documentId,
      data.datasetId,
      data.embeddingModel,
      embeddingText
    ];

    try {
      const result = await db.query<any>(query, values);
      const embedding = this.mapRowToEmbedding(result.rows[0]);
      
      logger.debug('向量嵌入创建成功', { 
        embeddingId: embedding.id, 
        chunkId: embedding.chunkId
      });
      
      return embedding;
    } catch (error) {
      logger.error('创建向量嵌入失败', { 
        chunkId: data.chunkId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 批量创建向量嵌入
   */
  async createBatch(embeddings: CreateEmbeddingRequest[]): Promise<DocumentEmbedding[]> {
    if (embeddings.length === 0) {
      return [];
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const createdEmbeddings: DocumentEmbedding[] = [];
      
      for (const embData of embeddings) {
        const embeddingText = JSON.stringify(embData.embedding);
        
        const query = `
          INSERT INTO document_embeddings (
            chunk_id, document_id, dataset_id, embedding_model, embedding
          ) VALUES ($1, $2, $3, $4, $5)
          RETURNING *
        `;
        
        const values = [
          embData.chunkId,
          embData.documentId,
          embData.datasetId,
          embData.embeddingModel,
          embeddingText
        ];

        const result = await client.query<any>(query, values);
        createdEmbeddings.push(this.mapRowToEmbedding(result.rows[0]));
      }

      await client.query('COMMIT');
      
      logger.info('批量创建向量嵌入成功', { 
        datasetId: embeddings[0].datasetId,
        embeddingCount: embeddings.length
      });
      
      return createdEmbeddings;
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('批量创建向量嵌入失败', { 
        embeddingCount: embeddings.length,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * 根据ID获取向量嵌入
   */
  async findById(id: string): Promise<DocumentEmbedding | null> {
    const query = `
      SELECT * FROM document_embeddings 
      WHERE id = $1
    `;

    try {
      const result = await db.query<any>(query, [id]);
      return result.rows.length > 0 ? this.mapRowToEmbedding(result.rows[0]) : null;
    } catch (error) {
      logger.error('查询向量嵌入失败', { id, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  /**
   * 根据块ID获取向量嵌入
   */
  async findByChunkId(chunkId: string): Promise<DocumentEmbedding | null> {
    const query = `
      SELECT * FROM document_embeddings 
      WHERE chunk_id = $1
    `;

    try {
      const result = await db.query<any>(query, [chunkId]);
      return result.rows.length > 0 ? this.mapRowToEmbedding(result.rows[0]) : null;
    } catch (error) {
      logger.error('根据块ID查询向量嵌入失败', { 
        chunkId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取文档的所有向量嵌入
   */
  async findByDocumentId(
    documentId: string,
    options: {
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ embeddings: DocumentEmbedding[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 50 } = options;
    const offset = (page - 1) * limit;

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM document_embeddings 
      WHERE document_id = $1
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM document_embeddings 
      WHERE document_id = $1
      ORDER BY created_at ASC
      LIMIT $2 OFFSET $3
    `;

    try {
      const [countResult, dataResult] = await Promise.all([
        db.query<{ total: string }>(countQuery, [documentId]),
        db.query<any>(dataQuery, [documentId, limit, offset])
      ]);

      const total = parseInt(countResult.rows[0].total);
      const embeddings = dataResult.rows.map(row => this.mapRowToEmbedding(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { embeddings, pagination };
    } catch (error) {
      logger.error('查询文档向量嵌入列表失败', { 
        documentId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取知识库的所有向量嵌入
   */
  async findByDatasetId(
    datasetId: string,
    options: {
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ embeddings: DocumentEmbedding[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 50 } = options;
    const offset = (page - 1) * limit;

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM document_embeddings 
      WHERE dataset_id = $1
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM document_embeddings 
      WHERE dataset_id = $1
      ORDER BY created_at ASC
      LIMIT $2 OFFSET $3
    `;

    try {
      const [countResult, dataResult] = await Promise.all([
        db.query<{ total: string }>(countQuery, [datasetId]),
        db.query<any>(dataQuery, [datasetId, limit, offset])
      ]);

      const total = parseInt(countResult.rows[0].total);
      const embeddings = dataResult.rows.map(row => this.mapRowToEmbedding(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { embeddings, pagination };
    } catch (error) {
      logger.error('查询知识库向量嵌入列表失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 向量相似度搜索
   * 注意：由于 pgvector 扩展未安装，这是一个简化版本
   * 实际使用时需要安装 pgvector 并使用 <-> 操作符
   */
  async searchSimilar(
    datasetId: string,
    queryEmbedding: number[],
    options: {
      limit?: number;
      scoreThreshold?: number;
      chunkIds?: string[];
    } = {}
  ): Promise<Array<{ embedding: DocumentEmbedding; score: number }>> {
    const { limit = 10, scoreThreshold = 0.0, chunkIds } = options;

    // TODO: 当 pgvector 可用时，使用以下查询：
    // SELECT *, (embedding <-> $1::vector) as distance
    // FROM document_embeddings
    // WHERE dataset_id = $2
    // ORDER BY distance ASC
    // LIMIT $3

    // 临时实现：返回最近创建的嵌入
    let query = `
      SELECT * FROM document_embeddings 
      WHERE dataset_id = $1
    `;
    
    const queryParams: any[] = [datasetId];
    let paramIndex = 2;

    if (chunkIds && chunkIds.length > 0) {
      query += ` AND chunk_id = ANY($${paramIndex})`;
      queryParams.push(chunkIds);
      paramIndex++;
    }

    query += ` ORDER BY created_at DESC LIMIT $${paramIndex}`;
    queryParams.push(limit);

    try {
      const result = await db.query<any>(query, queryParams);
      
      // 临时实现：返回固定分数
      const results = result.rows.map(row => ({
        embedding: this.mapRowToEmbedding(row),
        score: 0.8 // 临时固定分数
      }));

      logger.debug('向量相似度搜索完成（临时实现）', { 
        datasetId, 
        resultCount: results.length 
      });

      return results;
    } catch (error) {
      logger.error('向量相似度搜索失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除向量嵌入
   */
  async delete(id: string): Promise<boolean> {
    const query = `
      DELETE FROM document_embeddings 
      WHERE id = $1
    `;

    try {
      const result = await db.query(query, [id]);
      const deleted = (result.rowCount ?? 0) > 0;
      
      if (deleted) {
        logger.debug('向量嵌入删除成功', { embeddingId: id });
      }
      
      return deleted;
    } catch (error) {
      logger.error('删除向量嵌入失败', { 
        id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除块的向量嵌入
   */
  async deleteByChunkId(chunkId: string): Promise<boolean> {
    const query = `
      DELETE FROM document_embeddings 
      WHERE chunk_id = $1
    `;

    try {
      const result = await db.query(query, [chunkId]);
      const deleted = (result.rowCount ?? 0) > 0;
      
      if (deleted) {
        logger.debug('删除块的向量嵌入成功', { chunkId });
      }
      
      return deleted;
    } catch (error) {
      logger.error('删除块的向量嵌入失败', { 
        chunkId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除文档的所有向量嵌入
   */
  async deleteByDocumentId(documentId: string): Promise<number> {
    const query = `
      DELETE FROM document_embeddings 
      WHERE document_id = $1
    `;

    try {
      const result = await db.query(query, [documentId]);
      const deletedCount = result.rowCount ?? 0;
      
      logger.info('删除文档所有向量嵌入成功', { documentId, deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('删除文档所有向量嵌入失败', { 
        documentId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除知识库的所有向量嵌入
   */
  async deleteByDatasetId(datasetId: string): Promise<number> {
    const query = `
      DELETE FROM document_embeddings 
      WHERE dataset_id = $1
    `;

    try {
      const result = await db.query(query, [datasetId]);
      const deletedCount = result.rowCount ?? 0;
      
      logger.info('删除知识库所有向量嵌入成功', { datasetId, deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('删除知识库所有向量嵌入失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 将数据库行映射为 DocumentEmbedding 对象
   */
  private mapRowToEmbedding(row: any): DocumentEmbedding {
    // 从 TEXT 字段解析向量数据
    let embedding: number[] = [];
    if (row.embedding) {
      try {
        embedding = typeof row.embedding === 'string' 
          ? JSON.parse(row.embedding) 
          : row.embedding;
      } catch (error) {
        logger.warn('解析向量数据失败', { embeddingId: row.id });
        embedding = [];
      }
    }

    return {
      id: row.id,
      chunkId: row.chunk_id,
      documentId: row.document_id,
      datasetId: row.dataset_id,
      embeddingModel: row.embedding_model,
      embedding,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }
}
