/**
 * PageIndex 服务属性测试
 * 
 * 测试属性：
 * - 属性 20: PageIndex提取
 * - 属性 21: PageIndex存储完整性
 * - 属性 22: 文档结构树查询
 * - 属性 23: 章节路径搜索
 * - 属性 24: 语义标签搜索
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { PageIndexService } from '../../src/core/pageindex-service.js';
import { MetadataService } from '../../src/core/metadata-service.js';
import { pool } from '../../src/config/database.js';

describe('PageIndex 服务属性测试', () => {
  let pageIndexService: PageIndexService;
  let metadataService: MetadataService;
  let testFileId: string;

  beforeAll(async () => {
    pageIndexService = new PageIndexService();
    metadataService = new MetadataService();

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['pageindex-test']);

      // 创建测试文件
      testFileId = await metadataService.create({
        filename: 'test-doc.md',
        originalFilename: 'test-doc.md',
        mimeType: 'text/markdown',
        size: 1000,
        contentHash: 'hash-pageindex',
        storagePath: '/path/pageindex',
        userId: 'pageindex-test',
        topicId: 'index-test'
      });
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['pageindex-test']);
    } finally {
      client.release();
    }
  });

  test('属性 20: PageIndex提取 - 从Markdown提取结构', async () => {
    const content = `# 第一章 介绍

这是第一章的内容。

## 1.1 背景

背景介绍内容。

## 1.2 目标

目标说明内容。

# 第二章 实现

这是第二章的内容。

## 2.1 架构设计

架构设计内容。
`;

    await pageIndexService.buildIndex(testFileId, content, 'text/markdown');

    const structure = await pageIndexService.getStructure(testFileId);

    // 验证提取了正确的结构
    expect(structure.length).toBeGreaterThan(0);
    
    // 验证顶层章节
    const chapters = structure.filter(node => node.level === 1);
    expect(chapters.length).toBe(2);
    expect(chapters[0].title).toContain('第一章');
    expect(chapters[1].title).toContain('第二章');

    // 验证子章节
    const sections = structure.filter(node => node.level === 2);
    expect(sections.length).toBe(3);
  });

  test('属性 21: PageIndex存储完整性 - 存储所有节点信息', async () => {
    const content = `# 测试章节

这是测试内容。

## 子章节

子章节内容。
`;

    await pageIndexService.buildIndex(testFileId, content, 'text/markdown');

    const structure = await pageIndexService.getStructure(testFileId);

    // 验证每个节点的完整性
    structure.forEach(node => {
      expect(node.id).toBeDefined();
      expect(node.fileId).toBe(testFileId);
      expect(node.nodeType).toBeDefined();
      expect(node.position).toBeGreaterThanOrEqual(0);
      expect(node.createdAt).toBeDefined();
    });
  });

  test('属性 22: 文档结构树查询 - 查询完整结构树', async () => {
    const content = `# 根节点

根节点内容。

## 子节点1

子节点1内容。

### 孙节点1.1

孙节点1.1内容。

## 子节点2

子节点2内容。
`;

    await pageIndexService.buildIndex(testFileId, content, 'text/markdown');

    const structure = await pageIndexService.getStructure(testFileId);

    // 验证树形结构
    const root = structure.find(n => n.level === 1);
    const children = structure.filter(n => n.level === 2);
    const grandchildren = structure.filter(n => n.level === 3);

    expect(root).toBeDefined();
    expect(children.length).toBe(2);
    expect(grandchildren.length).toBe(1);

    // 验证父子关系
    const child1 = children[0];
    const grandchild = grandchildren[0];
    
    expect(grandchild.parentId).toBe(child1.id);
  });

  test('属性 23: 章节路径搜索 - 按路径查找章节', async () => {
    const content = `# 第一章

内容

## 1.1 小节

小节内容
`;

    await pageIndexService.buildIndex(testFileId, content, 'text/markdown');

    const sections = await pageIndexService.findByPath(testFileId, '第一章/1.1');

    expect(sections.length).toBeGreaterThan(0);
    sections.forEach(section => {
      expect(section.path).toContain('第一章');
      expect(section.path).toContain('1.1');
    });
  });

  test('属性 24: 语义标签搜索 - 按标签查找内容', async () => {
    const content = `# API 文档

这是关于 REST API 的文档。

## 认证

使用 JWT 进行认证。
`;

    await pageIndexService.buildIndex(testFileId, content, 'text/markdown');

    // 搜索包含 "API" 标签的节点
    const apiNodes = await pageIndexService.searchByTags(testFileId, ['API']);

    expect(apiNodes.length).toBeGreaterThan(0);
    apiNodes.forEach(node => {
      expect(node.semanticTags).toContain('API');
    });
  });

  test('属性 20: PageIndex提取 - 从纯文本提取段落', async () => {
    const content = `这是第一段内容。

这是第二段内容。

这是第三段内容。
`;

    await pageIndexService.buildIndex(testFileId, content, 'text/plain');

    const structure = await pageIndexService.getStructure(testFileId);

    // 验证提取了段落
    expect(structure.length).toBeGreaterThan(0);
    
    const paragraphs = structure.filter(node => node.nodeType === 'paragraph');
    expect(paragraphs.length).toBe(3);
  });

  test('属性 21: PageIndex存储完整性 - 删除文件时级联删除索引', async () => {
    const tempFileId = await metadataService.create({
      filename: 'temp.md',
      originalFilename: 'temp.md',
      mimeType: 'text/markdown',
      size: 100,
      contentHash: 'hash-temp',
      storagePath: '/path/temp',
      userId: 'pageindex-test',
      topicId: 'temp-test'
    });

    const content = `# 临时文档

临时内容
`;

    await pageIndexService.buildIndex(tempFileId, content, 'text/markdown');

    // 验证索引已创建
    let structure = await pageIndexService.getStructure(tempFileId);
    expect(structure.length).toBeGreaterThan(0);

    // 删除文件
    await metadataService.delete(tempFileId);

    // 验证索引已级联删除
    structure = await pageIndexService.getStructure(tempFileId);
    expect(structure.length).toBe(0);
  });
});
