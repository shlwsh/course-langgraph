/**
 * 文件元数据模型
 */

export interface FileMetadata {
  id: string;
  filename: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  contentHash: string;
  storagePath: string;
  userId?: string;
  topicId?: string;
  customMetadata?: Record<string, any>;
  referenceCount: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export interface CreateFileInput {
  filename: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  contentHash: string;
  storagePath: string;
  userId?: string;
  topicId?: string;
  customMetadata?: Record<string, any>;
}

export interface UpdateFileInput {
  filename?: string;
  customMetadata?: Record<string, any>;
  referenceCount?: number;
  isDeleted?: boolean;
  deletedAt?: Date;
}
