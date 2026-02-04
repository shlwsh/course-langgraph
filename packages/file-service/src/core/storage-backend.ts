/**
 * 存储后端接口
 */

export interface StorageBackend {
  /**
   * 保存文件
   */
  save(path: string, content: Buffer | ReadableStream): Promise<void>;
  
  /**
   * 读取文件
   */
  read(path: string): Promise<Buffer>;
  
  /**
   * 读取文件流
   */
  readStream(path: string): Promise<ReadableStream>;
  
  /**
   * 删除文件
   */
  delete(path: string): Promise<void>;
  
  /**
   * 检查文件是否存在
   */
  exists(path: string): Promise<boolean>;
  
  /**
   * 生成存储路径
   */
  generatePath(options: StoragePathOptions): string;
}

export interface StoragePathOptions {
  filename: string;
  contentHash: string;
  userId?: string;
  topicId?: string;
}
