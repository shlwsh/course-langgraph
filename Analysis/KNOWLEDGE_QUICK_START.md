# 知识库模块快速集成指南

## 🚀 快速开始

### 1. 配置数据库连接

在 `.env` 文件中添加或更新数据库配置:

```bash
# 数据库配置
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db

# 或者分开配置
DB_HOST=localhost
DB_PORT=5432
DB_NAME=personnel_db
DB_USER=postgres
DB_PASSWORD=postgres
```

### 2. 执行数据库迁移

```bash
cd packages/agent-service
bun run scripts/migrate.ts up
```

**预期输出**:
```
🔌 连接数据库...
✅ 数据库连接成功
⬆️  执行数据库迁移 (UP)...
✅ 执行成功
🎉 数据库迁移完成!
```

### 3. 创建数据库连接池配置

创建文件 `packages/agent-service/src/config/database.ts`:

```typescript
import { Pool } from 'pg';

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'postgres',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  max: 20, // 最大连接数
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
};

export const pool = new Pool(dbConfig);

// 测试连接
pool.on('connect', () => {
  console.log('✅ 数据库连接池已建立');
});

pool.on('error', (err) => {
  console.error('❌ 数据库连接池错误:', err);
});

export default pool;
```

### 4. 集成服务到主应用

修改 `packages/agent-service/src/main.ts`:

```typescript
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from './config/index';
import { knowledgeApi } from './knowledge/api';
import pool from './config/database';

const app = new Hono();

// 中间件
app.use('/*', cors());

// 健康检查
app.get('/health', (c) => c.json({ status: 'ok' }));

// 注册知识库 API
app.route('/api/knowledge', knowledgeApi);

// 启动服务器
const port = process.env.API_PORT || 3000;

console.log(`🚀 API 服务器启动在端口 ${port}`);

export default {
  port,
  fetch: app.fetch,
};

// 优雅关闭
process.on('SIGTERM', async () => {
  console.log('🛑 收到 SIGTERM 信号,正在关闭...');
  await pool.end();
  process.exit(0);
});
```

### 5. 创建服务实例

创建文件 `packages/agent-service/src/knowledge/index.ts`:

```typescript
import pool from '../config/database';
import { DocumentService } from './document-service';
import { SearchService } from './search-service';
import { KnowledgeRepository } from './repository';

// 创建服务实例
export const repository = new KnowledgeRepository(pool);
export const documentService = new DocumentService(pool);
export const searchService = new SearchService(pool);

// 导出类型
export * from './types';
```

### 6. 更新 API 以使用真实服务

修改 `packages/agent-service/src/knowledge/api.ts`,将 TODO 部分替换为真实调用:

```typescript
import { documentService, searchService } from './index';

// 示例: 获取文档列表
knowledgeApi.get('/datasets/:datasetId/documents', async (c: Context) => {
    const datasetId = c.req.param('datasetId');
    const status = c.req.query('status') as ProcessingStatus | undefined;
    
    const documents = await documentService.listDocuments(datasetId, status);
    
    return c.json({
        success: true,
        data: {
            documents,
            total: documents.length
        }
    });
});

// 示例: 搜索
knowledgeApi.post('/search', async (c: Context) => {
    const body = await c.req.json();
    const result = await searchService.search(body);
    
    return c.json({
        success: true,
        data: result
    });
});
```

---

## 🧪 测试 API

### 1. 创建知识库

```bash
curl -X POST http://localhost:3000/api/knowledge/datasets \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试知识库",
    "description": "用于测试的知识库",
    "accessLevel": "private"
  }'
```

**预期响应**:
```json
{
  "success": true,
  "data": {
    "id": "xxx-xxx-xxx",
    "name": "测试知识库",
    "description": "用于测试的知识库",
    ...
  },
  "message": "知识库创建成功"
}
```

### 2. 上传文档

创建测试文件 `test.md`:
```markdown
# API 文档

## 认证
使用 Bearer Token 进行认证。

## 端点
- GET /api/users
- POST /api/users
```

上传文档:
```bash
curl -X POST http://localhost:3000/api/knowledge/datasets/{datasetId}/documents \
  -F "files=@test.md"
```

### 3. 搜索文档

```bash
curl -X POST http://localhost:3000/api/knowledge/search \
  -H "Content-Type: application/json" \
  -d '{
    "query": "认证",
    "datasetIds": ["{datasetId}"],
    "options": {
      "searchMode": "hybrid",
      "limit": 10,
      "highlightQuery": true
    }
  }'
```

### 4. 流式搜索 (SSE)

```bash
curl -X POST http://localhost:3000/api/knowledge/search/stream \
  -H "Content-Type: application/json" \
  -d '{
    "query": "API",
    "datasetIds": ["{datasetId}"]
  }'
```

---

## 📊 数据库查询示例

### 查看知识库统计
```sql
SELECT * FROM dataset_statistics;
```

### 查看文档处理状态
```sql
SELECT 
  d.id,
  d.original_filename,
  d.processing_status,
  d.chunk_count,
  ds.name as dataset_name
FROM knowledge_documents d
JOIN knowledge_datasets ds ON d.dataset_id = ds.id
ORDER BY d.created_at DESC;
```

### 查看文档块
```sql
SELECT 
  c.chunk_index,
  c.chunk_type,
  LEFT(c.content, 100) as content_preview,
  c.token_count
FROM document_chunks c
WHERE c.document_id = '{documentId}'
ORDER BY c.chunk_index;
```

### 测试全文搜索
```sql
SELECT 
  c.content,
  ts_rank(to_tsvector('english', c.content), plainto_tsquery('english', 'API')) as rank
FROM document_chunks c
WHERE to_tsvector('english', c.content) @@ plainto_tsquery('english', 'API')
ORDER BY rank DESC
LIMIT 10;
```

---

## 🐛 常见问题

### 1. 数据库连接失败
**问题**: `error: connect ECONNREFUSED`

**解决**:
- 检查 PostgreSQL 是否运行
- 验证数据库配置是否正确
- 确认防火墙设置

### 2. pgvector 扩展未安装
**问题**: `extension "vector" is not available`

**解决**:
```sql
-- 暂时不影响使用,向量搜索功能会被禁用
-- 如需安装:
CREATE EXTENSION vector;
```

### 3. 文档上传失败
**问题**: 文件类型不支持

**解决**:
- 检查 `parser.ts` 中的 `supportedTypes`
- 添加新的解析器

### 4. 搜索无结果
**问题**: 搜索返回空结果

**检查**:
1. 文档是否处理完成 (`processing_status = 'completed'`)
2. 文档块是否创建成功
3. 全文索引是否生效

---

## 🔧 开发工具

### 1. 数据库管理工具
推荐使用:
- pgAdmin
- DBeaver
- TablePlus

### 2. API 测试工具
- Postman
- Insomnia
- curl

### 3. 日志查看
```bash
# 查看 API 日志
tail -f packages/agent-service/logs/*.log

# 查看数据库日志
tail -f /var/log/postgresql/postgresql-*.log
```

---

## 📈 性能优化建议

### 1. 数据库优化
```sql
-- 分析查询性能
EXPLAIN ANALYZE 
SELECT * FROM document_chunks 
WHERE to_tsvector('english', content) @@ plainto_tsquery('english', 'test');

-- 更新统计信息
ANALYZE document_chunks;

-- 重建索引
REINDEX TABLE document_chunks;
```

### 2. 连接池配置
```typescript
const pool = new Pool({
  max: 20,              // 增加最大连接数
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

### 3. 缓存策略
- 使用 Redis 缓存热门搜索结果
- 缓存知识库配置
- 缓存文档元数据

---

## 🎯 下一步

1. ✅ 完成数据库迁移
2. ✅ 配置数据库连接
3. ✅ 集成服务到 API
4. ⏳ 测试文档上传
5. ⏳ 测试搜索功能
6. ⏳ 前端集成
7. ⏳ 性能优化

---

## 📚 相关文档

- [完整开发报告](./KNOWLEDGE_COMPLETE_REPORT.md)
- [API 文档](./KNOWLEDGE_API.md)
- [数据库架构](./KNOWLEDGE_DATABASE.md)
- [前端集成指南](./KNOWLEDGE_FRONTEND.md)

---

**更新时间**: 2026-01-30 19:45  
**版本**: v1.0
