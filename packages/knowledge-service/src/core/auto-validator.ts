/**
 * 自动验证器
 * 自动验证文档处理结果的完整性和正确性
 */

import { Pool } from "pg";
import { existsSync, statSync } from "fs";
import { join } from "path";
import { getKnowledgeLogger } from "./utils/knowledge-logger";

export interface ValidationCheck {
  name: string;
  passed: boolean;
  message: string;
  details?: any;
}

export interface ValidationResult {
  success: boolean;
  checks: ValidationCheck[];
  errors: string[];
  warnings: string[];
  details: Record<string, any>;
}

/**
 * 自动验证器类
 */
export class AutoValidator {
  private logger = getKnowledgeLogger();

  constructor(
    private pool: Pool,
    private uploadDir: string,
  ) {
    this.logger.info("自动验证器已初始化");
  }

  /**
   * 验证文档处理结果
   */
  async validate(documentId: string): Promise<ValidationResult> {
    const startTime = Date.now();
    this.logger.info("开始验证文档", { documentId });

    const checks: ValidationCheck[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];
    const details: Record<string, any> = {};

    try {
      // 获取文档信息
      const document = await this.getDocumentInfo(documentId);
      if (!document) {
        return {
          success: false,
          checks: [],
          errors: ["文档不存在"],
          warnings: [],
          details: {},
        };
      }

      details.document = {
        id: document.id,
        filename: document.filename,
        fileSize: document.file_size,
        processingStatus: document.processing_status,
      };

      // 1. Markdown 文件验证
      const markdownCheck = await this.validateMarkdownFile(document);
      checks.push(markdownCheck);
      if (!markdownCheck.passed) {
        errors.push(markdownCheck.message);
      }

      // 2. 分片数量验证
      const chunkCheck = await this.validateChunkCount(document);
      checks.push(chunkCheck);
      if (!chunkCheck.passed) {
        warnings.push(chunkCheck.message);
      }

      // 3. 页面引用验证
      const pageRefCheck = await this.validatePageReferences(documentId);
      checks.push(pageRefCheck);
      if (!pageRefCheck.passed) {
        errors.push(pageRefCheck.message);
      }

      // 4. 向量嵌入验证
      const embeddingCheck = await this.validateEmbeddings(documentId);
      checks.push(embeddingCheck);
      if (!embeddingCheck.passed) {
        errors.push(embeddingCheck.message);
      }

      // 5. PageIndex 条目验证
      const pageIndexCheck = await this.validatePageIndex(documentId);
      checks.push(pageIndexCheck);
      if (!pageIndexCheck.passed) {
        errors.push(pageIndexCheck.message);
      }

      // 6. 数据一致性验证
      const consistencyCheck = await this.validateDataConsistency(documentId);
      checks.push(consistencyCheck);
      if (!consistencyCheck.passed) {
        errors.push(consistencyCheck.message);
      }

      const duration = Date.now() - startTime;
      const success = errors.length === 0;

      this.logger.info("文档验证完成", {
        documentId,
        success,
        errorCount: errors.length,
        warningCount: warnings.length,
        duration,
      });

      return {
        success,
        checks,
        errors,
        warnings,
        details,
      };
    } catch (error: any) {
      this.logger.error("文档验证失败", {
        documentId,
        error: error.message,
      });

      return {
        success: false,
        checks,
        errors: [...errors, `验证过程出错: ${error.message}`],
        warnings,
        details,
      };
    }
  }

  /**
   * 获取文档信息
   */
  private async getDocumentInfo(documentId: string): Promise<any> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(
        `SELECT * FROM knowledge_documents WHERE id = $1`,
        [documentId],
      );
      return result.rows[0] || null;
    } catch (error: any) {
      // 如果是 UUID 格式错误，返回 null
      if (error.message.includes('invalid input syntax for type uuid')) {
        return null;
      }
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * 验证 Markdown 文件
   */
  private async validateMarkdownFile(document: any): Promise<ValidationCheck> {
    try {
      // 构建 Markdown 文件路径
      const markdownPath = this.getMarkdownPath(document);

      // 检查文件是否存在
      if (!existsSync(markdownPath)) {
        return {
          name: "Markdown 文件存在性",
          passed: false,
          message: "Markdown 文件不存在",
          details: { path: markdownPath },
        };
      }

      // 检查文件大小
      const stats = statSync(markdownPath);
      const minSize = document.file_size * 0.5; // 至少是原始文件的 50%

      if (stats.size < minSize) {
        return {
          name: "Markdown 文件完整性",
          passed: false,
          message: `Markdown 文件过小 (${stats.size} bytes < ${minSize} bytes)`,
          details: {
            actualSize: stats.size,
            expectedMinSize: minSize,
          },
        };
      }

      return {
        name: "Markdown 文件验证",
        passed: true,
        message: "Markdown 文件验证通过",
        details: {
          path: markdownPath,
          size: stats.size,
        },
      };
    } catch (error: any) {
      return {
        name: "Markdown 文件验证",
        passed: false,
        message: `验证失败: ${error.message}`,
      };
    }
  }

  /**
   * 验证分片数量
   */
  private async validateChunkCount(document: any): Promise<ValidationCheck> {
    const client = await this.pool.connect();
    try {
      // 获取实际分片数量
      const result = await client.query(
        `SELECT COUNT(*) as count FROM document_chunks WHERE document_id = $1`,
        [document.id],
      );

      const actualCount = parseInt(result.rows[0].count);

      // 计算预期分片数量范围
      // 假设 chunk_size = 500, 原始文本长度可以从 file_size 估算
      const estimatedTextLength = document.file_size * 2; // 粗略估算
      const chunkSize = 500;
      const expectedMin = Math.floor((estimatedTextLength / chunkSize) * 0.8);
      const expectedMax = Math.ceil((estimatedTextLength / chunkSize) * 1.5);

      if (actualCount < expectedMin || actualCount > expectedMax) {
        return {
          name: "分片数量合理性",
          passed: false,
          message: `分片数量异常 (${actualCount} 不在 [${expectedMin}, ${expectedMax}] 范围内)`,
          details: {
            actualCount,
            expectedMin,
            expectedMax,
          },
        };
      }

      return {
        name: "分片数量验证",
        passed: true,
        message: "分片数量合理",
        details: {
          actualCount,
          expectedMin,
          expectedMax,
        },
      };
    } finally {
      client.release();
    }
  }

  /**
   * 验证页面引用
   */
  private async validatePageReferences(documentId: string): Promise<ValidationCheck> {
    const client = await this.pool.connect();
    try {
      // 检查分片的页面引用
      const result = await client.query(
        `SELECT COUNT(*) as total,
                COUNT(CASE WHEN page_references IS NULL OR page_references = '{}' THEN 1 END) as empty
         FROM document_chunks 
         WHERE document_id = $1`,
        [documentId],
      );

      const total = parseInt(result.rows[0].total);
      const empty = parseInt(result.rows[0].empty);

      if (total === 0) {
        return {
          name: "页面引用验证",
          passed: false,
          message: "没有找到分片",
        };
      }

      if (empty > 0) {
        return {
          name: "页面引用完整性",
          passed: false,
          message: `${empty} 个分片缺少页面引用`,
          details: {
            total,
            empty,
          },
        };
      }

      return {
        name: "页面引用验证",
        passed: true,
        message: "所有分片都包含页面引用",
        details: {
          total,
          empty,
        },
      };
    } finally {
      client.release();
    }
  }

  /**
   * 验证向量嵌入
   */
  private async validateEmbeddings(documentId: string): Promise<ValidationCheck> {
    const client = await this.pool.connect();
    try {
      // 获取分片数量和嵌入数量
      const result = await client.query(
        `SELECT 
           (SELECT COUNT(*) FROM document_chunks WHERE document_id = $1) as chunk_count,
           (SELECT COUNT(*) FROM knowledge_embeddings e 
            JOIN document_chunks c ON c.id = e.chunk_id 
            WHERE c.document_id = $1) as embedding_count`,
        [documentId],
      );

      const chunkCount = parseInt(result.rows[0].chunk_count);
      const embeddingCount = parseInt(result.rows[0].embedding_count);

      if (chunkCount !== embeddingCount) {
        return {
          name: "向量嵌入完整性",
          passed: false,
          message: `嵌入数量不匹配 (${embeddingCount} != ${chunkCount})`,
          details: {
            chunkCount,
            embeddingCount,
          },
        };
      }

      return {
        name: "向量嵌入验证",
        passed: true,
        message: "向量嵌入完整",
        details: {
          chunkCount,
          embeddingCount,
        },
      };
    } finally {
      client.release();
    }
  }

  /**
   * 验证 PageIndex 条目
   */
  private async validatePageIndex(documentId: string): Promise<ValidationCheck> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(
        `SELECT COUNT(*) as count FROM page_index_entries WHERE document_id = $1`,
        [documentId],
      );

      const count = parseInt(result.rows[0].count);

      if (count === 0) {
        return {
          name: "PageIndex 条目数量",
          passed: false,
          message: "没有找到 PageIndex 条目",
        };
      }

      return {
        name: "PageIndex 验证",
        passed: true,
        message: `找到 ${count} 个 PageIndex 条目`,
        details: {
          count,
        },
      };
    } finally {
      client.release();
    }
  }

  /**
   * 验证数据一致性
   */
  private async validateDataConsistency(documentId: string): Promise<ValidationCheck> {
    const client = await this.pool.connect();
    try {
      const errors: string[] = [];

      // 检查 document → chunks 外键
      const chunksResult = await client.query(
        `SELECT COUNT(*) as count 
         FROM document_chunks 
         WHERE document_id = $1 AND document_id NOT IN (SELECT id FROM knowledge_documents)`,
        [documentId],
      );

      if (parseInt(chunksResult.rows[0].count) > 0) {
        errors.push("存在孤立的分片记录");
      }

      // 检查 chunks → embeddings 一对一
      const embeddingsResult = await client.query(
        `SELECT COUNT(*) as count 
         FROM document_chunks c
         LEFT JOIN knowledge_embeddings e ON e.chunk_id = c.id
         WHERE c.document_id = $1 AND e.chunk_id IS NULL`,
        [documentId],
      );

      if (parseInt(embeddingsResult.rows[0].count) > 0) {
        errors.push("存在没有嵌入的分片");
      }

      // 检查 document → pageindex 一对多
      const pageIndexResult = await client.query(
        `SELECT COUNT(*) as count 
         FROM page_index_entries 
         WHERE document_id = $1 AND document_id NOT IN (SELECT id FROM knowledge_documents)`,
        [documentId],
      );

      if (parseInt(pageIndexResult.rows[0].count) > 0) {
        errors.push("存在孤立的 PageIndex 记录");
      }

      if (errors.length > 0) {
        return {
          name: "数据一致性",
          passed: false,
          message: errors.join("; "),
          details: { errors },
        };
      }

      return {
        name: "数据一致性验证",
        passed: true,
        message: "数据一致性检查通过",
      };
    } finally {
      client.release();
    }
  }

  /**
   * 获取 Markdown 文件路径
   */
  private getMarkdownPath(document: any): string {
    // 假设路径结构: uploadDir/userId/datasetId/date/documentId/content.md
    // 这里简化处理，实际需要根据项目的文件存储结构调整
    const parts = document.filename.split('/');
    const basePath = parts.slice(0, -1).join('/');
    return join(this.uploadDir, basePath, 'content.md');
  }
}

/**
 * 创建自动验证器实例
 */
export function createAutoValidator(pool: Pool, uploadDir: string): AutoValidator {
  return new AutoValidator(pool, uploadDir);
}
