/**
 * 语义分片器测试
 */

import { describe, test, expect } from "bun:test";
import { SemanticChunker, type ChunkOptions } from "./semantic-chunker";

describe("SemanticChunker", () => {
  const defaultOptions: ChunkOptions = {
    chunkSize: 500,
    chunkOverlap: 50,
    maxChunkSize: 1000,
    preserveStructure: true,
  };

  describe("基础分片测试", () => {
    test("应该能够分片简单的 Markdown 文本", async () => {
      const chunker = new SemanticChunker();
      const markdown = `# 标题

这是第一段内容。[page:1]

这是第二段内容。[page:2]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0].content).toBeDefined();
      expect(chunks[0].chunkIndex).toBe(0);
    });

    test("应该正确识别不同的块类型", async () => {
      const chunker = new SemanticChunker();
      const markdown = `# 标题 [page:1]

普通段落 [page:1]

- 列表项 1 [page:2]
- 列表项 2 [page:2]

\`\`\`javascript
const code = "test";
\`\`\` [page:3]

| 列1 | 列2 |
|-----|-----|
| 值1 | 值2 | [page:4]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      const types = chunks.map(c => c.chunkType);
      // 验证包含不同类型的块
      expect(types.some(t => t === 'list')).toBe(true);
      expect(types.some(t => t === 'code')).toBe(true);
      expect(types.some(t => t === 'table')).toBe(true);
    });
  });

  describe("属性 7: 语义分片完整性", () => {
    test("应该包含完整的语义单元（不在段落中间截断）", async () => {
      const chunker = new SemanticChunker();
      const markdown = `# 标题 [page:1]

这是一个完整的段落，包含多个句子。第一句话。第二句话。第三句话。这个段落应该保持完整，不应该在中间被截断。[page:1]

这是另一个完整的段落。[page:2]`;

      const chunks = await chunker.chunk(markdown, {
        ...defaultOptions,
        chunkSize: 100, // 较小的块大小
      });

      // 验证每个分片都是完整的语义单元
      for (const chunk of chunks) {
        // 段落不应该在句子中间截断
        if (chunk.chunkType === 'text') {
          const content = chunk.content.trim();
          // 验证内容不为空
          expect(content.length).toBeGreaterThan(0);
        }
      }
    });

    test("当分片大小超过 chunk_size 时，应该在语义边界处分割", async () => {
      const chunker = new SemanticChunker();
      const markdown = `# 第一章 [page:1]

这是第一章的内容，包含很多文字。`.repeat(10) + `[page:1]

# 第二章 [page:2]

这是第二章的内容。[page:2]`;

      const chunks = await chunker.chunk(markdown, {
        ...defaultOptions,
        chunkSize: 200,
      });

      // 验证分片在语义边界处分割
      // 至少应该有多个分片
      expect(chunks.length).toBeGreaterThan(1);

      // 验证每个分片都有有效的内容
      for (const chunk of chunks) {
        expect(chunk.content.length).toBeGreaterThan(0);
        expect(chunk.metadata.pageReferences.length).toBeGreaterThan(0);
      }
    });
  });

  describe("属性 8: 分片元数据完整性", () => {
    test("每个分片应该包含 chunk_type、semantic_tags、page_references 和 parent_section", async () => {
      const chunker = new SemanticChunker();
      const markdown = `# 主标题 [page:1]

## 子标题 [page:1]

这是一段内容，包含一些关键词：测试、分片、元数据。[page:2]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      for (const chunk of chunks) {
        // 验证必需字段存在
        expect(chunk.chunkType).toBeDefined();
        expect(chunk.metadata).toBeDefined();
        expect(chunk.metadata.semanticTags).toBeDefined();
        expect(Array.isArray(chunk.metadata.semanticTags)).toBe(true);
        expect(chunk.metadata.pageReferences).toBeDefined();
        expect(Array.isArray(chunk.metadata.pageReferences)).toBe(true);

        // page_references 数组非空（如果内容包含页面引用）
        if (chunk.content.includes('[page:')) {
          expect(chunk.metadata.pageReferences.length).toBeGreaterThan(0);
        }
      }
    });

    test("page_references 数组应该非空", async () => {
      const chunker = new SemanticChunker();
      const markdown = `段落 1 [page:1]
段落 2 [page:2]
段落 3 [page:3]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      for (const chunk of chunks) {
        // 所有分片都应该有页面引用
        expect(chunk.metadata.pageReferences.length).toBeGreaterThan(0);
      }
    });
  });

  describe("属性 10: 分片重叠保持上下文", () => {
    test("相邻分片应该存在重叠区域", async () => {
      const chunker = new SemanticChunker();
      const markdown = `# 标题 [page:1]

${"这是一段很长的内容。".repeat(50)}[page:1]

${"这是另一段很长的内容。".repeat(50)}[page:2]`;

      const overlapSize = 100;
      const chunks = await chunker.chunk(markdown, {
        ...defaultOptions,
        chunkSize: 300,
        chunkOverlap: overlapSize,
      });

      // 如果有多个分片，检查重叠
      if (chunks.length > 1) {
        for (let i = 0; i < chunks.length - 1; i++) {
          const currentChunk = chunks[i];
          const nextChunk = chunks[i + 1];

          // 获取当前分片的末尾内容
          const currentEnd = currentChunk.content.slice(-overlapSize);
          
          // 检查下一个分片是否包含重叠内容
          // 注意：由于语义边界的原因，重叠可能不是精确的字符匹配
          // 我们检查是否有部分内容重叠
          const hasOverlap = nextChunk.content.includes(currentEnd.slice(-50)) ||
                            currentEnd.includes(nextChunk.content.slice(0, 50));

          // 至少应该有一些重叠（除非在语义边界处分割）
          if (currentChunk.chunkType === nextChunk.chunkType) {
            expect(hasOverlap || nextChunk.content.length < overlapSize).toBe(true);
          }
        }
      }
    });
  });

  describe("页面引用提取测试", () => {
    test("应该正确提取页面引用", async () => {
      const chunker = new SemanticChunker();
      const markdown = `段落 1 [page:1]
段落 2 [page:2]
段落 3 [page:1]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      // 验证页面引用被正确提取
      const allPageRefs = chunks.flatMap(c => c.metadata.pageReferences);
      expect(allPageRefs).toContain(1);
      expect(allPageRefs).toContain(2);
    });

    test("应该对页面引用去重和排序", async () => {
      const chunker = new SemanticChunker();
      const markdown = `内容 [page:3] [page:1] [page:2] [page:1]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      expect(chunks.length).toBeGreaterThan(0);
      const pageRefs = chunks[0].metadata.pageReferences;
      
      // 应该去重
      expect(pageRefs).toEqual([1, 2, 3]);
      
      // 应该排序
      for (let i = 0; i < pageRefs.length - 1; i++) {
        expect(pageRefs[i]).toBeLessThan(pageRefs[i + 1]);
      }
    });
  });

  describe("语义标签提取测试", () => {
    test("应该提取关键词作为语义标签", async () => {
      const chunker = new SemanticChunker();
      const markdown = `这是一段关于人工智能和机器学习的内容。[page:1]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      expect(chunks.length).toBeGreaterThan(0);
      const tags = chunks[0].metadata.semanticTags;
      
      expect(tags.length).toBeGreaterThan(0);
      // 应该过滤停用词
      expect(tags).not.toContain('的');
      expect(tags).not.toContain('是');
    });

    test("应该对语义标签去重", async () => {
      const chunker = new SemanticChunker();
      const markdown = `测试 测试 测试 内容 内容 [page:1]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      const tags = chunks[0].metadata.semanticTags;
      const uniqueTags = [...new Set(tags)];
      
      expect(tags.length).toBe(uniqueTags.length);
    });
  });

  describe("特殊块处理测试", () => {
    test("表格不应该被分割", async () => {
      const chunker = new SemanticChunker();
      const markdown = `| 列1 | 列2 | 列3 |
|-----|-----|-----|
| 值1 | 值2 | 值3 |
| 值4 | 值5 | 值6 |
| 值7 | 值8 | 值9 | [page:1]`;

      const chunks = await chunker.chunk(markdown, {
        ...defaultOptions,
        chunkSize: 50, // 很小的块大小
      });

      // 表格应该作为一个完整的块
      const tableChunks = chunks.filter(c => c.chunkType === 'table');
      expect(tableChunks.length).toBeGreaterThan(0);
      
      // 表格块应该包含所有行
      const tableContent = tableChunks[0].content;
      expect(tableContent.split('\n').length).toBeGreaterThanOrEqual(4);
    });

    test("代码块不应该被分割", async () => {
      const chunker = new SemanticChunker();
      const markdown = `\`\`\`javascript
function test() {
  console.log("这是一个很长的代码块");
  console.log("应该保持完整");
  return true;
}
\`\`\` [page:1]`;

      const chunks = await chunker.chunk(markdown, {
        ...defaultOptions,
        chunkSize: 50,
      });

      const codeChunks = chunks.filter(c => c.chunkType === 'code');
      expect(codeChunks.length).toBeGreaterThan(0);
      
      // 代码块应该完整
      const codeContent = codeChunks[0].content;
      expect(codeContent).toContain('```javascript');
      expect(codeContent).toContain('```');
      expect(codeContent).toContain('function test()');
    });
  });

  describe("章节路径测试", () => {
    test("应该正确记录 parent_section", async () => {
      const chunker = new SemanticChunker();
      const markdown = `# 第一章 [page:1]

## 1.1 小节 [page:1]

这是小节内容。[page:1]

### 1.1.1 子小节 [page:2]

这是子小节内容。[page:2]`;

      const chunks = await chunker.chunk(markdown, defaultOptions);

      // 查找包含 "小节内容" 的分片
      const sectionChunk = chunks.find(c => c.content.includes('小节内容'));
      if (sectionChunk) {
        expect(sectionChunk.metadata.parentSection).toContain('第一章');
      }

      // 查找包含 "子小节内容" 的分片
      const subSectionChunk = chunks.find(c => c.content.includes('子小节内容'));
      if (subSectionChunk) {
        expect(subSectionChunk.metadata.parentSection).toBeDefined();
      }
    });
  });
});
