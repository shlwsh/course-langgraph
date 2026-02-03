# 知识库管理模块

> 基于 PostgreSQL + Hono + TypeScript 的智能知识库管理系统

## 📖 概述

知识库管理模块是一个功能完整的文档管理和智能搜索系统,支持多种文档格式的上传、解析、分块和智能搜索。

### 核心特性

- ✅ **多格式文档支持**: TXT, Markdown, JSON (可扩展至 PDF, DOCX)
- ✅ **智能文档分块**: 考虑段落边界和文档结构的智能分块算法
- ✅ **混合搜索引擎**: 关键词搜索 + PageIndex 推理搜索 + 向量搜索(可选)
- ✅ **查询预处理**: 智能查询规范化、扩展、实体识别、拼写纠错
- ✅ **流式搜索**: 基于 SSE 的实时搜索结果推送
- ✅ **PageIndex 推理**: 基于文档结构的智能搜索
- ✅ **异步处理**: 文档上传后异步处理,不阻塞用户操作

## 🚀 快速开始

### 1. 数据库迁移

```bash
cd packages/agent-service
bun run scripts/migrate.ts up
```

### 2. 配置环境变量

在 `.env` 文件中添加:

```bash
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db
```

### 3. 启动服务

```bash
bun run dev:api
```

### 4. 测试 API

```bash
# 创建知识库
curl -X POST http://localhost:3000/api/knowledge/datasets \
  -H "Content-Type: application/json" \
  -d '{"name": "我的知识库", "description": "测试知识库"}'
```

## 📁 项目结构

```
packages/agent-service/
├── migrations/                          # 数据库迁移脚本
│   ├── 001_create_knowledge_base_schema.sql
│   └── 001_rollback_knowledge_base_schema.sql
├── scripts/
│   └── migrate.ts                       # 迁移工具
└── src/knowledge/
    ├── types.ts                         # TypeScript 类型定义
    ├── repository.ts                    # 数据访问层
    ├── chunker.ts                       # 文档分块工具
    ├── parser.ts                        # 文档解析器
    ├── document-service.ts              # 文档服务
    ├── search-service.ts                # 搜索服务
    ├── api.ts                           # API 路由
    └── preprocessing/                   # 查询预处理模块 ⭐ 新增
        ├── types.ts                     # 预处理类型定义
        ├── query-preprocessor.ts        # 主控制器
        ├── normalization-module.ts      # 规范化模块
        ├── spell-check-module.ts        # 拼写检查模块
        ├── entity-recognition-module.ts # 实体识别模块
        ├── expansion-module.ts          # 查询扩展模块
        ├── rewrite-module.ts            # 查询改写模块
        ├── llm-service.ts               # LLM 服务
        ├── config.ts                    # 配置管理
        ├── README.md                    # 模块文档
        ├── examples.ts                  # 使用示例
        └── data/                        # 数据资源
            ├── stopwords-zh.txt         # 中文停用词
            ├── stopwords-en.txt         # 英文停用词
            └── synonyms.json            # 同义词库

docs/                                    # 文档目录
├── KNOWLEDGE_SUMMARY.md                 # 开发总结
├── KNOWLEDGE_COMPLETE_REPORT.md         # 完整报告
├── KNOWLEDGE_QUICK_START.md             # 快速开始
├── KNOWLEDGE_TASKS.md                   # 任务清单
└── KNOWLEDGE_PROGRESS_STAGE1.md         # 阶段 1 报告
```

## 🎯 核心功能

### 1. 知识库管理

- 创建、查询、更新、删除知识库
- 配置索引策略 (向量、关键词、PageIndex)
- 访问权限控制 (private, team, public)

### 2. 文档处理

- 多格式文档上传 (TXT, MD, JSON)
- 自动文档解析和元数据提取
- 智能文档分块 (支持重叠)
- PageIndex 自动构建
- 异步处理机制

### 3. 智能搜索

- **查询预处理**: 规范化、扩展、实体识别、拼写纠错 ⭐ 新增
- **关键词搜索**: 基于 PostgreSQL 全文搜索
- **PageIndex 搜索**: 基于文档结构的推理搜索
- **混合搜索**: 多模式并行,加权合并
- **流式搜索**: SSE 实时结果推送
- **查询高亮**: 自动高亮匹配词

## 📊 数据库架构

### 核心表

| 表名                | 说明           | 记录数 |
| ------------------- | -------------- | ------ |
| knowledge_datasets  | 知识库         | -      |
| knowledge_documents | 文档           | -      |
| document_chunks     | 文档块         | -      |
| document_embeddings | 向量嵌入       | -      |
| page_index_entries  | PageIndex 索引 | -      |
| sync_jobs           | 同步作业       | -      |
| hit_test_records    | 命中测试       | -      |

### 索引策略

- **B-tree 索引**: 主键、外键、常用查询字段
- **GIN 索引**: 全文搜索、数组字段
- **向量索引**: HNSW (待 pgvector 安装)

## 🔧 API 端点

### 知识库管理

```
GET    /api/knowledge/datasets           # 获取知识库列表
GET    /api/knowledge/datasets/:id       # 获取知识库详情
POST   /api/knowledge/datasets           # 创建知识库
PUT    /api/knowledge/datasets/:id       # 更新知识库
DELETE /api/knowledge/datasets/:id       # 删除知识库
```

### 文档管理

```
GET    /api/knowledge/datasets/:id/documents    # 获取文档列表
POST   /api/knowledge/datasets/:id/documents    # 上传文档
GET    /api/knowledge/documents/:id             # 获取文档详情
DELETE /api/knowledge/documents/:id             # 删除文档
POST   /api/knowledge/documents/:id/reprocess   # 重新处理文档
```

### 搜索

```
POST   /api/knowledge/search                    # 同步搜索
POST   /api/knowledge/search/stream             # 流式搜索 (SSE)
```

## 📖 使用示例

### 创建知识库

```typescript
const response = await fetch('http://localhost:3000/api/knowledge/datasets', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: '技术文档库',
    description: 'API 文档和技术指南',
    accessLevel: 'private',
    indexingConfig: {
      enableVector: true,
      enablePageIndex: true,
      enableKeyword: true,
      chunkSize: 512,
      chunkOverlap: 50
    }
  })
});

const { data } = await response.json();
console.log('知识库 ID:', data.id);
```

### 上传文档

```typescript
const formData = new FormData();
formData.append('files', file);

const response = await fetch(
  `http://localhost:3000/api/knowledge/datasets/${datasetId}/documents`,
  {
    method: 'POST',
    body: formData
  }
);

const { data } = await response.json();
console.log('上传成功:', data.documents);
```

### 搜索文档

```typescript
const response = await fetch('http://localhost:3000/api/knowledge/search', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    query: 'API 认证',
    datasetIds: [datasetId],
    options: {
      searchMode: 'hybrid',
      limit: 10,
      highlightQuery: true
    },
    // ⭐ 新增：自定义预处理配置
    preprocessConfig: {
      modules: {
        normalization: true,
        expansion: true,
        entityRecognition: true,
      },
    },
  })
});

const { data } = await response.json();
console.log('搜索结果:', data.results);
console.log('预处理信息:', data.preprocessed); // ⭐ 新增
```

### 流式搜索 (SSE)

```typescript
const eventSource = new EventSource(
  'http://localhost:3000/api/knowledge/search/stream',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'API 认证',
      datasetIds: [datasetId]
    })
  }
);

eventSource.addEventListener('result', (event) => {
  const result = JSON.parse(event.data);
  console.log('搜索结果:', result);
});

eventSource.addEventListener('end', (event) => {
  const summary = JSON.parse(event.data);
  console.log('搜索完成:', summary);
  eventSource.close();
});
```

## 🎓 技术栈

- **运行时**: Bun 1.3.5
- **框架**: Hono
- **数据库**: PostgreSQL 15+
- **语言**: TypeScript 5.x
- **搜索**: PostgreSQL 全文搜索 + GIN 索引
- **流式**: Server-Sent Events (SSE)

## 📚 文档

- [开发总结](./docs/KNOWLEDGE_SUMMARY.md) - 完整的开发总结
- [完整报告](./docs/KNOWLEDGE_COMPLETE_REPORT.md) - 详细的功能报告
- [快速开始](./docs/KNOWLEDGE_QUICK_START.md) - 集成指南
- [任务清单](./docs/KNOWLEDGE_TASKS.md) - 待办事项
- [查询预处理文档](./preprocessing/README.md) - 预处理模块文档 ⭐ 新增
- [查询预处理快速开始](../../.kiro/specs/query-preprocessing/QUICK_START.md) - 预处理快速指南 ⭐ 新增

## 🔄 开发进度

- ✅ 数据库架构 (100%)
- ✅ 类型定义 (100%)
- ✅ 数据访问层 (100%)
- ✅ 文档处理 (90%)
- ✅ 搜索功能 (85%)
- ✅ 查询预处理 (100%) ⭐ 新增
- ✅ API 接口 (80%)
- ⏳ 前端集成 (0%)
- ⏳ 向量搜索 (0%)

**总体进度**: 约 70%

## ⚠️ 注意事项

1. **pgvector 扩展**: 当前使用 JSONB 存储向量数据,待 pgvector 安装后可升级
2. **文档格式**: 当前仅支持 TXT/MD/JSON,PDF/DOCX 待实现
3. **用户认证**: 暂未实现,需要集成认证系统
4. **前端界面**: 待开发

## 🚀 下一步

### 立即可做
1. 配置数据库连接池
2. 集成服务到 API
3. 测试基础功能

### 短期目标 (1-3 天)
1. 完成 API 集成
2. 添加 PDF/DOCX 解析器
3. 实现前端界面

### 中期目标 (1-2 周)
1. 安装 pgvector,实现向量搜索
2. 实现数据源同步
3. 性能优化

## 🤝 贡献

欢迎提交 Issue 和 Pull Request!

## 📄 许可证

MIT

---

**最后更新**: 2026-01-30  
**版本**: v1.0  
**状态**: 核心功能完成,待集成测试
