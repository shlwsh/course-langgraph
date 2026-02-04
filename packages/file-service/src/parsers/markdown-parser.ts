/**
 * Markdown 解析器
 */

import { ParsedNode } from './text-parser.js';

export class MarkdownParser {
  /**
   * 解析 Markdown 文件
   */
  parse(content: string): ParsedNode[] {
    const lines = content.split('\n');
    const nodes: ParsedNode[] = [];
    let position = 0;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // 标题
      const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        nodes.push({
          type: 'heading',
          title: headingMatch[2].trim(),
          level: headingMatch[1].length,
          position: position++
        });
        continue;
      }
      
      // 列表
      if (line.match(/^[\*\-\+]\s+/) || line.match(/^\d+\.\s+/)) {
        nodes.push({
          type: 'list_item',
          content: line.replace(/^[\*\-\+\d\.]\s+/, '').trim(),
          position: position++
        });
        continue;
      }
      
      // 代码块
      if (line.trim().startsWith('```')) {
        nodes.push({
          type: 'code_block',
          position: position++
        });
        continue;
      }
      
      // 段落
      if (line.trim()) {
        nodes.push({
          type: 'paragraph',
          content: line.trim(),
          position: position++
        });
      }
    }
    
    return nodes;
  }
}
