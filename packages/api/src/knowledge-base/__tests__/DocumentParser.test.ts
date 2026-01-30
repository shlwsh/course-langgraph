/**
 * DocumentParser 单元测试
 */

import { describe, test, expect } from 'bun:test';
import { 
  DocumentParser, 
  TextParser, 
  MarkdownParser,
  DocumentParserFactory 
} from '../parser/DocumentParser.js';

describe('DocumentParser', () => {
  describe('detectFileType', () => {
    test('应该正确检测文本文件', () => {
      const type = DocumentParser.detectFileType('test.txt');
      expect(type).toBe('text/plain');
    });

    test('应该正确检测 Markdown 文件', () => {
      const type = DocumentParser.detectFileType('test.md');
      expect(type).toBe('text/markdown');
    });

    test('应该正确检测 PDF 文件', () => {
      const type = DocumentParser.detectFileType('test.pdf');
      expect(type).toBe('application/pdf');
    });

    test('应该使用提供的 MIME 类型', () => {
      const type = DocumentParser.detectFileType('test.unknown', 'text/plain');
      expect(type).toBe('text/plain');
    });

    test('应该返回默认类型对于未知扩展名', () => {
      const type = DocumentParser.detectFileType('test.xyz');
      expect(type).toBe('application/octet-stream');
    });
  });

  describe('validateFile', () => {
    test('应该接受有效的文件', () => {
      const result = DocumentParser.validateFile('test.txt', 1024, 'text/plain');
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    test('应该拒绝过大的文件', () => {
      const result = DocumentParser.validateFile('test.txt', 200 * 1024 * 1024, 'text/plain');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('文件大小超过限制');
    });

    test('应该拒绝不支持的文件类型', () => {
      const result = DocumentParser.validateFile('test.exe', 1024, 'application/x-msdownload');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('不支持的文件类型');
    });

    test('应该接受支持的文档格式', () => {
      const types = [
        'text/plain',
        'text/markdown',
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ];

      types.forEach(type => {
        const result = DocumentParser.validateFile('test.file', 1024, type);
        expect(result.valid).toBe(true);
      });
    });
  });

  describe('generateContentHash', () => {
    test('应该生成一致的哈希', () => {
      const content = 'test content';
      const hash1 = DocumentParser.generateContentHash(content);
      const hash2 = DocumentParser.generateContentHash(content);
      
      expect(hash1).toBe(hash2);
    });

    test('不同内容应该生成不同哈希', () => {
      const hash1 = DocumentParser.generateContentHash('content 1');
      const hash2 = DocumentParser.generateContentHash('content 2');
      
      expect(hash1).not.toBe(hash2);
    });

    test('应该生成64字符的十六进制字符串', () => {
      const hash = DocumentParser.generateContentHash('test');
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });
  });
});

describe('TextParser', () => {
  test('应该成功解析文本文件', async () => {
    const parser = new TextParser();
    const content = '这是测试内容。\n\n这是第二段。';
    const buffer = Buffer.from(content);

    const result = await parser.parse('test.txt', buffer);

    expect(result.content).toBe(content);
    expect(result.chunks.length).toBeGreaterThan(0);
    expect(result.metadata).toBeDefined();
    expect(result.metadata.title).toBe('test');
    expect(result.wordCount).toBeGreaterThan(0);
  });

  test('应该正确分块文本', async () => {
    const parser = new TextParser({ chunkSize: 50, chunkOverlap: 10 });
    const content = '这是一段很长的文本。'.repeat(20);
    const buffer = Buffer.from(content);

    const result = await parser.parse('test.txt', buffer);

    expect(result.chunks.length).toBeGreaterThan(1);
    result.chunks.forEach((chunk, index) => {
      expect(chunk.chunkIndex).toBe(index);
      expect(chunk.content).toBeDefined();
      expect(chunk.wordCount).toBeGreaterThan(0);
    });
  });

  test('应该提取元数据', async () => {
    const parser = new TextParser();
    const content = 'Hello World';
    const buffer = Buffer.from(content);

    const result = await parser.parse('my-document.txt', buffer);

    expect(result.metadata.title).toBe('my-document');
    expect(result.metadata.language).toBe('en');
  });

  test('应该检测中文语言', async () => {
    const parser = new TextParser();
    const content = '这是中文内容';
    const buffer = Buffer.from(content);

    const result = await parser.parse('test.txt', buffer);

    expect(result.metadata.language).toBe('zh');
  });

  test('应该处理空文件', async () => {
    const parser = new TextParser();
    const buffer = Buffer.from('');

    const result = await parser.parse('empty.txt', buffer);

    expect(result.content).toBe('');
    expect(result.chunks.length).toBe(0);
  });
});

describe('MarkdownParser', () => {
  test('应该成功解析 Markdown 文件', async () => {
    const parser = new MarkdownParser();
    const content = '# 标题\n\n这是内容。';
    const buffer = Buffer.from(content);

    const result = await parser.parse('test.md', buffer);

    expect(result.content).toBe(content);
    expect(result.chunks.length).toBeGreaterThan(0);
    expect(result.fullMarkdown).toBe(content);
  });

  test('应该提取 Markdown 标题', async () => {
    const parser = new MarkdownParser();
    const content = '# 我的文档\n\n这是内容。';
    const buffer = Buffer.from(content);

    const result = await parser.parse('test.md', buffer);

    expect(result.metadata.title).toBe('我的文档');
  });

  test('应该处理没有标题的 Markdown', async () => {
    const parser = new MarkdownParser();
    const content = '这只是普通文本。';
    const buffer = Buffer.from(content);

    const result = await parser.parse('test.md', buffer);

    expect(result.metadata.title).toBe('test');
  });

  test('应该正确分块 Markdown 内容', async () => {
    const parser = new MarkdownParser({ chunkSize: 100, chunkOverlap: 20 });
    const content = '# 标题\n\n' + '段落内容。\n\n'.repeat(10);
    const buffer = Buffer.from(content);

    const result = await parser.parse('test.md', buffer);

    expect(result.chunks.length).toBeGreaterThan(0);
  });
});

describe('DocumentParserFactory', () => {
  test('应该为文本文件创建 TextParser', () => {
    const parser = DocumentParserFactory.createParser('text/plain');
    expect(parser).toBeInstanceOf(TextParser);
  });

  test('应该为 Markdown 文件创建 MarkdownParser', () => {
    const parser = DocumentParserFactory.createParser('text/markdown');
    expect(parser).toBeInstanceOf(MarkdownParser);
  });

  test('应该为不支持的类型抛出错误', () => {
    expect(() => {
      DocumentParserFactory.createParser('application/x-unknown');
    }).toThrow('不支持的文件类型');
  });

  test('应该接受解析器选项', () => {
    const parser = DocumentParserFactory.createParser('text/plain', {
      chunkSize: 500,
      chunkOverlap: 100
    });
    expect(parser).toBeInstanceOf(TextParser);
  });
});
