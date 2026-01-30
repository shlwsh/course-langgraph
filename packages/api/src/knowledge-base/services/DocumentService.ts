/**
 * 文档服务
 * 实现文档上传、处理和管理
 */

import { 
  DocumentRepository, 
  ChunkRepository,
  type CreateDocumentRequest 
} from '../database/repositories/index.js';
import { DocumentParserFactory } from '../parser/DocumentParser.js';
import { ChunkingService } from '../parser/ChunkingService.js';
import type { 
  Document, 
  ProcessingStatus,
  PaginationInfo,
  BatchUploadResult
} from '../types/index.js';
import { logger } from '../../config/index.js';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';

export interface UploadFileData {
  filename: string;
  buffer: Buffer;
  mimeType: string;
  size: number;
}

export class DocumentService {
  private documentRepo: DocumentRepository;
  private chunkRepo: ChunkRepository;
  private uploadDir: string;

  constructor() {
    this.documentRepo = new DocumentRepository();
    this.chunkRepo = new ChunkRepository();
    this.uploadDir = process.env.UPLOAD_DIR || './uploads';
  }

  /**
   * 上传单个文档
   */
  async uploadDocument(
    datasetId: string,
    fileData: UploadFileData,
    metadata?: Record<string, any>
  ): Promise<Document> {
    try {
      // 生成内容哈希
      const contentHash = this.generateHash(fileData.buffer);

      // 检查是否已存在
      const existing = await this.documentRepo.findByContentHash(datasetId, contentHash);
      if (existing) {
        logger.info('文档已存在', { documentId: existing.id, filename: fileData.filename });
        return existing;
      }

      // 保存文件
      const savedFilename = await this.saveFile(fileData.buffer, fileData.filename);

      // 创建文档记录
      const docData: CreateDocumentRequest = {
        datasetId,
        filename: savedFilename,
        originalFilename: fileData.filename,
        fileType: fileData.mimeType,
        fileSize: fileData.size,
        contentHash,
        metadata: metadata || {}
      };

      const document = await this.documentRepo.create(docData);

      // 异步处理文档
      this.processDocumentAsync(document.id, savedFilename, fileData.mimeType, datasetId);

      return document;
    } catch (error) {
      logger.error('上传文档失败', { 
        filename: fileData.filename,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 批量上传文档
   */
  async uploadDocuments(
    datasetId: string,
    files: UploadFileData[],
    metadata?: Record<string, any>
  ): Promise<BatchUploadResult> {
    const documents: Document[] = [];
    const errors: Array<{ filename: string; error: string }> = [];
    let successCount = 0;
    let failureCount = 0;

    for (const file of files) {
      try {
        const document = await this.uploadDocument(datasetId, file, metadata);
        documents.push(document);
        successCount++;
      } catch (error) {
        errors.push({
          filename: file.filename,
          error: error instanceof Error ? error.message : String(error)
        });
        failureCount++;
      }
    }

    const batchId = crypto.randomUUID();

    logger.info('批量上传完成', { 
      datasetId,
      batchId,
      totalFiles: files.length,
      successCount,
      failureCount
    });

    return {
      documents,
      batchId,
      totalFiles: files.length,
      successCount,
      failureCount,
      errors
    };
  }

  /**
   * 获取文档详情
   */
  async getDocument(documentId: string): Promise<Document | null> {
    try {
      return await this.documentRepo.findById(documentId);
    } catch (error) {
      logger.error('获取文档失败', { 
        documentId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 获取知识库的文档列表
   */
  async listDocuments(
    datasetId: string,
    options: {
      page?: number;
      limit?: number;
      search?: string;
      status?: ProcessingStatus;
      fileType?: string;
    } = {}
  ): Promise<{ documents: Document[]; pagination: PaginationInfo }> {
    try {
      return await this.documentRepo.findByDatasetId(datasetId, options);
    } catch (error) {
      logger.error('获取文档列表失败', { 
        datasetId,
        options,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 删除文档
   */
  async deleteDocument(documentId: string): Promise<boolean> {
    try {
      // 删除文档块
      await this.chunkRepo.deleteByDocumentId(documentId);

      // 删除文档记录
      const deleted = await this.documentRepo.delete(documentId);

      if (deleted) {
        logger.info('文档删除成功', { documentId });
      }

      return deleted;
    } catch (error) {
      logger.error('删除文档失败', { 
        documentId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 重新处理文档
   */
  async reprocessDocument(documentId: string): Promise<void> {
    try {
      const document = await this.documentRepo.findById(documentId);
      if (!document) {
        throw new Error('文档不存在');
      }

      // 更新状态为处理中
      await this.documentRepo.update(documentId, {
        processingStatus: 'pending' as ProcessingStatus,
        processingError: undefined
      });

      // 删除旧的文档块
      await this.chunkRepo.deleteByDocumentId(documentId);

      // 异步重新处理
      this.processDocumentAsync(documentId, document.filename, document.fileType, document.datasetId);

      logger.info('文档重新处理已启动', { documentId });
    } catch (error) {
      logger.error('重新处理文档失败', { 
        documentId,
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  /**
   * 异步处理文档
   */
  private async processDocumentAsync(
    documentId: string,
    filename: string,
    mimeType: string,
    datasetId: string
  ): Promise<void> {
    try {
      // 更新状态为处理中
      await this.documentRepo.update(documentId, {
        processingStatus: 'processing' as ProcessingStatus
      });

      // 读取文件
      const filePath = path.join(this.uploadDir, filename);
      const fileBuffer = await fs.readFile(filePath);

      // 解析文档
      const parser = DocumentParserFactory.createParser(mimeType, {
        chunkSize: 1000,
        chunkOverlap: 200
      });

      const parsed = await parser.parse(filename, fileBuffer);

      // 保存文档块
      const chunkRequests = parsed.chunks.map((chunk, index) => ({
        documentId,
        datasetId,
        chunkIndex: index,
        content: chunk.content,
        contentHash: this.generateHash(Buffer.from(chunk.content)),
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
        chunkType: chunk.chunkType,
        metadata: chunk.metadata,
        wordCount: chunk.wordCount
      }));

      await this.chunkRepo.createBatch(chunkRequests);

      // 更新文档状态
      await this.documentRepo.update(documentId, {
        processingStatus: 'completed' as ProcessingStatus,
        extractedMetadata: parsed.metadata,
        chunkCount: parsed.chunks.length,
        fullMarkdown: parsed.fullMarkdown,
        wordCount: parsed.wordCount,
        processedAt: new Date()
      });

      // 更新知识库统计
      await this.documentRepo.updateDatasetStatistics(datasetId);

      logger.info('文档处理完成', { 
        documentId, 
        chunkCount: parsed.chunks.length,
        wordCount: parsed.wordCount
      });
    } catch (error) {
      logger.error('文档处理失败', { 
        documentId,
        error: error instanceof Error ? error.message : String(error) 
      });

      // 更新错误状态
      await this.documentRepo.update(documentId, {
        processingStatus: 'failed' as ProcessingStatus,
        processingError: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 保存文件
   */
  private async saveFile(buffer: Buffer, originalFilename: string): Promise<string> {
    // 确保上传目录存在
    await fs.mkdir(this.uploadDir, { recursive: true });

    // 生成唯一文件名
    const ext = path.extname(originalFilename);
    const filename = `${crypto.randomUUID()}${ext}`;
    const filePath = path.join(this.uploadDir, filename);

    // 保存文件
    await fs.writeFile(filePath, buffer);

    return filename;
  }

  /**
   * 生成内容哈希
   */
  private generateHash(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }
}
