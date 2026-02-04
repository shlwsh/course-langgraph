/**
 * 搜索引擎
 */

import { pool } from '../config/database.js';
import { FileMetadata } from '../models/file.js';
import { logger } from '../utils/logger.js';

export interface SearchOptions {
  filename?: string;
  mimeType?: string;
  userId?: string;
  topicId?: string;
  minSize?: number;
  maxSize?: number;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
  sortBy?: 'created_at' | 'size' | 'filename';
  sortOrder?: 'asc' | 'desc';
}

export interface SearchResult {
  files: FileMetadata[];
  total: number;
  limit: number;
  offset: number;
}

export class SearchEngine {
  /**
   * 搜索文件
   */
  async search(options: SearchOptions): Promise<SearchResult> {
    const {
      filename,
      mimeType,
      userId,
      topicId,
      minSize,
      maxSize,
      startDate,
      endDate,
      limit = 20,
      offset = 0,
      sortBy = 'created_at',
      sortOrder = 'desc'
    } = options;

    const conditions: string[] = ['is_deleted = false'];
    const params: any[] = [];
    let paramIndex = 1;

    // 文件名模糊搜索
    if (filename) {
      conditions.push(`filename ILIKE $${paramIndex++}`);
      params.push(`%${filename}%`);
    }

    // 文件类型过滤
    if (mimeType) {
      conditions.push(`mime_type = $${paramIndex++}`);
      params.push(mimeType);
    }

    // 用户ID过滤
    if (userId) {
      conditions.push(`user_id = $${paramIndex++}`);
      params.push(userId);
    }

    // 主题ID过滤
    if (topicId) {
      conditions.push(`topic_id = $${paramIndex++}`);
      params.push(topicId);
    }

    // 文件大小范围
    if (minSize !== undefined) {
      conditions.push(`size >= $${paramIndex++}`);
      params.push(minSize);
    }

    if (maxSize !== undefined) {
      conditions.push(`size <= $${paramIndex++}`);
      params.push(maxSize);
    }

    // 时间范围
    if (startDate) {
      conditions.push(`created_at >= $${paramIndex++}`);
      params.push(startDate);
    }

    if (endDate) {
      conditions.push(`created_at <= $${paramIndex++}`);
      params.push(endDate);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // 查询总数
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM files ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // 查询文件列表
    const orderClause = `ORDER BY ${sortBy} ${sortOrder.toUpperCase()}`;
    const limitClause = `LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    params.push(limit, offset);

    const result = await pool.query(
      `SELECT * FROM files ${whereClause} ${orderClause} ${limitClause}`,
      params
    );

    const files = result.rows.map(row => this.mapRow(row));

    logger.debug('搜索完成', { total, returned: files.length });

    return {
      files,
      total,
      limit,
      offset
    };
  }

  private mapRow(row: any): FileMetadata {
    return {
      id: row.id,
      filename: row.filename,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      size: parseInt(row.size),
      contentHash: row.content_hash,
      storagePath: row.storage_path,
      userId: row.user_id,
      topicId: row.topic_id,
      customMetadata: row.custom_metadata,
      referenceCount: row.reference_count,
      isDeleted: row.is_deleted,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    };
  }
}
