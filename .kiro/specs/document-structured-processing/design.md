# 设计文档 - 文档结构化处理与精准检索系统

## 概述

本文档描述了基于 LLM 的文档结构化处理和 pageindex 精准检索系统的技术设计。该系统将现有的文档处理流程从简单的 OCR 文本提取升级为智能化的结构化处理，并通过 pageindex 机制实现精准的页面级检索。

### 设计目标

1. **结构化处理**: 使用 LLM 将 OCR 文本转换为结构化 Markdown，保留文档层次结构
2. **语义分片**: 基于语义边界进行智能分片，保持上下文完整性
3. **页面索引**: 建立 pageindex 机制，支持页面级精准定位
4. **混合检索**: 结合向量、关键词和 pageindex 的混合检索策略
5. **自动验证**: 自动验证处理结果的完整性和正确性
6. **高性能**: 首字响应 < 200ms，完整响应 < 2s，检索精度 ≥ 95%

### 技术栈

- **后端**: Bun + TypeScript
- **数据库**: PostgreSQL (主数据库) + LanceDB (向量数据库)
- **AI 模型**: Ollama (本地 LLM 服务)
  - 嵌入模型: `qllama/bge-m3:f16` (1024 维)
  - Reranker 模型: `qllama/bge-reranker-v2-m3:latest`
  - 结构化模型: 可配置 (默认使用 Ollama 的对话模型)
- **OCR**: Tesseract (已集成)
- **前端**: Vue 3 + TypeScript + Element Plus

## 架构设计

### 系统架构图

```mermaid
graph TB
    subgraph "前端层"
        UI[Vue 3 前端]
        WS[WebSocket 客户端]
    end

    subgraph "API 层"
        API[Knowledge Service API]
        Progress[进度管理器]
    end

    subgraph "处理层"
        DocService[文档服务]
        OCR[OCR 引擎]
        LLMStruct[LLM 结构化处理器]
        Chunker[语义分片器]
        Embedder[向量嵌入服务]
        PageIndexBuilder[PageIndex 构建器]
        Validator[自动验证器]
    end

    subgraph "检索层"
        SearchService[检索服务]
        VectorSearch[向量检索]
        KeywordSearch[关键词检索]
        PageIndexSearch[PageIndex 检索]
        Reranker[重排序器]
        AnswerGen[答案生成器]
    end

    subgraph "存储层"
        PG[(PostgreSQL)]
        Lance[(LanceDB)]
        FS[文件系统]
    end

    subgraph "外部服务"
        Ollama[Ollama LLM]
    end

    UI --> API
    UI --> WS
    WS --> Progress
    
    API --> DocService
    DocService --> OCR
    OCR --> LLMStruct
    LLMStruct --> Chunker
    Chunker --> Embedder
    Chunker --> PageIndexBuilder
    PageIndexBuilder --> Validator
    
    Embedder --> Ollama
    LLMStruct --> Ollama
    
    API --> SearchService
    SearchService --> VectorSearch
    SearchService --> KeywordSearch
    SearchService --> PageIndexSearch
    SearchService --> Reranker
    Reranker --> AnswerGen
    AnswerGen --> Ollama
    
    DocService --> PG
    DocService --> FS
    Embedder --> Lance
    VectorSearch --> Lance
    KeywordSearch --> PG
    PageIndexSearch --> PG
    Validator --> PG
```

### 数据流图

```mermaid
sequenceDiagram
    participant User as 用户
    participant API as API 层
    participant DocSvc as 文档服务
    participant OCR as OCR 引擎
    participant LLM as LLM 结构化
    participant Chunk as 语义分片
    participant Embed as 向量嵌入
    participant PIdx as PageIndex
    participant Valid as 验证器
    participant DB as 数据库
    participant WS as WebSocket

    User->>API: 上传文档
    API->>DocSvc: 处理文档
    DocSvc->>DB: 创建文档记录
    DocSvc->>WS: 发送进度: 上传完成
    
    DocSvc->>OCR: OCR 提取文本
    OCR->>DocSvc: 返回原始文本 + 页面信息
    DocSvc->>DB: 保存 pageindex 原始记录
    DocSvc->>WS: 发送进度: OCR 完成
    
    DocSvc->>LLM: 结构化处理
    LLM->>DocSvc: 返回结构化 Markdown
    DocSvc->>DB: 保存 Markdown 文件
    DocSvc->>WS: 发送进度: 结构化完成
    
    DocSvc->>Chunk: 语义分片
    Chunk->>DocSvc: 返回语义分片列表
    DocSvc->>DB: 保存分片记录
    DocSvc->>WS: 发送进度: 分片完成
    
    DocSvc->>Embed: 生成向量嵌入
    Embed->>DocSvc: 返回向量列表
    DocSvc->>DB: 保存向量到 LanceDB
    DocSvc->>WS: 发送进度: 嵌入完成
    
    DocSvc->>PIdx: 构建 PageIndex
    PIdx->>DocSvc: 返回索引条目
    DocSvc->>DB: 保存 PageIndex 条目
    DocSvc->>WS: 发送进度: 索引完成
    
    DocSvc->>Valid: 自动验证
    Valid->>DB: 查询验证数据
    DB->>Valid: 返回数据
    Valid->>DocSvc: 返回验证结果
    DocSvc->>DB: 更新文档状态
    DocSvc->>WS: 发送进度: 验证完成
    
    DocSvc->>User: 处理完成
```

## 组件与接口

### 1. LLM 结构化处理器 (LLMStructuredProcessor)

负责将 OCR 原始文本转换为结构化 Markdown。

#### 接口定义

```typescript
interface LLMStructuredProcessor {
  /**
   * 结构化处理文档
   * @param rawText OCR 原始文本
   * @param pageInfo 页面信息列表
   * @param options 处理选项
   * @returns 结构化 Markdown 和元数据
   */
  structurize(
    rawText: string,
    pageInfo: PageInfo[],
    options?: StructurizeOptions
  ): Promise<StructurizedResult>;
}

interface PageInfo {
  pageNumber: number;
  content: string;
  contentHash: string;
}

interface StructurizeOptions {
  model?: string;
  timeout?: number;
  enableFallback?: boolean;
}

interface StructurizedResult {
  markdown: string;
  metadata: {
    titleCount: number;
    paragraphCount: number;
    listCount: number;
    tableCount: number;
    pageReferences: Map<number, number[]>; // 页码 -> 行号列表
  };
  processingTime: number;
}
```

#### 实现策略

1. **提示词设计**:
```typescript
const STRUCTURIZE_PROMPT = `
你是一个文档结构化专家。请将以下 OCR 提取的原始文本转换为结构化的 Markdown 格式。

要求：
1. 识别并标记标题层级（使用 # ## ### 等）
2. 保留段落结构
3. 识别列表（有序和无序）
4. 识别表格并使用 Markdown 表格语法
5. 在每个段落末尾添加页面引用标记 [page:N]
6. 保持原文语义不变

原始文本：
{rawText}

页面信息：
{pageInfo}

请输出结构化的 Markdown 文本。
`;
```

2. **降级策略**: 当 LLM 超时或失败时，使用基础文本分段：
   - 按段落分割
   - 简单的标题识别（基于行长度和位置）
   - 保留页面引用

3. **超时控制**: 90 秒超时，使用 AbortController

### 2. 语义分片器 (SemanticChunker)

基于 LLM 的语义理解进行智能分片。

#### 接口定义

```typescript
interface SemanticChunker {
  /**
   * 语义分片
   * @param markdown 结构化 Markdown
   * @param options 分片选项
   * @returns 语义分片列表
   */
  chunk(
    markdown: string,
    options?: ChunkOptions
  ): Promise<SemanticChunk[]>;
}

interface ChunkOptions {
  chunkSize: number;
  chunkOverlap: number;
  maxChunkSize: number;
  preserveStructure: boolean;
}

interface SemanticChunk {
  content: string;
  chunkIndex: number;
  startOffset: number;
  endOffset: number;
  chunkType: 'text' | 'table' | 'list' | 'code' | 'header';
  metadata: {
    parentSection?: string;
    titleLevel?: number;
    titleText?: string;
    pageReferences: number[]; // 该分片涉及的页码列表
    semanticTags: string[];
  };
}
```

#### 实现策略

1. **语义边界识别**:
   - 标题边界（不跨标题分割）
   - 段落边界（保持段落完整）
   - 列表边界（保持列表项完整）
   - 表格边界（表格不分割）

2. **页面引用提取**:
   - 解析 Markdown 中的 `[page:N]` 标记
   - 记录每个分片涉及的页码

3. **语义标签生成**:
   - 提取关键词（使用简单的 TF-IDF）
   - 识别实体（如果有）
   - 记录结构类型

### 3. PageIndex 构建器 (PageIndexBuilder)

构建页面级索引。

#### 接口定义

```typescript
interface PageIndexBuilder {
  /**
   * 构建 PageIndex
   * @param documentId 文档 ID
   * @param markdown 结构化 Markdown
   * @param chunks 语义分片列表
   * @returns PageIndex 条目列表
   */
  build(
    documentId: string,
    markdown: string,
    chunks: SemanticChunk[]
  ): Promise<PageIndexEntry[]>;
}

interface PageIndexEntry {
  documentId: string;
  chunkId?: string;
  sectionPath: string[]; // 章节路径，如 ["第一章", "1.1 概述"]
  content: string;
  structureType: 'document' | 'section' | 'paragraph' | 'table' | 'list';
  semanticTags: string[];
  pageReferences: number[]; // 该条目涉及的页码
  metadata: {
    level?: number;
    lineNumber?: number;
    wordCount?: number;
  };
}
```

#### 实现策略

1. **章节路径构建**:
   - 解析 Markdown 标题层级
   - 维护标题栈
   - 为每个内容块构建完整路径

2. **结构类型识别**:
   - 标题 → section
   - 段落 → paragraph
   - 列表 → list
   - 表格 → table

3. **批量插入优化**:
   - 当条目数 > 1000 时使用批量插入
   - 每批 100 条记录

### 4. 自动验证器 (AutoValidator)

自动验证文档处理结果。

#### 接口定义

```typescript
interface AutoValidator {
  /**
   * 验证文档处理结果
   * @param documentId 文档 ID
   * @returns 验证结果
   */
  validate(documentId: string): Promise<ValidationResult>;
}

interface ValidationResult {
  success: boolean;
  checks: ValidationCheck[];
  errors: string[];
  warnings: string[];
  details: Record<string, any>;
}

interface ValidationCheck {
  name: string;
  passed: boolean;
  message: string;
  details?: any;
}
```

#### 验证项

1. **Markdown 文件完整性**:
   - 文件存在
   - 内容长度 > 原始文本 50%

2. **分片数量合理性**:
   - 分片数量在 (原始文本长度 / chunk_size) * [0.8, 1.5] 范围内

3. **页面引用完整性**:
   - 每个分片包含 page_references
   - page_references 非空

4. **向量嵌入完整性**:
   - embedding_count == chunk_count

5. **PageIndex 条目数量**:
   - pageindex_count > 0

6. **数据一致性**:
   - document → chunks (外键)
   - chunks → embeddings (一对一)
   - document → pageindex (一对多)

### 5. 混合检索服务 (HybridSearchService)

实现混合检索策略。

#### 接口定义

```typescript
interface HybridSearchService {
  /**
   * 混合检索
   * @param query 查询文本
   * @param options 检索选项
   * @returns 检索结果
   */
  search(
    query: string,
    options: SearchOptions
  ): Promise<SearchResult>;
}

interface SearchOptions {
  datasetIds: string[];
  searchMode: 'hybrid' | 'vector' | 'keyword' | 'pageindex';
  weights: {
    vectorWeight: number;
    keywordWeight: number;
    pageIndexWeight: number;
  };
  limit: number;
  minScore: number;
}

interface SearchResult {
  query: string;
  results: SearchResultItem[];
  searchTime: number;
  searchMode: string;
}

interface SearchResultItem {
  documentId: string;
  chunkId: string;
  content: string;
  score: number;
  pageReferences: number[];
  metadata: {
    filename: string;
    chunkIndex: number;
    sectionPath: string[];
    relevanceFactors: {
      vectorScore?: number;
      keywordScore?: number;
      pageIndexScore?: number;
      combinedScore: number;
    };
  };
}
```

#### 实现策略

1. **并行检索**:
```typescript
const [vectorResults, keywordResults, pageIndexResults] = await Promise.all([
  this.vectorSearch(query, options),
  this.keywordSearch(query, options),
  this.pageIndexSearch(query, options)
]);
```

2. **结果合并**:
   - 使用 chunk_id 作为唯一标识
   - 计算加权综合得分: `score = w1*vectorScore + w2*keywordScore + w3*pageIndexScore`
   - 按得分降序排序

3. **重排序**:
   - 使用 Reranker 模型对 top-K 结果重排序
   - 提升相关性

4. **降级策略**:
   - 如果结果 < 5 条，降低相似度阈值重新检索
   - 如果某个检索服务失败，使用其他可用结果

### 6. 答案生成器 (AnswerGenerator)

基于检索结果生成带页面引用的答案。

#### 接口定义

```typescript
interface AnswerGenerator {
  /**
   * 生成答案
   * @param query 用户查询
   * @param searchResults 检索结果
   * @param options 生成选项
   * @returns 生成的答案
   */
  generate(
    query: string,
    searchResults: SearchResultItem[],
    options?: GenerateOptions
  ): Promise<GeneratedAnswer>;
}

interface GenerateOptions {
  model?: string;
  timeout?: number;
  streaming?: boolean;
  maxTokens?: number;
}

interface GeneratedAnswer {
  answer: string;
  references: Reference[];
  confidence: number;
  generationTime: number;
}

interface Reference {
  documentId: string;
  filename: string;
  pageNumbers: number[];
  snippet: string;
}
```

#### 提示词设计

```typescript
const ANSWER_PROMPT = `
你是一个知识库助手。请基于以下检索结果回答用户的问题。

要求：
1. 回答要准确、简洁
2. 在回答中引用信息来源，格式：[来源: 文档名, 第N页]
3. 如果多个结果来自同一页面，合并引用
4. 在答案末尾附加完整的引用列表

用户问题：
{query}

检索结果：
{searchResults}

请生成答案。
`;
```

## 数据模型

### 数据库表结构

#### 1. 文档表 (knowledge_documents)

现有表，需要添加验证状态字段：

```sql
ALTER TABLE knowledge_documents 
ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'pending';
-- 可选值: pending, passed, failed

ALTER TABLE knowledge_documents
ADD COLUMN IF NOT EXISTS verification_result JSONB;
-- 存储验证详情
```

#### 2. PageIndex 原始记录表 (pageindex_raw)

存储 OCR 提取的原始页面信息：

```sql
CREATE TABLE IF NOT EXISTS pageindex_raw (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  content TEXT NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(document_id, page_number)
);

CREATE INDEX idx_pageindex_raw_document ON pageindex_raw(document_id);
CREATE INDEX idx_pageindex_raw_page ON pageindex_raw(document_id, page_number);
```

#### 3. PageIndex 条目表 (page_index_entries)

现有表，确保包含必要字段：

```sql
-- 确保表结构完整
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS page_references INTEGER[] DEFAULT '{}';
-- 存储该条目涉及的页码列表

CREATE INDEX IF NOT EXISTS idx_pageindex_page_refs 
ON page_index_entries USING GIN(page_references);
```

#### 4. 文档分片表 (document_chunks)

现有表，确保包含页面引用：

```sql
ALTER TABLE document_chunks
ADD COLUMN IF NOT EXISTS page_references INTEGER[] DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_chunks_page_refs 
ON document_chunks USING GIN(page_references);
```

### 文件存储结构

```
data/uploads/
  {userId}/
    {datasetId}/
      {date}/
        {documentId}/
          original.{ext}      # 原始文件
          content.md          # 结构化 Markdown
          metadata.json       # 处理元数据
```

## 错误处理

### 错误类型

```typescript
enum ProcessingErrorType {
  OCR_FAILED = 'ocr_failed',
  LLM_TIMEOUT = 'llm_timeout',
  LLM_FAILED = 'llm_failed',
  CHUNKING_FAILED = 'chunking_failed',
  EMBEDDING_FAILED = 'embedding_failed',
  PAGEINDEX_FAILED = 'pageindex_failed',
  VALIDATION_FAILED = 'validation_failed',
  DATABASE_ERROR = 'database_error',
}

class ProcessingError extends Error {
  constructor(
    public type: ProcessingErrorType,
    message: string,
    public details?: any
  ) {
    super(message);
  }
}
```

### 降级策略

1. **LLM 结构化失败** → 基础文本分段
2. **向量嵌入失败** → 标记为 partial_indexed，继续处理
3. **PageIndex 失败** → 记录错误，继续处理
4. **验证失败** → 标记为 verification_failed，允许重新处理

### 重试机制

```typescript
interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  initialDelay: 1000,
  maxDelay: 10000,
  backoffMultiplier: 2,
};
```

## 测试策略

### 单元测试

使用 Bun 的内置测试框架：

```typescript
import { describe, test, expect } from 'bun:test';

describe('SemanticChunker', () => {
  test('应该在语义边界处分割', async () => {
    const chunker = new SemanticChunker();
    const markdown = '# 标题\n\n段落1\n\n段落2';
    const chunks = await chunker.chunk(markdown, {
      chunkSize: 100,
      chunkOverlap: 20,
      maxChunkSize: 200,
      preserveStructure: true,
    });
    
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].chunkType).toBe('header');
  });
});
```

### 属性测试

使用 fast-check 进行属性测试（需要安装）：

```typescript
import fc from 'fast-check';

describe('PageIndexBuilder 属性测试', () => {
  test('属性: 所有 PageIndex 条目都应该有有效的 documentId', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uuid(),
        fc.string(),
        async (documentId, markdown) => {
          const builder = new PageIndexBuilder();
          const entries = await builder.build(documentId, markdown, []);
          
          return entries.every(entry => entry.documentId === documentId);
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### 集成测试

测试完整的文档处理流程：

```typescript
describe('文档处理集成测试', () => {
  test('应该完整处理 PDF 文档', async () => {
    const service = new DocumentService(pool, uploadDir);
    const testFile = await readFile('test.pdf');
    
    const document = await service.uploadDocument({
      datasetId: testDatasetId,
      file: new Blob([testFile]),
      filename: 'test.pdf',
    });
    
    // 等待处理完成
    await waitForProcessing(document.id, 60000);
    
    // 验证结果
    const result = await service.getDocument(document.id);
    expect(result.processingStatus).toBe('completed');
    expect(result.chunkCount).toBeGreaterThan(0);
    
    // 验证 Markdown 文件
    const mdPath = getMarkdownPath(document.id);
    expect(existsSync(mdPath)).toBe(true);
    
    // 验证 PageIndex
    const pageIndexCount = await getPageIndexCount(document.id);
    expect(pageIndexCount).toBeGreaterThan(0);
  });
});
```

## 正确性属性

*属性是一种特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*


### 属性 1: PageIndex 原始记录完整性

*对于任意* 完成 OCR 提取的文档，每个页面都应该有对应的 pageindex_raw 记录，且记录包含 page_number、content_hash 和 raw_text 字段

**验证需求**: 1.1, 1.2

### 属性 2: 超长页面分段存储

*对于任意* 内容长度超过 4096 字符的页面，系统应该将内容分段存储，且所有分段都保留相同的 page_number 引用

**验证需求**: 1.3

### 属性 3: 处理失败时 PageIndex 保留

*对于任意* 处理失败的文档，已创建的 pageindex_raw 记录应该被保留而不是删除

**验证需求**: 1.5

### 属性 4: Markdown 文件生成与保存

*对于任意* 完成结构化处理的文档，系统应该生成 content.md 文件并保存到文档存储路径，且文件包含页面引用标记 `[page:N]`

**验证需求**: 2.1, 2.4, 2.6

### 属性 5: 结构化元素识别

*对于任意* 结构化 Markdown 输出，应该包含至少一种结构化元素（标题、段落、列表、表格或代码块），且保留原始文档的层次结构

**验证需求**: 2.2, 2.3

### 属性 6: 表格和列表结构保留

*对于任意* 包含表格的文档，结构化 Markdown 应该使用 Markdown 表格语法；*对于任意* 包含多级列表的文档，应该保留列表的嵌套层次关系

**验证需求**: 2.7, 2.8

### 属性 7: 语义分片完整性

*对于任意* 语义分片，应该包含完整的语义单元（不在段落、列表项或表格中间截断），且当分片大小超过 chunk_size 时，应该在语义边界处分割

**验证需求**: 3.2, 3.3

### 属性 8: 分片元数据完整性

*对于任意* 语义分片，元数据应该包含 chunk_type、semantic_tags、page_references 和 parent_section 字段，且 page_references 数组非空

**验证需求**: 3.4, 3.5, 3.6

### 属性 9: 标题分片元数据

*对于任意* 包含标题的分片，元数据应该记录标题层级（titleLevel）和标题文本（titleText）

**验证需求**: 3.7

### 属性 10: 分片重叠保持上下文

*对于任意* 两个相邻的分片，应该存在重叠区域（长度为 overlap_size），以保持上下文连续性

**验证需求**: 3.8

### 属性 11: 向量嵌入生成与存储

*对于任意* 语义分片，系统应该生成 1024 维的向量嵌入，并存储到 Vector_Store 中，且向量记录包含 chunk_id、embedding、model_name 和 created_at 字段

**验证需求**: 4.1, 4.2, 4.4, 4.6

### 属性 12: 向量嵌入批处理

*对于任意* 批量嵌入生成操作，每批应该处理不超过 10 个分片

**验证需求**: 4.3

### 属性 13: 嵌入生成重试机制

*对于任意* 嵌入生成失败的分片，系统应该重试最多 3 次，如果 3 次后仍失败，应该标记为 embedding_failed 状态

**验证需求**: 4.5, 4.7 (example)

### 属性 14: PageIndex 条目完整性

*对于任意* 结构化 Markdown，系统应该为每个标题、段落和列表项创建 pageindex 条目，且条目包含 document_id、section_path、content、structure_type、semantic_tags 和 page_references 字段

**验证需求**: 5.1, 5.2, 5.3, 5.4

### 属性 15: 页面引用提取

*对于任意* 包含 `[page:N]` 标记的内容，系统应该提取页面编号并存储到 page_references 数组中

**验证需求**: 5.5

### 属性 16: 语义标签生成

*对于任意* pageindex 条目，系统应该生成至少一个语义标签（semantic_tags）

**验证需求**: 5.6

### 属性 17: 混合检索并行执行

*对于任意* 检索查询，系统应该并行执行向量检索、关键词检索和 pageindex 检索，且所有检索结果都包含 page_references 字段

**验证需求**: 6.1, 6.2, 6.3, 6.8

### 属性 18: 检索结果重排序

*对于任意* 初步检索结果，系统应该使用 Reranker 模型进行重排序

**验证需求**: 6.4

### 属性 19: 检索得分计算

*对于任意* 合并后的检索结果，综合得分应该等于 `vector_weight * vectorScore + keyword_weight * keywordScore + pageindex_weight * pageIndexScore`

**验证需求**: 6.5

### 属性 20: 答案生成包含页面引用

*对于任意* LLM 生成的答案，应该包含页面引用标记（格式：`[来源: 文档名, 第N页]`），且答案末尾附加完整的引用列表

**验证需求**: 7.1, 7.2, 7.3, 7.6

### 属性 21: 页面引用去重

*对于任意* 来自同一页面的多个检索结果，答案中的页面引用应该被合并，避免重复

**验证需求**: 7.5

### 属性 22: 流式输出支持

*对于任意* 答案生成请求，系统应该支持流式输出模式

**验证需求**: 7.8

### 属性 23: 并发文档处理

*对于任意* 多个同时上传的文档，系统应该能够并发处理，且每个文档的处理过程相互独立

**验证需求**: 8.1

### 属性 24: 批量操作降级

*对于任意* 失败的批量操作，系统应该降级为逐条处理，并记录失败项

**验证需求**: 8.4

### 属性 25: 超时控制

*对于任意* 处理操作，系统应该实现超时控制：OCR 120秒、LLM 结构化 90秒、嵌入生成 60秒、检索 10秒

**验证需求**: 8.5

### 属性 26: 检索性能要求

*对于任意* 检索请求，系统应该在 200ms 内返回首字响应，并在 2 秒内完成完整的检索和答案生成流程

**验证需求**: 8.7, 8.8

### 属性 27: LLM 结构化失败降级

*对于任意* LLM 结构化处理失败的文档，系统应该降级为基础文本分段处理，而不是标记为失败

**验证需求**: 9.1

### 属性 28: 向量嵌入失败继续处理

*对于任意* 向量嵌入生成失败的文档，系统应该继续处理并标记为 partial_indexed 状态，而不是中断处理

**验证需求**: 9.2

### 属性 29: PageIndex 失败不中断

*对于任意* pageindex 创建失败的文档，系统应该记录错误但继续处理，不中断文档处理流程

**验证需求**: 9.3

### 属性 30: 检索服务部分失败降级

*对于任意* 检索请求，如果部分检索服务失败，系统应该使用可用的检索结果继续处理

**验证需求**: 9.4

### 属性 31: 错误通知

*对于任意* 处理过程中发生的错误，系统应该通过进度管理器发送错误通知

**验证需求**: 9.6

### 属性 32: 失败文档重新处理

*对于任意* 失败的文档，系统应该支持重新处理，且重新处理时应该跳过已成功的处理步骤

**验证需求**: 9.7, 9.8

### 属性 33: 实时进度更新

*对于任意* 正在处理的文档，系统应该通过进度管理器实时发送进度更新，且阶段变更时应该在 100ms 内发送更新事件

**验证需求**: 10.2, 13.1, 13.2

### 属性 34: 错误详情显示

*对于任意* 处理错误，系统应该在前端显示错误详情和建议的解决方案

**验证需求**: 13.5

### 属性 35: 处理日志持久化

*对于任意* 文档处理过程，系统应该保存完整的处理日志到数据库，保留期限 30 天

**验证需求**: 13.7

### 属性 36: 事务原子性

*对于任意* 文档处理操作，系统应该使用事务确保文档、分片和向量记录的原子性创建

**验证需求**: 12.1

### 属性 37: PageIndex 条目验证

*对于任意* 创建的 pageindex 条目，系统应该验证 document_id 和 page_number 的有效性

**验证需求**: 12.2

### 属性 38: 分片内容哈希

*对于任意* 分片，系统应该计算 content_hash 以检测内容变更

**验证需求**: 12.3

### 属性 39: 重新处理清理旧数据

*对于任意* 重新处理的文档，系统应该删除旧的分片和向量记录

**验证需求**: 12.4

### 属性 40: 级联删除

*对于任意* 删除的文档，系统应该级联删除相关的分片、向量和 pageindex 记录

**验证需求**: 12.7

### 属性 41: 自动验证执行

*对于任意* 处理完成的文档，系统应该自动执行验证流程

**验证需求**: 14.1

### 属性 42: Markdown 文件验证

*对于任意* 处理完成的文档，验证器应该检查 Markdown 文件是否存在且内容长度大于原始文本的 50%

**验证需求**: 14.2

### 属性 43: 分片数量验证

*对于任意* 处理完成的文档，验证器应该检查分片数量是否在 (原始文本长度 / chunk_size) * [0.8, 1.5] 范围内

**验证需求**: 14.3

### 属性 44: 分片页面引用验证

*对于任意* 处理完成的文档，验证器应该检查每个分片是否包含有效的 page_references

**验证需求**: 14.4

### 属性 45: 向量嵌入完整性验证

*对于任意* 处理完成的文档，验证器应该检查 embedding_count 是否等于 chunk_count

**验证需求**: 14.5

### 属性 46: PageIndex 条目数量验证

*对于任意* 处理完成的文档，验证器应该检查 pageindex 条目数量是否大于 0

**验证需求**: 14.6

### 属性 47: 数据一致性验证

*对于任意* 处理完成的文档，验证器应该检查数据库记录的一致性：document → chunks → embeddings → pageindex

**验证需求**: 14.7

### 属性 48: 验证失败处理

*对于任意* 验证失败的文档，系统应该将文档状态设置为 verification_failed 并记录失败原因

**验证需求**: 14.8

### 属性 49: 验证成功处理

*对于任意* 验证通过的文档，系统应该将文档状态设置为 completed 并启用检索

**验证需求**: 14.9

### 属性 50: 验证报告生成

*对于任意* 执行的验证，系统应该生成验证报告并存储到数据库，包含验证项、验证结果和验证时间

**验证需求**: 14.10
