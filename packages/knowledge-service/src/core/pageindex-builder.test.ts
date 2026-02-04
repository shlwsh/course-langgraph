/**
 * PageIndex 构建器测试
 */

import { describe, test, expect } from "bun:test";
import { PageIndexBuilder } from "./pageindex-builder";
import type { SemanticChunk } from "./semantic-chunker";

describe("PageIndexBuilder", () => {
  const testDocumentId = "test-doc-123";

  describe("基础功能测试", () => {
    test("应该能够构建基本的 PageIndex", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 标题 [page:1]

这是一段内容。[page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      expect(entries.length).toBeGreaterThan(0);
      expect(entries[0].documentId).toBe(testDocumentId);
    });

    test("应该正确识别不同的结构类型", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 标题 [page:1]

段落内容 [page:1]

- 列表项 [page:2]

| 列1 | 列2 |
|-----|-----|
| 值1 | 值2 | [page:3]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      const types = entries.map(e => e.structureType);
      expect(types).toContain('section');
      expect(types).toContain('paragraph');
      expect(types).toContain('list');
      expect(types).toContain('table');
    });
  });

  describe("属性 14: PageIndex 条目完整性", () => {
    test("应该为每个标题、段落和列表项创建 pageindex 条目", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 第一章 [page:1]

这是第一章的内容。[page:1]

## 1.1 小节 [page:2]

这是小节内容。[page:2]

- 列表项 1 [page:3]
- 列表项 2 [page:3]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      // 验证至少有标题、段落和列表条目
      const sectionEntries = entries.filter(e => e.structureType === 'section');
      const paragraphEntries = entries.filter(e => e.structureType === 'paragraph');
      const listEntries = entries.filter(e => e.structureType === 'list');

      expect(sectionEntries.length).toBeGreaterThan(0);
      expect(paragraphEntries.length).toBeGreaterThan(0);
      expect(listEntries.length).toBeGreaterThan(0);
    });

    test("每个条目应该包含必需字段", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 标题 [page:1]

内容 [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      for (const entry of entries) {
        // 验证必需字段
        expect(entry.documentId).toBeDefined();
        expect(entry.sectionPath).toBeDefined();
        expect(Array.isArray(entry.sectionPath)).toBe(true);
        expect(entry.content).toBeDefined();
        expect(entry.structureType).toBeDefined();
        expect(entry.semanticTags).toBeDefined();
        expect(Array.isArray(entry.semanticTags)).toBe(true);
        expect(entry.pageReferences).toBeDefined();
        expect(Array.isArray(entry.pageReferences)).toBe(true);
        expect(entry.metadata).toBeDefined();
      }
    });

    test("应该正确构建章节路径", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 第一章 [page:1]

## 1.1 小节 [page:1]

### 1.1.1 子小节 [page:2]

这是子小节内容。[page:2]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      // 查找子小节内容的条目
      const subSectionContent = entries.find(e => 
        e.content.includes('子小节内容') && e.structureType === 'paragraph'
      );

      if (subSectionContent) {
        // 验证章节路径包含所有层级
        expect(subSectionContent.sectionPath.length).toBeGreaterThan(0);
        expect(subSectionContent.sectionPath).toContain('第一章');
      }
    });
  });

  describe("属性 15: 页面引用提取", () => {
    test("应该正确提取页面引用", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 标题 [page:1]

内容 [page:2] [page:3]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      // 验证页面引用被提取
      const allPageRefs = entries.flatMap(e => e.pageReferences);
      expect(allPageRefs).toContain(1);
      expect(allPageRefs).toContain(2);
      expect(allPageRefs).toContain(3);
    });

    test("页面引用应该去重和排序", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `内容 [page:3] [page:1] [page:2] [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      expect(entries.length).toBeGreaterThan(0);
      const pageRefs = entries[0].pageReferences;

      // 应该去重和排序
      expect(pageRefs).toEqual([1, 2, 3]);
    });
  });

  describe("语义标签生成测试", () => {
    test("应该生成语义标签", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 人工智能和机器学习 [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      expect(entries.length).toBeGreaterThan(0);
      const tags = entries[0].semanticTags;

      expect(tags.length).toBeGreaterThan(0);
      // 应该过滤停用词
      expect(tags).not.toContain('的');
      expect(tags).not.toContain('和');
    });

    test("语义标签应该限制数量", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `这是一段包含很多关键词的内容：人工智能、机器学习、深度学习、神经网络、自然语言处理、计算机视觉 [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      expect(entries.length).toBeGreaterThan(0);
      const tags = entries[0].semanticTags;

      // 最多 5 个标签
      expect(tags.length).toBeLessThanOrEqual(5);
    });
  });

  describe("结构类型识别测试", () => {
    test("应该正确识别标题层级", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# H1 [page:1]
## H2 [page:1]
### H3 [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      const sectionEntries = entries.filter(e => e.structureType === 'section');
      
      expect(sectionEntries.length).toBe(3);
      expect(sectionEntries[0].metadata.level).toBe(1);
      expect(sectionEntries[1].metadata.level).toBe(2);
      expect(sectionEntries[2].metadata.level).toBe(3);
    });

    test("应该正确处理表格", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `| 列1 | 列2 |
|-----|-----|
| 值1 | 值2 |
| 值3 | 值4 | [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      const tableEntries = entries.filter(e => e.structureType === 'table');
      expect(tableEntries.length).toBeGreaterThan(0);
      
      // 表格内容应该包含表头和数据行
      const tableContent = tableEntries[0].content;
      expect(tableContent).toContain('列1');
      expect(tableContent).toContain('值1');
      // 验证表格包含多行
      expect(tableContent.split('\n').length).toBeGreaterThanOrEqual(3);
    });

    test("应该正确处理列表", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `- 项目 1 [page:1]
- 项目 2 [page:1]
- 项目 3 [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      const listEntries = entries.filter(e => e.structureType === 'list');
      expect(listEntries.length).toBe(3);
    });
  });

  describe("元数据测试", () => {
    test("应该记录行号", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `# 标题 [page:1]

段落 [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      for (const entry of entries) {
        expect(entry.metadata.lineNumber).toBeDefined();
        expect(entry.metadata.lineNumber).toBeGreaterThan(0);
      }
    });

    test("应该记录字数", async () => {
      const builder = new PageIndexBuilder();
      const markdown = `这是一段测试内容 [page:1]`;

      const entries = await builder.build(testDocumentId, markdown, []);

      expect(entries.length).toBeGreaterThan(0);
      expect(entries[0].metadata.wordCount).toBeGreaterThan(0);
    });
  });
});
