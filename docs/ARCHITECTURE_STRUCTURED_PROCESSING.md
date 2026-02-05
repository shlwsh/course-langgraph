# 文档结构化处理与精准检索系统 - 技术架构文档

> **版本**: 2.0.0  
> **更新日期**: 2026-02-05  
> **状态**: 已实现

## 概述

本文档描述文档结构化处理与精准检索系统的技术架构，包括系统组件、数据流、核心算法和技术选型。

## 目录

- [1. 系统架构](#1-系统架构)
- [2. 核心组件](#2-核心组件)
- [3. 数据流](#3-数据流)
- [4. 技术选型](#4-技术选型)
- [5. 性能优化](#5-性能优化)
- [6. 安全设计](#6-安全设计)

---

## 1. 系统架构

### 1.1 整体架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                          前端层 (Vue 3)                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ 文档管理界面  │  │ 检索界面      │  │ 验证结果界面  │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP/SSE
┌────────────────────────────▼────────────────────────────────────┐
│                        API 层 (Hono)                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ 文档上传 API  │  │ 检索 API      │  │ 验证 API      │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                        服务层 (Business Logic)                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ DocumentService - 文档处理服务                             │  │
│  │  ├─ LLMStructuredProcessor (LLM 结构化处理)               │  │
│  │  ├─ SemanticChunker (语义分片)                            │  │
│  │  ├─ PageIndexBuilder (PageIndex 构建)                    │  │
│  │  └─ AutoValidator (自动验证)                              │  │
│  └──────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ HybridSearchService - 混合检索服务                         │  │
│  │  ├─ VectorSearch (向量检索)                               │  │
│  │  ├─ KeywordSearch (关键词检索)                            │  │
│  │  ├─ PageIndexSearch (PageIndex 检索)                     │  │
│  │  └─ Reranker (重排序)                                     │  │
│  └──────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ AnswerGenerator - 答案生成服务                            │  │
│  │  ├─ PromptBuilder (提示词构建)                            │  │
│  │  ├─ LLMCaller (LLM 调用)                                 │  │
│  │  └─ ReferenceEmbedder (引用嵌入)                         │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                        数据层 (Data Layer)                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ PostgreSQL    │  │ LanceDB       │  │ 文件存储      │          │
│  │ (关系数据)    │  │ (向量数据)    │  │ (Markdown)    │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                        外部服务层                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Ollama LLM    │  │ Tesseract OCR │  │ Kreuzberg OCR │          │
│  │ (结构化/生成)  │  │ (文本提取)    │  │ (文本提取)    │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 分层架构

| 层级 | 职责 | 技术栈 |
|-----|------|--------|
| **前端层** | 用户界面、交互逻辑 | Vue 3, TypeScript, Element Plus |
| **API 层** | 路由、请求处理、响应格式化 | Hono, SSE |
| **服务层** | 业务逻辑、数据处理 | TypeScript, Bun |
| **数据层** | 数据持久化、查询 | PostgreSQL, LanceDB |
| **外部服务层** | AI 模型、OCR 服务 | Ollama, Tesseract, Kreuzberg |

---

## 2. 核心组件

### 2.1 LLMStructuredProcessor (LLM 结构化处理器)

**职责**: 将 OCR 提取的原始文本转换为结构化的 Markdown 格式

**核心功能**:
- 识别文档结构（标题、段落、列表、表格）
- 生成 Markdown 格式输出
- 嵌入页面引用标记 `[page:N]`
- 提取元数据（标题数、段落数等）

**技术实现**:
```typescript
class LLMStructuredProcessor {
  async structurize(
    rawText: string,
    pageInfo: PageInfo[],
    options: StructurizeOptions
  ): Promise<StructuredResult> {
    // 1. 构建提示词
    const prompt = this.buildPrompt(rawText, pageInfo);
    
    // 2. 调用 Ollama LLM
    const response = await this.callLLM(prompt, {
      timeout: 90000 // 90秒超时
    });
    
    // 3. 解析响应并嵌入页面引用
    const markdown = this.embedPageReferences(response, pageInfo);
    
    // 4. 提取元数据
    const metadata = this.extractMetadata(markdown);
    
    return { markdown, metadata };
  }
}
```

**降级策略**:
- LLM 超时或失败 → 基础文本分段处理
- 保留页面引用
- 简单标题识别（基于行长度和位置）

---

### 2.2 SemanticChunker (语义分片器)

**职责**: 基于语义边界对结构化 Markdown 进行智能分片

**核心功能**:
- 识别语义边界（标题、段落、列表、表格）
- 保持语义单元完整性
- 提取页面引用
- 生成语义标签（TF-IDF）
- 实现分片重叠

**技术实现**:
```typescript
class SemanticChunker {
  async chunk(
    markdown: string,
    options: ChunkOptions
  ): Promise<Chunk[]> {
    // 1. 解析 Markdown 结构
    const ast = this.parseMarkdown(markdown);
    
    // 2. 在语义边界处分割
    const semanticUnits = this.splitAtSemanticBoundaries(ast);
    
    // 3. 生成分片
    const chunks = [];
    for (const unit of semanticUnits) {
      const chunk = {
        content: unit.content,
        pageReferences: this.extractPageReferences(unit),
        metadata: {
          chunkType: unit.type,
          semanticTags: this.generateSemanticTags(unit),
          parentSection: unit.section,
          titleLevel: unit.titleLevel,
          titleText: unit.titleText
        }
      };
      chunks.push(chunk);
    }
    
    // 4. 添加重叠区域
    return this.addOverlap(chunks, options.overlapSize);
  }
}
```

**分片策略**:
- 不强制截断语义单元
- 保持上下文连续性
- 重叠大小可配置（默认 200 字符）

---

### 2.3 PageIndexBuilder (PageIndex 构建器)

**职责**: 构建页面级索引，支持快速定位

**核心功能**:
- 解析 Markdown 结构
- 维护标题栈构建章节路径
- 为不同类型内容创建索引条目
- 提取页面引用和语义标签

**技术实现**:
```typescript
class PageIndexBuilder {
  async build(
    documentId: string,
    markdown: string,
    chunks: Chunk[]
  ): Promise<PageIndexEntry[]> {
    const entries: PageIndexEntry[] = [];
    const titleStack: string[] = [];
    
    // 1. 解析 Markdown
    const ast = this.parseMarkdown(markdown);
    
    // 2. 遍历 AST 节点
    for (const node of ast.children) {
      // 更新标题栈
      if (node.type === 'heading') {
        this.updateTitleStack(titleStack, node);
      }
      
      // 创建索引条目
      const entry = {
        documentId,
        sectionPath: [...titleStack],
        content: node.content,
        structureType: node.type,
        semanticTags: this.generateSemanticTags(node),
        pageReferences: this.extractPageReferences(node)
      };
      
      entries.push(entry);
    }
    
    // 3. 批量插入（每批 100 条）
    if (entries.length > 1000) {
      await this.batchInsert(entries, 100);
    } else {
      await this.insert(entries);
    }
    
    return entries;
  }
}
```

**索引类型**:
- `section`: 标题
- `paragraph`: 段落
- `list`: 列表
- `table`: 表格

---

### 2.4 HybridSearchService (混合检索服务)

**职责**: 结合多种检索策略提供精准检索

**核心功能**:
- 并行执行向量检索、关键词检索、PageIndex 检索
- 结果合并与去重
- 加权综合得分计算
- Reranker 重排序

**技术实现**:
```typescript
class HybridSearchService {
  async search(
    query: string,
    options: SearchOptions
  ): Promise<SearchResult[]> {
    // 1. 并行执行三种检索
    const [vectorResults, keywordResults, pageIndexResults] = 
      await Promise.all([
        this.vectorSearch(query, options),
        this.keywordSearch(query, options),
        this.pageIndexSearch(query, options)
      ]);
    
    // 2. 合并结果并去重
    const merged = this.mergeResults([
      vectorResults,
      keywordResults,
      pageIndexResults
    ]);
    
    // 3. 计算加权综合得分
    const scored = this.calculateWeightedScore(merged, {
      vectorWeight: 0.4,
      keywordWeight: 0.3,
      pageIndexWeight: 0.3
    });
    
    // 4. Reranker 重排序
    const reranked = await this.rerank(query, scored);
    
    // 5. 按得分排序并返回
    return reranked.sort((a, b) => b.score - a.score);
  }
}
```

**检索权重**:
- 向量检索: 40%
- 关键词检索: 30%
- PageIndex 检索: 30%
- 可通过 API 动态调整

---

### 2.5 AnswerGenerator (答案生成器)

**职责**: 基于检索结果生成带页面引用的答案

**核心功能**:
- 构建包含检索结果的提示词
- 调用 LLM 生成答案
- 嵌入页面引用标记
- 支持流式输出

**技术实现**:
```typescript
class AnswerGenerator {
  async generate(
    query: string,
    searchResults: SearchResult[],
    options: GenerateOptions
  ): Promise<string | AsyncGenerator<string>> {
    // 1. 构建提示词
    const prompt = this.buildPrompt(query, searchResults);
    
    // 2. 调用 LLM
    if (options.streaming) {
      return this.generateStreaming(prompt);
    } else {
      const answer = await this.generateSync(prompt);
      
      // 3. 嵌入页面引用
      return this.embedReferences(answer, searchResults);
    }
  }
  
  private embedReferences(
    answer: string,
    results: SearchResult[]
  ): string {
    // 提取所有页面引用
    const references = this.extractReferences(results);
    
    // 在答案中嵌入引用标记
    let enhanced = answer;
    for (const ref of references) {
      enhanced = this.insertReference(enhanced, ref);
    }
    
    // 附加完整引用列表
    enhanced += '\n\n## 参考来源\n';
    for (const ref of references) {
      enhanced += `- ${ref.filename}, 第${ref.page}页\n`;
    }
    
    return enhanced;
  }
}
```

**引用格式**:
- 内联引用: `[来源: 文档名, 第N页]`
- 引用列表: 答案末尾附加完整列表

---

### 2.6 AutoValidator (自动验证器)

**职责**: 自动验证文档处理结果的完整性和正确性

**核心功能**:
- Markdown 文件验证
- 分片数量验证
- 页面引用验证
- 向量嵌入验证
- PageIndex 条目验证
- 数据一致性验证

**技术实现**:
```typescript
class AutoValidator {
  async validate(documentId: string): Promise<ValidationResult> {
    const checks: ValidationCheck[] = [];
    
    // 1. Markdown 文件验证
    checks.push(await this.validateMarkdown(documentId));
    
    // 2. 分片数量验证
    checks.push(await this.validateChunkCount(documentId));
    
    // 3. 页面引用验证
    checks.push(await this.validatePageReferences(documentId));
    
    // 4. 向量嵌入验证
    checks.push(await this.validateEmbeddings(documentId));
    
    // 5. PageIndex 条目验证
    checks.push(await this.validatePageIndex(documentId));
    
    // 6. 数据一致性验证
    checks.push(await this.validateDataConsistency(documentId));
    
    // 7. 生成验证报告
    const passed = checks.filter(c => c.status === 'passed').length;
    const total = checks.length;
    
    return {
      status: passed === total ? 'passed' : 'failed',
      score: passed,
      total,
      checks,
      timestamp: new Date().toISOString()
    };
  }
}
```

**验证项**:
1. Markdown 文件存在且内容长度 > 原始文本 50%
2. 分片数量在合理范围内（0.8-1.5 倍预期值）
3. 每个分片包含有效的页面引用
4. 向量嵌入数量 = 分片数量
5. PageIndex 条目数量 > 0
6. 数据库外键关系完整

---

## 3. 数据流

### 3.1 文档处理流程

```
┌─────────────┐
│ 1. 文档上传  │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 2. OCR 提取  │ ──► pageindex_raw 表
└──────┬──────┘
       │
       ▼
┌──────────────────┐
│ 3. LLM 结构化处理 │ ──► content.md 文件
└──────┬───────────┘
       │
       ▼
┌─────────────┐
│ 4. 语义分片  │ ──► document_chunks 表
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 5. 向量嵌入  │ ──► LanceDB
└──────┬──────┘
       │
       ▼
┌──────────────────┐
│ 6. PageIndex 构建 │ ──► page_index_entries 表
└──────┬───────────┘
       │
       ▼
┌─────────────┐
│ 7. 自动验证  │ ──► verification_result 字段
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 8. 处理完成  │
└─────────────┘
```

### 3.2 检索流程

```
┌─────────────┐
│ 1. 用户查询  │
└──────┬──────┘
       │
       ├──────────────┬──────────────┐
       │              │              │
       ▼              ▼              ▼
┌──────────┐   ┌──────────┐   ┌──────────┐
│ 向量检索  │   │ 关键词检索 │   │ PageIndex │
│          │   │          │   │  检索     │
└────┬─────┘   └────┬─────┘   └────┬─────┘
     │              │              │
     └──────────────┴──────────────┘
                    │
                    ▼
            ┌───────────────┐
            │ 结果合并与去重  │
            └───────┬───────┘
                    │
                    ▼
            ┌───────────────┐
            │ 加权综合得分   │
            └───────┬───────┘
                    │
                    ▼
            ┌───────────────┐
            │ Reranker 重排序│
            └───────┬───────┘
                    │
                    ▼
            ┌───────────────┐
            │ 返回检索结果   │
            └───────────────┘
```

### 3.3 答案生成流程

```
┌─────────────┐
│ 1. 检索结果  │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 2. 构建提示词 │ ──► 包含检索结果和页面引用
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 3. LLM 生成  │ ──► Ollama (流式/非流式)
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 4. 嵌入引用  │ ──► [来源: 文档名, 第N页]
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 5. 返回答案  │
└─────────────┘
```

---

## 4. 技术选型

### 4.1 后端技术栈

| 技术 | 版本 | 用途 |
|-----|------|------|
| **Bun** | 1.0+ | JavaScript 运行时 |
| **TypeScript** | 5.0+ | 类型安全的开发语言 |
| **Hono** | 4.0+ | 轻量级 Web 框架 |
| **PostgreSQL** | 14+ | 关系型数据库 |
| **LanceDB** | Latest | 向量数据库 |
| **Ollama** | Latest | 本地 LLM 服务 |

### 4.2 前端技术栈

| 技术 | 版本 | 用途 |
|-----|------|------|
| **Vue 3** | 3.3+ | 前端框架 |
| **TypeScript** | 5.0+ | 类型安全 |
| **Element Plus** | 2.4+ | UI 组件库 |
| **Vite** | 5.0+ | 构建工具 |
| **Lucide Vue** | Latest | 图标库 |

### 4.3 AI 模型

| 模型 | 用途 | 提供商 |
|-----|------|--------|
| **qllama/bge-m3:f16** | 向量嵌入 (1024维) | Ollama |
| **qllama/bge-reranker-v2-m3** | 重排序 | Ollama |
| **qwen2.5:latest** | 结构化处理/答案生成 | Ollama |

### 4.4 技术选型理由

**Bun vs Node.js**:
- ✅ 更快的启动速度和运行性能
- ✅ 内置 TypeScript 支持
- ✅ 更好的包管理器

**Hono vs Express**:
- ✅ 更轻量级（~12KB）
- ✅ 更好的 TypeScript 支持
- ✅ 内置 SSE 支持

**PostgreSQL vs MongoDB**:
- ✅ 强大的 JSONB 支持
- ✅ 完整的事务支持
- ✅ 丰富的索引类型（GIN, B-tree）

**LanceDB vs Milvus**:
- ✅ 嵌入式部署，无需独立服务
- ✅ 更简单的 API
- ✅ 更好的 TypeScript 支持

---

## 5. 性能优化

### 5.1 批量操作

```typescript
// 向量嵌入批量生成
const EMBEDDING_BATCH_SIZE = 10;
for (let i = 0; i < chunks.length; i += EMBEDDING_BATCH_SIZE) {
  const batch = chunks.slice(i, i + EMBEDDING_BATCH_SIZE);
  await embedBatch(batch);
}

// PageIndex 条目批量插入
const PAGEINDEX_BATCH_SIZE = 100;
if (entries.length > 1000) {
  for (let i = 0; i < entries.length; i += PAGEINDEX_BATCH_SIZE) {
    const batch = entries.slice(i, i + PAGEINDEX_BATCH_SIZE);
    await insertBatch(batch);
  }
}
```

### 5.2 超时控制

| 操作 | 超时时间 | 降级策略 |
|-----|---------|---------|
| OCR 提取 | 120秒 | 返回错误 |
| LLM 结构化 | 90秒 | 基础文本分段 |
| 向量嵌入 | 60秒 | 重试3次 |
| 检索 | 10秒 | 降低阈值重试 |
| 答案生成 | 30秒 | 返回检索摘要 |

### 5.3 并发控制

```typescript
// 连接池配置
const pool = new Pool({
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});

// 并发文档处理
const MAX_CONCURRENT_DOCUMENTS = 5;
const queue = new PQueue({ concurrency: MAX_CONCURRENT_DOCUMENTS });

// 系统负载检查
if (systemLoad > 0.8) {
  return res.status(429).json({ error: '系统负载过高，请稍后重试' });
}
```

### 5.4 缓存策略

```typescript
// 向量嵌入缓存
const embeddingCache = new LRUCache({
  max: 1000,
  ttl: 1000 * 60 * 60 // 1小时
});

// 检索结果缓存
const searchCache = new LRUCache({
  max: 500,
  ttl: 1000 * 60 * 5 // 5分钟
});
```

---

## 6. 安全设计

### 6.1 输入验证

```typescript
// 文件类型验证
const ALLOWED_FILE_TYPES = ['.txt', '.md', '.json', '.pdf', '.docx'];

// 文件大小限制
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

// 内容安全扫描
async function scanFileContent(file: File): Promise<ScanResult> {
  // 检测恶意内容
  // 检测敏感信息
  // 检测文件完整性
}
```

### 6.2 SQL 注入防护

```typescript
// 使用参数化查询
const result = await pool.query(
  'SELECT * FROM documents WHERE id = $1',
  [documentId]
);

// 避免字符串拼接
// ❌ 错误示例
const query = `SELECT * FROM documents WHERE id = '${documentId}'`;

// ✅ 正确示例
const query = 'SELECT * FROM documents WHERE id = $1';
```

### 6.3 访问控制

```typescript
// 数据集访问级别
enum AccessLevel {
  PRIVATE = 'private',  // 仅创建者
  TEAM = 'team',        // 团队成员
  PUBLIC = 'public'     // 所有人
}

// 权限检查
async function checkAccess(
  userId: string,
  datasetId: string
): Promise<boolean> {
  const dataset = await getDataset(datasetId);
  
  if (dataset.accessLevel === AccessLevel.PUBLIC) {
    return true;
  }
  
  if (dataset.accessLevel === AccessLevel.TEAM) {
    return await isTeamMember(userId, dataset.teamId);
  }
  
  return dataset.createdBy === userId;
}
```

---

## 7. 监控与日志

### 7.1 日志级别

```typescript
enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error'
}

// 结构化日志
logger.info('文档处理开始', {
  documentId,
  filename,
  fileSize,
  timestamp: new Date().toISOString()
});
```

### 7.2 性能指标

```typescript
// 记录处理耗时
const startTime = Date.now();
await processDocument(documentId);
const duration = Date.now() - startTime;

logger.info('文档处理完成', {
  documentId,
  duration,
  chunkCount,
  embeddingCount
});
```

### 7.3 错误追踪

```typescript
// 使用 correlation ID 追踪请求链路
const correlationId = generateUUID();

logger.error('文档处理失败', {
  correlationId,
  documentId,
  error: error.message,
  stack: error.stack
});
```

---

## 8. 相关文档

- [数据库设计文档](./DATABASE_STRUCTURED_PROCESSING.md)
- [API 文档](./API_STRUCTURED_PROCESSING.md)
- [使用指南](./GUIDE_STRUCTURED_PROCESSING.md)
- [部署指南](./DEPLOYMENT_STRUCTURED_PROCESSING.md)

---

## 更新日志

### v2.0.0 (2026-02-05)
- ✅ 完整的系统架构设计
- ✅ 6个核心组件实现
- ✅ 完整的数据流设计
- ✅ 性能优化策略
- ✅ 安全设计方案
- ✅ 监控与日志方案
