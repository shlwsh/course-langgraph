/**
 * 文本解析器
 */

export interface ParsedNode {
  type: string;
  title?: string;
  content?: string;
  level?: number;
  position: number;
  children?: ParsedNode[];
}

export class TextParser {
  /**
   * 解析纯文本文件
   */
  parse(content: string): ParsedNode[] {
    const lines = content.split('\n');
    const nodes: ParsedNode[] = [];
    
    lines.forEach((line, index) => {
      if (line.trim()) {
        nodes.push({
          type: 'paragraph',
          content: line.trim(),
          position: index
        });
      }
    });
    
    return nodes;
  }
}
