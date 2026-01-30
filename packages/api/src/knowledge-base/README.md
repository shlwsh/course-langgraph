# 知识库管理模块

## 概述

知识库管理模块是一个完整的文档管理和智能搜索系统，支持多种文档格式、向量检索、关键词搜索和 PageIndex 推理搜索。

## 功能特性

### 核心功能

1. **知识库管理**
   - 创建、编辑、删除知识库
   - 权限控制（私有、团队、公开）
   - 知识库统计信息

2. **文档管理**
   - 文档上传和批量处理
   - 支持多种格式（文本、Markdown、PDF、Word 等）
   - 自动文档解析和分块
   - 文档状态跟踪

3. **智能搜索**
   - 混合搜索（向量 + 关键词 + PageIndex）
   - 向量相似度搜索
   - 关键词全文搜索
   - PageIndex 结构化搜索
   - 流式搜索（SSE）

4. **文档处理**
   - 智能文档分块
   - 元数据提取
   - 内容哈希去重

## 技术架构

### 后端技术栈

- **运行时**: Bun
- **Web 框架**: Hono
- **数据库**: PostgreSQL
- **类型系统**: TypeScript
- **数据验证**: Zod

### 前端技术栈

- **框架**: Vue 3
- **构建工具**: Vite
- **样式**: CSS

### 目录结构

```
knowledge-base/
├── database/
│   ├── connection.ts          # 数据库连接管理
│   ├── repositories/          # 数据访问层
│   │   ├── DatasetRepository.ts
│   │   ├── DocumentRepository.ts
│   │   ├── ChunkRepository.ts
│   │   ├── EmbeddingRepository.ts
│   │   └── PageIndexRepository.ts
│   └── migrations/            # 数据库迁移
│       ├── 001_create_basic_tables.sql
│       └── migrate.ts
├── parser/                    # 文档解析器
│   ├── DocumentParser.ts
│   └── ChunkingService.ts
├── services/                  # 业务服务层
│   ├── DatasetService.ts
│   ├── DocumentService.ts
│   └── SearchService.ts
├── routes/                    # API 路由
│   ├── dataset-routes.ts
│   ├── document-routes.ts
│   ├── search-routes.ts
│   └── index.ts
├── middleware/                # 中间件
│   └── error-handler.ts
├── types/                     # 类型定义
│   └── index.ts
├── app.ts                     # 应用集成
└── index.ts                   # 模块导出
```

## 快速开始

### 1. 数据库设置

```bash
# 创建数据库
createdb personnel_db

# 运行迁移
bun run packages/api/src/knowledge-base/migrations/migrate.ts
```

### 2. 环境变量

在 `.env` 文件中配置：

```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db
UPLOAD_DIR=./uploads
```

### 3. 启动服务

```bash
# 开发模式
bun run packages/api/src/main.ts

# 或单独启动知识库服务
bun run packages/api/src/knowledge-base/app.ts
```

### 4. 访问 API

服务默认运行在 `http://localhost:3000`

## API 文档

### 知识库管理

#### 获取知识库列表
```http
GET /api/datasets?page=1&limit=20&search=关键词
```

#### 创建知识库
```http
POST /api/datasets
Content-Type: application/json

{
  "name": "我的知识库",
  "description": "描述信息",
  "accessLevel": "private",
  "indexingConfig": {
    "enableVector": true,
    "enablePageIndex": true,
    "enableKeyword": true,
    "vectorModel": "text-embedding-ada-002",
    "chunkSize": 1000,
    "chunkOverlap": 200,
    "searchWeights": {
      "vectorWeight": 0.4,
      "keywordWeight": 0.3,
      "pageIndexWeight": 0.3
    }
  }
}
```

#### 更新知识库
```http
PUT /api/datasets/:id
Content-Type: application/json

{
  "name": "新名称",
  "description": "新描述"
}
```

#### 删除知识库
```http
DELETE /api/datasets/:id
```

### 文档管理

#### 上传文档
```http
POST /api/datasets/:datasetId/documents
Content-Type: application/json

{
  "filename": "document.txt",
  "content": "文档内容",
  "mimeType": "text/plain"
}
```

#### 获取文档列表
```http
GET /api/datasets/:datasetId/documents?page=1&limit=20
```

#### 删除文档
```http
DELETE /api/documents/:id
```

#### 重新处理文档
```http
POST /api/documents/:id/reprocess
```

### 搜索

#### 同步搜索
```http
POST /api/search
Content-Type: application/json

{
  "query": "搜索关键词",
  "datasetIds": ["dataset-id-1", "dataset-id-2"],
  "options": {
    "limit": 20,
    "searchMode": "hybrid",
    "highlightQuery": true
  }
}
```

#### 流式搜索
```http
POST /api/search/stream
Content-Type: application/json

{
  "query": "搜索关键词",
  "datasetIds": ["dataset-id-1"]
}
```

## 使用示例

### TypeScript 示例

```typescript
import { 
  DatasetService, 
  DocumentService, 
  SearchService 
} from './knowledge-base';

// 创建知识库
const datasetService = new DatasetService();
const dataset = await datasetService.createDataset({
  name: '技术文档',
  description: '公司技术文档库',
  accessLevel: 'team',
  indexingConfig: {
    enableVector: true,
    enablePageIndex: true,
    enableKeyword: true,
    vectorModel: 'text-embedding-ada-002',
    chunkSize: 1000,
    chunkOverlap: 200,
    searchWeights: {
      vectorWeight: 0.4,
      keywordWeight: 0.3,
      pageIndexWeight: 0.3
    }
  }
}, 'user-id');

// 上传文档
const documentService = new DocumentService();
const document = await documentService.uploadDocument(
  dataset.id,
  {
    filename: 'guide.md',
    buffer: Buffer.from('# 使用指南\n\n...'),
    mimeType: 'text/markdown',
    size: 1024
  }
);

// 搜索
const searchService = new SearchService();
const results = await searchService.search({
  query: '如何使用',
  datasetIds: [dataset.id],
  options: {
    limit: 10,
    searchMode: 'hybrid',
    highlightQuery: true
  }
});
```

## 开发指南

### 添加新的文档解析器

1. 继承 `DocumentParser` 类
2. 实现 `parse` 方法
3. 在 `DocumentParserFactory` 中注册

```typescript
export class PDFParser extends DocumentParser {
  async parse(filePath: string, fileBuffer: Buffer): Promise<ParsedDocument> {
    // 实现 PDF 解析逻辑
  }
}
```

### 扩展搜索功能

在 `SearchService` 中添加新的搜索方法：

```typescript
private async customSearch(query: SearchQuery): Promise<SearchResultItem[]> {
  // 实现自定义搜索逻辑
}
```

## 注意事项

1. **向量搜索**: 当前版本由于 pgvector 扩展未安装，向量搜索功能暂未完全实现
2. **文件上传**: 生产环境建议使用对象存储服务（如 S3）
3. **权限控制**: 当前使用临时用户 ID，生产环境需集成真实的认证系统
4. **性能优化**: 大规模数据集建议启用缓存和索引优化

## 后续计划

- [ ] 完整的向量搜索实现（需要 pgvector）
- [ ] PDF、Word 文档解析支持
- [ ] OCR 和 STT 功能
- [ ] 数据源同步（Notion、网站抓取）
- [ ] 搜索结果重排序
- [ ] 命中测试和参数优化
- [ ] 完整的权限和认证系统

## 许可证

MIT
