/**
 * DatasetService 单元测试
 */

import { describe, test, expect, beforeEach } from 'bun:test';
import { DatasetService } from '../services/DatasetService.js';
import { AccessLevel } from '../types/index.js';
import { cleanupTestData, generateTestUUID } from './setup.js';

describe('DatasetService', () => {
  let datasetService: DatasetService;
  const testUserId = generateTestUUID();
  const otherUserId = '00000000-0000-0000-0000-000000000002';

  beforeEach(async () => {
    await cleanupTestData();
    datasetService = new DatasetService();
  });

  describe('createDataset', () => {
    test('应该成功创建知识库', async () => {
      const datasetData = {
        name: '测试知识库',
        description: '这是一个测试知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'text-embedding-ada-002',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      };

      const dataset = await datasetService.createDataset(datasetData, testUserId);

      expect(dataset).toBeDefined();
      expect(dataset.id).toBeDefined();
      expect(dataset.name).toBe('测试知识库');
      expect(dataset.description).toBe('这是一个测试知识库');
      expect(dataset.ownerId).toBe(testUserId);
      expect(dataset.accessLevel).toBe(AccessLevel.PRIVATE);
      expect(dataset.documentCount).toBe(0);
      expect(dataset.totalSize).toBe(0);
    });

    test('应该拒绝无效的知识库名称', async () => {
      const datasetData = {
        name: '', // 空名称
        description: '测试',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      };

      await expect(
        datasetService.createDataset(datasetData, testUserId)
      ).rejects.toThrow();
    });

    test('应该拒绝无效的分块配置', async () => {
      const datasetData = {
        name: '测试知识库',
        description: '测试',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 50, // 太小
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      };

      await expect(
        datasetService.createDataset(datasetData, testUserId)
      ).rejects.toThrow();
    });
  });

  describe('getDataset', () => {
    test('应该成功获取知识库', async () => {
      const created = await datasetService.createDataset({
        name: '测试知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const dataset = await datasetService.getDataset(created.id, testUserId);

      expect(dataset).toBeDefined();
      expect(dataset?.id).toBe(created.id);
      expect(dataset?.name).toBe('测试知识库');
    });

    test('应该返回 null 当知识库不存在', async () => {
      const nonExistentId = '00000000-0000-0000-0000-999999999999';
      const dataset = await datasetService.getDataset(nonExistentId, testUserId);
      expect(dataset).toBeNull();
    });

    test('应该拒绝无权限的访问', async () => {
      const created = await datasetService.createDataset({
        name: '私有知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      await expect(
        datasetService.getDataset(created.id, otherUserId)
      ).rejects.toThrow('无权访问此知识库');
    });
  });

  describe('listDatasets', () => {
    test('应该返回用户的知识库列表', async () => {
      // 创建多个知识库
      await datasetService.createDataset({
        name: '知识库1',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      await datasetService.createDataset({
        name: '知识库2',
        accessLevel: AccessLevel.PUBLIC,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const result = await datasetService.listDatasets(testUserId);

      expect(result.datasets).toBeDefined();
      expect(result.datasets.length).toBeGreaterThanOrEqual(2);
      expect(result.pagination).toBeDefined();
      expect(result.pagination.total).toBeGreaterThanOrEqual(2);
    });

    test('应该支持搜索过滤', async () => {
      await datasetService.createDataset({
        name: '技术文档',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const result = await datasetService.listDatasets(testUserId, {
        search: '技术'
      });

      expect(result.datasets.length).toBeGreaterThan(0);
      expect(result.datasets[0].name).toContain('技术');
    });
  });

  describe('updateDataset', () => {
    test('应该成功更新知识库', async () => {
      const created = await datasetService.createDataset({
        name: '原始名称',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const updated = await datasetService.updateDataset(created.id, testUserId, {
        name: '新名称',
        description: '新描述'
      });

      expect(updated.name).toBe('新名称');
      expect(updated.description).toBe('新描述');
    });

    test('应该拒绝非所有者的更新', async () => {
      const created = await datasetService.createDataset({
        name: '测试知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      await expect(
        datasetService.updateDataset(created.id, otherUserId, {
          name: '新名称'
        })
      ).rejects.toThrow('只有所有者可以修改知识库');
    });
  });

  describe('deleteDataset', () => {
    test('应该成功删除知识库', async () => {
      const created = await datasetService.createDataset({
        name: '待删除知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const deleted = await datasetService.deleteDataset(created.id, testUserId);
      expect(deleted).toBe(true);

      const dataset = await datasetService.getDataset(created.id, testUserId);
      expect(dataset).toBeNull();
    });

    test('应该拒绝非所有者的删除', async () => {
      const created = await datasetService.createDataset({
        name: '测试知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      await expect(
        datasetService.deleteDataset(created.id, otherUserId)
      ).rejects.toThrow('只有所有者可以删除知识库');
    });
  });

  describe('checkAccess', () => {
    test('所有者应该有完全权限', async () => {
      const created = await datasetService.createDataset({
        name: '测试知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const access = await datasetService.checkAccess(created.id, testUserId);
      expect(access).toBe('owner');
    });

    test('公开知识库应该允许读取', async () => {
      const created = await datasetService.createDataset({
        name: '公开知识库',
        accessLevel: AccessLevel.PUBLIC,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const access = await datasetService.checkAccess(created.id, otherUserId);
      expect(access).toBe('read');
    });

    test('私有知识库应该拒绝其他用户', async () => {
      const created = await datasetService.createDataset({
        name: '私有知识库',
        accessLevel: AccessLevel.PRIVATE,
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
          enableKeyword: true,
          vectorModel: 'test-model',
          chunkSize: 1000,
          chunkOverlap: 200,
          searchWeights: {
            vectorWeight: 0.4,
            keywordWeight: 0.3,
            pageIndexWeight: 0.3
          }
        }
      }, testUserId);

      const access = await datasetService.checkAccess(created.id, otherUserId);
      expect(access).toBe('none');
    });
  });
});
