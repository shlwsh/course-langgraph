/**
 * 文件服务集成测试
 * 
 * 测试完整的文件上传、下载、搜索、PageIndex 构建流程
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { FileManager } from '../../src/core/file-manager.js';
import { LocalStorage } from '../../src/core/local-storage.js';
import { MetadataService } from '../../src/core/metadata-service.js';
import { SearchEngine } from '../../src/core/search-engine.js';
import { PageIndexService } from '../../src/core/pageindex-service.js';
import { ContentReader } from '../../src/core/content-reader.js';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { pool } from '../../src/config/database.js';

const TEST_ROOT = './test-integration';

describe('文件服务集成测试', () => {
  let fileManager: FileManager;
  let searchEngine: SearchEngine;
  let pageIndexService: PageIndexService;
  let contentReader: ContentReader;

  beforeAll(async () => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });

    const storage = new LocalStorage(TEST_ROOT);
    const metadataService = new MetadataService();
    fileManager = new FileManager(storage, metadataService);
    searchEngine = new SearchEngine();
    pageIndexService = new PageIndexService();
    contentReader = new ContentReader(storage, metadataService);

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['integration-test']);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['integration-test']);
    } finally {
      client.release();
    }
  });

  test('完整流程: 上传 -> 搜索 -> 下载 -> 删除', async () => {
    // 1. 上传文件
    const content = '集成测试文件内容';
    const file = new File([content], 'integration-test.txt', { type: 'text/plain' });

    const uploadResult = await fileManager.uploadFile({
      file,
      userId: 'integration-test',
      topicId: 'flow-test'
    });

    expect(uploadResult.id).toBeDefined();

    // 2. 搜索文件
    const searchResult = await searchEngine.search({
      filename: 'integration-test',
      userId: 'integration-test'
    });

    expect(searchResult.files.length).toBeGreaterThan(0);
    expect(searchResult.files[0].id).toBe(uploadResult.id);

    // 3. 下载文件
    const { stream, metadata } = await fileManager.downloadFile(uploadResult.id);

    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const downloaded = Buffer.concat(chunks).toString();

    expect(downloaded).toBe(content);
    expect(metadata.filename).toBe('integration-test.txt');

    // 4. 删除文件
    await fileManager.softDelete(uploadResult.id);

    // 验证文件已标记删除
    try {
      await fileManager.downloadFile(uploadResult.id);
      expect(true).toBe(false);
    } catch (error: any) {
      expect(error.message).toContain('已被删除');
    }
  });

  test('完整流程: 上传 Markdown -> 构建 PageIndex -> 查询结构', async () => {
    // 1. 上传 Markdown 文件
    const content = `# 集成测试文档

这是测试文档的介绍。

## 第一节

第一节的内容。

## 第二节

第二节的内容。
`;

    const file = new File([content], 'test-doc.md', { type: 'text/markdown' });

    const uploadResult = await fileManager.uploadFile({
      file,
      userId: 'integration-test',
      topicId: 'pageindex-test'
    });

    // 2. 构建 PageIndex
    await pageIndexService.buildIndex(uploadResult.id, content, 'text/markdown');

    // 3. 查询文档结构
    const structure = await pageIndexService.getStructure(uploadResult.id);

    expect(structure.length).toBeGreaterThan(0);

    const chapters = structure.filter(n => n.level === 1);
    const sections = structure.filter(n => n.level === 2);

    expect(chapters.length).toBe(1);
    expect(sections.length).toBe(2);

    // 4. 按路径搜索
    const searchResult = await pageIndexService.findByPath(uploadResult.id, '集成测试文档/第一节');

    expect(searchResult.length).toBeGreaterThan(0);
  });

  test('完整流程: 批量上传 -> 批量搜索 -> 批量删除', async () => {
    // 1. 批量上传
    const files = [
      new File(['内容1'], 'batch1.txt', { type: 'text/plain' }),
      new File(['内容2'], 'batch2.txt', { type: 'text/plain' }),
      new File(['内容3'], 'batch3.txt', { type: 'text/plain' })
    ];

    const uploadResults = await fileManager.uploadFiles(
      files.map(file => ({
        file,
        userId: 'integration-test',
        topicId: 'batch-flow-test'
      }))
    );

    expect(uploadResults.length).toBe(3);

    // 2. 搜索所有文件
    const searchResult = await searchEngine.search({
      topicId: 'batch-flow-test',
      userId: 'integration-test'
    });

    expect(searchResult.files.length).toBe(3);

    // 3. 批量删除
    await Promise.all(uploadResults.map(r => fileManager.hardDelete(r.id)));

    // 验证所有文件已删除
    const afterDelete = await searchEngine.search({
      topicId: 'batch-flow-test',
      userId: 'integration-test'
    });

    expect(afterDelete.files.length).toBe(0);
  });

  test('完整流程: 文件去重 -> 引用计数 -> 级联删除', async () => {
    // 1. 上传相同内容的文件两次
    const content = '去重测试内容';
    const file1 = new File([content], 'dedup1.txt', { type: 'text/plain' });
    const file2 = new File([content], 'dedup2.txt', { type: 'text/plain' });

    const result1 = await fileManager.uploadFile({
      file: file1,
      userId: 'integration-test',
      topicId: 'dedup-flow-test'
    });

    const result2 = await fileManager.uploadFile({
      file: file2,
      userId: 'integration-test',
      topicId: 'dedup-flow-test'
    });

    // 2. 验证去重
    expect(result2.isDuplicate).toBe(true);
    expect(result1.metadata.contentHash).toBe(result2.metadata.contentHash);

    // 3. 第一次删除（引用计数减1）
    await fileManager.softDelete(result1.id);

    // 文件仍然可以通过第二个引用访问
    const { metadata } = await fileManager.downloadFile(result1.id);
    expect(metadata).toBeDefined();

    // 4. 第二次删除（引用计数为0，标记删除）
    await fileManager.softDelete(result1.id);

    // 文件不可访问
    try {
      await fileManager.downloadFile(result1.id);
      expect(true).toBe(false);
    } catch (error: any) {
      expect(error.message).toContain('已被删除');
    }
  });

  test('完整流程: 读取内容 -> 构建索引 -> 搜索', async () => {
    // 1. 上传文件
    const content = `# API 文档

## 认证

使用 JWT Token 进行认证。

## 接口列表

### GET /users

获取用户列表。
`;

    const file = new File([content], 'api-doc.md', { type: 'text/markdown' });

    const uploadResult = await fileManager.uploadFile({
      file,
      userId: 'integration-test',
      topicId: 'api-doc-test'
    });

    // 2. 读取内容
    const readContent = await contentReader.readText(uploadResult.id);
    expect(readContent).toBe(content);

    // 3. 构建 PageIndex
    await pageIndexService.buildIndex(uploadResult.id, readContent, 'text/markdown');

    // 4. 搜索标签
    const tagResults = await pageIndexService.searchByTags(uploadResult.id, ['API']);
    expect(tagResults.length).toBeGreaterThan(0);

    // 5. 搜索路径
    const pathResults = await pageIndexService.findByPath(uploadResult.id, 'API 文档/认证');
    expect(pathResults.length).toBeGreaterThan(0);
  });
});
