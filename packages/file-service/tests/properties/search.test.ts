/**
 * 搜索引擎属性测试
 * 
 * 测试属性：
 * - 属性 8: 文件名搜索
 * - 属性 9: 多条件组合搜索
 * - 属性 10: 搜索分页
 * - 属性 12: 关键词内容过滤
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { SearchEngine } from '../../src/core/search-engine.js';
import { MetadataService } from '../../src/core/metadata-service.js';
import { pool } from '../../src/config/database.js';

describe('搜索引擎属性测试', () => {
  let searchEngine: SearchEngine;
  let metadataService: MetadataService;

  beforeAll(async () => {
    searchEngine = new SearchEngine();
    metadataService = new MetadataService();

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['search-test']);

      // 创建测试数据
      const testFiles = [
        {
          filename: 'document1.txt',
          originalFilename: 'document1.txt',
          mimeType: 'text/plain',
          size: 1000,
          contentHash: 'hash-doc1',
          storagePath: '/path/doc1',
          userId: 'search-test',
          topicId: 'topic1'
        },
        {
          filename: 'document2.pdf',
          originalFilename: 'document2.pdf',
          mimeType: 'application/pdf',
          size: 2000,
          contentHash: 'hash-doc2',
          storagePath: '/path/doc2',
          userId: 'search-test',
          topicId: 'topic1'
        },
        {
          filename: 'image.png',
          originalFilename: 'image.png',
          mimeType: 'image/png',
          size: 5000,
          contentHash: 'hash-img',
          storagePath: '/path/img',
          userId: 'search-test',
          topicId: 'topic2'
        },
        {
          filename: 'report.docx',
          originalFilename: 'report.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          size: 3000,
          contentHash: 'hash-report',
          storagePath: '/path/report',
          userId: 'search-test',
          topicId: 'topic2'
        }
      ];

      for (const file of testFiles) {
        await metadataService.create(file);
      }
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['search-test']);
    } finally {
      client.release();
    }
  });

  test('属性 8: 文件名搜索 - 模糊匹配文件名', async () => {
    const result = await searchEngine.search({
      filename: 'document',
      userId: 'search-test'
    });

    expect(result.files.length).toBeGreaterThanOrEqual(2);
    result.files.forEach(file => {
      expect(file.filename.toLowerCase()).toContain('document');
    });
  });

  test('属性 9: 多条件组合搜索 - 文件类型过滤', async () => {
    const result = await searchEngine.search({
      mimeType: 'text/plain',
      userId: 'search-test'
    });

    expect(result.files.length).toBeGreaterThanOrEqual(1);
    result.files.forEach(file => {
      expect(file.mimeType).toBe('text/plain');
    });
  });

  test('属性 9: 多条件组合搜索 - 主题ID过滤', async () => {
    const result = await searchEngine.search({
      topicId: 'topic1',
      userId: 'search-test'
    });

    expect(result.files.length).toBe(2);
    result.files.forEach(file => {
      expect(file.topicId).toBe('topic1');
    });
  });

  test('属性 9: 多条件组合搜索 - 大小范围过滤', async () => {
    const result = await searchEngine.search({
      minSize: 2000,
      maxSize: 4000,
      userId: 'search-test'
    });

    expect(result.files.length).toBeGreaterThanOrEqual(2);
    result.files.forEach(file => {
      expect(file.size).toBeGreaterThanOrEqual(2000);
      expect(file.size).toBeLessThanOrEqual(4000);
    });
  });

  test('属性 9: 多条件组合搜索 - 组合多个条件', async () => {
    const result = await searchEngine.search({
      filename: 'document',
      mimeType: 'text/plain',
      topicId: 'topic1',
      userId: 'search-test'
    });

    expect(result.files.length).toBeGreaterThanOrEqual(1);
    result.files.forEach(file => {
      expect(file.filename.toLowerCase()).toContain('document');
      expect(file.mimeType).toBe('text/plain');
      expect(file.topicId).toBe('topic1');
    });
  });

  test('属性 10: 搜索分页 - 限制返回数量', async () => {
    const result = await searchEngine.search({
      userId: 'search-test',
      limit: 2
    });

    expect(result.files.length).toBeLessThanOrEqual(2);
    expect(result.limit).toBe(2);
    expect(result.total).toBeGreaterThanOrEqual(4);
  });

  test('属性 10: 搜索分页 - 偏移量', async () => {
    const page1 = await searchEngine.search({
      userId: 'search-test',
      limit: 2,
      offset: 0,
      sortBy: 'filename',
      sortOrder: 'asc'
    });

    const page2 = await searchEngine.search({
      userId: 'search-test',
      limit: 2,
      offset: 2,
      sortBy: 'filename',
      sortOrder: 'asc'
    });

    // 验证分页结果不重复
    const page1Ids = page1.files.map(f => f.id);
    const page2Ids = page2.files.map(f => f.id);
    
    page1Ids.forEach(id => {
      expect(page2Ids).not.toContain(id);
    });
  });

  test('属性 10: 搜索分页 - 排序', async () => {
    const resultAsc = await searchEngine.search({
      userId: 'search-test',
      sortBy: 'size',
      sortOrder: 'asc'
    });

    const resultDesc = await searchEngine.search({
      userId: 'search-test',
      sortBy: 'size',
      sortOrder: 'desc'
    });

    // 验证升序排序
    for (let i = 0; i < resultAsc.files.length - 1; i++) {
      expect(resultAsc.files[i].size).toBeLessThanOrEqual(resultAsc.files[i + 1].size);
    }

    // 验证降序排序
    for (let i = 0; i < resultDesc.files.length - 1; i++) {
      expect(resultDesc.files[i].size).toBeGreaterThanOrEqual(resultDesc.files[i + 1].size);
    }
  });
});
