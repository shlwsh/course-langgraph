/**
 * 文档服务
 * 负责文档的上传、处理和管理
 */

import crypto from "crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "fs";
import { join } from "path";
import { Pool } from "pg";
import { FileServiceAdapter } from "../adapters/file-service-adapter";
import { DocumentChunker } from "./chunker";
import { DocumentVerification } from "./document-verification";
import { DocumentParserFactory, createParserFactory } from "./parser";
import { KnowledgeRepository } from "./repository";
import { createSemanticChunker } from "./semantic-chunker";
import type { BatchUploadResult, Document, ProcessingStatus } from "./types";
import { getKnowledgeLogger } from "./utils/knowledge-logger";
import { progressManager } from "./utils/progress-manager";

export interface UploadOptions {
  datasetId: string;
  file: File | Blob;
  filename: string;
  metadata?: Record<string, any>;
  userId?: string; // 用户 ID，用于分级存储
  clientChecksum?: string; // 客户端计算的 SHA-256 校验和，用于验证文件完整性
}

/**
 * 文档服务类
 */
export class DocumentService {
  private repository: KnowledgeRepository;
  private parserFactory: DocumentParserFactory;
  private uploadDir: string;
  private fileServiceAdapter: FileServiceAdapter;
  private fallbackEnabled: boolean;
  private verification: DocumentVerification;

  constructor(
    private pool: Pool,
    uploadDir = "./data/uploads",
  ) {
    this.repository = new KnowledgeRepository(pool);
    this.parserFactory = createParserFactory();
    // 转换为绝对路径（兼容 Windows 和 Unix）
    const path = require('path');
    this.uploadDir = path.isAbsolute(uploadDir) ? uploadDir : join(process.cwd(), uploadDir);

    // 初始化文件服务适配器
    this.fileServiceAdapter = new FileServiceAdapter({
      baseURL: process.env.FILE_SERVICE_URL || "http://localhost:8914",
      timeout: parseInt(process.env.FILE_SERVICE_TIMEOUT || "30000"),
      retryCount: parseInt(process.env.FILE_SERVICE_RETRY_COUNT || "3"),
    });

    // 是否启用降级模式
    this.fallbackEnabled = process.env.FILE_SERVICE_FALLBACK === "true";

    // 初始化验证器
    this.verification = new DocumentVerification(pool, this.uploadDir);

    // 确保上传目录存在
    if (!existsSync(this.uploadDir)) {
      mkdirSync(this.uploadDir, { recursive: true });
    }

    // 记录初始化信息
    const logger = getKnowledgeLogger();
    logger.info('文档服务已初始化', {
      uploadDir: this.uploadDir,
      fileServiceURL: process.env.FILE_SERVICE_URL || "http://localhost:8914",
      fallbackEnabled: this.fallbackEnabled,
    });
  }

  /**
   * 上传单个文档
   */
  async uploadDocument(options: UploadOptions): Promise<Document> {
    let { datasetId, file, filename, metadata, clientChecksum } = options;
    const logger = getKnowledgeLogger();
    let documentId = "";

    try {
      // 阶段1: 开始上传
      logger.info("开始上传文档", { filename, datasetId, hasClientChecksum: !!clientChecksum });

      // 验证知识库是否存在
      const dataset = await this.repository.getDataset(datasetId);
      if (!dataset) {
        throw new Error(`Dataset not found: ${datasetId}`);
      }

      // 获取文件内容
      logger.startTimer("upload");
      
      // 调试：记录原始文件信息
      logger.info("读取文件内容", {
        filename,
        fileType: typeof file,
        fileSize: file.size,
        fileConstructor: file.constructor.name,
      });
      
      const buffer = Buffer.from(await file.arrayBuffer());
      const uploadMetrics = logger.endTimer("upload");
      
      // 调试：记录读取后的信息
      logger.info("文件内容读取完成", {
        filename,
        bufferLength: buffer.length,
        originalFileSize: file.size,
        sizeMismatch: buffer.length !== file.size,
      });
      
      // 计算服务端哈希
      logger.startTimer("checksum");
      const contentHash = this.calculateHash(buffer);
      const checksumMetrics = logger.endTimer("checksum");
      
      // 校验文件完整性
      if (clientChecksum) {
        if (clientChecksum.toLowerCase() !== contentHash.toLowerCase()) {
          const error = new Error(
            `文件完整性校验失败: 客户端=${clientChecksum.substring(0, 8)}..., 服务端=${contentHash.substring(0, 8)}...`
          );
          logger.error("文件完整性校验失败", {
            filename,
            clientChecksum: clientChecksum.substring(0, 16),
            serverChecksum: contentHash.substring(0, 16),
            fileSize: buffer.length,
          });
          throw error;
        }
        logger.info("文件完整性校验通过", {
          filename,
          checksum: contentHash.substring(0, 16),
          fileSize: buffer.length,
          checksumDuration: checksumMetrics.duration,
        });
      } else {
        logger.info("未提供客户端校验和，跳过完整性校验", {
          filename,
          serverChecksum: contentHash.substring(0, 16),
        });
      }

      // 检查文件是否已存在
      const existingDocs = await this.repository.listDocuments(datasetId);
      const duplicate = existingDocs.find(
        (doc) => doc.contentHash === contentHash,
      );
      if (duplicate) {
        logger.info("文档已存在", { documentId: duplicate.id, filename });
        return duplicate;
      }

      // 获取文件类型
      const fileType = this.getFileExtension(filename);

      // 检查是否支持该文件类型
      if (!this.parserFactory.isSupported(fileType)) {
        throw new Error(`Unsupported file type: ${fileType}`);
      }

      // 阶段2: 保存文件（使用分级存储）
      logger.startTimer("save");

      // 先创建文档记录以获取 documentId
      const tempDocument = await this.repository.createDocument({
        datasetId,
        filename: filename, // 临时使用原始文件名
        originalFilename: filename,
        fileType,
        fileSize: buffer.length,
        contentHash,
        metadata,
      });

      documentId = tempDocument.id;

      // 获取用户 ID（从 dataset 的 owner_id）
      const userId = dataset.ownerId;

      // 生成分级存储路径
      const storagePath = this.getStoragePath(userId, datasetId, documentId);

      // 确保存储目录存在
      if (!existsSync(storagePath)) {
        mkdirSync(storagePath, { recursive: true });
      }

      // 保存原始文件：original.{ext}
      const originalFilePath = join(storagePath, `original.${fileType}`);
      writeFileSync(originalFilePath, buffer);
      
      // 验证保存后的文件完整性
      logger.startTimer("verify-save");
      const savedBuffer = readFileSync(originalFilePath);
      const savedHash = this.calculateHash(savedBuffer);
      const verifyMetrics = logger.endTimer("verify-save");
      
      if (savedHash !== contentHash) {
        // 保存失败，删除文件和数据库记录
        try {
          unlinkSync(originalFilePath);
          await this.repository.deleteDocument(documentId);
        } catch (cleanupError) {
          logger.error("清理失败的文件时出错", { error: cleanupError });
        }
        
        const error = new Error(
          `文件保存后校验失败: 原始=${contentHash.substring(0, 8)}..., 保存后=${savedHash.substring(0, 8)}...`
        );
        logger.error("文件保存后校验失败", {
          filename,
          originalHash: contentHash.substring(0, 16),
          savedHash: savedHash.substring(0, 16),
          originalSize: buffer.length,
          savedSize: savedBuffer.length,
        });
        throw error;
      }
      
      logger.info("文件保存后校验通过", {
        filename,
        checksum: savedHash.substring(0, 16),
        fileSize: savedBuffer.length,
        verifyDuration: verifyMetrics.duration,
      });

      // 更新文档记录中的 filename（存储相对路径）
      const relativeFilePath = join(userId, datasetId, new Date().toISOString().split('T')[0], documentId, `original.${fileType}`);
      await this.pool.query(
        'UPDATE knowledge_documents SET filename = $1 WHERE id = $2',
        [relativeFilePath, documentId]
      );

      // 上传到独立文件服务
      let fileId: string | undefined;
      try {
        fileId = await this.fileServiceAdapter.uploadFile(buffer, filename, {
          topicId: datasetId,
        });
        logger.info("已上传到独立文件服务", { fileId });

        // 更新 metadata
        if (!metadata) metadata = {};
        metadata.fileId = fileId;
        metadata.storageType = "file-service";

        await this.pool.query(
          'UPDATE knowledge_documents SET metadata = $1 WHERE id = $2',
          [JSON.stringify(metadata), documentId]
        );
      } catch (fileServiceError: any) {
        logger.warn("上传到独立文件服务失败，降级为本地存储", {
          error: fileServiceError.message,
        });
        // 不中断流程，仅记录错误
      }

      const saveMetrics = logger.endTimer("save");

      // 获取更新后的文档记录
      const document = await this.repository.getDocument(documentId);
      if (!document) {
        throw new Error("Failed to retrieve document after creation");
      }

      // 发送上传完成进度
      progressManager.sendProgress(
        documentId,
        "upload",
        "complete",
        `文件上传完成: ${filename}`,
        {
          duration: uploadMetrics.duration,
          metadata: { fileSize: buffer.length, fileType },
        },
      );

      // 发送保存完成进度
      progressManager.sendProgress(
        documentId,
        "save",
        "complete",
        "文件保存成功",
        {
          duration: saveMetrics.duration,
          metadata: { filePath: relativeFilePath },
        },
      );

      logger.info("文档上传成功", {
        documentId,
        filename,
        fileSize: buffer.length,
        uploadDuration: uploadMetrics.duration,
        saveDuration: saveMetrics.duration,
        storagePath: relativeFilePath,
      });

      // 异步处理文档（传递绝对路径）
      this.processDocument(
        document.id,
        datasetId,
        originalFilePath,
        dataset.indexingConfig,
      ).catch((error) => {
        logger.error("文档处理失败", {
          documentId: document.id,
          error: error.message,
          stack: error.stack,
        });
        progressManager.sendProgress(
          document.id,
          "error",
          "error",
          `处理失败: ${error.message}`,
        );
        this.repository.updateDocumentStatus(
          document.id,
          "failed",
          error.message,
        );
      });

      return document;
    } catch (error: any) {
      logger.error("文档上传失败", {
        filename,
        error: error.message,
        stack: error.stack,
      });
      if (documentId) {
        progressManager.sendProgress(
          documentId,
          "error",
          "error",
          `上传失败: ${error.message}`,
        );
      }
      throw error;
    }
  }

  /**
   * 从内容创建文档 (用于数据源同步)
   */
  async createDocumentFromContent(
    datasetId: string,
    content: string,
    filename: string,
    metadata?: Record<string, any>,
  ): Promise<Document> {
    const logger = getKnowledgeLogger();

    // 验证知识库是否存在
    const dataset = await this.repository.getDataset(datasetId);
    if (!dataset) {
      throw new Error(`Dataset not found: ${datasetId}`);
    }

    const buffer = Buffer.from(content, "utf-8");
    const contentHash = this.calculateHash(buffer);

    // 检查文件是否已存在
    const existingDocs = await this.repository.listDocuments(datasetId);
    const duplicate = existingDocs.find(
      (doc) => doc.contentHash === contentHash,
    );

    // 如果存在且文件名相同，可能是更新
    if (duplicate) {
      if (duplicate.originalFilename === filename) {
        logger.info('文档已存在，返回现有文档', { documentId: duplicate.id, filename });
        return duplicate;
      }
    }

    const fileType = this.getFileExtension(filename) || "txt";

    // 先创建文档记录以获取 documentId
    const tempDocument = await this.repository.createDocument({
      datasetId,
      filename: filename, // 临时使用原始文件名
      originalFilename: filename,
      fileType,
      fileSize: buffer.length,
      contentHash,
      metadata,
    });

    const documentId = tempDocument.id;

    // 获取用户 ID（从 dataset 的 owner_id）
    const userId = dataset.ownerId;

    // 生成分级存储路径
    const storagePath = this.getStoragePath(userId, datasetId, documentId);

    // 确保存储目录存在
    if (!existsSync(storagePath)) {
      mkdirSync(storagePath, { recursive: true });
    }

    // 保存原始文件：original.{ext}
    const originalFilePath = join(storagePath, `original.${fileType}`);
    writeFileSync(originalFilePath, buffer);

    // 更新文档记录中的 filename（存储相对路径）
    const relativeFilePath = join(userId, datasetId, new Date().toISOString().split('T')[0], documentId, `original.${fileType}`);
    await this.pool.query(
      'UPDATE knowledge_documents SET filename = $1 WHERE id = $2',
      [relativeFilePath, documentId]
    );

    // 获取更新后的文档记录
    const document = await this.repository.getDocument(documentId);
    if (!document) {
      throw new Error("Failed to retrieve document after creation");
    }

    logger.info('从内容创建文档成功', {
      documentId,
      filename,
      fileSize: buffer.length,
      storagePath: relativeFilePath,
    });

    // 异步处理文档（传递绝对路径）
    this.processDocument(
      document.id,
      datasetId,
      originalFilePath,
      dataset.indexingConfig,
    ).catch((error) => {
      logger.error('文档处理失败', {
        documentId: document.id,
        error: error.message,
      });
      this.repository.updateDocumentStatus(
        document.id,
        "failed",
        error.message,
      );
    });

    return document;
  }
  async batchUpload(
    datasetId: string,
    files: Array<{ file: File | Blob; filename: string; clientChecksum?: string }>,
  ): Promise<BatchUploadResult> {
    const batchId = crypto.randomUUID();
    const documents: Document[] = [];
    const errors: Array<{ filename: string; error: string }> = [];

    for (const { file, filename, clientChecksum } of files) {
      try {
        const doc = await this.uploadDocument({
          datasetId,
          file,
          filename,
          metadata: { batchId },
          clientChecksum, // 传递客户端校验和
        });
        documents.push(doc);
      } catch (error: any) {
        errors.push({
          filename,
          error: error.message,
        });
      }
    }

    return {
      batchId,
      documents,
      successful: documents.length,
      failed: errors.length,
      errors,
    };
  }

  /**
   * 处理文档
   */
  private async processDocument(
    documentId: string,
    datasetId: string,
    filePath: string,
    indexingConfig: any,
  ): Promise<void> {
    const logger = getKnowledgeLogger();
    logger.setContext({ documentId, datasetId, operation: "process_document" });

    const startTime = Date.now();

    try {
      // 更新状态为处理中
      await this.repository.updateDocumentStatus(documentId, "processing");

      // 获取文档信息
      const document = await this.repository.getDocument(documentId);
      if (!document) {
        throw new Error("Document not found");
      }

      progressManager.sendProgress(
        documentId,
        "parse",
        "start",
        `开始处理文档: ${document.originalFilename}`,
        {
          metadata: {
            filename: document.originalFilename,
            fileType: document.fileType,
            fileSize: document.fileSize,
          },
        },
      );

      // 阶段3: 解析文档
      progressManager.sendProgress(
        documentId,
        "parse",
        "progress",
        `正在解析 ${document.fileType.toUpperCase()} 文件...`,
      );

      logger.startTimer("parse");
      const parser = this.parserFactory.getParser(document.fileType);
      if (!parser) {
        throw new Error(`不支持的文件类型: ${document.fileType}`);
      }

      let parsed;
      try {
        parsed = await parser.parse(filePath);
      } catch (parseError: any) {
        throw new Error(`文件解析失败: ${parseError.message}`);
      }

      const parseMetrics = logger.endTimer("parse");

      progressManager.sendProgress(
        documentId,
        "parse",
        "complete",
        `文档解析完成 (${parseMetrics.duration}ms)`,
        {
          duration: parseMetrics.duration,
          metadata: {
            pageCount: parsed.metadata?.pageCount,
            wordCount: parsed.metadata?.wordCount,
            contentLength: parsed.content?.length,
          },
        },
      );

      logger.info("文档解析完成", {
        documentId,
        ...parseMetrics,
        pageCount: parsed.metadata?.pageCount,
      });

      // 阶段3.5: 保存 Markdown 文件
      progressManager.sendProgress(
        documentId,
        "markdown",
        "start",
        "开始生成 Markdown 文件...",
      );

      logger.startTimer("markdown");

      // 使用分级存储路径保存 Markdown 文件
      // 从 document.filename 中提取存储路径信息
      // Windows 使用反斜杠，Unix 使用正斜杠，统一处理
      const filenameParts = document.filename.replace(/\\/g, '/').split('/');
      if (filenameParts.length >= 4) {
        // filename 格式：userId/datasetId/date/documentId/original.ext
        const userId = filenameParts[0];
        const datasetId = filenameParts[1];
        const date = filenameParts[2];
        const docId = filenameParts[3];

        const storagePath = join(this.uploadDir, userId, datasetId, date, docId);
        const mdFilePath = join(storagePath, 'content.md');

        try {
          // 生成 Markdown 格式内容
          let mdContent = `# ${document.originalFilename}\n\n`;
          mdContent += `> 文档类型: ${document.fileType.toUpperCase()}\n`;
          mdContent += `> 文件大小: ${(document.fileSize / 1024).toFixed(2)} KB\n`;
          mdContent += `> 处理时间: ${new Date().toISOString()}\n\n`;
          mdContent += `---\n\n`;
          mdContent += parsed.content;

          writeFileSync(mdFilePath, mdContent, 'utf-8');

          const mdMetrics = logger.endTimer("markdown");

          progressManager.sendProgress(
            documentId,
            "markdown",
            "complete",
            `Markdown 文件生成完成 (${mdMetrics.duration}ms)`,
            {
              duration: mdMetrics.duration,
              metadata: { mdFilePath: join(userId, datasetId, date, docId, 'content.md') },
            },
          );

          logger.info("Markdown 文件生成完成", {
            documentId,
            mdFilePath,
            ...mdMetrics,
          });
        } catch (mdError: any) {
          logger.warn("Markdown 文件生成失败", {
            documentId,
            error: mdError.message,
          });
          // MD 文件生成失败不中断流程
          progressManager.sendProgress(
            documentId,
            "markdown",
            "progress",
            `⚠️ Markdown 文件生成失败: ${mdError.message}`,
          );
        }
      } else {
        logger.error("文档文件名格式错误，无法生成 Markdown", {
          documentId,
          filename: document.filename,
        });
      }

      // 阶段4: 分块文档
      progressManager.sendProgress(
        documentId,
        "chunk",
        "start",
        "开始文档分块...",
      );

      logger.startTimer("chunk");

      // 读取结构化 Markdown 文件
      let markdownContent = parsed.content; // 默认使用原始内容
      const chunkFilenameParts = document.filename.split('/');
      if (chunkFilenameParts.length >= 4) {
        const userId = chunkFilenameParts[0];
        const datasetId = chunkFilenameParts[1];
        const date = chunkFilenameParts[2];
        const docId = chunkFilenameParts[3];
        const storagePath = join(this.uploadDir, userId, datasetId, date, docId);
        const mdFilePath = join(storagePath, 'content.md');

        if (existsSync(mdFilePath)) {
          try {
            markdownContent = readFileSync(mdFilePath, 'utf-8');
            logger.info("使用结构化 Markdown 进行分片", {
              documentId,
              mdFilePath,
              contentLength: markdownContent.length,
            });
          } catch (readError: any) {
            logger.warn("读取 Markdown 文件失败，使用原始内容", {
              documentId,
              error: readError.message,
            });
          }
        } else {
          logger.warn("Markdown 文件不存在，使用原始内容", {
            documentId,
            mdFilePath,
          });
        }
      }

      // 使用语义分片器
      const semanticChunker = createSemanticChunker();

      progressManager.sendProgress(
        documentId,
        "chunk",
        "progress",
        `使用语义分片算法 (块大小: ${indexingConfig.chunkSize || 512}, 重叠: ${indexingConfig.chunkOverlap || 50})...`,
      );

      let chunks;
      try {
        chunks = await semanticChunker.chunk(markdownContent, {
          chunkSize: indexingConfig.chunkSize || 512,
          chunkOverlap: indexingConfig.chunkOverlap || 50,
          maxChunkSize: indexingConfig.maxChunkSize || 2048,
          preserveStructure: true,
        });
      } catch (chunkError: any) {
        throw new Error(`文档分块失败: ${chunkError.message}`);
      }

      // 检查是否生成了分块
      if (chunks.length === 0) {
        throw new Error('文档分块失败：未生成任何分块，可能是文档内容为空或解析失败');
      }

      // 保存文档块（包含 page_references）
      const chunkRecords = chunks.map((chunk) => ({
        documentId,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        contentHash: this.calculateHash(Buffer.from(chunk.content)),
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
        chunkType: chunk.chunkType,
        metadata: chunk.metadata,
        tokenCount: DocumentChunker.estimateTokenCount(chunk.content),
        pageReferences: chunk.metadata.pageReferences, // 添加页面引用
      }));

      progressManager.sendProgress(
        documentId,
        "chunk",
        "progress",
        `正在保存 ${chunks.length} 个文档块到数据库...`,
      );

      try {
        await this.repository.createChunks(chunkRecords);
      } catch (dbError: any) {
        throw new Error(`保存文档块失败: ${dbError.message}`);
      }

      const chunkMetrics = logger.endTimer("chunk");

      progressManager.sendProgress(
        documentId,
        "chunk",
        "complete",
        `文档分块完成，共 ${chunks.length} 个块 (${chunkMetrics.duration}ms)`,
        {
          duration: chunkMetrics.duration,
          metadata: { chunkCount: chunks.length },
        },
      );

      logger.info("文档分块完成", {
        documentId,
        chunkCount: chunks.length,
        ...chunkMetrics,
      });

      // 阶段5: 生成向量嵌入（如果启用）
      if (indexingConfig.enableVector) {
        try {
          await this.generateEmbeddings(
            chunkRecords,
            indexingConfig.vectorModel || "text-embedding-ada-002",
            documentId,
            datasetId,
          );
        } catch (embedError: any) {
          // 向量生成失败不中断流程，已在 generateEmbeddings 中处理
          logger.warn("向量嵌入生成失败，继续处理", {
            documentId,
            error: embedError.message,
          });
        }
      } else {
        progressManager.sendProgress(
          documentId,
          "embed",
          "progress",
          "⏭️ 向量搜索未启用，跳过嵌入生成",
        );
      }

      // 阶段6: 创建 PageIndex 条目 (如果启用)
      if (indexingConfig.enablePageIndex) {
        progressManager.sendProgress(
          documentId,
          "index",
          "start",
          "开始创建 PageIndex 索引...",
        );

        try {
          // 基于 MD 文件生成 PageIndex
          // 构建正确的 content.md 路径
          const filenameParts = document.filename.split(/[\\\/]/);
          const userId = filenameParts[0];
          const datasetId = filenameParts[1];
          const date = filenameParts[2];
          const docId = filenameParts[3];
          const storagePath = join(this.uploadDir, userId, datasetId, date, docId);
          const mdFilePath = join(storagePath, 'content.md');

          await this.createPageIndexFromMarkdown(documentId, mdFilePath, parsed);

          progressManager.sendProgress(
            documentId,
            "index",
            "complete",
            "PageIndex 索引创建完成",
          );
        } catch (indexError: any) {
          logger.error("PageIndex 创建失败", {
            documentId,
            error: indexError.message,
          });

          progressManager.sendProgress(
            documentId,
            "index",
            "error",
            `PageIndex 创建失败: ${indexError.message}`,
            { metadata: { error: indexError.message } },
          );

          // PageIndex 失败不中断流程
          progressManager.sendProgress(
            documentId,
            "index",
            "progress",
            "⚠️ PageIndex 创建失败，文档将继续处理但 PageIndex 搜索不可用",
          );
        }
      } else {
        progressManager.sendProgress(
          documentId,
          "index",
          "progress",
          "⏭️ PageIndex 未启用，跳过索引创建",
        );
      }

      // 更新文档状态为完成
      await this.repository.updateDocumentStatus(
        documentId,
        "completed",
        undefined,
        parsed.metadata,
        chunks.length,
      );

      const totalTime = Date.now() - startTime;

      // 阶段7: 处理完成
      progressManager.sendProgress(
        documentId,
        "complete",
        "complete",
        `✅ 文档处理完成！总耗时 ${(totalTime / 1000).toFixed(2)}秒`,
        {
          duration: totalTime,
          metadata: {
            chunkCount: chunks.length,
            pageCount: parsed.metadata?.pageCount,
            wordCount: parsed.metadata?.wordCount,
            totalTime,
          },
        },
      );

      logger.info("文档处理成功", {
        documentId,
        chunkCount: chunks.length,
        totalTime,
      });

      // 阶段8: 验证文档处理结果
      progressManager.sendProgress(
        documentId,
        "verify",
        "start",
        "开始验证文档处理结果...",
      );

      try {
        const verificationResult = await this.verification.verify(documentId);

        if (verificationResult.success) {
          progressManager.sendProgress(
            documentId,
            "verify",
            "complete",
            "✅ 文档处理验证成功！所有检查项均通过",
            {
              metadata: {
                checks: verificationResult.checks,
                details: verificationResult.details,
              },
            },
          );
        } else {
          progressManager.sendProgress(
            documentId,
            "verify",
            "progress",
            `⚠️ 部分验证项未通过: ${verificationResult.errors.join(', ')}`,
            {
              metadata: {
                checks: verificationResult.checks,
                errors: verificationResult.errors,
              },
            },
          );
        }
      } catch (verifyError: any) {
        logger.error("文档验证失败", {
          documentId,
          error: verifyError.message,
        });
        progressManager.sendProgress(
          documentId,
          "verify",
          "error",
          `验证过程出错: ${verifyError.message}`,
        );
      }
    } catch (error: any) {
      const totalTime = Date.now() - startTime;

      logger.error("文档处理失败", {
        documentId,
        error: error.message,
        stack: error.stack,
        totalTime,
      });

      // 发送详细的错误信息
      progressManager.sendProgress(
        documentId,
        "error",
        "error",
        `❌ 处理失败: ${error.message}`,
        {
          duration: totalTime,
          metadata: {
            error: error.message,
            errorType: error.name,
            stack: error.stack?.split("\n").slice(0, 5).join("\n"),
            totalTime,
          },
        },
      );

      await this.repository.updateDocumentStatus(
        documentId,
        "failed",
        error.message,
      );

      throw error;
    }
  }

  /**
   * 基于 Markdown 文件创建 PageIndex
   */
  private async createPageIndexFromMarkdown(
    documentId: string,
    mdFilePath: string,
    parsed: any,
  ): Promise<void> {
    const logger = getKnowledgeLogger();

    try {
      // 读取 MD 文件
      if (!existsSync(mdFilePath)) {
        throw new Error(`Markdown 文件不存在: ${mdFilePath}`);
      }

      const mdContent = readFileSync(mdFilePath, 'utf-8');

      // 解析 Markdown 结构
      const sections = this.parseMarkdownStructure(mdContent);

      logger.info("Markdown 结构解析完成", {
        documentId,
        mdFilePath,
        totalSections: sections.length,
        sectionTypes: sections.reduce((acc, s) => {
          acc[s.type] = (acc[s.type] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
        firstFewSections: sections.slice(0, 5).map(s => ({
          type: s.type,
          level: s.level,
          content: s.content.substring(0, 50)
        }))
      });

      if (sections.length === 0) {
        logger.warn("Markdown 文件无结构信息，跳过 PageIndex 创建", {
          documentId,
          mdFilePath,
        });
        return;
      }

      // 创建 PageIndex 条目
      const entries = sections.map(section => ({
        documentId,
        sectionPath: section.path,
        content: section.content,
        structureType: section.type,
        semanticTags: this.extractSemanticTags(section.content),
        metadata: {
          level: section.level,
          lineNumber: section.lineNumber,
        },
      }));

      if (entries.length > 0) {
        await this.repository.createPageIndexEntries(entries);
        logger.info("基于 Markdown 创建 PageIndex 成功", {
          documentId,
          entryCount: entries.length,
        });
      }
    } catch (error: any) {
      logger.error("基于 Markdown 创建 PageIndex 失败", {
        documentId,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 解析 Markdown 结构
   */
  private parseMarkdownStructure(mdContent: string): Array<{
    path: string[];
    content: string;
    type: string;
    level: number;
    lineNumber: number;
  }> {
    const sections: Array<{
      path: string[];
      content: string;
      type: string;
      level: number;
      lineNumber: number;
    }> = [];

    // 跳过文档开头的元数据部分（如果存在）
    let contentToProcess = mdContent;
    const metadataEndIndex = mdContent.indexOf('---\n', 10);
    if (metadataEndIndex > 0) {
      contentToProcess = mdContent.substring(metadataEndIndex + 4);
    }

    // 处理 Windows 换行符，统一为 Unix 格式
    contentToProcess = contentToProcess.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    const lines = contentToProcess.split('\n');
    const headingStack: Array<{ level: number; title: string }> = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // 匹配标题 (# 开头)
      const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const title = headingMatch[2].trim();

        // 更新标题栈
        while (headingStack.length > 0 && headingStack[headingStack.length - 1].level >= level) {
          headingStack.pop();
        }
        headingStack.push({ level, title });

        // 构建路径
        const path = headingStack.map(h => h.title);

        sections.push({
          path,
          content: title,
          type: 'section',
          level,
          lineNumber: i + 1,
        });
      }

      // 匹配列表项
      else if (line.match(/^[\s]*[-*+]\s+(.+)$/)) {
        const content = line.trim();
        const path = [...headingStack.map(h => h.title), '列表项'];

        sections.push({
          path,
          content,
          type: 'list',
          level: headingStack.length + 1,
          lineNumber: i + 1,
        });
      }

      // 匹配段落 (非空行且不是特殊格式)
      else if (line.trim().length > 0 && !line.match(/^[>#\-*+`|]/)) {
        const content = line.trim();
        if (content.length > 20) { // 只索引较长的段落
          const path = [...headingStack.map(h => h.title), '段落'];

          sections.push({
            path,
            content: content.substring(0, 200), // 限制长度
            type: 'paragraph',
            level: headingStack.length + 1,
            lineNumber: i + 1,
          });
        }
      }
    }

    return sections;
  }

  /**
   * 创建 PageIndex 条目
   * 优先使用文件服务，如果失败则降级到本地实现
   */
  private async createPageIndexEntries(
    documentId: string,
    parsed: any,
  ): Promise<void> {
    const logger = getKnowledgeLogger();

    // 尝试使用文件服务
    try {
      await this.createPageIndexWithFileService(documentId, parsed);
      logger.info("使用文件服务创建 PageIndex 成功", { documentId });
      return;
    } catch (error: any) {
      logger.error("文件服务 PageIndex 创建失败", {
        documentId,
        error: error.message,
      });

      // 如果启用降级模式，使用本地实现
      if (this.fallbackEnabled) {
        logger.warn("降级到本地 PageIndex 实现", { documentId });
        await this.createPageIndexEntriesLocal(documentId, parsed);
      } else {
        throw error;
      }
    }
  }

  /**
   * 使用文件服务创建 PageIndex
   */
  private async createPageIndexWithFileService(
    documentId: string,
    parsed: any,
  ): Promise<void> {
    const logger = getKnowledgeLogger();

    // 注意：这里需要文件服务的 fileId
    // 由于当前实现中文档是直接保存到本地的，我们需要先上传到文件服务
    // 这个逻辑应该在 uploadDocument 方法中处理
    // 这里假设文档元数据中已经包含了 fileServiceId

    const document = await this.repository.getDocument(documentId);
    if (!document) {
      throw new Error("Document not found");
    }

    // 检查是否有文件服务 ID
    const fileServiceId = document.metadata?.fileServiceId;
    if (!fileServiceId) {
      throw new Error("文档未上传到文件服务，无法使用文件服务 PageIndex");
    }

    // 调用文件服务构建 PageIndex
    await this.fileServiceAdapter.buildPageIndex(fileServiceId);

    logger.info("文件服务 PageIndex 构建完成", {
      documentId,
      fileServiceId,
    });
  }

  /**
   * 本地 PageIndex 实现（降级方案）
   */
  private async createPageIndexEntriesLocal(
    documentId: string,
    parsed: any,
  ): Promise<void> {
    const entries = [];

    for (const section of parsed.structure.sections) {
      entries.push({
        documentId,
        sectionPath: this.buildSectionPath(section),
        content: section.title,
        structureType: "section",
        semanticTags: this.extractSemanticTags(section.title),
        metadata: {
          level: section.level,
        },
      });
    }

    if (entries.length > 0) {
      await this.repository.createPageIndexEntries(entries);
    }
  }

  /**
   * 构建章节路径
   */
  private buildSectionPath(section: any): string[] {
    const path = [section.title];

    // 如果有父章节,递归构建路径
    if (section.parent) {
      path.unshift(...this.buildSectionPath(section.parent));
    }

    return path;
  }

  /**
   * 提取语义标签
   */
  private extractSemanticTags(text: string): string[] {
    const tags: string[] = [];

    // 简单的关键词提取
    const words = text.toLowerCase().split(/\s+/);
    const stopWords = new Set([
      "the",
      "a",
      "an",
      "and",
      "or",
      "but",
      "in",
      "on",
      "at",
      "to",
      "for",
    ]);

    for (const word of words) {
      if (word.length > 3 && !stopWords.has(word)) {
        tags.push(word);
      }
    }

    return tags.slice(0, 5); // 最多5个标签
  }

  /**
   * 生成向量嵌入并存储到 LanceDB
   */
  private async generateEmbeddings(
    chunkRecords: Array<{ id?: string; content: string }>,
    model: string,
    documentId: string,
    datasetId: string,
  ): Promise<void> {
    const logger = getKnowledgeLogger();
    const totalChunks = chunkRecords.length;

    try {
      // 发送开始进度
      progressManager.sendProgress(
        documentId,
        "embed",
        "start",
        `开始生成向量嵌入 (共 ${totalChunks} 个块)`,
        { metadata: { totalChunks, model } },
      );

      // 动态导入服务
      const { getEmbeddingService } = await import("./embedding-service");
      const { getVectorStore } = await import("./vector-store-factory");

      const embeddingService = getEmbeddingService();
      const vectorStore = getVectorStore();

      // 批量生成嵌入（分批处理，避免超时）
      const BATCH_SIZE = 10;
      const allVectorRecords: any[] = [];

      for (let i = 0; i < chunkRecords.length; i += BATCH_SIZE) {
        const batch = chunkRecords.slice(i, i + BATCH_SIZE);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(chunkRecords.length / BATCH_SIZE);

        try {
          // 发送批次进度
          progressManager.sendProgress(
            documentId,
            "embed",
            "progress",
            `正在处理第 ${batchNum}/${totalBatches} 批 (${i + 1}-${Math.min(i + BATCH_SIZE, totalChunks)}/${totalChunks})`,
            {
              progress: Math.round((i / totalChunks) * 100),
              metadata: {
                currentBatch: batchNum,
                totalBatches,
                processedChunks: i,
                totalChunks,
              },
            },
          );

          const texts = batch.map((chunk) => chunk.content);
          // 使用超时和重试机制（Ollama 首次调用可能较慢）
          const embeddings = await embeddingService.embedBatch(texts, {
            timeout: 90000, // 90秒超时（Ollama 首次加载模型需要时间）
            maxRetries: 2, // 最多重试2次
            retryDelay: 2000, // 重试延迟2秒
          });

          // 准备 LanceDB 向量数据
          const vectorRecords = batch.map((chunk, index) => ({
            chunk_id: chunk.id!,
            document_id: documentId,
            dataset_id: datasetId,
            content: chunk.content,
            vector: embeddings[index].embedding,
            model: model,
            created_at: Date.now(),
          }));

          allVectorRecords.push(...vectorRecords);

          logger.info(`批次 ${batchNum}/${totalBatches} 嵌入生成完成`, {
            documentId,
            batchSize: batch.length,
            totalProcessed: i + batch.length,
          });
        } catch (batchError: any) {
          logger.error(`批次 ${batchNum} 嵌入生成失败`, {
            documentId,
            error: batchError.message,
            batchNum,
            totalBatches,
          });

          // 发送批次错误进度
          progressManager.sendProgress(
            documentId,
            "embed",
            "progress",
            `⚠️ 批次 ${batchNum} 失败: ${batchError.message}，继续处理下一批...`,
            {
              metadata: {
                error: batchError.message,
                failedBatch: batchNum,
              },
            },
          );

          // 继续处理下一批，不中断整个流程
          continue;
        }
      }

      // 存储到 LanceDB
      if (allVectorRecords.length > 0) {
        progressManager.sendProgress(
          documentId,
          "embed",
          "progress",
          `正在保存 ${allVectorRecords.length} 个向量到数据库...`,
          { metadata: { vectorCount: allVectorRecords.length } },
        );

        await vectorStore.addVectors(allVectorRecords);

        progressManager.sendProgress(
          documentId,
          "embed",
          "complete",
          `向量嵌入生成完成 (${allVectorRecords.length}/${totalChunks})`,
          {
            metadata: {
              successCount: allVectorRecords.length,
              totalChunks,
              model,
            },
          },
        );

        logger.info("向量嵌入生成并存储完成", {
          documentId,
          vectorCount: allVectorRecords.length,
          totalChunks,
        });
      } else {
        throw new Error("所有批次的嵌入生成都失败了");
      }
    } catch (error: any) {
      logger.error("向量嵌入生成失败", {
        documentId,
        error: error.message,
        stack: error.stack,
      });

      // 发送详细错误信息
      progressManager.sendProgress(
        documentId,
        "embed",
        "error",
        `向量嵌入生成失败: ${error.message}`,
        {
          metadata: {
            error: error.message,
            errorType: error.name,
            stack: error.stack?.split("\n").slice(0, 3).join("\n"),
          },
        },
      );

      // 向量生成失败不应阻止文档处理，仅记录错误
      // 但要让用户知道向量搜索功能将不可用
      progressManager.sendProgress(
        documentId,
        "embed",
        "progress",
        "⚠️ 向量生成失败，文档将继续处理但向量搜索功能不可用",
        { metadata: { warning: true } },
      );
    }
  }

  /**
   * 获取文档列表
   */
  async listDocuments(
    datasetId: string,
    status?: ProcessingStatus,
  ): Promise<Document[]> {
    return this.repository.listDocuments(datasetId, status);
  }

  /**
   * 获取文档详情
   */
  async getDocument(id: string): Promise<Document | null> {
    return this.repository.getDocument(id);
  }

  /**
   * 删除文档
   */
  async deleteDocument(id: string): Promise<boolean> {
    return this.repository.deleteDocument(id);
  }

  /**
   * 重新处理文档
   */
  async reprocessDocument(id: string): Promise<void> {
    const document = await this.repository.getDocument(id);
    if (!document) {
      throw new Error("Document not found");
    }

    const dataset = await this.repository.getDataset(document.datasetId);
    if (!dataset) {
      throw new Error("Dataset not found");
    }

    const filePath = join(this.uploadDir, document.filename);
    await this.processDocument(
      id,
      document.datasetId,
      filePath,
      dataset.indexingConfig,
    );
  }

  /**
   * 生成分级存储路径
   * 格式：{uploadDir}/{userId}/{datasetId}/{date}/{documentId}/
   * @param userId 用户 ID
   * @param datasetId 知识库 ID
   * @param documentId 文档 ID
   * @returns 存储目录路径
   */
  private getStoragePath(userId: string, datasetId: string, documentId: string): string {
    const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    return join(this.uploadDir, userId, datasetId, date, documentId);
  }

  /**
   * 计算文件哈希
   */
  private calculateHash(buffer: Buffer): string {
    return crypto.createHash("sha256").update(buffer).digest("hex");
  }

  /**
   * 获取文件扩展名
   */
  private getFileExtension(filename: string): string {
    const parts = filename.split(".");
    return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : "";
  }
}
