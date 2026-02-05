/**
 * 本地文件系统存储实现
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger.js';
import { StorageBackend, StoragePathOptions } from './storage-backend.js';

export class LocalStorage implements StorageBackend {
  private rootPath: string;

  constructor(rootPath: string) {
    this.rootPath = rootPath;
  }

  async save(filePath: string, content: Buffer | ReadableStream): Promise<void> {
    const fullPath = path.join(this.rootPath, filePath);

    // 确保目录存在
    await fs.mkdir(path.dirname(fullPath), { recursive: true });

    if (content instanceof Buffer) {
      await fs.writeFile(fullPath, content);
    } else {
      const file = Bun.file(fullPath);
      await Bun.write(file, content);
    }

    logger.debug('文件保存成功', { path: filePath });
  }

  async read(filePath: string): Promise<Buffer> {
    const fullPath = path.join(this.rootPath, filePath);
    const data = await fs.readFile(fullPath);
    return Buffer.from(data);
  }

  async readStream(filePath: string): Promise<ReadableStream> {
    const fullPath = path.join(this.rootPath, filePath);
    const file = Bun.file(fullPath);
    return file.stream();
  }

  async delete(filePath: string): Promise<void> {
    const fullPath = path.join(this.rootPath, filePath);
    await fs.unlink(fullPath);
    logger.debug('文件删除成功', { path: filePath });
  }

  async exists(filePath: string): Promise<boolean> {
    const fullPath = path.join(this.rootPath, filePath);
    try {
      await fs.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  generatePath(options: StoragePathOptions): string {
    const { filename, contentHash, userId, topicId } = options;

    // 提取文件名（去除路径）
    const basename = path.basename(filename);

    // 使用哈希前两位作为前缀
    const prefix = contentHash.substring(0, 2);
    const prefixedFilename = `${prefix}_${basename}`;

    // 如果提供了用户ID和主题ID，按用户/主题组织
    if (userId && topicId) {
      return path.join(`user_${userId}`, `topic_${topicId}`, prefixedFilename);
    }

    // 如果只提供了用户ID
    if (userId) {
      return path.join(`user_${userId}`, prefixedFilename);
    }

    // 否则使用日期分层
    const now = new Date();
    const year = now.getFullYear().toString();
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    const day = now.getDate().toString().padStart(2, '0');

    return path.join(year, month, day, prefixedFilename);
  }
}
