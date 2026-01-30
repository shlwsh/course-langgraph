/**
 * PageIndex 数据访问层
 * 提供 PageIndex 相关的数据库操作
 */

import { db } from '../connection.js';
import type { 
  PageIndexEntry,
  StructureType,
  PaginationInfo
} from '../../types/index.js';
import { logger } from '../../../config/index.js';

export interface CreatePageIndexRequest {
  documentId: string;
  datasetId: string;
  chunkId?: string;
  sectionPath: string[];
  content: string;
  structureType: StructureType;
  semanticTags: string[];
  relationships: Record<string, any>;
  metadata: Record<string, any>;
  level: number;
  parentId?: string;
}

export interface UpdatePageIndexRequest {
  sectionPath?: string[];
  content?: string;
  structureType?: StructureType;
  semanticTags?: string[];
  relationships?: Record<string, any>;
  metadata?: Record<string, any>;
  level?: number;
  parentId?: string;
}

export class PageIndexRepository {
  /**
   * 创建 PageIndex 条目
   */
  async create(data: CreatePageIndexRequest): Promise<PageIndexEntry> {
    const query = `
      INSERT INTO page_index_entries (
        document_id, dataset_id, chunk_id, section_path, content,
        structure_type, semantic_tags, relationships, metadata, level, parent_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `;
    
    const values = [
      data.documentId,
      data.datasetId,
      data.chunkId,
      data.sectionPath,
      data.content,
      data.structureType,
      data.semanticTags,
      JSON.stringify(data.relationships),
      JSON.stringify(data.metadata),
      data.level,
      data.parentId
    ];

    try {
      const result = await db.query<any>(query, values);
      const entry = this.mapRowToPageIndex(result.rows[0]);
      
      logger.debug('PageIndex 条目创建成功', { 
        entryId: entry.id, 
        documentId: entry.documentId,
        level: entry.level
      });
      
      return entry;
    } catch (error) {
      logger.error('创建 PageIndex 条目失败', { 
        documentId: data.documentId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 批量创建 PageIndex 条目
   */
  async createBatch(entries: CreatePageIndexRequest[]): Promise<PageIndexEntry[]> {
    if (entries.length === 0) {
      return [];
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const createdEntries: PageIndexEntry[] = [];
      
      for (const entryData of entries) {
        const query = `
          INSERT INTO page_index_entries (
            document_id, dataset_id, chunk_id, section_path, content,
            structure_type, semantic_tags, relationships, metadata, level, parent_id
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          RETURNING *
        `;
        
        const values = [
          entryData.documentId,
          entryData.datasetId,
          entryData.chunkId,
          entryData.sectionPath,
          entryData.content,
          entryData.structureType,
          entryData.semanticTags,
          JSON.stringify(entryData.relationships),
          JSON.stringify(entryData.metadata),
          entryData.level,
          entryData.parentId
        ];

        const result = await client.query<any>(query, values);
        createdEntries.push(this.mapRowToPageIndex(result.rows[0]));
      }

      await client.query('COMMIT');
      
      logger.info('批量创建 PageIndex 条目成功', { 
        documentId: entries[0].documentId,
        entryCount: entries.length
      });
      
      return createdEntries;
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('批量创建 PageIndex 条目失败', { 
        entryCount: entries.length,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * 根据ID获取 PageIndex 条目
   */
  async findById(id: string): Promise<PageIndexEntry | null> {
    const query = `
      SELECT * FROM page_index_entries 
      WHERE id = $1
    `;

    try {
      const result = await db.query<any>(query, [id]);
      return result.rows.length > 0 ? this.mapRowToPageIndex(result.rows[0]) : null;
    } catch (error) {
      logger.error('查询 PageIndex 条目失败', { id, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  /**
   * 获取文档的所有 PageIndex 条目
   */
  async findByDocumentId(
    documentId: string,
    options: {
      page?: number;
      limit?: number;
      level?: number;
      structureType?: StructureType;
    } = {}
  ): Promise<{ entries: PageIndexEntry[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 50, level, structureType } = options;
    const offset = (page - 1) * limit;

    let whereConditions = ['document_id = $1'];
    let queryParams: any[] = [documentId];
    let paramIndex = 2;

    if (level !== undefined) {
      whereConditions.push(`level = $${paramIndex}`);
      queryParams.push(level);
      paramIndex++;
    }

    if (structureType !== undefined) {
      whereConditions.push(`structure_type = $${paramIndex}`);
      queryParams.push(structureType);
      paramIndex++;
    }

    const whereClause = whereConditions.join(' AND ');

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM page_index_entries 
      WHERE ${whereClause}
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM page_index_entries 
      WHERE ${whereClause}
      ORDER BY level ASC, created_at ASC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    try {
      const [countResult, dataResult] = await Promise.all([
        db.query<{ total: string }>(countQuery, queryParams),
        db.query<any>(dataQuery, [...queryParams, limit, offset])
      ]);

      const total = parseInt(countResult.rows[0].total);
      const entries = dataResult.rows.map(row => this.mapRowToPageIndex(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { entries, pagination };
    } catch (error) {
      logger.error('查询文档 PageIndex 条目列表失败', { 
        documentId, 
        options, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取知识库的所有 PageIndex 条目
   */
  async findByDatasetId(
    datasetId: string,
    options: {
      page?: number;
      limit?: number;
      level?: number;
      structureType?: StructureType;
    } = {}
  ): Promise<{ entries: PageIndexEntry[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 50, level, structureType } = options;
    const offset = (page - 1) * limit;

    let whereConditions = ['dataset_id = $1'];
    let queryParams: any[] = [datasetId];
    let paramIndex = 2;

    if (level !== undefined) {
      whereConditions.push(`level = $${paramIndex}`);
      queryParams.push(level);
      paramIndex++;
    }

    if (structureType !== undefined) {
      whereConditions.push(`structure_type = $${paramIndex}`);
      queryParams.push(structureType);
      paramIndex++;
    }

    const whereClause = whereConditions.join(' AND ');

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM page_index_entries 
      WHERE ${whereClause}
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM page_index_entries 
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
      const entries = dataResult.rows.map(row => this.mapRowToPageIndex(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { entries, pagination };
    } catch (error) {
      logger.error('查询知识库 PageIndex 条目列表失败', { 
        datasetId, 
        options, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 根据父节点ID获取子节点
   */
  async findByParentId(parentId: string): Promise<PageIndexEntry[]> {
    const query = `
      SELECT * FROM page_index_entries 
      WHERE parent_id = $1
      ORDER BY level ASC, created_at ASC
    `;

    try {
      const result = await db.query<any>(query, [parentId]);
      return result.rows.map(row => this.mapRowToPageIndex(row));
    } catch (error) {
      logger.error('根据父节点ID查询 PageIndex 条目失败', { 
        parentId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取文档的根节点（level = 0）
   */
  async findRootNodes(documentId: string): Promise<PageIndexEntry[]> {
    const query = `
      SELECT * FROM page_index_entries 
      WHERE document_id = $1 AND level = 0
      ORDER BY created_at ASC
    `;

    try {
      const result = await db.query<any>(query, [documentId]);
      return result.rows.map(row => this.mapRowToPageIndex(row));
    } catch (error) {
      logger.error('查询文档根节点失败', { 
        documentId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 搜索 PageIndex（基于语义标签和内容）
   */
  async search(
    datasetId: string,
    query: string,
    options: {
      limit?: number;
      semanticTags?: string[];
      structureType?: StructureType;
    } = {}
  ): Promise<PageIndexEntry[]> {
    const { limit = 20, semanticTags, structureType } = options;

    let whereConditions = ['dataset_id = $1'];
    let queryParams: any[] = [datasetId];
    let paramIndex = 2;

    // 内容搜索
    whereConditions.push(`content ILIKE $${paramIndex}`);
    queryParams.push(`%${query}%`);
    paramIndex++;

    // 语义标签过滤
    if (semanticTags && semanticTags.length > 0) {
      whereConditions.push(`semantic_tags && $${paramIndex}`);
      queryParams.push(semanticTags);
      paramIndex++;
    }

    // 结构类型过滤
    if (structureType !== undefined) {
      whereConditions.push(`structure_type = $${paramIndex}`);
      queryParams.push(structureType);
      paramIndex++;
    }

    const whereClause = whereConditions.join(' AND ');

    const searchQuery = `
      SELECT * FROM page_index_entries 
      WHERE ${whereClause}
      ORDER BY level ASC
      LIMIT $${paramIndex}
    `;

    queryParams.push(limit);

    try {
      const result = await db.query<any>(searchQuery, queryParams);
      return result.rows.map(row => this.mapRowToPageIndex(row));
    } catch (error) {
      logger.error('搜索 PageIndex 条目失败', { 
        datasetId, 
        query, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 更新 PageIndex 条目
   */
  async update(id: string, data: UpdatePageIndexRequest): Promise<PageIndexEntry | null> {
    const updateFields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (data.sectionPath !== undefined) {
      updateFields.push(`section_path = $${paramIndex}`);
      values.push(data.sectionPath);
      paramIndex++;
    }

    if (data.content !== undefined) {
      updateFields.push(`content = $${paramIndex}`);
      values.push(data.content);
      paramIndex++;
    }

    if (data.structureType !== undefined) {
      updateFields.push(`structure_type = $${paramIndex}`);
      values.push(data.structureType);
      paramIndex++;
    }

    if (data.semanticTags !== undefined) {
      updateFields.push(`semantic_tags = $${paramIndex}`);
      values.push(data.semanticTags);
      paramIndex++;
    }

    if (data.relationships !== undefined) {
      updateFields.push(`relationships = $${paramIndex}`);
      values.push(JSON.stringify(data.relationships));
      paramIndex++;
    }

    if (data.metadata !== undefined) {
      updateFields.push(`metadata = $${paramIndex}`);
      values.push(JSON.stringify(data.metadata));
      paramIndex++;
    }

    if (data.level !== undefined) {
      updateFields.push(`level = $${paramIndex}`);
      values.push(data.level);
      paramIndex++;
    }

    if (data.parentId !== undefined) {
      updateFields.push(`parent_id = $${paramIndex}`);
      values.push(data.parentId);
      paramIndex++;
    }

    if (updateFields.length === 0) {
      return await this.findById(id);
    }

    updateFields.push(`updated_at = NOW()`);
    values.push(id);

    const query = `
      UPDATE page_index_entries 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    try {
      const result = await db.query<any>(query, values);
      if (result.rows.length === 0) {
        return null;
      }

      const entry = this.mapRowToPageIndex(result.rows[0]);
      logger.debug('PageIndex 条目更新成功', { entryId: id });
      return entry;
    } catch (error) {
      logger.error('更新 PageIndex 条目失败', { 
        id, 
        data, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除 PageIndex 条目
   */
  async delete(id: string): Promise<boolean> {
    const query = `
      DELETE FROM page_index_entries 
      WHERE id = $1
    `;

    try {
      const result = await db.query(query, [id]);
      const deleted = (result.rowCount ?? 0) > 0;
      
      if (deleted) {
        logger.debug('PageIndex 条目删除成功', { entryId: id });
      }
      
      return deleted;
    } catch (error) {
      logger.error('删除 PageIndex 条目失败', { 
        id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除文档的所有 PageIndex 条目
   */
  async deleteByDocumentId(documentId: string): Promise<number> {
    const query = `
      DELETE FROM page_index_entries 
      WHERE document_id = $1
    `;

    try {
      const result = await db.query(query, [documentId]);
      const deletedCount = result.rowCount ?? 0;
      
      logger.info('删除文档所有 PageIndex 条目成功', { documentId, deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('删除文档所有 PageIndex 条目失败', { 
        documentId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除知识库的所有 PageIndex 条目
   */
  async deleteByDatasetId(datasetId: string): Promise<number> {
    const query = `
      DELETE FROM page_index_entries 
      WHERE dataset_id = $1
    `;

    try {
      const result = await db.query(query, [datasetId]);
      const deletedCount = result.rowCount ?? 0;
      
      logger.info('删除知识库所有 PageIndex 条目成功', { datasetId, deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('删除知识库所有 PageIndex 条目失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 将数据库行映射为 PageIndexEntry 对象
   */
  private mapRowToPageIndex(row: any): PageIndexEntry {
    return {
      id: row.id,
      documentId: row.document_id,
      datasetId: row.dataset_id,
      chunkId: row.chunk_id,
      sectionPath: row.section_path || [],
      content: row.content,
      structureType: row.structure_type as StructureType,
      semanticTags: row.semantic_tags || [],
      relationships: typeof row.relationships === 'string' 
        ? JSON.parse(row.relationships) 
        : row.relationships || {},
      metadata: typeof row.metadata === 'string' 
        ? JSON.parse(row.metadata) 
        : row.metadata || {},
      level: row.level,
      parentId: row.parent_id,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }
}
