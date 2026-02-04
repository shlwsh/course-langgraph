/**
 * PageIndex 构建器
 * 构建页面级索引，支持精准的页面定位和结构化检索
 */

import { getKnowledgeLogger } from "./utils/knowledge-logger";
import type { SemanticChunk } from "./semantic-chunker";

export interface PageIndexEntry {
  documentId: string;
  chunkId?: string;
  sectionPath: string[]; // 章节路径，如 ["第一章", "1.1 概述"]
  content: string;
  structureType: 'document' | 'section' | 'paragraph' | 'table' | 'list';
  semanticTags: string[];
  pageReferences: number[]; // 该条目涉及的页码
  metadata: {
    level?: number;
    lineNumber?: number;
    wordCount?: number;
  };
}

/**
 * PageIndex 构建器类
 */
export class PageIndexBuilder {
  private logger = getKnowledgeLogger();

  constructor() {
    this.logger.info("PageIndex 构建器已初始化");
  }

  /**
   * 构建 PageIndex
   */
  async build(
    documentId: string,
    markdown: string,
    chunks: SemanticChunk[],
  ): Promise<PageIndexEntry[]> {
    const startTime = Date.now();
    this.logger.info("开始构建 PageIndex", {
      documentId,
      markdownLength: markdown.length,
      chunkCount: chunks.length,
    });

    const entries: PageIndexEntry[] = [];
    const lines = markdown.split("\n");

    // 维护标题栈构建章节路径
    const sectionStack: Array<{ level: number; title: string }> = [];
    let lineNumber = 0;

    for (const line of lines) {
      lineNumber++;
      const trimmedLine = line.trim();

      if (trimmedLine.length === 0) {
        continue;
      }

      // 检测标题
      const headerMatch = trimmedLine.match(/^(#{1,6})\s+(.+)$/);
      if (headerMatch) {
        const level = headerMatch[1].length;
        const title = headerMatch[2].trim().replace(/\[page:\d+\]/g, '').trim();

        // 更新章节栈
        while (sectionStack.length > 0 && sectionStack[sectionStack.length - 1].level >= level) {
          sectionStack.pop();
        }
        sectionStack.push({ level, title });

        // 创建 section 类型条目
        entries.push({
          documentId,
          sectionPath: sectionStack.map(s => s.title),
          content: title,
          structureType: 'section',
          semanticTags: this.extractSemanticTags(title),
          pageReferences: this.extractPageReferences(line),
          metadata: {
            level,
            lineNumber,
            wordCount: title.length,
          },
        });
        continue;
      }

      // 检测列表
      if (trimmedLine.match(/^[-*+]\s+/) || trimmedLine.match(/^\d+\.\s+/)) {
        const content = trimmedLine.replace(/^[-*+]\s+/, '').replace(/^\d+\.\s+/, '').trim();
        
        entries.push({
          documentId,
          sectionPath: sectionStack.map(s => s.title),
          content,
          structureType: 'list',
          semanticTags: this.extractSemanticTags(content),
          pageReferences: this.extractPageReferences(line),
          metadata: {
            lineNumber,
            wordCount: content.length,
          },
        });
        continue;
      }

      // 检测表格
      if (trimmedLine.match(/^\|.*\|$/)) {
        // 表格行，收集整个表格
        const tableLines: string[] = [line];
        let currentLineIndex = lineNumber;
        
        // 继续收集后续的表格行
        while (currentLineIndex < lines.length) {
          const nextLine = lines[currentLineIndex];
          if (nextLine && nextLine.trim().match(/^\|.*\|$/)) {
            tableLines.push(nextLine);
            currentLineIndex++;
            lineNumber++;
          } else {
            break;
          }
        }

        const tableContent = tableLines.join("\n");
        entries.push({
          documentId,
          sectionPath: sectionStack.map(s => s.title),
          content: tableContent,
          structureType: 'table',
          semanticTags: this.extractSemanticTags(tableContent),
          pageReferences: this.extractPageReferences(tableContent),
          metadata: {
            lineNumber: lineNumber - tableLines.length + 1,
            wordCount: tableContent.length,
          },
        });

        continue;
      }

      // 普通段落
      if (trimmedLine.length > 0 && !trimmedLine.startsWith('```')) {
        entries.push({
          documentId,
          sectionPath: sectionStack.map(s => s.title),
          content: trimmedLine,
          structureType: 'paragraph',
          semanticTags: this.extractSemanticTags(trimmedLine),
          pageReferences: this.extractPageReferences(line),
          metadata: {
            lineNumber,
            wordCount: trimmedLine.length,
          },
        });
      }
    }

    // 关联分片 ID
    this.associateChunks(entries, chunks);

    const duration = Date.now() - startTime;
    this.logger.info("PageIndex 构建完成", {
      entryCount: entries.length,
      duration,
    });

    return entries;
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
      .slice(0, 5); // 最多 5 个标签

    return [...new Set(tags)]; // 去重
  }

  /**
   * 关联分片 ID
   */
  private associateChunks(entries: PageIndexEntry[], chunks: SemanticChunk[]): void {
    // 为每个条目找到对应的分片
    for (const entry of entries) {
      // 查找包含该内容的分片
      const matchingChunk = chunks.find(chunk => 
        chunk.content.includes(entry.content) ||
        entry.content.includes(chunk.content.substring(0, 50))
      );

      if (matchingChunk) {
        // 注意：这里需要在实际使用时传入 chunk 的数据库 ID
        // 暂时留空，在保存到数据库时再关联
        entry.chunkId = undefined;
      }
    }
  }
}

/**
 * 创建 PageIndex 构建器实例
 */
export function createPageIndexBuilder(): PageIndexBuilder {
  return new PageIndexBuilder();
}
