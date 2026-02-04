/**
 * 文件管理器
 */

import { StorageBackend } from './storage-backend.js';
import { MetadataService } from './metadata-service.js';
import { hashBuffer } from '../utils/hash.js';
import { FileMetadata } from '../models/file.js';
import { logger } from '../utils/logger.js';

export interface UploadFileOptions {
  file: File;
  userId?: string;
  topicId?: string;
  customMetadata?: Record<string, any>;
}

export interface UploadResult {
  id: string;
  url: string;
  metadata: FileMetadata;
  isDuplicate: boolean;
}

export class FileManager {
  constructor(
    private storage: StorageBackend,
    private metadataService: MetadataService
  ) {}

  /**
   * 上传单个文件
   */
  async uploadFile(options: UploadFileOptions): Promise<UploadResult> {
    const { file, userId, topicId, customMetadata } = options;
    
    // 读取文件内容并计算哈希
    const buffer = Buffer.from(await file.arrayBuffer());
    const contentHash = hashBuffer(buffer);
    
    // 检查是否已存在相同文件
    const existing = await this.metadataService.findByHash(contentHash, userId, topicId);
    
    if (existing && !existing.isDeleted) {
      // 文件已存在，增加引用计数
      await this.metadataService.incrementReferenceCount(existing.id);
      logger.info('文件已存在，复用', { fileId: existing.id, hash: contentHash });
      
      return {
        id: existing.id,
        url: `/files/${existing.id}`,
        metadata: existing,
        isDuplicate: true
      };
    }
    
    // 生成存储路径
    const storagePath = this.storage.generatePath({
      filename: file.name,
      contentHash,
      userId,
      topicId
    });
    
    try {
      // 保存文件到存储
      await this.storage.save(storagePath, buffer);
      
      // 创建元数据
      const metadata = await this.metadataService.create({
        filename: file.name,
        originalFilename: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        contentHash,
        storagePath,
        userId,
        topicId,
        customMetadata
      });
      
      logger.info('文件上传成功', { fileId: metadata.id, filename: file.name });
      
      return {
        id: metadata.id,
        url: `/files/${metadata.id}`,
        metadata,
        isDuplicate: false
      };
      
    } catch (error: any) {
      // 上传失败，清理已保存的文件
      try {
        if (await this.storage.exists(storagePath)) {
          await this.storage.delete(storagePath);
        }
      } catch (cleanupError: any) {
        logger.error('清理失败文件时出错', { error: cleanupError.message });
      }
      
      throw error;
    }
  }

  /**
   * 批量上传文件
   */
  async uploadFiles(files: UploadFileOptions[]): Promise<UploadResult[]> {
    const results: UploadResult[] = [];
    
    for (const fileOptions of files) {
      try {
        const result = await this.uploadFile(fileOptions);
        results.push(result);
      } catch (error: any) {
        logger.error('批量上传中的文件失败', { 
          filename: fileOptions.file.name,
          error: error.message 
        });
        throw error;
      }
    }
    
    return results;
  }

  /**
   * 下载文件
   */
  async downloadFile(id: string): Promise<{ stream: ReadableStream; metadata: FileMetadata }> {
    const metadata = await this.metadataService.findById(id);
    
    if (!metadata) {
      throw new Error('文件不存在');
    }
    
    if (metadata.isDeleted) {
      throw new Error('文件已被删除');
    }
    
    const stream = await this.storage.readStream(metadata.storagePath);
    
    return { stream, metadata };
  }

  /**
   * 软删除文件
   */
  async softDelete(id: string): Promise<void> {
    const metadata = await this.metadataService.findById(id);
    
    if (!metadata) {
      throw new Error('文件不存在');
    }
    
    await this.metadataService.update(id, {
      isDeleted: true,
      deletedAt: new Date()
    });
    
    logger.info('文件软删除成功', { fileId: id });
  }

  /**
   * 硬删除文件
   */
  async hardDelete(id: string): Promise<void> {
    const metadata = await this.metadataService.findById(id);
    
    if (!metadata) {
      throw new Error('文件不存在');
    }
    
    // 减少引用计数
    const newCount = await this.metadataService.decrementReferenceCount(id);
    
    // 如果引用计数为0，删除物理文件和元数据
    if (newCount <= 0) {
      try {
        await this.storage.delete(metadata.storagePath);
      } catch (error: any) {
        logger.error('删除物理文件失败', { fileId: id, error: error.message });
      }
      
      await this.metadataService.delete(id);
      logger.info('文件硬删除成功', { fileId: id });
    } else {
      logger.info('文件引用计数减少', { fileId: id, newCount });
    }
  }

  /**
   * 批量删除文件
   */
  async batchDelete(ids: string[], hard: boolean = false): Promise<void> {
    for (const id of ids) {
      try {
        if (hard) {
          await this.hardDelete(id);
        } else {
          await this.softDelete(id);
        }
      } catch (error: any) {
        logger.error('批量删除中的文件失败', { fileId: id, error: error.message });
      }
    }
  }
}
