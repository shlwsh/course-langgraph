/**
 * 文档分块服务
 * 实现智能文档分块算法
 */

import { logger } from '../../config/index.js';
import type { ChunkType } from '../types/index.js';
import type { ParsedChunk } from './DocumentParser.js';

export interface ChunkingConfig {
  chunkSize: number;
  chunkOverlap: number;
  preserveParagraphs: boolean;
  preserveSentences: boolean;
}

export class ChunkingService {
  private config: ChunkingConfig;

  constructor(config: Partial<ChunkingConfig> = {}) {
    this.config = {
      chunkSize: config.chunkSize ?? 1000,
      chunkOverlap: config.chunkOverlap ?? 200,
      preserveParagraphs: config.preserveParagraphs ?? true,
      preserveSentences: config.preserveSentences ?? true
    };
  }

  /**
   * 智能分块
   */
  chunk(text: string, chunkType: ChunkType = 'text'): ParsedChunk[] {
    if (this.config.preserveParagraphs) {
      return this.chunkByParagraphs(text, chunkType);
    } else if (this.config.preserveSentences) {
      return this.chunkBySentences(text, chunkType);
    } else {
      return this.chunkBySize(text, chunkType);
    }
  }

  /**
   * 按段落分块
   */
  private chunkByParagraphs(text: string, chunkType: ChunkType): ParsedChunk[] {
    const chunks: ParsedChunk[] = [];
    const paragraphs = text.split(/\n\n+/);
    
    let currentChunk = '';
    let currentOffset = 0;
    let chunkIndex = 0;

    for (const paragraph of paragraphs) {
      const trimmed = paragraph.trim();
      if (!trimmed) continue;

      const potentialChunk = currentChunk 
        ? currentChunk + '\n\n' + trimmed 
        : trimmed;

      if (potentialChunk.length > this.config.chunkSize && currentChunk) {
        // 保存当前块
        chunks.push(this.createChunk(currentChunk, chunkIndex, currentOffset, chunkType));
        
        // 开始新块，保留重叠
        const overlap = this.getOverlap(currentChunk);
        currentChunk = overlap ? overlap + '\n\n' + trimmed : trimmed;
        currentOffset += currentChunk.length - (overlap?.length || 0);
        chunkIndex++;
      } else {
        currentChunk = potentialChunk;
      }
    }

    // 保存最后一个块
    if (currentChunk.trim()) {
      chunks.push(this.createChunk(currentChunk, chunkIndex, currentOffset, chunkType));
    }

    return chunks;
  }

  /**
   * 按句子分块
   */
  private chunkBySentences(text: string, chunkType: ChunkType): ParsedChunk[] {
    const chunks: ParsedChunk[] = [];
    const sentences = this.splitIntoSentences(text);
    
    let currentChunk = '';
    let currentOffset = 0;
    let chunkIndex = 0;

    for (const sentence of sentences) {
      const trimmed = sentence.trim();
      if (!trimmed) continue;

      const potentialChunk = currentChunk 
        ? currentChunk + ' ' + trimmed 
        : trimmed;

      if (potentialChunk.length > this.config.chunkSize && currentChunk) {
        chunks.push(this.createChunk(currentChunk, chunkIndex, currentOffset, chunkType));
        
        const overlap = this.getOverlap(currentChunk);
        currentChunk = overlap ? overlap + ' ' + trimmed : trimmed;
        currentOffset += currentChunk.length - (overlap?.length || 0);
        chunkIndex++;
      } else {
        currentChunk = potentialChunk;
      }
    }

    if (currentChunk.trim()) {
      chunks.push(this.createChunk(currentChunk, chunkIndex, currentOffset, chunkType));
    }

    return chunks;
  }

  /**
   * 按固定大小分块
   */
  private chunkBySize(text: string, chunkType: ChunkType): ParsedChunk[] {
    const chunks: ParsedChunk[] = [];
    const { chunkSize, chunkOverlap } = this.config;
    
    let offset = 0;
    let chunkIndex = 0;

    while (offset < text.length) {
      const end = Math.min(offset + chunkSize, text.length);
      const chunkText = text.substring(offset, end);
      
      chunks.push(this.createChunk(chunkText, chunkIndex, offset, chunkType));
      
      offset += chunkSize - chunkOverlap;
      chunkIndex++;
    }

    return chunks;
  }

  /**
   * 分割句子
   */
  private splitIntoSentences(text: string): string[] {
    // 简单的句子分割（支持中英文）
    return text.split(/([。！？.!?]+[\s\n]*)/g)
      .reduce((acc: string[], curr, idx, arr) => {
        if (idx % 2 === 0 && curr.trim()) {
          const sentence = curr + (arr[idx + 1] || '');
          acc.push(sentence);
        }
        return acc;
      }, []);
  }

  /**
   * 获取重叠部分
   */
  private getOverlap(text: string): string {
    const { chunkOverlap } = this.config;
    if (text.length <= chunkOverlap) {
      return text;
    }

    // 尝试在句子边界处截断
    const overlapText = text.slice(-chunkOverlap);
    const sentenceEnd = overlapText.search(/[。！？.!?]\s*/);
    
    if (sentenceEnd !== -1) {
      return overlapText.slice(sentenceEnd + 1);
    }

    return overlapText;
  }

  /**
   * 创建块对象
   */
  private createChunk(
    content: string, 
    chunkIndex: number, 
    startOffset: number, 
    chunkType: ChunkType
  ): ParsedChunk {
    const trimmed = content.trim();
    const wordCount = this.countWords(trimmed);

    return {
      content: trimmed,
      chunkIndex,
      startOffset,
      endOffset: startOffset + trimmed.length,
      chunkType,
      metadata: {},
      wordCount
    };
  }

  /**
   * 计算单词数
   */
  private countWords(text: string): number {
    const chineseChars = text.match(/[\u4e00-\u9fa5]/g);
    const chineseCount = chineseChars ? chineseChars.length : 0;

    const englishWords = text.match(/[a-zA-Z]+/g);
    const englishCount = englishWords ? englishWords.length : 0;

    return chineseCount + englishCount;
  }
}
