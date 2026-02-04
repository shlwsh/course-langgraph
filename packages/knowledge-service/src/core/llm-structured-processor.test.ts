/**
 * LLM 结构化处理器单元测试
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { LLMStructuredProcessor, type PageInfo } from "./llm-structured-processor";

describe("LLMStructuredProcessor", () => {
  let processor: LLMStructuredProcessor;

  beforeAll(() => {
    processor = new LLMStructuredProcessor({
      enableFallback: true,
      timeout: 30000,
    });
  });

  describe("降级策略测试", () => {
    test("应该在 LLM 失败时使用降级策略", async () => {
      const rawText = `这是一个测试文档

第一章 简介
这是第一章的内容。

第二章 详细说明
这是第二章的内容。
包含多个段落。`;

      const pageInfo: PageInfo[] = [
        {
          pageNumber: 1,
          content: "这是一个测试文档\n第一章 简介",
          contentHash: "hash1",
        },
        {
          pageNumber: 2,
          content: "第二章 详细说明\n这是第二章的内容",
          contentHash: "hash2",
        },
      ];

      // 使用极短超时强制降级
      const fallbackProcessor = new LLMStructuredProcessor({
        enableFallback: true,
        timeout: 10, // 极短超时
      });

      const result = await fallbackProcessor.structurize(rawText, pageInfo);

      expect(result.markdown).toBeDefined();
      expect(result.markdown.length).toBeGreaterThan(0);
      expect(result.markdown).toContain("[page:");
      expect(result.metadata).toBeDefined();
      expect(result.processingTime).toBeGreaterThan(0);
    });

    test("应该正确识别标题", async () => {
      const rawText = `文档标题内容

第一章节标题
这是内容段落

第二章节标题
更多内容段落`;

      const pageInfo: PageInfo[] = [
        {
          pageNumber: 1,
          content: rawText,
          contentHash: "hash1",
        },
      ];

      const fallbackProcessor = new LLMStructuredProcessor({
        enableFallback: true,
        timeout: 10, // 极短超时
      });

      const result = await fallbackProcessor.structurize(rawText, pageInfo);

      // 降级策略应该识别出短行作为标题
      expect(result.markdown).toContain("##");
      expect(result.metadata.titleCount).toBeGreaterThan(0);
    });

    test("应该添加页面引用标记", async () => {
      const rawText = "这是第一页的内容。\n这是第二页的内容。";

      const pageInfo: PageInfo[] = [
        {
          pageNumber: 1,
          content: "这是第一页的内容。",
          contentHash: "hash1",
        },
        {
          pageNumber: 2,
          content: "这是第二页的内容。",
          contentHash: "hash2",
        },
      ];

      const fallbackProcessor = new LLMStructuredProcessor({
        enableFallback: true,
        timeout: 10, // 极短超时
      });

      const result = await fallbackProcessor.structurize(rawText, pageInfo);

      // 应该包含页面引用
      expect(result.markdown).toContain("[page:");
      expect(result.metadata.pageReferences.size).toBeGreaterThan(0);
    });
  });

  describe("元数据提取测试", () => {
    test("应该正确统计标题数量", () => {
      const markdown = `# 主标题
## 二级标题
### 三级标题
普通段落`;

      const processor = new LLMStructuredProcessor();
      const metadata = (processor as any).extractMetadata(markdown);

      expect(metadata.titleCount).toBe(3);
    });

    test("应该正确统计列表数量", () => {
      const markdown = `- 列表项 1
- 列表项 2
1. 有序列表 1
2. 有序列表 2`;

      const processor = new LLMStructuredProcessor();
      const metadata = (processor as any).extractMetadata(markdown);

      expect(metadata.listCount).toBe(4);
    });

    test("应该正确统计表格数量", () => {
      const markdown = `| 列1 | 列2 |
|-----|-----|
| 值1 | 值2 |
| 值3 | 值4 |`;

      const processor = new LLMStructuredProcessor();
      const metadata = (processor as any).extractMetadata(markdown);

      expect(metadata.tableCount).toBeGreaterThan(0);
    });

    test("应该正确提取页面引用", () => {
      const markdown = `段落 1 [page:1]
段落 2 [page:2]
段落 3 [page:1]`;

      const processor = new LLMStructuredProcessor();
      const metadata = (processor as any).extractMetadata(markdown);

      expect(metadata.pageReferences.has(1)).toBe(true);
      expect(metadata.pageReferences.has(2)).toBe(true);
      expect(metadata.pageReferences.get(1)?.length).toBe(2); // 页面 1 出现两次
    });
  });

  describe("提示词构建测试", () => {
    test("应该构建有效的系统提示词", () => {
      const processor = new LLMStructuredProcessor();
      const systemPrompt = (processor as any).buildSystemPrompt();

      expect(systemPrompt).toContain("文档结构化专家");
      expect(systemPrompt).toContain("Markdown");
      expect(systemPrompt).toContain("[page:N]");
    });

    test("应该构建有效的用户提示词", () => {
      const rawText = "测试文本";
      const pageInfo: PageInfo[] = [
        {
          pageNumber: 1,
          content: "测试内容",
          contentHash: "hash1",
        },
      ];

      const processor = new LLMStructuredProcessor();
      const userPrompt = (processor as any).buildUserPrompt(rawText, pageInfo);

      expect(userPrompt).toContain("原始文本");
      expect(userPrompt).toContain("页面信息");
      expect(userPrompt).toContain(rawText);
    });
  });
});
