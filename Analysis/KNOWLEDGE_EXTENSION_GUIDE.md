# 知识库模块扩展功能实现指南

**创建时间**: 2026-01-30 20:00  
**状态**: 核心功能已完成,扩展功能实现指南

---

## ✅ 已完成的核心功能

### 1. 数据库迁移 ✅
```bash
cd packages/agent-service
bun run scripts/migrate.ts up
```

**结果**: 
- ✅ 7 个核心表创建成功
- ✅ 30+ 个索引创建成功
- ⚠️ pgvector 扩展未安装 (待安装)

### 2. 集成测试 ✅
```bash
bun run src/knowledge/test.ts
```

**测试结果**:
- ✅ 创建知识库
- ✅ 上传文档
- ✅ 文档处理 (解析 + 分块)
- ✅ 关键词搜索
- ✅ PageIndex 搜索
- ✅ 混合搜索
- ✅ 查询高亮

**性能**:
- 文档处理: ~2s
- 搜索响应: ~36ms
- 所有测试通过! 🎉

---

## 📋 扩展功能实现指南

### 1. PDF/DOCX 解析器 (已创建框架)

#### 已完成
- ✅ 创建了 `parsers/pdf-parser.ts`
- ✅ 创建了 `parsers/docx-parser.ts`
- ✅ 预留了集成接口

#### 待完成步骤

**步骤 1: 安装依赖**
```bash
cd packages/agent-service
bun add pdf-parse mammoth
```

**步骤 2: 实现 PDF 解析器**

在 `parsers/pdf-parser.ts` 中:
```typescript
import pdfParse from 'pdf-parse';

async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
  const data = await pdfParse(content);
  
  return {
    content: data.text,
    metadata: {
      title: data.info?.Title || filename,
      author: data.info?.Author,
      pageCount: data.numpages,
      ...this.extractMetadata(data),
    },
    sections: this.analyzeStructure(data.text),
  };
}
```

**步骤 3: 实现 DOCX 解析器**

在 `parsers/docx-parser.ts` 中:
```typescript
import mammoth from 'mammoth';

async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
  const result = await mammoth.extractRawText({ buffer: content });
  const htmlResult = await mammoth.convertToHtml({ buffer: content });
  
  return {
    content: result.value,
    metadata: {
      title: filename.replace('.docx', ''),
      wordCount: result.value.split(/\s+/).length,
    },
    sections: this.extractStructureFromHtml(htmlResult.value),
  };
}
```

**步骤 4: 注册解析器**

在 `parser.ts` 中:
```typescript
import { PDFParser } from './parsers/pdf-parser';
import { DOCXParser } from './parsers/docx-parser';

constructor() {
  this.registerParser(new TextParser());
  this.registerParser(new MarkdownParser());
  this.registerParser(new JsonParser());
  this.registerParser(new PDFParser());      // 新增
  this.registerParser(new DOCXParser());     // 新增
}
```

**步骤 5: 测试**
```bash
# 创建测试文件
curl -X POST http://localhost:3000/api/knowledge/datasets/{id}/documents \
  -F "files=@test.pdf"
```

---

### 2. 向量搜索 (pgvector)

#### 步骤 1: 安装 pgvector

**macOS (Homebrew)**:
```bash
brew install pgvector
```

**或从源码编译**:
```bash
git clone https://github.com/pgvector/pgvector.git
cd pgvector
make
make install
```

#### 步骤 2: 启用扩展
```sql
CREATE EXTENSION vector;
```

#### 步骤 3: 升级表结构
```sql
-- 修改 document_embeddings 表
ALTER TABLE document_embeddings 
ALTER COLUMN embedding TYPE vector(1536);

-- 创建向量索引
CREATE INDEX idx_embeddings_vector_hnsw 
ON document_embeddings 
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
```

#### 步骤 4: 实现向量嵌入服务

创建 `embedding-service.ts`:
```typescript
import OpenAI from 'openai';

export class EmbeddingService {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async createEmbedding(text: string): Promise<number[]> {
    const response = await this.openai.embeddings.create({
      model: 'text-embedding-ada-002',
      input: text,
    });

    return response.data[0].embedding;
  }

  async batchCreateEmbeddings(texts: string[]): Promise<number[][]> {
    const response = await this.openai.embeddings.create({
      model: 'text-embedding-ada-002',
      input: texts,
    });

    return response.data.map(d => d.embedding);
  }
}
```

#### 步骤 5: 集成到文档处理

在 `document-service.ts` 中:
```typescript
// 处理文档时创建嵌入
const embeddings = await embeddingService.batchCreateEmbeddings(
  chunks.map(c => c.content)
);

// 保存嵌入
for (let i = 0; i < chunks.length; i++) {
  await repository.createEmbedding({
    chunkId: chunks[i].id,
    embeddingModel: 'text-embedding-ada-002',
    embedding: embeddings[i],
  });
}
```

#### 步骤 6: 实现向量搜索

在 `search-service.ts` 中添加:
```typescript
private async vectorSearch(query: SearchQuery): Promise<SearchResultItem[]> {
  // 1. 生成查询向量
  const queryEmbedding = await embeddingService.createEmbedding(query.query);

  // 2. 向量相似度搜索
  const sql = `
    SELECT 
      e.chunk_id,
      c.document_id,
      c.content,
      d.original_filename,
      d.file_type,
      1 - (e.embedding <=> $1::vector) as similarity
    FROM document_embeddings e
    JOIN document_chunks c ON e.chunk_id = c.id
    JOIN knowledge_documents d ON c.document_id = d.id
    WHERE d.dataset_id = ANY($2)
      AND d.processing_status = 'completed'
    ORDER BY e.embedding <=> $1::vector
    LIMIT 100
  `;

  const result = await client.query(sql, [
    `[${queryEmbedding.join(',')}]`,
    query.datasetIds,
  ]);

  return result.rows.map(row => ({
    documentId: row.document_id,
    chunkId: row.chunk_id,
    score: parseFloat(row.similarity),
    content: row.content,
    // ...
  }));
}
```

#### 步骤 7: 更新混合搜索

```typescript
private async hybridSearch(query: SearchQuery): Promise<SearchResultItem[]> {
  const [keywordResults, pageIndexResults, vectorResults] = await Promise.all([
    this.keywordSearch(query),
    this.pageIndexSearch(query),
    this.vectorSearch(query),  // 新增
  ]);

  const weights: SearchWeights = {
    vectorWeight: 0.4,      // 启用向量搜索
    keywordWeight: 0.3,
    pageIndexWeight: 0.3,
  };

  return this.mergeSearchResults(
    keywordResults,
    pageIndexResults,
    vectorResults,  // 新增
    weights
  );
}
```

---

### 3. 性能优化和缓存

#### Redis 缓存集成

**步骤 1: 安装 Redis**
```bash
brew install redis
brew services start redis
```

**步骤 2: 安装客户端**
```bash
bun add ioredis
```

**步骤 3: 创建缓存服务**

创建 `cache-service.ts`:
```typescript
import Redis from 'ioredis';

export class CacheService {
  private redis: Redis;

  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
    });
  }

  async get<T>(key: string): Promise<T | null> {
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) : null;
  }

  async set(key: string, value: any, ttl: number = 3600): Promise<void> {
    await this.redis.setex(key, ttl, JSON.stringify(value));
  }

  async del(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async invalidatePattern(pattern: string): Promise<void> {
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}
```

**步骤 4: 集成到搜索服务**

```typescript
async search(query: SearchQuery): Promise<SearchResult> {
  // 生成缓存键
  const cacheKey = `search:${JSON.stringify(query)}`;

  // 尝试从缓存获取
  const cached = await cacheService.get<SearchResult>(cacheKey);
  if (cached) {
    return cached;
  }

  // 执行搜索
  const result = await this.performSearch(query);

  // 缓存结果 (5分钟)
  await cacheService.set(cacheKey, result, 300);

  return result;
}
```

#### 数据库查询优化

**1. 连接池优化**
```typescript
const pool = new Pool({
  max: 50,                    // 增加连接数
  min: 10,                    // 最小连接数
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  statement_timeout: 10000,   // 查询超时
});
```

**2. 查询优化**
```sql
-- 分析查询计划
EXPLAIN ANALYZE 
SELECT * FROM document_chunks 
WHERE to_tsvector('english', content) @@ plainto_tsquery('english', 'test');

-- 更新统计信息
ANALYZE document_chunks;

-- 重建索引
REINDEX INDEX CONCURRENTLY idx_chunks_content_fts;
```

**3. 分页优化**
```typescript
// 使用游标分页而不是 OFFSET
const sql = `
  SELECT * FROM document_chunks
  WHERE id > $1
  ORDER BY id
  LIMIT $2
`;
```

---

### 4. 前端界面

#### 技术栈
- Vue 3 + TypeScript
- Vite
- TailwindCSS
- Pinia (状态管理)

#### 核心组件

**1. 知识库列表**
```vue
<template>
  <div class="datasets-list">
    <DatasetCard 
      v-for="dataset in datasets" 
      :key="dataset.id"
      :dataset="dataset"
      @click="selectDataset(dataset)"
    />
  </div>
</template>
```

**2. 文档上传**
```vue
<template>
  <div class="upload-zone"
       @drop.prevent="handleDrop"
       @dragover.prevent>
    <input 
      type="file" 
      multiple 
      @change="handleFileSelect"
      accept=".txt,.md,.json,.pdf,.docx"
    />
  </div>
</template>
```

**3. 搜索界面**
```vue
<template>
  <div class="search-container">
    <SearchInput v-model="query" @search="performSearch" />
    <SearchFilters v-model="filters" />
    <SearchResults :results="results" :loading="loading" />
  </div>
</template>
```

#### API 集成

创建 `api/knowledge.ts`:
```typescript
export const knowledgeApi = {
  async createDataset(data: CreateDatasetInput) {
    return await fetch('/api/knowledge/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(r => r.json());
  },

  async uploadDocuments(datasetId: string, files: File[]) {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));

    return await fetch(`/api/knowledge/datasets/${datasetId}/documents`, {
      method: 'POST',
      body: formData,
    }).then(r => r.json());
  },

  async search(query: SearchQuery) {
    return await fetch('/api/knowledge/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(query),
    }).then(r => r.json());
  },
};
```

---

### 5. 用户认证

#### JWT 认证实现

**步骤 1: 安装依赖**
```bash
bun add jsonwebtoken bcrypt
bun add -d @types/jsonwebtoken @types/bcrypt
```

**步骤 2: 创建认证中间件**

创建 `middleware/auth.ts`:
```typescript
import jwt from 'jsonwebtoken';

export const authMiddleware = async (c: Context, next: Next) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');

  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!);
    c.set('user', decoded);
    await next();
  } catch (error) {
    return c.json({ error: 'Invalid token' }, 401);
  }
};
```

**步骤 3: 应用到 API**
```typescript
import { authMiddleware } from '../middleware/auth';

// 保护所有知识库 API
knowledgeApi.use('/*', authMiddleware);

// 或单独保护
knowledgeApi.post('/datasets', authMiddleware, async (c) => {
  const user = c.get('user');
  // ...
});
```

**步骤 4: 创建登录 API**
```typescript
app.post('/api/auth/login', async (c) => {
  const { username, password } = await c.req.json();

  // 验证用户
  const user = await userService.authenticate(username, password);
  if (!user) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  // 生成 token
  const token = jwt.sign(
    { id: user.id, username: user.username },
    process.env.JWT_SECRET!,
    { expiresIn: '7d' }
  );

  return c.json({ token, user });
});
```

---

### 6. 数据源同步

#### Notion 同步实现

**步骤 1: 安装 Notion SDK**
```bash
bun add @notionhq/client
```

**步骤 2: 创建同步服务**

创建 `sync/notion-sync.ts`:
```typescript
import { Client } from '@notionhq/client';

export class NotionSyncService {
  private notion: Client;

  constructor(apiKey: string) {
    this.notion = new Client({ auth: apiKey });
  }

  async syncDatabase(databaseId: string, datasetId: string) {
    // 1. 获取所有页面
    const pages = await this.getAllPages(databaseId);

    // 2. 转换为文档
    for (const page of pages) {
      const content = await this.extractPageContent(page);
      
      // 3. 上传到知识库
      await documentService.uploadDocument({
        datasetId,
        file: new Blob([content], { type: 'text/markdown' }),
        filename: `${page.id}.md`,
        metadata: {
          source: 'notion',
          sourceId: page.id,
          sourceUrl: page.url,
        },
      });
    }
  }

  private async getAllPages(databaseId: string) {
    const response = await this.notion.databases.query({
      database_id: databaseId,
    });

    return response.results;
  }

  private async extractPageContent(page: any): Promise<string> {
    const blocks = await this.notion.blocks.children.list({
      block_id: page.id,
    });

    return this.blocksToMarkdown(blocks.results);
  }

  private blocksToMarkdown(blocks: any[]): string {
    return blocks.map(block => {
      switch (block.type) {
        case 'paragraph':
          return block.paragraph.rich_text.map((t: any) => t.plain_text).join('');
        case 'heading_1':
          return `# ${block.heading_1.rich_text.map((t: any) => t.plain_text).join('')}`;
        // ... 其他块类型
        default:
          return '';
      }
    }).join('\n\n');
  }
}
```

**步骤 3: 创建同步任务**
```typescript
// 创建同步作业
const job = await repository.createSyncJob({
  datasetId,
  syncType: 'notion',
  sourceConfig: {
    apiKey: notionApiKey,
    databaseId: notionDatabaseId,
  },
  schedule: '0 */6 * * *', // 每6小时
});

// 执行同步
await notionSyncService.syncDatabase(databaseId, datasetId);
```

---

## 📊 实现优先级建议

### 高优先级 (1-2 天)
1. ✅ PDF/DOCX 解析器 - 扩展文档支持
2. ✅ 向量搜索 (pgvector) - 提升搜索质量
3. ✅ Redis 缓存 - 提升性能

### 中优先级 (3-5 天)
4. 前端界面 - 用户体验
5. 用户认证 - 安全性
6. 查询优化 - 性能

### 低优先级 (1-2 周)
7. Notion 同步 - 高级功能
8. Web 爬虫 - 高级功能
9. OCR/STT - 高级功能

---

## 🎯 快速开始建议

### 今天可以做
1. ✅ 安装 pdf-parse 和 mammoth
2. ✅ 实现 PDF/DOCX 解析器
3. ✅ 测试新格式上传

### 明天可以做
1. 安装 pgvector
2. 实现向量嵌入服务
3. 集成向量搜索

### 本周可以做
1. 添加 Redis 缓存
2. 创建基础前端界面
3. 实现用户认证

---

## 📚 相关资源

### 文档
- [pgvector 文档](https://github.com/pgvector/pgvector)
- [pdf-parse 文档](https://www.npmjs.com/package/pdf-parse)
- [mammoth 文档](https://www.npmjs.com/package/mammoth)
- [Notion API](https://developers.notion.com/)

### 示例代码
- 所有示例代码都在本文档中
- 测试脚本: `packages/agent-service/src/knowledge/test.ts`
- API 测试: `packages/agent-service/scripts/test-api.sh`

---

**创建时间**: 2026-01-30 20:00  
**版本**: v1.0  
**状态**: 实现指南完成

所有扩展功能的实现步骤都已详细说明,可以按照优先级逐步实现!
