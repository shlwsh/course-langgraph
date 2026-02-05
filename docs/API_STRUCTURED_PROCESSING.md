# 文档结构化处理与精准检索 API 文档

## 概述

本文档描述了文档结构化处理与精准检索系统的所有 API 端点，包括请求格式、响应格式和错误处理。

## 基础信息

- **基础 URL**: `http://localhost:3000/api`
- **内容类型**: `application/json`
- **字符编码**: `UTF-8`

## 目录

1. [知识库管理 API](#知识库管理-api)
2. [文档管理 API](#文档管理-api)
3. [搜索 API](#搜索-api)
4. [答案生成 API](#答案生成-api)
5. [验证 API](#验证-api)
6. [错误码说明](#错误码说明)

---

## 知识库管理 API

### 1.1 获取所有知识库

获取当前用户的所有知识库列表。

**请求**

```http
GET /api/datasets
```

**响应**

```json
{
  "success": true,
  "data": {
    "datasets": [
      {
        "id": "uuid",
        "name": "技术文档库",
        "description": "存储所有技术文档",
        "accessLevel": "private",
        "indexingConfig": {
          "enableVector": true,
          "enablePageIndex": true,
          "enableKeyword": true,
          "vectorModel": "text-embedding-ada-002",
          "chunkSize": 1000,
          "chunkOverlap": 200
        },
        "createdAt": "2024-01-01T00:00:00Z",
        "updatedAt": "2024-01-01T00:00:00Z"
      }
    ],
    "total": 1
  }
}
```

### 1.2 获取单个知识库详情

获取指定知识库的详细信息。

**请求**

```http
GET /api/datasets/:id
```

**路径参数**

- `id` (string, required): 知识库 ID

**响应**

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "技术文档库",
    "description": "存储所有技术文档",
    "accessLevel": "private",
    "indexingConfig": { ... },
    "documentCount": 42,
    "totalSize": 104857600,
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
}
```

### 1.3 创建知识库

创建新的知识库。

**请求**

```http
POST /api/datasets
Content-Type: application/json

{
  "name": "技术文档库",
  "description": "存储所有技术文档",
  "accessLevel": "private",
  "indexingConfig": {
    "enableVector": true,
    "enablePageIndex": true,
    "enableKeyword": true,
    "chunkSize": 1000,
    "chunkOverlap": 200
  }
}
```

**请求体参数**

- `name` (string, required): 知识库名称
- `description` (string, optional): 知识库描述
- `accessLevel` (string, optional): 访问级别，默认 "private"
- `indexingConfig` (object, optional): 索引配置

**响应**

```json
{
  "success": true,
  "data": { ... },
  "message": "知识库创建成功"
}
```

### 1.4 更新知识库

更新知识库信息。

**请求**

```http
PUT /api/datasets/:id
Content-Type: application/json

{
  "name": "新名称",
  "description": "新描述"
}
```

**响应**

```json
{
  "success": true,
  "data": { ... },
  "message": "知识库更新成功"
}
```

### 1.5 删除知识库

删除指定的知识库及其所有文档。

**请求**

```http
DELETE /api/datasets/:id
```

**响应**

```json
{
  "success": true,
  "message": "知识库删除成功"
}
```

---

## 文档管理 API

### 2.1 获取文档列表

获取指定知识库的文档列表。

**请求**

```http
GET /api/datasets/:datasetId/documents?status=completed
```

**路径参数**

- `datasetId` (string, required): 知识库 ID

**查询参数**

- `status` (string, optional): 过滤文档状态
  - `pending`: 待处理
  - `processing`: 处理中
  - `completed`: 已完成
  - `failed`: 失败
  - `partial_indexed`: 部分索引

**响应**

```json
{
  "success": true,
  "data": {
    "documents": [
      {
        "id": "uuid",
        "datasetId": "uuid",
        "filename": "document.pdf",
        "originalFilename": "技术文档.pdf",
        "fileType": "pdf",
        "fileSize": 1048576,
        "processingStatus": "completed",
        "chunkCount": 42,
        "extractedMetadata": {
          "pageCount": 10,
          "wordCount": 5000
        },
        "createdAt": "2024-01-01T00:00:00Z",
        "updatedAt": "2024-01-01T00:00:00Z"
      }
    ],
    "total": 1
  }
}
```

### 2.2 上传文档

上传一个或多个文档到知识库。

**请求**

```http
POST /api/datasets/:datasetId/documents
Content-Type: multipart/form-data

files: [File, File, ...]
```

**表单参数**

- `files` (File[], required): 要上传的文件列表

**支持的文件类型**

- PDF (`.pdf`)
- Word (`.doc`, `.docx`)
- 文本 (`.txt`, `.md`)
- Excel (`.xls`, `.xlsx`)
- PowerPoint (`.ppt`, `.pptx`)

**响应**

```json
{
  "success": true,
  "data": {
    "batchId": "uuid",
    "documents": [ ... ],
    "successful": 2,
    "failed": 0,
    "errors": []
  },
  "message": "成功上传 2 个文档"
}
```

### 2.3 获取文档处理进度 (SSE)

实时获取文档处理进度。

**请求**

```http
GET /api/documents/:documentId/progress
Accept: text/event-stream
```

**SSE 事件类型**

- `progress`: 处理进度更新
- `heartbeat`: 心跳保活

**事件数据格式**

```json
{
  "documentId": "uuid",
  "stage": "parse",
  "status": "progress",
  "message": "正在解析 PDF 文件...",
  "progress": 50,
  "metadata": {
    "pageCount": 10
  },
  "timestamp": "2024-01-01T00:00:00Z"
}
```

**处理阶段**

- `upload`: 文件上传
- `save`: 文件保存
- `parse`: 文档解析
- `markdown`: Markdown 生成
- `chunk`: 文档分块
- `embed`: 向量嵌入
- `index`: PageIndex 创建
- `verify`: 验证
- `complete`: 完成
- `error`: 错误

### 2.4 获取文档详情

获取文档的详细信息。

**请求**

```http
GET /api/documents/:id
```

**响应**

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "datasetId": "uuid",
    "filename": "document.pdf",
    "originalFilename": "技术文档.pdf",
    "fileType": "pdf",
    "fileSize": 1048576,
    "processingStatus": "completed",
    "chunkCount": 42,
    "extractedMetadata": {
      "pageCount": 10,
      "wordCount": 5000,
      "author": "张三",
      "title": "技术文档"
    },
    "verificationStatus": "passed",
    "verificationResult": {
      "success": true,
      "checks": { ... }
    },
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
}
```

### 2.5 删除文档

删除指定的文档及其所有相关数据。

**请求**

```http
DELETE /api/documents/:id
```

**响应**

```json
{
  "success": true,
  "message": "文档删除成功"
}
```

### 2.6 重新处理文档

重新处理失败或需要更新的文档。

**请求**

```http
POST /api/documents/:id/reprocess
```

**响应**

```json
{
  "success": true,
  "message": "文档重新处理已启动"
}
```

### 2.7 下载文档

下载原始文档文件。

**请求**

```http
GET /api/documents/:id/download
```

**响应**

- Content-Type: `application/octet-stream`
- Content-Disposition: `attachment; filename="文档名.pdf"`

### 2.8 获取文档分块

获取文档的所有分块。

**请求**

```http
GET /api/documents/:id/chunks
```

**响应**

```json
{
  "success": true,
  "data": {
    "chunks": [
      {
        "id": "uuid",
        "documentId": "uuid",
        "chunkIndex": 0,
        "content": "这是第一个分块的内容...",
        "chunkType": "text",
        "tokenCount": 256,
        "metadata": {
          "pageReferences": [1, 2],
          "parentSection": "第一章"
        }
      }
    ],
    "total": 42
  }
}
```

### 2.9 获取文档 PageIndex

获取文档的 PageIndex 结构（Markdown 格式）。

**请求**

```http
GET /api/documents/:id/pageindex
```

**响应**

```json
{
  "success": true,
  "data": {
    "markdown": "# 文档标题\n\n## 第一章\n...",
    "entries": [
      {
        "id": "uuid",
        "documentId": "uuid",
        "sectionPath": ["第一章", "1.1 概述"],
        "content": "本章介绍...",
        "structureType": "section",
        "semanticTags": ["介绍", "概述"]
      }
    ],
    "total": 15
  }
}
```

---

## 搜索 API

### 3.1 搜索文档

执行文档搜索。

**请求**

```http
POST /api/search
Content-Type: application/json

{
  "query": "如何配置系统",
  "datasetIds": ["uuid1", "uuid2"],
  "filters": {
    "fileTypes": ["pdf", "docx"]
  },
  "options": {
    "searchMode": "hybrid",
    "limit": 10,
    "offset": 0,
    "minScore": 0.5,
    "highlightQuery": true
  }
}
```

**请求体参数**

- `query` (string, required): 搜索关键词
- `datasetIds` (string[], optional): 限制搜索的知识库 ID 列表
- `filters` (object, optional): 过滤条件
  - `fileTypes` (string[], optional): 文件类型过滤
- `options` (object, optional): 搜索选项
  - `searchMode` (string, optional): 搜索模式
    - `hybrid`: 混合搜索（默认）
    - `keyword`: 关键词搜索
    - `pageindex`: PageIndex 搜索
  - `limit` (number, optional): 返回结果数量，默认 10
  - `offset` (number, optional): 分页偏移，默认 0
  - `minScore` (number, optional): 最小相关性得分
  - `highlightQuery` (boolean, optional): 是否高亮查询词

**响应**

```json
{
  "success": true,
  "data": {
    "query": "如何配置系统",
    "totalResults": 42,
    "results": [
      {
        "documentId": "uuid",
        "chunkId": "uuid",
        "score": 0.95,
        "content": "系统配置步骤如下...",
        "highlightedContent": "系统<mark>配置</mark>步骤如下...",
        "metadata": {
          "filename": "用户手册.pdf",
          "fileType": "pdf",
          "chunkIndex": 5,
          "documentMetadata": {
            "pageReferences": [10, 11],
            "parentSection": "第三章 系统配置"
          },
          "relevanceFactors": {
            "vectorScore": 0.92,
            "keywordScore": 0.88,
            "pageIndexScore": 0.95,
            "combinedScore": 0.95
          }
        }
      }
    ],
    "searchTime": 245,
    "searchId": "uuid",
    "searchMode": "hybrid"
  }
}
```

### 3.2 流式搜索 (SSE)

实时反馈搜索进度的流式搜索。

**请求**

```http
POST /api/search/stream
Content-Type: application/json
Accept: text/event-stream

{
  "query": "如何配置系统",
  "datasetIds": ["uuid1"],
  "options": {
    "searchMode": "hybrid"
  }
}
```

**SSE 事件类型**

- `start`: 搜索开始
- `stage`: 处理阶段更新
- `recall`: 召回方法进度
- `result`: 搜索结果
- `complete`: 搜索完成
- `error`: 错误

**事件数据示例**

```json
// stage 事件
{
  "stage": "preprocessing",
  "status": "complete",
  "message": "查询预处理完成",
  "details": {
    "normalized": "配置系统",
    "expansions": ["系统配置", "配置方法"],
    "processingTime": 50
  }
}

// recall 事件
{
  "method": "keyword",
  "status": "complete",
  "resultCount": 25,
  "duration": 120
}

// result 事件
{
  "result": { ... }
}
```

---

## 答案生成 API

### 4.1 生成答案（非流式）

基于检索结果生成答案。

**请求**

```http
POST /api/knowledge/answer
Content-Type: application/json

{
  "query": "如何配置系统",
  "datasetIds": ["uuid1", "uuid2"],
  "streaming": false
}
```

**请求体参数**

- `query` (string, required): 用户问题
- `datasetIds` (string[], required): 知识库 ID 列表
- `streaming` (boolean, optional): 是否使用流式输出，默认 false

**响应**

```json
{
  "success": true,
  "data": {
    "query": "如何配置系统",
    "answer": "系统配置步骤如下 [来源: 用户手册.pdf, 第10,11页]：\n\n1. 打开配置面板...\n2. 设置参数...\n\n## 引用列表\n1. 用户手册.pdf - 第10,11页\n2. 快速入门.pdf - 第5页",
    "references": [
      {
        "documentId": "uuid",
        "filename": "用户手册.pdf",
        "pageNumbers": [10, 11],
        "snippet": "系统配置步骤..."
      }
    ],
    "confidence": 0.92,
    "searchResults": [ ... ],
    "metadata": {
      "searchTime": 245,
      "generationTime": 1850,
      "totalTime": 2095,
      "searchMode": "hybrid"
    }
  }
}
```

### 4.2 生成答案（流式）

流式生成答案，实时返回生成内容。

**请求**

```http
POST /api/knowledge/answer/stream
Content-Type: application/json
Accept: text/event-stream

{
  "query": "如何配置系统",
  "datasetIds": ["uuid1", "uuid2"]
}
```

**SSE 事件类型**

- `start`: 开始生成
- `stage`: 处理阶段
- `content`: 答案内容（流式输出）
- `reference`: 引用列表
- `complete`: 生成完成
- `error`: 错误

**事件数据示例**

```json
// stage 事件
{
  "stage": "search",
  "status": "complete",
  "message": "检索完成",
  "resultCount": 10,
  "searchTime": 245
}

// content 事件
{
  "type": "content",
  "content": "系统配置步骤如下："
}

// reference 事件
{
  "type": "reference",
  "references": [ ... ]
}

// complete 事件
{
  "type": "complete",
  "metadata": {
    "generationTime": 1850,
    "confidence": 0.92
  }
}
```

---

## 验证 API

### 5.1 获取文档验证结果

获取文档的验证结果。

**请求**

```http
GET /api/knowledge/documents/:id/validation
```

**响应**

```json
{
  "success": true,
  "data": {
    "documentId": "uuid",
    "filename": "技术文档.pdf",
    "verificationStatus": "passed",
    "verificationResult": {
      "success": true,
      "checks": {
        "markdownFile": true,
        "chunkCount": true,
        "pageReferences": true,
        "embeddings": true,
        "pageIndex": true,
        "dataConsistency": true
      },
      "details": {
        "chunkCount": 42,
        "embeddingCount": 42,
        "pageIndexCount": 15
      },
      "errors": []
    },
    "processingStatus": "completed",
    "metadata": {
      "fileSize": 1048576,
      "fileType": "pdf",
      "chunkCount": 42,
      "createdAt": "2024-01-01T00:00:00Z",
      "updatedAt": "2024-01-01T00:00:00Z"
    }
  }
}
```

### 5.2 批量验证上传

触发批量上传验证（SSE）。

**请求**

```http
GET /api/validation/batch-uploads
Accept: text/event-stream
```

**SSE 事件类型**

- `connected`: 连接成功
- `log`: 验证日志
- `done`: 验证完成
- `error`: 错误

---

## 错误码说明

### HTTP 状态码

- `200 OK`: 请求成功
- `201 Created`: 资源创建成功
- `400 Bad Request`: 请求参数错误
- `404 Not Found`: 资源不存在
- `429 Too Many Requests`: 请求过于频繁
- `500 Internal Server Error`: 服务器内部错误

### 错误响应格式

```json
{
  "success": false,
  "error": "错误描述信息"
}
```

### 常见错误

| 错误信息 | 原因 | 解决方法 |
|---------|------|---------|
| 知识库名称不能为空 | 创建知识库时未提供名称 | 提供有效的知识库名称 |
| 知识库名称已存在 | 名称与现有知识库重复 | 使用不同的名称 |
| 知识库不存在 | 指定的知识库 ID 无效 | 检查知识库 ID 是否正确 |
| 文档不存在 | 指定的文档 ID 无效 | 检查文档 ID 是否正确 |
| 不支持的文件类型 | 上传了不支持的文件格式 | 使用支持的文件类型 |
| 搜索关键词不能为空 | 搜索请求未提供查询词 | 提供有效的搜索关键词 |
| 查询不能为空 | 答案生成请求未提供问题 | 提供有效的问题 |
| 必须指定至少一个数据集 | 未指定知识库 ID | 提供至少一个知识库 ID |

---

## 使用示例

### JavaScript/TypeScript

```typescript
// 创建知识库
const response = await fetch('http://localhost:3000/api/datasets', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    name: '技术文档库',
    description: '存储所有技术文档',
  }),
});

const result = await response.json();
console.log(result.data);

// 上传文档
const formData = new FormData();
formData.append('files', file1);
formData.append('files', file2);

const uploadResponse = await fetch(
  `http://localhost:3000/api/datasets/${datasetId}/documents`,
  {
    method: 'POST',
    body: formData,
  }
);

// 搜索文档
const searchResponse = await fetch('http://localhost:3000/api/search', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    query: '如何配置系统',
    datasetIds: [datasetId],
    options: {
      searchMode: 'hybrid',
      limit: 10,
    },
  }),
});

const searchResult = await searchResponse.json();
console.log(searchResult.data.results);

// 生成答案
const answerResponse = await fetch('http://localhost:3000/api/knowledge/answer', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    query: '如何配置系统',
    datasetIds: [datasetId],
  }),
});

const answerResult = await answerResponse.json();
console.log(answerResult.data.answer);
```

### SSE 连接示例

```typescript
// 监听文档处理进度
const eventSource = new EventSource(
  `http://localhost:3000/api/documents/${documentId}/progress`
);

eventSource.addEventListener('progress', (event) => {
  const data = JSON.parse(event.data);
  console.log(`${data.stage}: ${data.message}`);
});

eventSource.addEventListener('error', (event) => {
  console.error('SSE 连接错误');
  eventSource.close();
});

// 流式搜索
const searchEventSource = new EventSource(
  'http://localhost:3000/api/search/stream',
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: '如何配置系统',
      datasetIds: [datasetId],
    }),
  }
);

searchEventSource.addEventListener('result', (event) => {
  const result = JSON.parse(event.data);
  console.log('搜索结果:', result);
});
```

---

## 性能指标

### 响应时间目标

- 搜索首字响应: < 200ms
- 搜索完整响应: < 2s
- 答案生成: < 30s
- 文档上传: 取决于文件大小

### 并发限制

- 系统负载 > 80% 时返回 429 状态码
- 建议使用连接池管理数据库连接
- 支持多文档并发处理

---

## 更新日志

### v1.0.0 (2024-01-01)

- 初始版本发布
- 支持混合搜索（向量 + 关键词 + PageIndex）
- 支持流式答案生成
- 支持文档自动验证
- 支持实时进度反馈

---

## 联系方式

如有问题或建议，请联系开发团队。
