/**
 * 文档解析器基础框架
 * 提供文档解析的核心接口和实现
 */

import { logger } from '../../config/index.js';
import type { DocumentMetadata, ChunkType } from '../types/index.js';

export interface ParsedChunk {
  content: string;
  chunkIndex: number;
  startOffset: number;
  endOffset: number;
  chunkType: ChunkType;
  metadata: Record<string, any>;
  wordCount: number;
}

export interface ParsedDocument {
  content: string;
  chunks: ParsedChunk[];
  metadata: DocumentMetadata;
  fullMarkdown?: string;
  wordCount: number;
}

export interface ParserOptions {
  chunkSize?: number;
  chunkOverlap?: number;
  extractMetadata?: boolean;
}

export abstract class DocumentParser {
  protected options: Required<ParserOptions>;

  constructor(options: ParserOptions = {}) {
    this.options = {
      chunkSize: options.chunkSize ?? 1000,
      chunkOverlap: options.chunkOverlap ?? 200,
      extractMetadata: options.extractMetadata ?? true
    };
  }

  /**
   * 解析文档
   */
  abstract parse(filePath: string, fileBuffer: Buffer): Promise<ParsedDocument>;

  /**
   * 检测文件格式
   */
  static detectFileType(filename: string, mimeType?: string): string {
    const ext = filename.toLowerCase().split('.').pop() || '';
    
    const typeMap: Record<string, string> = {
      'pdf': 'application/pdf',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'txt': 'text/plain',
      'md': 'text/markdown',
      'html': 'text/html',
      'htm': 'text/html',
      'rtf': 'application/rtf',
      'ppt': 'application/vnd.ms-powerpoint',
      'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'csv': 'text/csv',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'bmp': 'image/bmp',
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'm4a': 'audio/mp4'
    };

    return mimeType || typeMap[ext] || 'application/octet-stream';
  }

  /**
   * 验证文件
   */
  static validateFile(filename: string, fileSize: number, mimeType: string): { valid: boolean; error?: string } {
    // 文件大小限制：100MB
    const maxSize = 100 * 1024 * 1024;
    if (fileSize > maxSize) {
      return { valid: false, error: `文件大小超过限制（最大 100MB）` };
    }

    // 检查文件类型
    const supportedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'text/markdown',
      'text/html',
      'application/rtf'
    ];

    if (!supportedTypes.includes(mimeType)) {
      return { valid: false, error: `不支持的文件类型：${mimeType}` };
    }

    return { valid: true };
  }

  /**
   * 将文本分块
   */
  protected chunkText(text: string, chunkType: ChunkType = 'text'): ParsedChunk[] {
    const chunks: ParsedChunk[] = [];
    const { chunkSize, chunkOverlap } = this.options;

    // 按段落分割
    const paragraphs = text.split(/\n\n+/);
    let currentChunk = '';
    let currentOffset = 0;
    let chunkIndex = 0;

    for (const paragraph of paragraphs) {
      const trimmedParagraph = paragraph.trim();
      if (!trimmedParagraph) continue;

      // 如果当前块加上新段落超过大小限制，保存当前块
      if (currentChunk.length + trimmedParagraph.length > chunkSize && currentChunk.length > 0) {
        const wordCount = this.countWords(currentChunk);
        chunks.push({
          content: currentChunk.trim(),
          chunkIndex,
          startOffset: currentOffset,
          endOffset: currentOffset + currentChunk.length,
          chunkType,
          metadata: {},
          wordCount
        });

        // 保留重叠部分
        const overlapText = currentChunk.slice(-chunkOverlap);
        currentChunk = overlapText + '\n\n' + trimmedParagraph;
        currentOffset += currentChunk.length - overlapText.length;
        chunkIndex++;
      } else {
        if (currentChunk) {
          currentChunk += '\n\n' + trimmedParagraph;
        } else {
          currentChunk = trimmedParagraph;
        }
      }
    }

    // 保存最后一个块
    if (currentChunk.trim()) {
      const wordCount = this.countWords(currentChunk);
      chunks.push({
        content: currentChunk.trim(),
        chunkIndex,
        startOffset: currentOffset,
        endOffset: currentOffset + currentChunk.length,
        chunkType,
        metadata: {},
        wordCount
      });
    }

    return chunks;
  }

  /**
   * 计算单词数
   */
  protected countWords(text: string): number {
    // 中文字符计数
    const chineseChars = text.match(/[\u4e00-\u9fa5]/g);
    const chineseCount = chineseChars ? chineseChars.length : 0;

    // 英文单词计数
    const englishWords = text.match(/[a-zA-Z]+/g);
    const englishCount = englishWords ? englishWords.length : 0;

    return chineseCount + englishCount;
  }

  /**
   * 提取基础元数据
   */
  protected extractBasicMetadata(text: string, filename: string): DocumentMetadata {
    const wordCount = this.countWords(text);
    
    return {
      title: filename.replace(/\.[^/.]+$/, ''),
      wordCount,
      language: this.detectLanguage(text)
    };
  }

  /**
   * 检测语言
   */
  protected detectLanguage(text: string): string {
    const chineseChars = text.match(/[\u4e00-\u9fa5]/g);
    const englishChars = text.match(/[a-zA-Z]/g);

    const chineseCount = chineseChars ? chineseChars.length : 0;
    const englishCount = englishChars ? englishChars.length : 0;

    if (chineseCount > englishCount) {
      return 'zh';
    } else if (englishCount > 0) {
      return 'en';
    }

    return 'unknown';
  }

  /**
   * 生成内容哈希
   */
  static generateContentHash(content: string): string {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(content).digest('hex');
  }
}

/**
 * 文本文档解析器
 */
export class TextParser extends DocumentParser {
  async parse(filePath: string, fileBuffer: Buffer): Promise<ParsedDocument> {
    try {
      const content = fileBuffer.toString('utf-8');
      const chunks = this.chunkText(content);
      const metadata = this.extractBasicMetadata(content, filePath);
      const wordCount = this.countWords(content);

      logger.info('文本文档解析成功', { 
        filePath, 
        chunkCount: chunks.length,
        wordCount 
      });

      return {
        content,
        chunks,
        metadata,
        fullMarkdown: content,
        wordCount
      };
    } catch (error) {
      logger.error('文本文档解析失败', { 
        filePath, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw new Error(`文本解析失败: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

/**
 * Markdown 文档解析器
 */
export class MarkdownParser extends DocumentParser {
  async parse(filePath: string, fileBuffer: Buffer): Promise<ParsedDocument> {
    try {
      const content = fileBuffer.toString('utf-8');
      const chunks = this.chunkText(content);
      const metadata = this.extractMarkdownMetadata(content, filePath);
      const wordCount = this.countWords(content);

      logger.info('Markdown 文档解析成功', { 
        filePath, 
        chunkCount: chunks.length,
        wordCount 
      });

      return {
        content,
        chunks,
        metadata,
        fullMarkdown: content,
        wordCount
      };
    } catch (error) {
      logger.error('Markdown 文档解析失败', { 
        filePath, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw new Error(`Markdown 解析失败: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private extractMarkdownMetadata(content: string, filename: string): DocumentMetadata {
    const metadata = this.extractBasicMetadata(content, filename);

    // 提取标题
    const titleMatch = content.match(/^#\s+(.+)$/m);
    if (titleMatch) {
      metadata.title = titleMatch[1].trim();
    }

    return metadata;
  }
}

/**
 * 文档解析器工厂
 */
export class DocumentParserFactory {
  static createParser(mimeType: string, options?: ParserOptions): DocumentParser {
    switch (mimeType) {
      case 'text/plain':
        return new TextParser(options);
      case 'text/markdown':
        return new MarkdownParser(options);
      case 'application/pdf':
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      case 'application/msword':
        // 暂时使用文本解析器作为占位符
        logger.warn(`暂不支持 ${mimeType}，使用文本解析器`);
        return new TextParser(options);
      default:
        throw new Error(`不支持的文件类型: ${mimeType}`);
    }
  }
}
