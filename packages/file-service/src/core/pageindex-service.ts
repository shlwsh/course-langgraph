/**
 * PageIndex 服务
 */

import { pool } from '../config/database.js';
import { PageIndexEntry, CreatePageIndexInput } from '../models/pageindex.js';
import { TextParser, ParsedNode } from '../parsers/text-parser.js';
import { MarkdownParser } from '../parsers/markdown-parser.js';
import { logger } from '../utils/logger.js';

export class PageIndexService {
  private textParser = new TextParser();
  private markdownParser = new MarkdownParser();

  /**
   * 为文件构建 PageIndex
   */
  async buildIndex(fileId: string, content: string, mimeType: string): Promise<void> {
    // 根据文件类型选择解析器
    let nodes: ParsedNode[];
    
    if (mimeType.includes('markdown')) {
      nodes = this.markdownParser.parse(content);
    } else {
      nodes = this.textParser.parse(content);
    }
    
    // 保存到数据库
    for (const node of nodes) {
      await this.createEntry({
        fileId,
        nodeType: node.type,
        title: node.title,
        content: node.content,
        level: node.level,
        position: node.position,
        semanticTags: this.extractTags(node)
      });
    }
    
    logger.info('PageIndex 构建完成', { fileId, nodeCount: nodes.length });
  }

  /**
   * 创建 PageIndex 条目
   */
  async createEntry(input: CreatePageIndexInput): Promise<PageIndexEntry> {
    const result = await pool.query(
      `INSERT INTO page_index_entries (
        document_id, node_type, title, content, level, position,
        parent_id, path, semantic_tags, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        input.fileId,
        input.nodeType,
        input.title,
        input.content,
        input.level,
        input.position,
        input.parentId,
        input.path,
        input.semanticTags,
        input.metadata ? JSON.stringify(input.metadata) : null
      ]
    );

    return this.mapRow(result.rows[0]);
  }

  /**
   * 查询文件的文档结构
   */
  async getStructure(fileId: string): Promise<PageIndexEntry[]> {
    const result = await pool.query(
      'SELECT * FROM page_index_entries WHERE document_id = $1 ORDER BY position',
      [fileId]
    );

    return result.rows.map(row => this.mapRow(row));
  }

  /**
   * 按语义标签搜索
   */
  async searchByTags(tags: string[]): Promise<PageIndexEntry[]> {
    const result = await pool.query(
      'SELECT * FROM page_index_entries WHERE semantic_tags && $1',
      [tags]
    );
    
    return result.rows.map(row => this.mapRow(row));
  }

  /**
   * 删除文件的所有索引
   */
  async deleteByFileId(fileId: string): Promise<void> {
    await pool.query(
      'DELETE FROM page_index_entries WHERE document_id = $1',
      [fileId]
    );

    logger.info('PageIndex 删除完成', { fileId });
  }

  /**
   * 提取语义标签
   */
  private extractTags(node: ParsedNode): string[] {
    const tags: string[] = [node.type];
    
    if (node.level) {
      tags.push(`level_${node.level}`);
    }
    
    return tags;
  }

  private mapRow(row: any): PageIndexEntry {
    return {
      id: row.id,
      fileId: row.document_id,
      nodeType: row.node_type,
      title: row.title,
      content: row.content,
      level: row.level,
      position: row.position,
      parentId: row.parent_id,
      path: row.path,
      semanticTags: row.semantic_tags,
      metadata: row.metadata,
      createdAt: row.created_at
    };
  }
}
