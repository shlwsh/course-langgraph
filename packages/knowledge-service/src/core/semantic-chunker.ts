/**
 * 语义分片器
 * 基于语义边界进行智能分片，保持语义完整性和上下文连贯性
 */

import { getKnowledgeLogger } from "./utils/knowledge-logger";

export interface ChunkOptions {
  chunkSize: number;
  chunkOverlap: number;
  maxChunkSize: number;
  preserveStructure: boolean;
}

export interface SemanticChunk {
  content: string;
  chunkIndex: number;
  startOffset: number;
  endOffset: number;
  chunkType: 'text' | 'table' | 'list' | 'code' | 'header';
  metadata: {
    parentSection?: string;
    titleLevel?: number;
    titleText?: string;
    pageReferences: number[]; // 该分片涉及的页码列表
    semanticTags: string[];
  };
}

/**
 * 语义分片器类
 */
export class SemanticChunker {
  private logger = getKnowledgeLogger();

  constructor() {
    this.logger.info("语义分片器已初始化");
  }

  /**
   * 语义分片
   */
  async chunk(
    markdown: string,
    options: ChunkOptions,
  ): Promise<SemanticChunk[]> {
    const startTime = Date.now();
    this.logger.info("开始语义分片", {
      markdownLength: markdown.length,
      chunkSize: options.chunkSize,
      chunkOverlap: options.chunkOverlap,
    });

    const chunks: SemanticChunk[] = [];
    const lines = markdown.split("\n");

    // 解析 Markdown 结构
    const structureBlocks = this.parseMarkdownStructure(lines);

    this.logger.debug("Markdown 结构解析完成", {
      blockCount: structureBlocks.length,
    });

    // 基于结构块进行分片
    let currentOffset = 0;
    let chunkIndex = 0;
    let currentChunk: string[] = [];
    let currentChunkSize = 0;
    let currentChunkType: SemanticChunk['chunkType'] = 'text';
    let currentMetadata: SemanticChunk['metadata'] = {
      pageReferences: [],
      semanticTags: [],
    };

    for (const block of structureBlocks) {
      const blockSize = block.content.length;

      // 如果当前块是特殊类型（表格、代码块），不分割
      if (block.type === 'table' || block.type === 'code') {
        // 如果当前有累积的内容，先保存
        if (currentChunk.length > 0) {
          chunks.push(this.createChunk(
            currentChunk.join("\n"),
            chunkIndex++,
            currentOffset,
            currentOffset + currentChunkSize,
            currentChunkType,
            currentMetadata,
          ));
          currentOffset += currentChunkSize;
          currentChunk = [];
          currentChunkSize = 0;
        }

        // 保存特殊块
        chunks.push(this.createChunk(
          block.content,
          chunkIndex++,
          currentOffset,
          currentOffset + blockSize,
          block.type,
          {
            pageReferences: block.pageReferences,
            semanticTags: this.extractSemanticTags(block.content),
            parentSection: block.parentSection,
          },
        ));
        currentOffset += blockSize + 1; // +1 for newline
        continue;
      }

      // 检查是否需要开始新的分片
      if (currentChunkSize + blockSize > options.chunkSize && currentChunk.length > 0) {
        // 保存当前分片
        chunks.push(this.createChunk(
          currentChunk.join("\n"),
          chunkIndex++,
          currentOffset,
          currentOffset + currentChunkSize,
          currentChunkType,
          currentMetadata,
        ));

        // 计算重叠内容
        const overlapContent = this.getOverlapContent(
          currentChunk,
          options.chunkOverlap,
        );

        currentOffset += currentChunkSize - overlapContent.length;
        currentChunk = overlapContent.length > 0 ? [overlapContent] : [];
        currentChunkSize = overlapContent.length;
      }

      // 添加当前块到分片
      currentChunk.push(block.content);
      currentChunkSize += blockSize + 1; // +1 for newline
      currentChunkType = block.type;

      // 合并元数据
      currentMetadata = {
        pageReferences: [
          ...new Set([...currentMetadata.pageReferences, ...block.pageReferences]),
        ],
        semanticTags: [
          ...new Set([...currentMetadata.semanticTags, ...this.extractSemanticTags(block.content)]),
        ],
        parentSection: block.parentSection || currentMetadata.parentSection,
        titleLevel: block.titleLevel,
        titleText: block.titleText,
      };

      // 检查是否超过最大分片大小
      if (currentChunkSize >= options.maxChunkSize) {
        chunks.push(this.createChunk(
          currentChunk.join("\n"),
          chunkIndex++,
          currentOffset,
          currentOffset + currentChunkSize,
          currentChunkType,
          currentMetadata,
        ));
        currentOffset += currentChunkSize;
        currentChunk = [];
        currentChunkSize = 0;
        currentMetadata = {
          pageReferences: [],
          semanticTags: [],
        };
      }
    }

    // 保存最后的分片
    if (currentChunk.length > 0) {
      chunks.push(this.createChunk(
        currentChunk.join("\n"),
        chunkIndex++,
        currentOffset,
        currentOffset + currentChunkSize,
        currentChunkType,
        currentMetadata,
      ));
    }

    const duration = Date.now() - startTime;
    this.logger.info("语义分片完成", {
      chunkCount: chunks.length,
      duration,
    });

    return chunks;
  }

  /**
   * 解析 Markdown 结构
   */
  private parseMarkdownStructure(lines: string[]): Array<{
    content: string;
    type: SemanticChunk['chunkType'];
    pageReferences: number[];
    parentSection?: string;
    titleLevel?: number;
    titleText?: string;
  }> {
    const blocks: Array<{
      content: string;
      type: SemanticChunk['chunkType'];
      pageReferences: number[];
      parentSection?: string;
      titleLevel?: number;
      titleText?: string;
    }> = [];

    let currentBlock: string[] = [];
    let currentType: SemanticChunk['chunkType'] = 'text';
    let inCodeBlock = false;
    let inTable = false;
    let currentSection = "";
    const sectionStack: Array<{ level: number; title: string }> = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmedLine = line.trim();

      // 检测代码块
      if (trimmedLine.startsWith("```")) {
        if (inCodeBlock) {
          // 代码块结束
          currentBlock.push(line);
          blocks.push({
            content: currentBlock.join("\n"),
            type: 'code',
            pageReferences: this.extractPageReferences(currentBlock.join("\n")),
            parentSection: currentSection,
          });
          currentBlock = [];
          inCodeBlock = false;
          currentType = 'text';
        } else {
          // 代码块开始
          if (currentBlock.length > 0) {
            blocks.push({
              content: currentBlock.join("\n"),
              type: currentType,
              pageReferences: this.extractPageReferences(currentBlock.join("\n")),
              parentSection: currentSection,
            });
            currentBlock = [];
          }
          currentBlock.push(line);
          inCodeBlock = true;
          currentType = 'code';
        }
        continue;
      }

      // 在代码块内
      if (inCodeBlock) {
        currentBlock.push(line);
        continue;
      }

      // 检测表格
      if (trimmedLine.match(/^\|.*\|$/)) {
        if (!inTable) {
          // 表格开始
          if (currentBlock.length > 0) {
            blocks.push({
              content: currentBlock.join("\n"),
              type: currentType,
              pageReferences: this.extractPageReferences(currentBlock.join("\n")),
              parentSection: currentSection,
            });
            currentBlock = [];
          }
          inTable = true;
          currentType = 'table';
        }
        currentBlock.push(line);
        continue;
      } else if (inTable) {
        // 表格结束
        blocks.push({
          content: currentBlock.join("\n"),
          type: 'table',
          pageReferences: this.extractPageReferences(currentBlock.join("\n")),
          parentSection: currentSection,
        });
        currentBlock = [];
        inTable = false;
        currentType = 'text';
      }

      // 检测标题
      const headerMatch = trimmedLine.match(/^(#{1,6})\s+(.+)$/);
      if (headerMatch) {
        // 保存之前的块
        if (currentBlock.length > 0) {
          blocks.push({
            content: currentBlock.join("\n"),
            type: currentType,
            pageReferences: this.extractPageReferences(currentBlock.join("\n")),
            parentSection: currentSection,
          });
          currentBlock = [];
        }

        const level = headerMatch[1].length;
        const title = headerMatch[2].trim();

        // 更新章节栈
        while (sectionStack.length > 0 && sectionStack[sectionStack.length - 1].level >= level) {
          sectionStack.pop();
        }
        sectionStack.push({ level, title });
        currentSection = sectionStack.map(s => s.title).join(" > ");

        // 保存标题块
        blocks.push({
          content: line,
          type: 'header',
          pageReferences: this.extractPageReferences(line),
          parentSection: sectionStack.length > 1 ? sectionStack.slice(0, -1).map(s => s.title).join(" > ") : undefined,
          titleLevel: level,
          titleText: title,
        });
        currentType = 'text';
        continue;
      }

      // 检测列表
      if (trimmedLine.match(/^[-*+]\s+/) || trimmedLine.match(/^\d+\.\s+/)) {
        if (currentType !== 'list') {
          // 列表开始
          if (currentBlock.length > 0) {
            blocks.push({
              content: currentBlock.join("\n"),
              type: currentType,
              pageReferences: this.extractPageReferences(currentBlock.join("\n")),
              parentSection: currentSection,
            });
            currentBlock = [];
          }
          currentType = 'list';
        }
        currentBlock.push(line);
        continue;
      } else if (currentType === 'list' && trimmedLine.length > 0) {
        // 列表结束
        blocks.push({
          content: currentBlock.join("\n"),
          type: 'list',
          pageReferences: this.extractPageReferences(currentBlock.join("\n")),
          parentSection: currentSection,
        });
        currentBlock = [];
        currentType = 'text';
      }

      // 普通文本
      if (trimmedLine.length === 0) {
        // 空行，可能是段落分隔
        if (currentBlock.length > 0) {
          blocks.push({
            content: currentBlock.join("\n"),
            type: currentType,
            pageReferences: this.extractPageReferences(currentBlock.join("\n")),
            parentSection: currentSection,
          });
          currentBlock = [];
          currentType = 'text';
        }
      } else {
        currentBlock.push(line);
      }
    }

    // 保存最后的块
    if (currentBlock.length > 0) {
      blocks.push({
        content: currentBlock.join("\n"),
        type: currentType,
        pageReferences: this.extractPageReferences(currentBlock.join("\n")),
        parentSection: currentSection,
      });
    }

    return blocks;
  }

  /**
   * 提取页面引用
   */
  private extractPageReferences(content: string): number[] {
    const pageRefs: number[] = [];
    const matches = content.matchAll(/\[page:(\d+)\]/g);

    for (const match of matches) {
      const pageNum = parseInt(match[1]);
      if (!pageRefs.includes(pageNum)) {
        pageRefs.push(pageNum);
      }
    }

    return pageRefs.sort((a, b) => a - b);
  }

  /**
   * 提取语义标签（简单的关键词提取）
   */
  private extractSemanticTags(content: string): string[] {
    // 移除 Markdown 标记和页面引用
    const cleanContent = content
      .replace(/[#*`\[\]]/g, "")
      .replace(/\[page:\d+\]/g, "")
      .toLowerCase();

    // 简单的分词（中英文混合）
    const words = cleanContent.match(/[\u4e00-\u9fa5]+|[a-z]+/gi) || [];

    // 停用词
    const stopWords = new Set([
      "的", "是", "在", "了", "和", "有", "我", "你", "他", "她", "它",
      "这", "那", "个", "们", "为", "到", "说", "要", "以", "会", "可",
      "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for",
      "of", "with", "by", "from", "as", "is", "was", "are", "were", "be",
    ]);

    // 过滤停用词和短词
    const tags = words
      .filter(word => word.length > 2 && !stopWords.has(word))
      .slice(0, 10); // 最多 10 个标签

    return [...new Set(tags)]; // 去重
  }

  /**
   * 获取重叠内容
   */
  private getOverlapContent(chunks: string[], overlapSize: number): string {
    const content = chunks.join("\n");
    if (content.length <= overlapSize) {
      return content;
    }

    // 从末尾取 overlapSize 长度的内容
    return content.slice(-overlapSize);
  }

  /**
   * 创建分片对象
   */
  private createChunk(
    content: string,
    chunkIndex: number,
    startOffset: number,
    endOffset: number,
    chunkType: SemanticChunk['chunkType'],
    metadata: SemanticChunk['metadata'],
  ): SemanticChunk {
    return {
      content,
      chunkIndex,
      startOffset,
      endOffset,
      chunkType,
      metadata: {
        ...metadata,
        pageReferences: metadata.pageReferences.sort((a, b) => a - b),
        semanticTags: [...new Set(metadata.semanticTags)], // 去重
      },
    };
  }
}

/**
 * 创建语义分片器实例
 */
export function createSemanticChunker(): SemanticChunker {
  return new SemanticChunker();
}
