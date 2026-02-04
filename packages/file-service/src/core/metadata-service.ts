/**
 * 元数据服务
 */

import { pool } from '../config/database.js';
import { FileMetadata, CreateFileInput, UpdateFileInput } from '../models/file.js';
import { logger } from '../utils/logger.js';

export class MetadataService {
  /**
   * 创建文件元数据
   */
  async create(input: CreateFileInput): Promise<string> {
    const result = await pool.query(
      `INSERT INTO files (
        filename, original_filename, mime_type, size, content_hash,
        storage_path, user_id, topic_id, custom_metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id`,
      [
        input.filename,
        input.originalFilename,
        input.mimeType,
        input.size,
        input.contentHash,
        input.storagePath,
        input.userId,
        input.topicId,
        input.customMetadata ? JSON.stringify(input.customMetadata) : null
      ]
    );
    
    return result.rows[0].id;
  }

  /**
   * 根据ID查询文件元数据
   */
  async findById(id: string): Promise<FileMetadata | null> {
    const result = await pool.query(
      'SELECT * FROM files WHERE id = $1',
      [id]
    );
    
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  }

  /**
   * 根据哈希查找文件
   */
  async findByHash(contentHash: string, userId?: string, topicId?: string): Promise<FileMetadata | null> {
    let query = 'SELECT * FROM files WHERE content_hash = $1 AND is_deleted = false';
    const params: any[] = [contentHash];
    
    if (userId) {
      query += ' AND user_id = $2';
      params.push(userId);
    }
    
    if (topicId) {
      query += ` AND topic_id = $${params.length + 1}`;
      params.push(topicId);
    }
    
    query += ' LIMIT 1';
    
    const result = await pool.query(query, params);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  }

  /**
   * 更新文件元数据
   */
  async update(id: string, input: UpdateFileInput): Promise<FileMetadata | null> {
    const updates: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;
    
    if (input.filename !== undefined) {
      updates.push(`filename = $${paramIndex++}`);
      params.push(input.filename);
    }
    
    if (input.customMetadata !== undefined) {
      updates.push(`custom_metadata = $${paramIndex++}`);
      params.push(JSON.stringify(input.customMetadata));
    }
    
    if (input.referenceCount !== undefined) {
      updates.push(`reference_count = $${paramIndex++}`);
      params.push(input.referenceCount);
    }
    
    if (input.isDeleted !== undefined) {
      updates.push(`is_deleted = $${paramIndex++}`);
      params.push(input.isDeleted);
    }
    
    if (input.deletedAt !== undefined) {
      updates.push(`deleted_at = $${paramIndex++}`);
      params.push(input.deletedAt);
    }
    
    if (updates.length === 0) {
      return this.findById(id);
    }
    
    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    params.push(id);
    
    const result = await pool.query(
      `UPDATE files SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      params
    );
    
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  }

  /**
   * 删除文件元数据
   */
  async delete(id: string): Promise<boolean> {
    const result = await pool.query(
      'DELETE FROM files WHERE id = $1',
      [id]
    );
    
    return result.rowCount! > 0;
  }

  /**
   * 批量查询文件元数据
   */
  async findByIds(ids: string[]): Promise<FileMetadata[]> {
    if (ids.length === 0) return [];
    
    const result = await pool.query(
      'SELECT * FROM files WHERE id = ANY($1)',
      [ids]
    );
    
    return result.rows.map(row => this.mapRow(row));
  }

  /**
   * 增加引用计数
   */
  async incrementReferenceCount(id: string): Promise<void> {
    await pool.query(
      'UPDATE files SET reference_count = reference_count + 1 WHERE id = $1',
      [id]
    );
  }

  /**
   * 减少引用计数
   */
  async decrementReferenceCount(id: string): Promise<number> {
    const result = await pool.query(
      'UPDATE files SET reference_count = reference_count - 1 WHERE id = $1 RETURNING reference_count',
      [id]
    );
    
    return result.rows[0]?.reference_count || 0;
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
