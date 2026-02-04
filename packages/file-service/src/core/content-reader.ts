/**
 * 内容读取服务
 */

import { StorageBackend } from './storage-backend.js';
import { MetadataService } from './metadata-service.js';
import { logger } from '../utils/logger.js';

export class ContentReader {
  constructor(
    private storage: StorageBackend,
    private metadataService: MetadataService
  ) {}

  /**
   * 读取文本文件内容
   */
  async readText(fileId: string): Promise<string> {
    const metadata = await this.metadataService.findById(fileId);
    
    if (!metadata) {
      throw new Error('文件不存在');
    }
    
    if (!this.isTextFile(metadata.mimeType)) {
      throw new Error('不支持的文件类型');
    }
    
    const buffer = await this.storage.read(metadata.storagePath);
    return buffer.toString('utf-8');
  }

  /**
   * 检查是否为文本文件
   */
  private isTextFile(mimeType: string): boolean {
    return mimeType.startsWith('text/') || 
           mimeType.includes('json') ||
           mimeType.includes('markdown');
  }
}
