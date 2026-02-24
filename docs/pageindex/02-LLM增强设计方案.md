# PageIndex LLM 增强设计方案

> 创建日期：2026-02-24
> 版本：v1.0

## 一、设计目标

1. **高质量语义标签**：用 LLM 替代简单分词，提取概念级标签
2. **章节摘要向量化**：LLM 生成章节摘要，参与向量搜索扩大语义覆盖
3. **实体识别**：提取人名、机构、专业术语，支持精确实体检索
4. **非侵入式集成**：异步增强，不改变现有文档处理主流程
5. **完善降级**：LLM 不可用时自动回退到现有规则实现

---

## 二、整体架构

### 2.1 处理流程

```
文档上传
    │
    ▼
[同步主流程] ─────────────────────────────────────
    │
    ├─ 文档解析（Parser）
    ├─ 语义分块（SemanticChunker）
    ├─ 向量化（EmbeddingService）
    ├─ 全文索引（FullTextIndex）
    └─ PageIndex 基础构建（PageIndexBuilder）
         ├─ 规则分词标签（现有）
         ├─ 章节路径提取（现有）
         └─ 写入 page_index_entries（llm_processed=false）
                   │
                   │ 异步触发
                   ▼
[异步增强流程] ─────────────────────────────────────
    │
    ▼
LLMPageIndexEnhancer
    ├─ 读取 llm_processed=false 的条目
    ├─ 按文档批量分组
    ├─ 构造结构化 Prompt
    ├─ 调用 LLM（deepseek-v3）
    ├─ 解析 JSON 结构化输出
    │   ├─ semanticTags（语义标签）
    │   ├─ summary（章节摘要）
    │   ├─ entities（实体列表）
    │   └─ topicCategory（主题分类）
    ├─ 摘要向量化（EmbeddingService）
    └─ 更新 page_index_entries（llm_processed=true）
```

### 2.2 搜索时架构变更

```
查询请求
    │
    ▼
pageIndexSearch(query)
    ├─ 全文匹配（现有）：ts_rank on content
    ├─ 语义标签匹配（增强）：query = ANY(semantic_tags)  → tag_boost=2.0
    ├─ 摘要全文匹配（新增）：ts_rank on llm_summary     → summary_boost=1.5
    ├─ 实体精确匹配（新增）：query = ANY(entities)      → entity_boost=3.0
    └─ 摘要向量相似度（新增）：cosine_similarity        → vector_boost=2.0
```

---

## 三、数据库变更

### 3.1 page_index_entries 表新增字段

```sql
-- 迁移脚本：packages/knowledge-service/migrations/005_pageindex_llm_enhancement.sql

ALTER TABLE page_index_entries
  ADD COLUMN IF NOT EXISTS llm_summary       TEXT,
  ADD COLUMN IF NOT EXISTS topic_category    VARCHAR(100),
  ADD COLUMN IF NOT EXISTS entities          TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS summary_embedding vector(1024),   -- BGE-M3 维度
  ADD COLUMN IF NOT EXISTS llm_processed     BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS llm_processed_at  TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS llm_model         VARCHAR(100);

-- 摘要全文搜索索引
CREATE INDEX IF NOT EXISTS idx_pageindex_summary_fts
  ON page_index_entries
  USING GIN (to_tsvector('simple', COALESCE(llm_summary, '')));

-- 实体搜索索引
CREATE INDEX IF NOT EXISTS idx_pageindex_entities
  ON page_index_entries
  USING GIN (entities);

-- 未处理条目的部分索引（加速增强任务查询）
CREATE INDEX IF NOT EXISTS idx_pageindex_unprocessed
  ON page_index_entries (document_id, created_at)
  WHERE llm_processed = FALSE;

-- 主题分类索引
CREATE INDEX IF NOT EXISTS idx_pageindex_topic
  ON page_index_entries (topic_category)
  WHERE topic_category IS NOT NULL;

-- 摘要向量索引（IVFFlat，适合>10万条）
CREATE INDEX IF NOT EXISTS idx_pageindex_summary_vec
  ON page_index_entries
  USING ivfflat (summary_embedding vector_cosine_ops)
  WITH (lists = 100);
```

### 3.2 完整字段说明

| 字段 | 类型 | 说明 | 现有/新增 |
|------|------|------|---------|
| id | UUID | 主键 | 现有 |
| document_id | UUID | 文档 ID | 现有 |
| chunk_id | UUID | 关联分块 ID | 现有（待修复关联逻辑） |
| section_path | TEXT[] | 章节路径 | 现有 |
| content | TEXT | 原始内容 | 现有 |
| structure_type | VARCHAR | 结构类型 | 现有 |
| semantic_tags | TEXT[] | 语义标签（LLM增强后替换） | 现有→增强 |
| llm_summary | TEXT | LLM 生成的章节摘要 | **新增** |
| topic_category | VARCHAR(100) | 主题分类（如"技术架构"、"业务流程"） | **新增** |
| entities | TEXT[] | 实体列表（人名/机构/专业术语） | **新增** |
| summary_embedding | vector(1024) | 摘要的向量表示 | **新增** |
| llm_processed | BOOLEAN | 是否已完成 LLM 增强 | **新增** |
| llm_processed_at | TIMESTAMPTZ | LLM 处理完成时间 | **新增** |
| llm_model | VARCHAR(100) | 处理时使用的模型名称 | **新增** |

---

## 四、核心组件设计

### 4.1 LLMPageIndexEnhancer

文件：`packages/knowledge-service/src/core/llm-pageindex-enhancer.ts`

```typescript
export interface LLMEnhancedData {
  entryId: string;
  semanticTags: string[];    // 替换原有 semantic_tags
  summary: string;           // 章节摘要（1-3句话）
  entities: string[];        // 实体列表
  topicCategory: string;     // 主题分类
}

export interface EnhancerOptions {
  batchSize?: number;        // 每批处理条目数，默认 8
  model?: string;            // 默认 DASHSCOPE_MODEL
  timeout?: number;          // 默认 60000ms
  maxRetries?: number;       // 默认 3
}

export class LLMPageIndexEnhancer {
  private llm: ChatOpenAI;
  private embeddingService: EmbeddingService;
  private repository: PageIndexRepository;
  private logger: KnowledgeLogger;
  private options: Required<EnhancerOptions>;

  constructor(options: EnhancerOptions = {})

  /**
   * 为整个文档的 PageIndex 条目执行 LLM 增强
   * 异步执行，不阻塞调用方
   */
  async enhanceDocument(documentId: string): Promise<void>

  /**
   * 处理单个批次的条目
   * 使用结构化输出，一次 LLM 调用处理多条
   */
  private async processBatch(
    entries: PageIndexEntry[]
  ): Promise<LLMEnhancedData[]>

  /**
   * 构造批量提取 Prompt
   */
  private buildBatchPrompt(entries: PageIndexEntry[]): string

  /**
   * 解析 LLM JSON 响应，带容错
   */
  private parseLLMResponse(
    raw: string,
    entries: PageIndexEntry[]
  ): LLMEnhancedData[]

  /**
   * 将增强数据写回数据库（包含摘要向量化）
   */
  private async applyEnhancements(
    enhancements: LLMEnhancedData[]
  ): Promise<void>

  /**
   * 查询指定文档中尚未处理的条目
   */
  async getPendingEntries(documentId: string): Promise<PageIndexEntry[]>
}
```

### 4.2 Prompt 设计

**批量提取 Prompt（处理 8 条条目/次）：**

```
你是一个文档结构分析专家。请分析以下文档片段，为每个片段提取语义信息。

文档章节路径：{section_path}

待分析的片段列表：
[0] 类型：{structure_type}
    内容：{content}

[1] 类型：{structure_type}
    内容：{content}
...

请以 JSON 数组格式返回，数组长度与输入一致：
[
  {
    "index": 0,
    "semanticTags": ["标签1", "标签2", "标签3"],  // 3-8个概念级标签，捕捉核心语义
    "summary": "简洁摘要，1-2句话",               // 若内容过短（<30字）可返回空字符串
    "entities": ["实体1", "实体2"],               // 人名/机构名/产品名/专业术语
    "topicCategory": "主题分类"                   // 如：技术架构/业务流程/数据模型/API接口/配置说明
  }
]

要求：
1. semanticTags 必须是概念级别（如"分布式锁"），不是单字词（如"锁"）
2. 中文内容用中文标签，英文内容用英文标签，混合内容两种都可
3. 严格返回合法 JSON，不要添加代码块标记
```

### 4.3 搜索服务增强

文件：`packages/knowledge-service/src/core/search-service.ts`

修改 `pageIndexSearch()` 方法，增加对新字段的利用：

```typescript
private async pageIndexSearch(
  query: string,
  datasetIds: string[]
): Promise<PageIndexSearchResult[]> {
  const sql = `
    SELECT
      p.id,
      p.document_id,
      p.chunk_id,
      p.content,
      p.section_path,
      p.structure_type,
      p.semantic_tags,
      p.llm_summary,
      p.entities,
      p.topic_category,
      p.metadata,
      d.filename,
      d.original_filename,
      -- 原始内容全文搜索得分
      ts_rank(
        to_tsvector('simple', p.content),
        plainto_tsquery('simple', $1)
      ) AS content_rank,
      -- 摘要全文搜索得分（新增）
      COALESCE(
        ts_rank(
          to_tsvector('simple', COALESCE(p.llm_summary, '')),
          plainto_tsquery('simple', $1)
        ), 0
      ) AS summary_rank,
      -- 语义标签命中加成
      CASE WHEN $1 = ANY(p.semantic_tags) THEN 2.0 ELSE 1.0 END AS tag_boost,
      -- 实体精确匹配加成（新增）
      CASE WHEN $1 = ANY(p.entities) THEN 3.0 ELSE 1.0 END AS entity_boost
    FROM page_index_entries p
    JOIN knowledge_documents d ON p.document_id = d.id
    WHERE d.dataset_id = ANY($2)
      AND (
        to_tsvector('simple', p.content) @@ plainto_tsquery('simple', $1)
        OR to_tsvector('simple', COALESCE(p.llm_summary, ''))
               @@ plainto_tsquery('simple', $1)
        OR $1 = ANY(p.semantic_tags)
        OR $1 = ANY(p.entities)
      )
    ORDER BY
      (content_rank * 0.4 + summary_rank * 0.3) * tag_boost * entity_boost DESC
    LIMIT 100
  `;
  // ...
}
```

---

## 五、异步处理架构

### 5.1 触发机制

在 `document-service.ts` 的 `processDocument()` 末尾，PageIndex 基础构建完成后异步触发增强：

```typescript
// 主流程完成后，不 await，后台异步增强
this.schedulePageIndexEnhancement(documentId).catch(err => {
  this.logger.warn("PageIndex LLM 增强调度失败，将在下次触发时重试", {
    documentId,
    error: err.message,
  });
});
```

### 5.2 补偿机制

针对历史数据和失败重试，提供批量补偿接口：

```typescript
// 知识库服务 API 新增
POST /api/admin/pageindex/enhance
Body: { datasetId?: string, documentId?: string, force?: boolean }
```

### 5.3 处理状态监控

```typescript
// 查询增强进度
GET /api/admin/pageindex/enhance/status?datasetId=xxx
Response: {
  total: 1000,
  processed: 750,
  pending: 250,
  failed: 0,
  estimatedMinutes: 5
}
```

---

## 六、容错与降级策略

| 场景 | 处理方式 |
|------|---------|
| LLM API 不可用 | 跳过增强，保留现有规则标签，`llm_processed` 保持 false |
| LLM 返回格式错误 | 解析容错，提取可用字段，部分更新 |
| 单条目 LLM 超时 | 指数退避重试 3 次，超过则标记为跳过 |
| 向量化失败 | 仍更新文本字段，`summary_embedding` 留 null |
| 数据库写入失败 | 事务回滚，下次重新处理 |

---

## 七、配置项

在 `.env.example` 中新增以下配置：

```bash
# PageIndex LLM 增强配置
PAGEINDEX_LLM_ENHANCE_ENABLED=true       # 是否启用 LLM 增强（默认 true）
PAGEINDEX_ENHANCE_BATCH_SIZE=8           # 每批处理条目数（默认 8）
PAGEINDEX_ENHANCE_CONCURRENCY=2          # 并发批次数（默认 2）
PAGEINDEX_ENHANCE_DELAY_MS=500           # 批次间延迟，避免超限（默认 500ms）
```

---

## 八、与现有架构的兼容性

| 关注点 | 处理方式 |
|--------|---------|
| 不破坏现有搜索逻辑 | 新字段为 nullable，搜索 SQL 使用 COALESCE 兜底 |
| 不影响文档入库性能 | 完全异步，主流程无感知 |
| 不引入新的外部依赖 | 复用已有 ChatOpenAI + EmbeddingService |
| 支持增量处理历史数据 | 通过 `llm_processed=false` 索引精确定位待处理条目 |
| chunk_id 关联修复 | 在 PageIndexBuilder 中修复 chunk 关联逻辑（顺带修复） |
