/**
 * 文档块数据访问层
 * 提供文档块相关的数据库操作
 */

import { db } from '../connection.js';
import type { 
  DocumentChunk, 
  ChunkType,
  PaginationInfo
} from '../../types/index.js';
import { logger } from '../../../config/index.js';

export interface CreateChunkRequest {
  documentId: string;
  datasetId: string;
  chunkIndex: number;
  content: string;
  contentHash: string;
  startOffset: number;
  endOffset: number;
  chunkType: ChunkType;
  metadata?: Record<string, any>;
  tokenCount?: number;
  wordCount: number;
  pageindexNodeId?: string;
}

export interface UpdateChunkRequest {
  content?: string;
  contentHash?: string;
  metadata?: Record<string, any>;
  tokenCount?: number;
  wordCount?: number;
  pageindexNodeId?: string;
  hitCount?: number;
  enabled?: boolean;
}

export interface ChunkSearchOptions {
  page?: number;
  limit?: number;
  chunkType?: ChunkType;
  enabled?: boolean;
  search?: string;
}

export class ChunkRepository {
  /**
   * 创建文档块
   */
  async create(data: CreateChunkRequest): Promise<DocumentChunk> {
    const query = `
      INSERT INTO document_chunks (
        document_id, dataset_id, chunk_index, content, content_hash,
        start_offset, end_offset, chunk_type, metadata, token_count,
        word_count, pageindex_node_id, hit_count, enabled
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `;
    
    const values = [
      data.documentId,
      data.datasetId,
      data.chunkIndex,
      data.content,
      data.contentHash,
      data.startOffset,
      data.endOffset,
      data.chunkType,
      JSON.stringify(data.metadata || {}),
      data.tokenCount,
      data.wordCount,
      data.pageindexNodeId,
      0, // hit_count 初始为 0
      true // enabled 初始为 true
    ];

    try {
      const result = await db.query<any>(query, values);
      const chunk = this.mapRowToChunk(result.rows[0]);
      
      logger.debug('文档块创建成功', { 
        chunkId: chunk.id, 
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex
      });
      
      return chunk;
    } catch (error) {
      logger.error('创建文档块失败', { 
        documentId: data.documentId,
        chunkIndex: data.chunkIndex,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 批量创建文档块
   */
  async createBatch(chunks: CreateChunkRequest[]): Promise<DocumentChunk[]> {
    if (chunks.length === 0) {
      return [];
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const createdChunks: DocumentChunk[] = [];
      
      for (const chunkData of chunks) {
        const query = `
          INSERT INTO document_chunks (
            document_id, dataset_id, chunk_index, content, content_hash,
            start_offset, end_offset, chunk_type, metadata, token_count,
            word_count, pageindex_node_id, hit_count, enabled
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          RETURNING *
        `;
        
        const values = [
          chunkData.documentId,
          chunkData.datasetId,
          chunkData.chunkIndex,
          chunkData.content,
          chunkData.contentHash,
          chunkData.startOffset,
          chunkData.endOffset,
          chunkData.chunkType,
          JSON.stringify(chunkData.metadata || {}),
          chunkData.tokenCount,
          chunkData.wordCount,
          chunkData.pageindexNodeId,
          0,
          true
        ];

        const result = await client.query<any>(query, values);
        createdChunks.push(this.mapRowToChunk(result.rows[0]));
      }

      await client.query('COMMIT');
      
      logger.info('批量创建文档块成功', { 
        documentId: chunks[0].documentId,
        chunkCount: chunks.length
      });
      
      return createdChunks;
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('批量创建文档块失败', { 
        chunkCount: chunks.length,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * 根据ID获取文档块
   */
  async findById(id: string): Promise<DocumentChunk | null> {
    const query = `
      SELECT * FROM document_chunks 
      WHERE id = $1
    `;

    try {
      const result = await db.query<any>(query, [id]);
      return result.rows.length > 0 ? this.mapRowToChunk(result.rows[0]) : null;
    } catch (error) {
      logger.error('查询文档块失败', { id, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  /**
   * 获取文档的所有块
   */
  async findByDocumentId(
    documentId: string, 
    options: ChunkSearchOptions = {}
  ): Promise<{ chunks: DocumentChunk[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 50, chunkType, enabled, search } = options;
    const offset = (page - 1) * limit;

    let whereConditions = ['document_id = $1'];
    let queryParams: any[] = [documentId];
    let paramIndex = 2;

    if (chunkType !== undefined) {
      whereConditions.push(`chunk_type = $${paramIndex}`);
      queryParams.push(chunkType);
      paramIndex++;
    }

    if (enabled !== undefined) {
      whereConditions.push(`enabled = $${paramIndex}`);
      queryParams.push(enabled);
      paramIndex++;
    }

    if (search) {
      whereConditions.push(`content ILIKE $${paramIndex}`);
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = whereConditions.join(' AND ');

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM document_chunks 
      WHERE ${whereClause}
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM document_chunks 
      WHERE ${whereClause}
      ORDER BY chunk_index ASC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    try {
      const [countResult, dataResult] = await Promise.all([
        db.query<{ total: string }>(countQuery, queryParams),
        db.query<any>(dataQuery, [...queryParams, limit, offset])
      ]);

      const total = parseInt(countResult.rows[0].total);
      const chunks = dataResult.rows.map(row => this.mapRowToChunk(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { chunks, pagination };
    } catch (error) {
      logger.error('查询文档块列表失败', { 
        documentId, 
        options, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取知识库的所有块
   */
  async findByDatasetId(
    datasetId: string, 
    options: ChunkSearchOptions = {}
  ): Promise<{ chunks: DocumentChunk[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 50, chunkType, enabled, search } = options;
    const offset = (page - 1) * limit;

    let whereConditions = ['dataset_id = $1'];
    let queryParams: any[] = [datasetId];
    let paramIndex = 2;

    if (chunkType !== undefined) {
      whereConditions.push(`chunk_type = $${paramIndex}`);
      queryParams.push(chunkType);
      paramIndex++;
    }

    if (enabled !== undefined) {
      whereConditions.push(`enabled = $${paramIndex}`);
      queryParams.push(enabled);
      paramIndex++;
    }

    if (search) {
      whereConditions.push(`content ILIKE $${paramIndex}`);
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = whereConditions.join(' AND ');

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM document_chunks 
      WHERE ${whereClause}
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM document_chunks 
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
      const chunks = dataResult.rows.map(row => this.mapRowToChunk(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { chunks, pagination };
    } catch (error) {
      logger.error('查询知识库块列表失败', { 
        datasetId, 
        options, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 更新文档块
   */
  async update(id: string, data: UpdateChunkRequest): Promise<DocumentChunk | null> {
    const updateFields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (data.content !== undefined) {
      updateFields.push(`content = $${paramIndex}`);
      values.push(data.content);
      paramIndex++;
    }

    if (data.contentHash !== undefined) {
      updateFields.push(`content_hash = $${paramIndex}`);
      values.push(data.contentHash);
      paramIndex++;
    }

    if (data.metadata !== undefined) {
      updateFields.push(`metadata = $${paramIndex}`);
      values.push(JSON.stringify(data.metadata));
      paramIndex++;
    }

    if (data.tokenCount !== undefined) {
      updateFields.push(`token_count = $${paramIndex}`);
      values.push(data.tokenCount);
      paramIndex++;
    }

    if (data.wordCount !== undefined) {
      updateFields.push(`word_count = $${paramIndex}`);
      values.push(data.wordCount);
      paramIndex++;
    }

    if (data.pageindexNodeId !== undefined) {
      updateFields.push(`pageindex_node_id = $${paramIndex}`);
      values.push(data.pageindexNodeId);
      paramIndex++;
    }

    if (data.hitCount !== undefined) {
      updateFields.push(`hit_count = $${paramIndex}`);
      values.push(data.hitCount);
      paramIndex++;
    }

    if (data.enabled !== undefined) {
      updateFields.push(`enabled = $${paramIndex}`);
      values.push(data.enabled);
      paramIndex++;
    }

    if (updateFields.length === 0) {
      return await this.findById(id);
    }

    updateFields.push(`updated_at = NOW()`);
    values.push(id);

    const query = `
      UPDATE document_chunks 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    try {
      const result = await db.query<any>(query, values);
      if (result.rows.length === 0) {
        return null;
      }

      const chunk = this.mapRowToChunk(result.rows[0]);
      logger.debug('文档块更新成功', { chunkId: id });
      return chunk;
    } catch (error) {
      logger.error('更新文档块失败', { 
        id, 
        data, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除文档块
   */
  async delete(id: string): Promise<boolean> {
    const query = `
      DELETE FROM document_chunks 
      WHERE id = $1
    `;

    try {
      const result = await db.query(query, [id]);
      const deleted = (result.rowCount ?? 0) > 0;
      
      if (deleted) {
        logger.debug('文档块删除成功', { chunkId: id });
      }
      
      return deleted;
    } catch (error) {
      logger.error('删除文档块失败', { 
        id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除文档的所有块
   */
  async deleteByDocumentId(documentId: string): Promise<number> {
    const query = `
      DELETE FROM document_chunks 
      WHERE document_id = $1
    `;

    try {
      const result = await db.query(query, [documentId]);
      const deletedCount = result.rowCount ?? 0;
      
      logger.info('删除文档所有块成功', { documentId, deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('删除文档所有块失败', { 
        documentId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除知识库的所有块
   */
  async deleteByDatasetId(datasetId: string): Promise<number> {
    const query = `
      DELETE FROM document_chunks 
      WHERE dataset_id = $1
    `;

    try {
      const result = await db.query(query, [datasetId]);
      const deletedCount = result.rowCount ?? 0;
      
      logger.info('删除知识库所有块成功', { datasetId, deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('删除知识库所有块失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 增加块的命中次数
   */
  async incrementHitCount(id: string): Promise<void> {
    const query = `
      UPDATE document_chunks 
      SET hit_count = hit_count + 1, updated_at = NOW()
      WHERE id = $1
    `;

    try {
      await db.query(query, [id]);
      logger.debug('文档块命中次数增加', { chunkId: id });
    } catch (error) {
      logger.error('增加文档块命中次数失败', { 
        id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 批量增加块的命中次数
   */
  async incrementHitCountBatch(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    const query = `
      UPDATE document_chunks 
      SET hit_count = hit_count + 1, updated_at = NOW()
      WHERE id = ANY($1)
    `;

    try {
      await db.query(query, [ids]);
      logger.debug('批量增加文档块命中次数', { chunkIds: ids });
    } catch (error) {
      logger.error('批量增加文档块命中次数失败', { 
        ids, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 根据内容哈希查找块
   */
  async findByContentHash(documentId: string, contentHash: string): Promise<DocumentChunk | null> {
    const query = `
      SELECT * FROM document_chunks 
      WHERE document_id = $1 AND content_hash = $2
    `;

    try {
      const result = await db.query<any>(query, [documentId, contentHash]);
      return result.rows.length > 0 ? this.mapRowToChunk(result.rows[0]) : null;
    } catch (error) {
      logger.error('根据内容哈希查询文档块失败', { 
        documentId, 
        contentHash, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 将数据库行映射为 DocumentChunk 对象
   */
  private mapRowToChunk(row: any): DocumentChunk {
    return {
      id: row.id,
      documentId: row.document_id,
      datasetId: row.dataset_id,
      chunkIndex: row.chunk_index,
      content: row.content,
      contentHash: row.content_hash,
      startOffset: row.start_offset,
      endOffset: row.end_offset,
      chunkType: row.chunk_type as ChunkType,
      metadata: typeof row.metadata === 'string' 
        ? JSON.parse(row.metadata) 
        : row.metadata || {},
      tokenCount: row.token_count,
      wordCount: row.word_count || 0,
      pageindexNodeId: row.pageindex_node_id,
      hitCount: row.hit_count || 0,
      enabled: row.enabled !== false,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }
}