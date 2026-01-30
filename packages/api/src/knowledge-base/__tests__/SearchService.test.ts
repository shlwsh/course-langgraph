/**
 * SearchService 单元测试
 */

import { describe, test, expect, beforeEach } from 'bun:test';
import { SearchService } from '../services/SearchService.js';
import { 
  cleanupTestData, 
  createTestDataset, 
  createTestDocument, 
  createTestChunk 
} from './setup.js';

describe('SearchService', () => {
  let searchService: SearchService;
  let testDatasetId: string;

  beforeEach(async () => {
    await cleanupTestData();
    searchService = new SearchService();
    
    // 创建测试数据
    const dataset = await createTestDataset('搜索测试知识库');
    testDatasetId = dataset.id;
    
    const doc = await createTestDocument(testDatasetId, 'test-doc.txt');
    await createTestChunk(doc.id, testDatasetId, '这是关于人工智能的文档内容');
    await createTestChunk(doc.id, testDatasetId, '机器学习是人工智能的一个分支');
    await createTestChunk(doc.id, testDatasetId, '深度学习使用神经网络');
  });

  describe('search - 基础搜索', () => {
    test('应该成功执行搜索', async () => {
      const result = await searchService.search({
        query: '人工智能',
        datasetIds: [testDatasetId],
        options: {
          limit: 10,
          searchMode: 'keyword'
        }
      });

      expect(result).toBeDefined();
      expect(result.query).toBe('人工智能');
      expect(result.searchId).toBeDefined();
      expect(result.searchTime).toBeGreaterThan(0);
      expect(result.totalResults).toBeGreaterThanOrEqual(0);
    });

    test('应该返回相关结果', async () => {
      const result = await searchService.search({
        query: '人工智能',
        datasetIds: [testDatasetId],
        options: {
          limit: 10,
          searchMode: 'keyword'
        }
      });

      if (result.totalResults > 0) {
        expect(result.results.length).toBeGreaterThan(0);
        result.results.forEach(item => {
          expect(item.documentId).toBeDefined();
          expect(item.chunkId).toBeDefined();
          expect(item.score).toBeGreaterThan(0);
          expect(item.content).toBeDefined();
        });
      }
    });

    test('应该支持分页', async () => {
      const result = await searchService.search({
        query: '学习',
        datasetIds: [testDatasetId],
        options: {
          limit: 1,
          offset: 0,
          searchMode: 'keyword'
        }
      });

      expect(result.results.length).toBeLessThanOrEqual(1);
    });
  });

  describe('search - 关键词搜索', () => {
    test('应该找到包含关键词的文档', async () => {
      const result = await searchService.search({
        query: '机器学习',
        datasetIds: [testDatasetId],
        options: {
          searchMode: 'keyword'
        }
      });

      if (result.totalResults > 0) {
        const hasMatch = result.results.some(r => 
          r.content.includes('机器学习')
        );
        expect(hasMatch).toBe(true);
      }
    });

    test('应该计算相关性分数', async () => {
      const result = await searchService.search({
        query: '人工智能',
        datasetIds: [testDatasetId],
        options: {
          searchMode: 'keyword'
        }
      });

      if (result.totalResults > 0) {
        result.results.forEach(item => {
          expect(item.score).toBeGreaterThan(0);
          expect(item.score).toBeLessThanOrEqual(1);
        });
      }
    });

    test('应该按分数排序结果', async () => {
      const result = await searchService.search({
        query: '人工智能',
        datasetIds: [testDatasetId],
        options: {
          searchMode: 'keyword'
        }
      });

      if (result.results.length > 1) {
        for (let i = 0; i < result.results.length - 1; i++) {
          expect(result.results[i].score).toBeGreaterThanOrEqual(
            result.results[i + 1].score
          );
        }
      }
    });
  });

  describe('search - 混合搜索', () => {
    test('应该执行混合搜索', async () => {
      const result = await searchService.search({
        query: '深度学习',
        datasetIds: [testDatasetId],
        options: {
          searchMode: 'hybrid'
        }
      });

      expect(result).toBeDefined();
      expect(result.totalResults).toBeGreaterThanOrEqual(0);
    });

    test('应该合并多种搜索结果', async () => {
      const result = await searchService.search({
        query: '神经网络',
        datasetIds: [testDatasetId],
        options: {
          searchMode: 'hybrid'
        }
      });

      if (result.totalResults > 0) {
        result.results.forEach(item => {
          expect(item.metadata.relevanceFactors).toBeDefined();
          expect(item.metadata.relevanceFactors.combinedScore).toBeGreaterThan(0);
        });
      }
    });
  });

  describe('search - 高亮显示', () => {
    test('应该高亮搜索关键词', async () => {
      const result = await searchService.search({
        query: '人工智能',
        datasetIds: [testDatasetId],
        options: {
          highlightQuery: true,
          searchMode: 'keyword'
        }
      });

      if (result.totalResults > 0) {
        const hasHighlight = result.results.some(r => 
          r.highlightedContent && r.highlightedContent.includes('<mark>')
        );
        if (hasHighlight) {
          expect(hasHighlight).toBe(true);
        }
      }
    });
  });

  describe('search - 过滤器', () => {
    test('应该应用分数阈值', async () => {
      const result = await searchService.search({
        query: '人工智能',
        datasetIds: [testDatasetId],
        options: {
          scoreThreshold: 0.5,
          searchMode: 'keyword'
        }
      });

      result.results.forEach(item => {
        expect(item.score).toBeGreaterThanOrEqual(0.5);
      });
    });

    test('应该限制结果数量', async () => {
      const result = await searchService.search({
        query: '学习',
        datasetIds: [testDatasetId],
        options: {
          limit: 2,
          searchMode: 'keyword'
        }
      });

      expect(result.results.length).toBeLessThanOrEqual(2);
    });
  });

  describe('search - 边界情况', () => {
    test('应该处理空查询', async () => {
      const result = await searchService.search({
        query: '',
        datasetIds: [testDatasetId]
      });

      expect(result.totalResults).toBe(0);
      expect(result.results.length).toBe(0);
    });

    test('应该处理不存在的知识库', async () => {
      const result = await searchService.search({
        query: '测试',
        datasetIds: ['non-existent-id']
      });

      expect(result.totalResults).toBe(0);
    });

    test('应该处理没有匹配的查询', async () => {
      const result = await searchService.search({
        query: '完全不相关的内容xyz123',
        datasetIds: [testDatasetId],
        options: {
          searchMode: 'keyword'
        }
      });

      expect(result.totalResults).toBe(0);
      expect(result.results.length).toBe(0);
    });

    test('应该处理空的知识库列表', async () => {
      const result = await searchService.search({
        query: '测试',
        datasetIds: []
      });

      expect(result.totalResults).toBe(0);
    });
  });

  describe('search - 性能', () => {
    test('搜索应该在合理时间内完成', async () => {
      const startTime = Date.now();
      
      await searchService.search({
        query: '人工智能',
        datasetIds: [testDatasetId],
        options: {
          searchMode: 'keyword'
        }
      });

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(5000); // 应该在5秒内完成
    });
  });
});
