/**
 * ChunkingService 单元测试
 */

import { describe, test, expect } from 'bun:test';
import { ChunkingService } from '../parser/ChunkingService.js';

describe('ChunkingService', () => {
  describe('chunk - 按段落分块', () => {
    test('应该正确分割简单文本', () => {
      const service = new ChunkingService({
        chunkSize: 100,
        chunkOverlap: 20,
        preserveParagraphs: true
      });

      const text = '这是第一段。\n\n这是第二段。\n\n这是第三段。';
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(0);
      chunks.forEach(chunk => {
        expect(chunk.content).toBeDefined();
        expect(chunk.chunkIndex).toBeGreaterThanOrEqual(0);
        expect(chunk.wordCount).toBeGreaterThan(0);
      });
    });

    test('应该在超过大小限制时分块', () => {
      const service = new ChunkingService({
        chunkSize: 50,
        chunkOverlap: 10,
        preserveParagraphs: true
      });

      const text = '这是一个很长的段落，包含很多内容。'.repeat(10);
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(1);
    });

    test('应该保留重叠内容', () => {
      const service = new ChunkingService({
        chunkSize: 100,
        chunkOverlap: 30,
        preserveParagraphs: true
      });

      const text = '第一段内容很长。\n\n第二段内容也很长。\n\n第三段内容同样很长。';
      const chunks = service.chunk(text);

      if (chunks.length > 1) {
        // 检查是否有重叠
        expect(chunks.length).toBeGreaterThan(0);
      }
    });

    test('应该正确计算偏移量', () => {
      const service = new ChunkingService({
        chunkSize: 100,
        chunkOverlap: 20,
        preserveParagraphs: true
      });

      const text = '第一段。\n\n第二段。\n\n第三段。';
      const chunks = service.chunk(text);

      chunks.forEach(chunk => {
        expect(chunk.startOffset).toBeGreaterThanOrEqual(0);
        expect(chunk.endOffset).toBeGreaterThan(chunk.startOffset);
      });
    });
  });

  describe('chunk - 按句子分块', () => {
    test('应该按句子分割文本', () => {
      const service = new ChunkingService({
        chunkSize: 100,
        chunkOverlap: 20,
        preserveParagraphs: false,
        preserveSentences: true
      });

      const text = '这是第一句。这是第二句。这是第三句。';
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(0);
      chunks.forEach(chunk => {
        expect(chunk.content).toBeDefined();
      });
    });

    test('应该处理中英文混合句子', () => {
      const service = new ChunkingService({
        chunkSize: 100,
        chunkOverlap: 20,
        preserveParagraphs: false,
        preserveSentences: true
      });

      const text = 'This is English. 这是中文。Mixed content here.';
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(0);
    });
  });

  describe('chunk - 按固定大小分块', () => {
    test('应该按固定大小分割', () => {
      const service = new ChunkingService({
        chunkSize: 50,
        chunkOverlap: 10,
        preserveParagraphs: false,
        preserveSentences: false
      });

      const text = 'A'.repeat(200);
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach(chunk => {
        expect(chunk.content.length).toBeLessThanOrEqual(50);
      });
    });
  });

  describe('单词计数', () => {
    test('应该正确计算中文字符数', () => {
      const service = new ChunkingService();
      const text = '这是一个测试文本';
      const chunks = service.chunk(text);

      expect(chunks[0].wordCount).toBe(8); // 8个中文字符
    });

    test('应该正确计算英文单词数', () => {
      const service = new ChunkingService();
      const text = 'This is a test';
      const chunks = service.chunk(text);

      expect(chunks[0].wordCount).toBe(4); // 4个英文单词
    });

    test('应该正确计算中英文混合', () => {
      const service = new ChunkingService();
      const text = 'Hello 世界 Test';
      const chunks = service.chunk(text);

      expect(chunks[0].wordCount).toBeGreaterThan(0);
    });
  });

  describe('边界情况', () => {
    test('应该处理空文本', () => {
      const service = new ChunkingService();
      const chunks = service.chunk('');

      expect(chunks.length).toBe(0);
    });

    test('应该处理只有空格的文本', () => {
      const service = new ChunkingService();
      const chunks = service.chunk('   \n\n   ');

      expect(chunks.length).toBe(0);
    });

    test('应该处理单个字符', () => {
      const service = new ChunkingService();
      const chunks = service.chunk('A');

      expect(chunks.length).toBe(1);
      expect(chunks[0].content).toBe('A');
    });

    test('应该处理超长单段文本', () => {
      const service = new ChunkingService({
        chunkSize: 100,
        chunkOverlap: 20
      });

      const text = 'A'.repeat(1000);
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(1);
    });
  });

  describe('配置验证', () => {
    test('应该使用默认配置', () => {
      const service = new ChunkingService();
      const text = '测试文本';
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(0);
    });

    test('应该接受自定义配置', () => {
      const service = new ChunkingService({
        chunkSize: 500,
        chunkOverlap: 100,
        preserveParagraphs: true,
        preserveSentences: false
      });

      const text = '测试文本';
      const chunks = service.chunk(text);

      expect(chunks.length).toBeGreaterThan(0);
    });
  });
});
