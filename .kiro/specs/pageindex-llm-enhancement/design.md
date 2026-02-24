# PageIndex LLM 增强功能设计文档

> 功能名称：pageindex-llm-enhancement  
> 创建日期：2026-02-24  
> 状态：设计阶段  
> 版本：v1.0

## 1. 设计概述

### 1.1 设计目标

本设计文档描述了 PageIndex LLM 增强功能的技术实现方案，包括架构设计、组件设计、数据流设计和接口设计。

核心设计目标：

1. 使用 LLM 提取高质量语义标签，替代简单分词
2. 生成章节摘要并向量化，扩大语义覆盖
3. 提取实体信息，支持精确检索
4. 异步处理，不影响文档入库性能
5. 完善降级机制，确保系统可靠性

### 1.2 设计原则

- **非侵入式**：不改变现有文档处理主流程
- **异步优先**：所有 LLM 增强操作异步执行
- **降级友好**：LLM 不可用时自动回退到基础功能
- **性能优先**：批量处理，减少 API 调用次数
- **可观测性**：完整的日志记录和监控指标

## 2. 系统架构设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                      文档上传入口                              │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                   同步主流程                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │文档解析   │→│语义分块   │→│向量化     │→│全文索引   │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
│                                                ↓             │
│                                    ┌──────────────────┐     │
│                                    │PageIndex基础构建 │     │
│                                    │- 规则分词标签    │     │
│                                    │- 章节路径提取    │     │
│                                    │- 写入数据库      │     │
│                                    │  llm_processed=  │     │
│                                    │  false           │     │
│                                    └────────┬─────────┘     │
└─────────────────────────────────────────────┼───────────────┘
                                              │
                                              │ 异步触发
                                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   异步增强流程                                 │
│  ┌──────────────────────────────────────────────────────┐   │
│  │         LLMPageIndexEnhancer                         │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ 1. 查询待处理条目 (llm_processed=false)    │     │   │
│  │  └────────────────┬───────────────────────────┘     │   │
│  │                   ▼                                  │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ 2. 按文档分组，按批次处理 (8条/批)         │     │   │
│  │  └────────────────┬───────────────────────────┘     │   │
│  │                   ▼                                  │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ 3. 构造批量 Prompt                          │     │   │
│  │  └────────────────┬───────────────────────────┘     │   │
│  │                   ▼                                  │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ 4. 调用 LLM (deepseek-v3)                  │     │   │
│  │  │    - 超时: 60s                              │     │   │
│  │  │    - 重试: 3次                              │     │   │
│  │  └────────────────┬───────────────────────────┘     │   │
│  │                   ▼                                  │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ 5. 解析 JSON 响应 (容错)                   │     │   │
│  │  │    - semanticTags                          │     │   │
│  │  │    - summary                               │     │   │
│  │  │    - entities                              │     │   │
│  │  │    - topicCategory                         │     │   │
│  │  └────────────────┬───────────────────────────┘     │   │
│  │                   ▼                                  │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ 6. 摘要向量化 (EmbeddingService)           │     │   │
│  │  └────────────────┬───────────────────────────┘     │   │
│  │                   ▼                                  │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ 7. 更新数据库                               │     │   │
│  │  │    - llm_processed=true                    │     │   │
│  │  │    - llm_processed_at=now()                │     │   │
│  │  └────────────────────────────────────────────┘     │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 搜索架构增强

```
┌─────────────────────────────────────────────────────────────┐
│                      搜索请求                                  │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│              pageIndexSearch(query, datasetIds)              │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ 多路召回策略                                          │    │
│  │                                                       │    │
│  │  1. 内容全文匹配 (现有)                              │    │
│  │     ts_rank(content) → content_rank (权重 0.4)      │    │
│  │                                                       │    │
│  │  2. 摘要全文匹配 (新增)                              │    │
│  │     ts_rank(llm_summary) → summary_rank (权重 0.3)  │    │
│  │                                                       │    │
│  │  3. 语义标签匹配 (增强)                              │    │
│  │     query = ANY(semantic_tags) → tag_boost=2.0      │    │
│  │                                                       │    │
│  │  4. 实体精确匹配 (新增)                              │    │
│  │     query = ANY(entities) → entity_boost=3.0        │    │
│  │                                                       │    │
│  │  5. 摘要向量相似度 (可选)                            │    │
│  │     cosine_similarity(summary_embedding)            │    │
│  │     → vector_boost=2.0                              │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  综合得分计算:                                                │
│  score = (content_rank * 0.4 + summary_rank * 0.3)          │
│          * tag_boost * entity_boost                          │
│                                                               │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                   返回搜索结果                                 │
│  - 包含增强字段: llm_summary, entities, topic_category       │
└─────────────────────────────────────────────────────────────┘
```

### 2.3 数据流设计

```
文档上传
    │
    ├─ 同步流程 (主线程)
    │   └─ PageIndex 基础构建
    │       └─ 写入 page_index_entries
    │           └─ llm_processed = false
    │
    └─ 异步流程 (后台任务)
        └─ LLMPageIndexEnhancer.enhanceDocument()
            │
            ├─ 查询待处理条目
            │   SELECT * FROM page_index_entries
            │   WHERE document_id = ? AND llm_processed = false
            │
            ├─ 分批处理 (8条/批)
            │   └─ 批次间延迟 500ms
            │
            ├─ LLM 调用
            │   └─ 批量提取语义信息
            │
            ├─ 向量化
            │   └─ EmbeddingService.embed(summary)
            │
            └─ 更新数据库
                UPDATE page_index_entries SET
                  semantic_tags = ?,
                  llm_summary = ?,
                  entities = ?,
                  topic_category = ?,
                  summary_embedding = ?,
                  llm_processed = true,
                  llm_processed_at = now(),
                  llm_model = ?
                WHERE id = ?
```

## 3. 核心组件设计

### 3.1 LLMPageIndexEnhancer

**职责**：负责 PageIndex 条目的 LLM 增强处理

**位置**：`packages/knowledge-service/src/core/llm-pageindex-enhancer.ts`

**接口设计**：

````typescript
export interface LLMEnhancedData {
  entryId: string;
  semanticTags: string[]; // 3-8个概念级标签
  summary: string; // 1-2句话摘要
  entities: string[]; // 实体列表
  topicCategory: string; // 主题分类
}

export interface EnhancerOptions {
  batchSize?: number; // 批次大小，默认 8
  model?: string; // LLM 模型，默认 DASHSCOPE_MODEL
  timeout?: number; // 超时时间，默认 60000ms
  maxRetries?: number; // 最大重试次数，默认 3
  concurrency?: number; // 并发批次数，默认 2
  delayMs?: number; // 批次间延迟，默认 500ms
}

export class LLMPageIndexEnhancer {
  private llm: ChatOpenAI;
  private embeddingService: EmbeddingService;
  private repository: PageIndexRepository;
  private logger: KnowledgeLogger;
  private options: Required<EnhancerOptions>;

  constructor(options: EnhancerOptions = {}) {
    // 初始化配置
    this.options = {
      batchSize: options.batchSize || config.PAGEINDEX_ENHANCE_BATCH_SIZE,
      model: options.model || config.DASHSCOPE_MODEL,
      timeout: options.timeout || config.PAGEINDEX_ENHANCE_TIMEOUT,
      maxRetries: options.maxRetries || config.PAGEINDEX_ENHANCE_MAX_RETRIES,
      concurrency: options.concurrency || config.PAGEINDEX_ENHANCE_CONCURRENCY,
      delayMs: options.delayMs || config.PAGEINDEX_ENHANCE_DELAY_MS,
    };

    // 初始化依赖
    this.llm = new ChatOpenAI({
      model: this.options.model,
      timeout: this.options.timeout,
    });
    this.embeddingService = new EmbeddingService();
    this.repository = new PageIndexRepository();
    this.logger = getKnowledgeLogger();
  }

  /**
   * 为整个文档的 PageIndex 条目执行 LLM 增强
   * @param documentId 文档 ID
   */
  async enhanceDocument(documentId: string): Promise<void> {
    this.logger.info("开始 PageIndex LLM 增强", { documentId });

    try {
      // 1. 查询待处理条目
      const entries = await this.getPendingEntries(documentId);

      if (entries.length === 0) {
        this.logger.info("无待处理条目", { documentId });
        return;
      }

      this.logger.info("查询到待处理条目", {
        documentId,
        count: entries.length,
      });

      // 2. 分批处理
      const batches = this.createBatches(entries, this.options.batchSize);

      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];

        this.logger.info("处理批次", {
          documentId,
          batchIndex: i + 1,
          totalBatches: batches.length,
          batchSize: batch.length,
        });

        try {
          // 3. 处理单个批次
          const enhancements = await this.processBatch(batch);

          // 4. 应用增强结果
          await this.applyEnhancements(enhancements);

          this.logger.info("批次处理完成", {
            documentId,
            batchIndex: i + 1,
            successCount: enhancements.length,
          });

          // 5. 批次间延迟
          if (i < batches.length - 1) {
            await this.delay(this.options.delayMs);
          }
        } catch (error: any) {
          this.logger.error("批次处理失败", {
            documentId,
            batchIndex: i + 1,
            error: error.message,
          });
          // 单批次失败不影响其他批次
        }
      }

      this.logger.info("文档 PageIndex LLM 增强完成", { documentId });
    } catch (error: any) {
      this.logger.error("PageIndex LLM 增强失败", {
        documentId,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 处理单个批次的条目
   * @param entries 条目列表
   * @returns 增强数据列表
   */
  private async processBatch(
    entries: PageIndexEntry[],
  ): Promise<LLMEnhancedData[]> {
    // 1. 构造批量 Prompt
    const prompt = this.buildBatchPrompt(entries);

    // 2. 调用 LLM（带重试）
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= this.options.maxRetries; attempt++) {
      try {
        const response = await this.llm.invoke(prompt);
        const rawContent = response.content as string;

        // 3. 解析响应
        const enhancements = this.parseLLMResponse(rawContent, entries);

        return enhancements;
      } catch (error: any) {
        lastError = error;
        this.logger.warn("LLM 调用失败，准备重试", {
          attempt,
          maxRetries: this.options.maxRetries,
          error: error.message,
        });

        if (attempt < this.options.maxRetries) {
          // 指数退避
          await this.delay(Math.pow(2, attempt) * 1000);
        }
      }
    }

    throw new Error(
      `LLM 调用失败，已重试 ${this.options.maxRetries} 次: ${lastError?.message}`,
    );
  }

  /**
   * 构造批量提取 Prompt
   * @param entries 条目列表
   * @returns Prompt 文本
   */
  private buildBatchPrompt(entries: PageIndexEntry[]): string {
    const entriesText = entries
      .map((entry, index) => {
        return `[${index}] 类型：${entry.structure_type}
    章节路径：${entry.section_path.join(" > ")}
    内容：${entry.content.substring(0, 500)}`;
      })
      .join("\n\n");

    return `你是一个文档结构分析专家。请分析以下文档片段，为每个片段提取语义信息。

待分析的片段列表：
${entriesText}

请以 JSON 数组格式返回，数组长度与输入一致：
[
  {
    "index": 0,
    "semanticTags": ["标签1", "标签2", "标签3"],  // 3-8个概念级标签，捕捉核心语义
    "summary": "简洁摘要，1-2句话",               // 若内容过短（<30字）可返回空字符串
    "entities": ["实体1", "实体2"],               // 人名/机构名/产品名/专业术语
    "topicCategory": "主题分类"                   // 如：技术架构/业务流程/数据模型/API接口/配置说明/其他
  }
]

要求：
1. semanticTags 必须是概念级别（如"分布式锁"），不是单字词（如"锁"）
2. 中文内容用中文标签，英文内容用英文标签，混合内容两种都可
3. 严格返回合法 JSON，不要添加代码块标记
4. 数组长度必须与输入片段数量一致`;
  }

  /**
   * 解析 LLM JSON 响应，带容错
   * @param raw 原始响应文本
   * @param entries 原始条目列表
   * @returns 增强数据列表
   */
  private parseLLMResponse(
    raw: string,
    entries: PageIndexEntry[],
  ): LLMEnhancedData[] {
    try {
      // 清理可能的代码块标记
      let cleaned = raw.trim();
      if (cleaned.startsWith("```json")) {
        cleaned = cleaned.substring(7);
      }
      if (cleaned.startsWith("```")) {
        cleaned = cleaned.substring(3);
      }
      if (cleaned.endsWith("```")) {
        cleaned = cleaned.substring(0, cleaned.length - 3);
      }
      cleaned = cleaned.trim();

      // 解析 JSON
      const parsed = JSON.parse(cleaned);

      if (!Array.isArray(parsed)) {
        throw new Error("LLM 响应不是数组");
      }

      if (parsed.length !== entries.length) {
        this.logger.warn("LLM 响应数组长度不匹配", {
          expected: entries.length,
          actual: parsed.length,
        });
      }

      // 转换为增强数据
      const enhancements: LLMEnhancedData[] = [];

      for (let i = 0; i < Math.min(parsed.length, entries.length); i++) {
        const item = parsed[i];
        const entry = entries[i];

        enhancements.push({
          entryId: entry.id,
          semanticTags: Array.isArray(item.semanticTags)
            ? item.semanticTags
            : [],
          summary: typeof item.summary === "string" ? item.summary : "",
          entities: Array.isArray(item.entities) ? item.entities : [],
          topicCategory:
            typeof item.topicCategory === "string"
              ? item.topicCategory
              : "其他",
        });
      }

      return enhancements;
    } catch (error: any) {
      this.logger.error("解析 LLM 响应失败", {
        error: error.message,
        raw: raw.substring(0, 200),
      });
      throw new Error(`解析 LLM 响应失败: ${error.message}`);
    }
  }

  /**
   * 将增强数据写回数据库（包含摘要向量化）
   * @param enhancements 增强数据列表
   */
  private async applyEnhancements(
    enhancements: LLMEnhancedData[],
  ): Promise<void> {
    for (const enhancement of enhancements) {
      try {
        // 1. 摘要向量化（可选）
        let summaryEmbedding: number[] | null = null;
        if (enhancement.summary && enhancement.summary.length > 10) {
          try {
            summaryEmbedding = await this.embeddingService.embed(
              enhancement.summary,
            );
          } catch (error: any) {
            this.logger.warn("摘要向量化失败", {
              entryId: enhancement.entryId,
              error: error.message,
            });
            // 向量化失败不影响文本字段更新
          }
        }

        // 2. 更新数据库
        await this.repository.updateEnhancement(enhancement.entryId, {
          semantic_tags: enhancement.semanticTags,
          llm_summary: enhancement.summary,
          entities: enhancement.entities,
          topic_category: enhancement.topicCategory,
          summary_embedding: summaryEmbedding,
          llm_processed: true,
          llm_processed_at: new Date(),
          llm_model: this.options.model,
        });

        this.logger.debug("条目增强完成", {
          entryId: enhancement.entryId,
          tagsCount: enhancement.semanticTags.length,
          entitiesCount: enhancement.entities.length,
          hasSummary: !!enhancement.summary,
          hasEmbedding: !!summaryEmbedding,
        });
      } catch (error: any) {
        this.logger.error("应用增强数据失败", {
          entryId: enhancement.entryId,
          error: error.message,
        });
        // 单条目失败不影响其他条目
      }
    }
  }

  /**
   * 查询指定文档中尚未处理的条目
   * @param documentId 文档 ID
   * @returns 待处理条目列表
   */
  async getPendingEntries(documentId: string): Promise<PageIndexEntry[]> {
    return await this.repository.findPendingEntries(documentId);
  }

  /**
   * 创建批次
   * @param items 条目列表
   * @param batchSize 批次大小
   * @returns 批次数组
   */
  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * 延迟函数
   * @param ms 延迟毫秒数
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
````

### 3.2 PageIndexRepository 扩展

**职责**：数据库访问层，负责 PageIndex 条目的 CRUD 操作

**位置**：`packages/knowledge-service/src/repositories/pageindex-repository.ts`

**新增方法**：

```typescript
export class PageIndexRepository {
  private pool: Pool;
  private logger: KnowledgeLogger;

  /**
   * 查询待处理的条目
   * @param documentId 文档 ID
   * @returns 待处理条目列表
   */
  async findPendingEntries(documentId: string): Promise<PageIndexEntry[]> {
    const sql = `
      SELECT *
      FROM page_index_entries
      WHERE document_id = $1
        AND llm_processed = false
      ORDER BY created_at ASC
    `;

    const result = await this.pool.query(sql, [documentId]);
    return result.rows;
  }

  /**
   * 更新条目的增强数据
   * @param entryId 条目 ID
   * @param data 增强数据
   */
  async updateEnhancement(
    entryId: string,
    data: {
      semantic_tags: string[];
      llm_summary: string;
      entities: string[];
      topic_category: string;
      summary_embedding: number[] | null;
      llm_processed: boolean;
      llm_processed_at: Date;
      llm_model: string;
    },
  ): Promise<void> {
    const sql = `
      UPDATE page_index_entries
      SET
        semantic_tags = $2,
        llm_summary = $3,
        entities = $4,
        topic_category = $5,
        summary_embedding = $6,
        llm_processed = $7,
        llm_processed_at = $8,
        llm_model = $9,
        updated_at = now()
      WHERE id = $1
    `;

    await this.pool.query(sql, [
      entryId,
      data.semantic_tags,
      data.llm_summary,
      data.entities,
      data.topic_category,
      data.summary_embedding,
      data.llm_processed,
      data.llm_processed_at,
      data.llm_model,
    ]);
  }

  /**
   * 查询增强进度统计
   * @param datasetId 数据集 ID（可选）
   * @returns 进度统计
   */
  async getEnhancementProgress(datasetId?: string): Promise<{
    total: number;
    processed: number;
    pending: number;
    failed: number;
  }> {
    let sql = `
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE llm_processed = true) as processed,
        COUNT(*) FILTER (WHERE llm_processed = false) as pending,
        0 as failed
      FROM page_index_entries p
      JOIN knowledge_documents d ON p.document_id = d.id
    `;

    const params: any[] = [];
    if (datasetId) {
      sql += ` WHERE d.dataset_id = $1`;
      params.push(datasetId);
    }

    const result = await this.pool.query(sql, params);
    return result.rows[0];
  }

  /**
   * 批量查询待处理文档
   * @param datasetId 数据集 ID（可选）
   * @param limit 限制数量
   * @returns 文档 ID 列表
   */
  async findPendingDocuments(
    datasetId?: string,
    limit: number = 100,
  ): Promise<string[]> {
    let sql = `
      SELECT DISTINCT p.document_id
      FROM page_index_entries p
      JOIN knowledge_documents d ON p.document_id = d.id
      WHERE p.llm_processed = false
    `;

    const params: any[] = [];
    if (datasetId) {
      sql += ` AND d.dataset_id = $1`;
      params.push(datasetId);
    }

    sql += ` LIMIT $${params.length + 1}`;
    params.push(limit);

    const result = await this.pool.query(sql, params);
    return result.rows.map((row) => row.document_id);
  }
}
```

### 3.3 SearchService 增强

**职责**：搜索服务，负责 PageIndex 搜索逻辑

**位置**：`packages/knowledge-service/src/core/search-service.ts`

**修改方法**：

```typescript
export class SearchService {
  /**
   * PageIndex 搜索（增强版）
   * @param query 查询文本
   * @param datasetIds 数据集 ID 列表
   * @returns 搜索结果
   */
  private async pageIndexSearch(
    query: string,
    datasetIds: string[],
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

    const result = await this.pool.query(sql, [query, datasetIds]);

    return result.rows.map((row) => ({
      id: row.id,
      documentId: row.document_id,
      chunkId: row.chunk_id,
      content: row.content,
      sectionPath: row.section_path,
      structureType: row.structure_type,
      semanticTags: row.semantic_tags,
      llmSummary: row.llm_summary,
      entities: row.entities,
      topicCategory: row.topic_category,
      metadata: row.metadata,
      filename: row.filename,
      originalFilename: row.original_filename,
      score:
        (row.content_rank * 0.4 + row.summary_rank * 0.3) *
        row.tag_boost *
        row.entity_boost,
    }));
  }
}
```

### 3.4 DocumentService 集成

**职责**：文档处理服务，负责文档入库流程

**位置**：`packages/knowledge-service/src/core/document-service.ts`

**修改方法**：

```typescript
export class DocumentService {
  private enhancer: LLMPageIndexEnhancer;

  constructor() {
    this.enhancer = new LLMPageIndexEnhancer();
  }

  /**
   * 处理文档
   * @param documentId 文档 ID
   */
  async processDocument(documentId: string): Promise<void> {
    try {
      // ... 现有的文档处理逻辑 ...

      // PageIndex 基础构建（同步）
      await this.buildPageIndex(documentId);

      // 异步触发 LLM 增强
      if (config.PAGEINDEX_LLM_ENHANCE_ENABLED) {
        this.schedulePageIndexEnhancement(documentId);
      }
    } catch (error: any) {
      this.logger.error("文档处理失败", {
        documentId,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 调度 PageIndex LLM 增强任务
   * @param documentId 文档 ID
   */
  private schedulePageIndexEnhancement(documentId: string): void {
    // 使用 setImmediate 异步执行，不阻塞主流程
    setImmediate(() => {
      this.enhancer.enhanceDocument(documentId).catch((err) => {
        this.logger.warn("PageIndex LLM 增强失败，将在下次触发时重试", {
          documentId,
          error: err.message,
        });
      });
    });

    this.logger.info("已调度 PageIndex LLM 增强任务", { documentId });
  }
}
```

## 4. 数据库设计

### 4.1 表结构变更

**表名**：`page_index_entries`

**新增字段**：

```sql
-- LLM 生成的章节摘要
llm_summary TEXT NULL,

-- 主题分类
topic_category VARCHAR(100) NULL,

-- 实体列表
entities TEXT[] DEFAULT '{}',

-- 摘要向量（BGE-M3，1024维）
summary_embedding vector(1024) NULL,

-- 是否已完成 LLM 增强
llm_processed BOOLEAN DEFAULT FALSE,

-- LLM 处理完成时间
llm_processed_at TIMESTAMP WITH TIME ZONE NULL,

-- 使用的模型名称
llm_model VARCHAR(100) NULL
```

**字段说明**：

| 字段              | 类型         | 约束          | 说明                                                       |
| ----------------- | ------------ | ------------- | ---------------------------------------------------------- |
| llm_summary       | TEXT         | NULL          | LLM 生成的章节摘要，1-2句话                                |
| topic_category    | VARCHAR(100) | NULL          | 主题分类：技术架构/业务流程/数据模型/API接口/配置说明/其他 |
| entities          | TEXT[]       | DEFAULT '{}'  | 实体列表：人名/机构名/产品名/专业术语                      |
| summary_embedding | vector(1024) | NULL          | 摘要的向量表示，用于向量相似度搜索                         |
| llm_processed     | BOOLEAN      | DEFAULT FALSE | 是否已完成 LLM 增强                                        |
| llm_processed_at  | TIMESTAMPTZ  | NULL          | LLM 处理完成时间                                           |
| llm_model         | VARCHAR(100) | NULL          | 使用的模型名称，如 "deepseek-v3"                           |

### 4.2 索引设计

```sql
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

**索引说明**：

1. **摘要全文搜索索引**：支持对 llm_summary 字段的全文搜索
2. **实体搜索索引**：支持对 entities 数组的精确匹配
3. **未处理条目索引**：加速查询待处理条目，使用部分索引减少索引大小
4. **主题分类索引**：支持按主题分类筛选
5. **摘要向量索引**：支持基于摘要向量的相似度搜索，使用 IVFFlat 算法

### 4.3 迁移脚本

**文件位置**：`packages/knowledge-service/migrations/005_pageindex_llm_enhancement.sql`

```sql
-- PageIndex LLM 增强功能数据库迁移脚本
-- 版本：005
-- 创建日期：2026-02-24
-- 说明：为 page_index_entries 表添加 LLM 增强相关字段和索引

-- 1. 添加新字段
ALTER TABLE page_index_entries
  ADD COLUMN IF NOT EXISTS llm_summary TEXT,
  ADD COLUMN IF NOT EXISTS topic_category VARCHAR(100),
  ADD COLUMN IF NOT EXISTS entities TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS summary_embedding vector(1024),
  ADD COLUMN IF NOT EXISTS llm_processed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS llm_processed_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS llm_model VARCHAR(100);

-- 2. 创建索引
-- 摘要全文搜索索引
CREATE INDEX IF NOT EXISTS idx_pageindex_summary_fts
  ON page_index_entries
  USING GIN (to_tsvector('simple', COALESCE(llm_summary, '')));

-- 实体搜索索引
CREATE INDEX IF NOT EXISTS idx_pageindex_entities
  ON page_index_entries
  USING GIN (entities);

-- 未处理条目的部分索引
CREATE INDEX IF NOT EXISTS idx_pageindex_unprocessed
  ON page_index_entries (document_id, created_at)
  WHERE llm_processed = FALSE;

-- 主题分类索引
CREATE INDEX IF NOT EXISTS idx_pageindex_topic
  ON page_index_entries (topic_category)
  WHERE topic_category IS NOT NULL;

-- 摘要向量索引
CREATE INDEX IF NOT EXISTS idx_pageindex_summary_vec
  ON page_index_entries
  USING ivfflat (summary_embedding vector_cosine_ops)
  WITH (lists = 100);

-- 3. 添加注释
COMMENT ON COLUMN page_index_entries.llm_summary IS 'LLM 生成的章节摘要';
COMMENT ON COLUMN page_index_entries.topic_category IS '主题分类';
COMMENT ON COLUMN page_index_entries.entities IS '实体列表';
COMMENT ON COLUMN page_index_entries.summary_embedding IS '摘要向量';
COMMENT ON COLUMN page_index_entries.llm_processed IS '是否已完成 LLM 增强';
COMMENT ON COLUMN page_index_entries.llm_processed_at IS 'LLM 处理完成时间';
COMMENT ON COLUMN page_index_entries.llm_model IS '使用的模型名称';
```

**回滚脚本**：

```sql
-- 回滚 PageIndex LLM 增强功能
-- 警告：此操作将删除所有 LLM 增强数据

-- 1. 删除索引
DROP INDEX IF EXISTS idx_pageindex_summary_fts;
DROP INDEX IF EXISTS idx_pageindex_entities;
DROP INDEX IF EXISTS idx_pageindex_unprocessed;
DROP INDEX IF EXISTS idx_pageindex_topic;
DROP INDEX IF EXISTS idx_pageindex_summary_vec;

-- 2. 删除字段
ALTER TABLE page_index_entries
  DROP COLUMN IF EXISTS llm_summary,
  DROP COLUMN IF EXISTS topic_category,
  DROP COLUMN IF EXISTS entities,
  DROP COLUMN IF EXISTS summary_embedding,
  DROP COLUMN IF EXISTS llm_processed,
  DROP COLUMN IF EXISTS llm_processed_at,
  DROP COLUMN IF EXISTS llm_model;
```

## 5. API 设计

### 5.1 管理 API

#### 5.1.1 手动触发增强

**端点**：`POST /api/admin/pageindex/enhance`

**请求体**：

```typescript
{
  datasetId?: string;    // 可选，指定数据集 ID
  documentId?: string;   // 可选，指定文档 ID
  force?: boolean;       // 可选，是否强制重新增强
}
```

**响应**：

```typescript
{
  success: boolean;
  taskId: string;
  status: "queued" | "processing";
  message: string;
  estimatedMinutes?: number;
}
```

**实现**：

```typescript
// packages/knowledge-service/src/routes/admin.ts

router.post("/pageindex/enhance", async (c) => {
  const { datasetId, documentId, force } = await c.req.json();

  const logger = getKnowledgeLogger();
  logger.info("收到 PageIndex 增强请求", {
    datasetId,
    documentId,
    force,
  });

  try {
    const enhancer = new LLMPageIndexEnhancer();
    const repository = new PageIndexRepository();

    // 查询待处理文档
    let documentIds: string[];
    if (documentId) {
      documentIds = [documentId];
    } else {
      documentIds = await repository.findPendingDocuments(datasetId, 100);
    }

    if (documentIds.length === 0) {
      return c.json({
        success: true,
        message: "无待处理文档",
      });
    }

    // 生成任务 ID
    const taskId = `enhance_${Date.now()}`;

    // 异步处理
    setImmediate(async () => {
      for (const docId of documentIds) {
        try {
          await enhancer.enhanceDocument(docId);
        } catch (error: any) {
          logger.error("文档增强失败", {
            documentId: docId,
            error: error.message,
          });
        }
      }
    });

    return c.json({
      success: true,
      taskId,
      status: "queued",
      message: `已调度 ${documentIds.length} 个文档的增强任务`,
      estimatedMinutes: Math.ceil((documentIds.length * 5) / 60),
    });
  } catch (error: any) {
    logger.error("触发增强任务失败", {
      error: error.message,
    });

    return c.json(
      {
        success: false,
        message: `触发增强任务失败: ${error.message}`,
      },
      500,
    );
  }
});
```

#### 5.1.2 查询增强进度

**端点**：`GET /api/admin/pageindex/enhance/status`

**查询参数**：

```typescript
{
  datasetId?: string;    // 可选，指定数据集 ID
}
```

**响应**：

```typescript
{
  success: boolean;
  data: {
    total: number; // 总条目数
    processed: number; // 已处理数
    pending: number; // 待处理数
    failed: number; // 失败数
    processingRate: number; // 处理速率（条/分钟）
    estimatedMinutes: number; // 预估剩余时间（分钟）
  }
}
```

**实现**：

```typescript
// packages/knowledge-service/src/routes/admin.ts

router.get("/pageindex/enhance/status", async (c) => {
  const { datasetId } = c.req.query();

  try {
    const repository = new PageIndexRepository();
    const progress = await repository.getEnhancementProgress(datasetId);

    // 计算处理速率（假设平均 8 条/分钟）
    const processingRate = 8;
    const estimatedMinutes = Math.ceil(progress.pending / processingRate);

    return c.json({
      success: true,
      data: {
        ...progress,
        processingRate,
        estimatedMinutes,
      },
    });
  } catch (error: any) {
    return c.json(
      {
        success: false,
        message: `查询进度失败: ${error.message}`,
      },
      500,
    );
  }
});
```

## 6. 配置设计

### 6.1 环境变量

在 `.env` 文件中添加以下配置：

```bash
# PageIndex LLM 增强配置
PAGEINDEX_LLM_ENHANCE_ENABLED=true       # 是否启用 LLM 增强（默认 true）
PAGEINDEX_ENHANCE_BATCH_SIZE=8           # 每批处理条目数（默认 8）
PAGEINDEX_ENHANCE_CONCURRENCY=2          # 并发批次数（默认 2）
PAGEINDEX_ENHANCE_DELAY_MS=500           # 批次间延迟（默认 500ms）
PAGEINDEX_ENHANCE_TIMEOUT=60000          # LLM 超时（默认 60s）
PAGEINDEX_ENHANCE_MAX_RETRIES=3          # 最大重试次数（默认 3）
```

### 6.2 配置文件

在 `packages/knowledge-service/src/config/index.ts` 中添加：

```typescript
export const config = {
  // ... 现有配置 ...

  // PageIndex LLM 增强配置
  PAGEINDEX_LLM_ENHANCE_ENABLED:
    process.env.PAGEINDEX_LLM_ENHANCE_ENABLED !== "false",
  PAGEINDEX_ENHANCE_BATCH_SIZE: parseInt(
    process.env.PAGEINDEX_ENHANCE_BATCH_SIZE || "8",
  ),
  PAGEINDEX_ENHANCE_CONCURRENCY: parseInt(
    process.env.PAGEINDEX_ENHANCE_CONCURRENCY || "2",
  ),
  PAGEINDEX_ENHANCE_DELAY_MS: parseInt(
    process.env.PAGEINDEX_ENHANCE_DELAY_MS || "500",
  ),
  PAGEINDEX_ENHANCE_TIMEOUT: parseInt(
    process.env.PAGEINDEX_ENHANCE_TIMEOUT || "60000",
  ),
  PAGEINDEX_ENHANCE_MAX_RETRIES: parseInt(
    process.env.PAGEINDEX_ENHANCE_MAX_RETRIES || "3",
  ),
};
```

## 7. 错误处理设计

### 7.1 错误分类

| 错误类型         | 处理策略               | 影响范围 |
| ---------------- | ---------------------- | -------- |
| LLM API 不可用   | 跳过增强，保留基础标签 | 单个文档 |
| LLM 调用超时     | 指数退避重试 3 次      | 单个批次 |
| LLM 返回格式错误 | 解析容错，提取可用字段 | 单个批次 |
| 向量化失败       | 仍更新文本字段         | 单个条目 |
| 数据库写入失败   | 事务回滚，下次重试     | 单个条目 |
| 批次处理失败     | 记录错误，继续下一批次 | 单个批次 |

### 7.2 降级策略

```typescript
export class LLMPageIndexEnhancer {
  /**
   * 检查 LLM 服务是否可用
   */
  private async checkLLMAvailability(): Promise<boolean> {
    try {
      // 简单的健康检查
      const response = await this.llm.invoke("test");
      return true;
    } catch (error) {
      this.logger.warn("LLM 服务不可用", {
        error: error.message,
      });
      return false;
    }
  }

  /**
   * 增强文档（带降级）
   */
  async enhanceDocument(documentId: string): Promise<void> {
    // 检查 LLM 服务可用性
    const isAvailable = await this.checkLLMAvailability();

    if (!isAvailable) {
      this.logger.warn("LLM 服务不可用，跳过增强", { documentId });
      return;
    }

    // 正常增强流程
    // ...
  }
}
```

### 7.3 重试机制

```typescript
/**
 * 带重试的 LLM 调用
 */
private async callLLMWithRetry(
  prompt: string,
  maxRetries: number = 3
): Promise<string> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await this.llm.invoke(prompt);
      return response.content as string;
    } catch (error: any) {
      lastError = error;

      this.logger.warn('LLM 调用失败，准备重试', {
        attempt,
        maxRetries,
        error: error.message,
      });

      if (attempt < maxRetries) {
        // 指数退避：2^attempt 秒
        const delayMs = Math.pow(2, attempt) * 1000;
        await this.delay(delayMs);
      }
    }
  }

  throw new Error(
    `LLM 调用失败，已重试 ${maxRetries} 次: ${lastError?.message}`
  );
}
```

## 8. 监控与日志设计

### 8.1 日志级别

| 级别  | 使用场景                 |
| ----- | ------------------------ |
| debug | 详细的处理步骤、中间数据 |
| info  | 正常流程、关键操作       |
| warn  | 降级、重试、非致命错误   |
| error | 致命错误、处理失败       |

### 8.2 关键日志点

```typescript
// 1. 增强任务开始
this.logger.info("开始 PageIndex LLM 增强", {
  documentId,
  pendingCount: entries.length,
});

// 2. 批次处理开始
this.logger.info("处理批次", {
  documentId,
  batchIndex: i + 1,
  totalBatches: batches.length,
  batchSize: batch.length,
});

// 3. LLM 调用
this.logger.debug("调用 LLM", {
  batchSize: entries.length,
  promptLength: prompt.length,
});

// 4. LLM 响应
this.logger.debug("LLM 响应", {
  responseLength: response.length,
  parseSuccess: true,
});

// 5. 向量化
this.logger.debug("摘要向量化", {
  entryId,
  summaryLength: summary.length,
  embeddingDimension: embedding.length,
});

// 6. 数据库更新
this.logger.debug("更新数据库", {
  entryId,
  tagsCount: tags.length,
  entitiesCount: entities.length,
});

// 7. 批次完成
this.logger.info("批次处理完成", {
  documentId,
  batchIndex: i + 1,
  successCount: enhancements.length,
  duration: Date.now() - startTime,
});

// 8. 增强完成
this.logger.info("文档 PageIndex LLM 增强完成", {
  documentId,
  totalProcessed: entries.length,
  duration: Date.now() - startTime,
});

// 9. 错误日志
this.logger.error("批次处理失败", {
  documentId,
  batchIndex: i + 1,
  error: error.message,
  stack: error.stack,
});
```

### 8.3 监控指标

```typescript
export interface EnhancementMetrics {
  // 处理统计
  totalDocuments: number; // 总文档数
  processedDocuments: number; // 已处理文档数
  pendingDocuments: number; // 待处理文档数

  // 性能指标
  avgProcessingTime: number; // 平均处理时间（秒/文档）
  avgBatchTime: number; // 平均批次时间（秒/批次）
  processingRate: number; // 处理速率（条/分钟）

  // 质量指标
  avgTagsPerEntry: number; // 平均标签数
  avgEntitiesPerEntry: number; // 平均实体数
  summaryGenerationRate: number; // 摘要生成率
  embeddingSuccessRate: number; // 向量化成功率

  // 错误统计
  llmCallFailures: number; // LLM 调用失败次数
  parseFailures: number; // 解析失败次数
  embeddingFailures: number; // 向量化失败次数
  dbUpdateFailures: number; // 数据库更新失败次数
}
```

## 9. 性能优化设计

### 9.1 批量处理

- 每批处理 8 个条目，减少 API 调用次数
- 批次间延迟 500ms，避免 API 限流
- 支持并发处理多个批次（默认 2）

### 9.2 数据库优化

- 使用部分索引减少索引大小
- 使用 GIN 索引加速数组搜索
- 使用 IVFFlat 索引加速向量搜索
- 批量更新使用事务

### 9.3 缓存策略

```typescript
export class LLMPageIndexEnhancer {
  private embeddingCache: Map<string, number[]> = new Map();

  /**
   * 带缓存的向量化
   */
  private async embedWithCache(text: string): Promise<number[]> {
    // 检查缓存
    if (this.embeddingCache.has(text)) {
      return this.embeddingCache.get(text)!;
    }

    // 调用向量化服务
    const embedding = await this.embeddingService.embed(text);

    // 缓存结果（限制缓存大小）
    if (this.embeddingCache.size < 1000) {
      this.embeddingCache.set(text, embedding);
    }

    return embedding;
  }
}
```

## 10. 测试设计

### 10.1 单元测试

**测试文件**：`packages/knowledge-service/tests/llm-pageindex-enhancer.test.ts`

```typescript
describe("LLMPageIndexEnhancer", () => {
  describe("buildBatchPrompt", () => {
    it("应该正确构造批量 Prompt", () => {
      // 测试 Prompt 构造逻辑
    });
  });

  describe("parseLLMResponse", () => {
    it("应该正确解析有效的 JSON 响应", () => {
      // 测试正常解析
    });

    it("应该容错处理带代码块标记的响应", () => {
      // 测试容错解析
    });

    it("应该处理数组长度不匹配的情况", () => {
      // 测试长度不匹配
    });
  });

  describe("processBatch", () => {
    it("应该成功处理一个批次", async () => {
      // 测试批次处理
    });

    it("应该在失败时重试", async () => {
      // 测试重试机制
    });
  });

  describe("enhanceDocument", () => {
    it("应该成功增强整个文档", async () => {
      // 测试完整流程
    });

    it("应该在 LLM 不可用时跳过增强", async () => {
      // 测试降级
    });
  });
});
```

### 10.2 集成测试

**测试文件**：`packages/knowledge-service/tests/integration/pageindex-enhancement.test.ts`

```typescript
describe("PageIndex Enhancement Integration", () => {
  it("应该完整执行文档增强流程", async () => {
    // 1. 上传文档
    // 2. 等待 PageIndex 基础构建
    // 3. 触发 LLM 增强
    // 4. 验证增强结果
    // 5. 验证搜索功能
  });

  it("应该正确处理历史数据补偿", async () => {
    // 1. 创建未增强的条目
    // 2. 调用补偿 API
    // 3. 验证增强结果
  });
});
```

### 10.3 性能测试

```typescript
describe("PageIndex Enhancement Performance", () => {
  it("单文档（100页）增强应在 5 分钟内完成", async () => {
    // 性能测试
  });

  it("批量增强应保持稳定的处理速率", async () => {
    // 吞吐量测试
  });
});
```

## 11. 部署设计

### 11.1 部署步骤

1. **数据库迁移**

   ```bash
   bun run migrate
   ```

2. **配置环境变量**

   ```bash
   cp .env.example .env
   # 编辑 .env，设置 PAGEINDEX_* 配置
   ```

3. **重启服务**

   ```bash
   bun run restart
   ```

4. **验证部署**

   ```bash
   # 检查服务状态
   curl http://localhost:8912/health

   # 查询增强进度
   curl http://localhost:8912/api/admin/pageindex/enhance/status
   ```

### 11.2 灰度发布

1. **阶段 1**：仅启用数据库迁移，不启用增强功能

   ```bash
   PAGEINDEX_LLM_ENHANCE_ENABLED=false
   ```

2. **阶段 2**：对少量文档启用增强，观察效果

   ```bash
   PAGEINDEX_LLM_ENHANCE_ENABLED=true
   # 手动触发少量文档增强
   ```

3. **阶段 3**：全量启用，自动增强所有新文档
   ```bash
   PAGEINDEX_LLM_ENHANCE_ENABLED=true
   # 批量补偿历史数据
   ```

### 11.3 回滚方案

如果出现问题，可以快速回滚：

1. **禁用增强功能**

   ```bash
   PAGEINDEX_LLM_ENHANCE_ENABLED=false
   ```

2. **回滚数据库**（如需要）

   ```bash
   bun run migrate:rollback
   ```

3. **重启服务**
   ```bash
   bun run restart
   ```

---

**文档版本**：v1.0  
**最后更新**：2026-02-24  
**状态**：待评审
