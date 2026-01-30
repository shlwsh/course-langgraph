/**
 * 文档数据访问层
 * 提供文档相关的数据库操作
 */

import { db } from '../connection.js';
import type { 
  Document, 
  ProcessingStatus,
  DocumentMetadata,
  PaginationInfo
} from '../../types/index.js';
import { logger } from '../../../config/index.js';

export interface CreateDocumentRequest {
  datasetId: string;
  filename: string;
  originalFilename: string;
  fileType: string;
  fileSize: number;
  contentHash: string;
  metadata?: Record<string, any>;
  extractedMetadata?: DocumentMetadata;
}

export interface UpdateDocumentRequest {
  processingStatus?: ProcessingStatus;
  processingError?: string;
  metadata?: Record<string, any>;
  extractedMetadata?: DocumentMetadata;
  chunkCount?: number;
  fullMarkdown?: string;
  pageindexTree?: any;
  wordCount?: number;
  processedAt?: Date;
}

export class DocumentRepository {
  /**
   * 创建文档记录
   */
  async create(data: CreateDocumentRequest): Promise<Document> {
    const query = `
      INSERT INTO knowledge_documents (
        dataset_id, filename, original_filename, file_type, file_size, 
        content_hash, processing_status, metadata, extracted_metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;
    
    const values = [
      data.datasetId,
      data.filename,
      data.originalFilename,
      data.fileType,
      data.fileSize,
      data.contentHash,
      ProcessingStatus.PENDING,
      JSON.stringify(data.metadata || {}),
      JSON.stringify(data.extractedMetadata || {})
    ];

    try {
      const result = await db.query<any>(query, values);
      const document = this.mapRowToDocument(result.rows[0]);
      
      logger.info('文档记录创建成功', { 
        documentId: document.id, 
        filename: document.originalFilename,
        datasetId: document.datasetId 
      });
      
      return document;
    } catch (error) {
      logger.error('创建文档记录失败', { 
        filename: data.originalFilename, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 根据ID获取文档
   */
  async findById(id: string): Promise<Document | null> {
    const query = `
      SELECT * FROM knowledge_documents 
      WHERE id = $1
    `;

    try {
      const result = await db.query<any>(query, [id]);
      return result.rows.length > 0 ? this.mapRowToDocument(result.rows[0]) : null;
    } catch (error) {
      logger.error('查询文档失败', { id, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  /**
   * 获取知识库中的文档列表
   */
  async findByDatasetId(
    datasetId: string, 
    options: {
      page?: number;
      limit?: number;
      search?: string;
      status?: ProcessingStatus;
      fileType?: string;
    } = {}
  ): Promise<{ documents: Document[]; pagination: PaginationInfo }> {
    const { page = 1, limit = 20, search, status, fileType } = options;
    const offset = (page - 1) * limit;

    let whereConditions = ['dataset_id = $1'];
    let queryParams: any[] = [datasetId];
    let paramIndex = 2;

    // 添加搜索条件
    if (search) {
      whereConditions.push(`(original_filename ILIKE $${paramIndex} OR (extracted_metadata->>'title') ILIKE $${paramIndex})`);
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    // 添加状态过滤
    if (status) {
      whereConditions.push(`processing_status = $${paramIndex}`);
      queryParams.push(status);
      paramIndex++;
    }

    // 添加文件类型过滤
    if (fileType) {
      whereConditions.push(`file_type = $${paramIndex}`);
      queryParams.push(fileType);
      paramIndex++;
    }

    const whereClause = whereConditions.join(' AND ');

    // 查询总数
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM knowledge_documents 
      WHERE ${whereClause}
    `;

    // 查询数据
    const dataQuery = `
      SELECT * FROM knowledge_documents 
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
      const documents = dataResult.rows.map(row => this.mapRowToDocument(row));

      const pagination: PaginationInfo = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      };

      return { documents, pagination };
    } catch (error) {
      logger.error('查询文档列表失败', { 
        datasetId, 
        options, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 更新文档
   */
  async update(id: string, data: UpdateDocumentRequest): Promise<Document | null> {
    const updateFields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (data.processingStatus !== undefined) {
      updateFields.push(`processing_status = $${paramIndex}`);
      values.push(data.processingStatus);
      paramIndex++;
    }

    if (data.processingError !== undefined) {
      updateFields.push(`processing_error = $${paramIndex}`);
      values.push(data.processingError);
      paramIndex++;
    }

    if (data.metadata !== undefined) {
      updateFields.push(`metadata = $${paramIndex}`);
      values.push(JSON.stringify(data.metadata));
      paramIndex++;
    }

    if (data.extractedMetadata !== undefined) {
      updateFields.push(`extracted_metadata = $${paramIndex}`);
      values.push(JSON.stringify(data.extractedMetadata));
      paramIndex++;
    }

    if (data.chunkCount !== undefined) {
      updateFields.push(`chunk_count = $${paramIndex}`);
      values.push(data.chunkCount);
      paramIndex++;
    }

    if (data.fullMarkdown !== undefined) {
      updateFields.push(`full_markdown = $${paramIndex}`);
      values.push(data.fullMarkdown);
      paramIndex++;
    }

    if (data.pageindexTree !== undefined) {
      updateFields.push(`pageindex_tree = $${paramIndex}`);
      values.push(JSON.stringify(data.pageindexTree));
      paramIndex++;
    }

    if (data.wordCount !== undefined) {
      updateFields.push(`word_count = $${paramIndex}`);
      values.push(data.wordCount);
      paramIndex++;
    }

    if (data.processedAt !== undefined) {
      updateFields.push(`processed_at = $${paramIndex}`);
      values.push(data.processedAt);
      paramIndex++;
    }

    if (updateFields.length === 0) {
      return await this.findById(id);
    }

    updateFields.push(`updated_at = NOW()`);
    values.push(id);

    const query = `
      UPDATE knowledge_documents 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    try {
      const result = await db.query<any>(query, values);
      if (result.rows.length === 0) {
        return null;
      }

      const document = this.mapRowToDocument(result.rows[0]);
      logger.info('文档更新成功', { documentId: id });
      return document;
    } catch (error) {
      logger.error('更新文档失败', { 
        id, 
        data, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除文档
   */
  async delete(id: string): Promise<boolean> {
    const query = `
      DELETE FROM knowledge_documents 
      WHERE id = $1
    `;

    try {
      const result = await db.query(query, [id]);
      const deleted = (result.rowCount ?? 0) > 0;
      
      if (deleted) {
        logger.info('文档删除成功', { documentId: id });
      } else {
        logger.warn('文档不存在', { documentId: id });
      }
      
      return deleted;
    } catch (error) {
      logger.error('删除文档失败', { 
        id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 批量删除知识库中的所有文档
   */
  async deleteByDatasetId(datasetId: string): Promise<number> {
    const query = `
      DELETE FROM knowledge_documents 
      WHERE dataset_id = $1
    `;

    try {
      const result = await db.query(query, [datasetId]);
      const deletedCount = result.rowCount ?? 0;
      
      logger.info('批量删除文档成功', { datasetId, deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('批量删除文档失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取待处理的文档列表
   */
  async findPendingDocuments(limit: number = 10): Promise<Document[]> {
    const query = `
      SELECT * FROM knowledge_documents 
      WHERE processing_status = $1
      ORDER BY created_at ASC
      LIMIT $2
    `;

    try {
      const result = await db.query<any>(query, [ProcessingStatus.PENDING, limit]);
      return result.rows.map(row => this.mapRowToDocument(row));
    } catch (error) {
      logger.error('查询待处理文档失败', { 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 根据内容哈希查找文档
   */
  async findByContentHash(datasetId: string, contentHash: string): Promise<Document | null> {
    const query = `
      SELECT * FROM knowledge_documents 
      WHERE dataset_id = $1 AND content_hash = $2
    `;

    try {
      const result = await db.query<any>(query, [datasetId, contentHash]);
      return result.rows.length > 0 ? this.mapRowToDocument(result.rows[0]) : null;
    } catch (error) {
      logger.error('根据内容哈希查询文档失败', { 
        datasetId, 
        contentHash, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 更新知识库的文档统计信息
   */
  async updateDatasetStatistics(datasetId: string): Promise<void> {
    const query = `
      UPDATE knowledge_datasets 
      SET 
        document_count = (
          SELECT COUNT(*) 
          FROM knowledge_documents 
          WHERE dataset_id = $1
        ),
        total_size = (
          SELECT COALESCE(SUM(file_size), 0) 
          FROM knowledge_documents 
          WHERE dataset_id = $1
        ),
        updated_at = NOW()
      WHERE id = $1
    `;

    try {
      await db.query(query, [datasetId]);
      logger.debug('知识库统计信息更新成功', { datasetId });
    } catch (error) {
      logger.error('更新知识库统计信息失败', { 
        datasetId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 将数据库行映射为 Document 对象
   */
  private mapRowToDocument(row: any): Document {
    return {
      id: row.id,
      datasetId: row.dataset_id,
      filename: row.filename,
      originalFilename: row.original_filename,
      fileType: row.file_type,
      fileSize: row.file_size,
      contentHash: row.content_hash,
      processingStatus: row.processing_status as ProcessingStatus,
      processingError: row.processing_error,
      metadata: typeof row.metadata === 'string' 
        ? JSON.parse(row.metadata) 
        : row.metadata || {},
      extractedMetadata: typeof row.extracted_metadata === 'string' 
        ? JSON.parse(row.extracted_metadata) 
        : row.extracted_metadata || {},
      chunkCount: row.chunk_count || 0,
      fullMarkdown: row.full_markdown,
      pageindexTree: typeof row.pageindex_tree === 'string' 
        ? JSON.parse(row.pageindex_tree) 
        : row.pageindex_tree,
      wordCount: row.word_count || 0,
      processedAt: row.processed_at ? new Date(row.processed_at) : undefined,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }
}