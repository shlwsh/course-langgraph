# 文件服务 API 文档

## 基础信息

- **Base URL**: `http://localhost:8914`
- **Content-Type**: `application/json` (除文件上传外)

## 认证

当前版本不需要认证。未来版本将支持 JWT Token 认证。

## 错误响应

所有错误响应遵循统一格式：

```json
{
  "error": "错误描述信息"
}
```

常见 HTTP 状态码：

- `200`: 成功
- `400`: 请求参数错误
- `404`: 资源不存在
- `410`: 资源已被删除
- `500`: 服务器内部错误

## API 端点

### 1. 文件上传

上传一个或多个文件。

**请求**

```http
POST /files
Content-Type: multipart/form-data
```

**表单字段**

| 字段 | 类型 | 必需 | 说明 |
|------|------|------|------|
| files | File[] | 是 | 要上传的文件 |
| userId | string | 否 | 用户ID |
| topicId | string | 否 | 主题ID |

**响应**

```json
{
  "success": true,
  "files": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "url": "/files/550e8400-e29b-41d4-a716-446655440000",
      "metadata": {
        "filename": "example.txt",
        "originalFilename": "example.txt",
        "mimeType": "text/plain",
        "size": 1024,
        "contentHash": "abc123...",
        "userId": "user123",
        "topicId": "topic456"
      },
      "isDuplicate": false
    }
  ]
}
```

**示例**

```bash
curl -X POST http://localhost:8914/files \
  -F "files=@example.txt" \
  -F "userId=user123" \
  -F "topicId=topic456"
```

---

### 2. 文件下载

下载指定文件。

**请求**

```http
GET /files/:id
```

**路径参数**

| 参数 | 类型 | 说明 |
|------|------|------|
| id | string | 文件ID (UUID) |

**响应**

返回文件流，包含以下响应头：

- `Content-Type`: 文件MIME类型
- `Content-Disposition`: 文件名
- `Content-Length`: 文件大小

**支持 Range 请求**（断点续传）

```http
GET /files/:id
Range: bytes=0-1023
```

**示例**

```bash
curl -O http://localhost:8914/files/550e8400-e29b-41d4-a716-446655440000
```

---

### 3. 获取文件元数据

获取文件的详细元数据信息。

**请求**

```http
GET /files/:id/metadata
```

**响应**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "filename": "example.txt",
  "originalFilename": "example.txt",
  "mimeType": "text/plain",
  "size": 1024,
  "contentHash": "abc123...",
  "storagePath": "/path/to/file",
  "userId": "user123",
  "topicId": "topic456",
  "customMetadata": null,
  "referenceCount": 1,
  "isDeleted": false,
  "createdAt": "2026-02-04T00:00:00Z",
  "updatedAt": "2026-02-04T00:00:00Z",
  "deletedAt": null
}
```

**示例**

```bash
curl http://localhost:8914/files/550e8400-e29b-41d4-a716-446655440000/metadata
```

---

### 4. 删除文件

删除指定文件（支持软删除和硬删除）。

**请求**

```http
DELETE /files/:id?hard=false
```

**查询参数**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| hard | boolean | false | true=硬删除（物理删除），false=软删除 |

**响应**

```json
{
  "success": true
}
```

**示例**

```bash
# 软删除
curl -X DELETE http://localhost:8914/files/550e8400-e29b-41d4-a716-446655440000

# 硬删除
curl -X DELETE "http://localhost:8914/files/550e8400-e29b-41d4-a716-446655440000?hard=true"
```

---

### 5. 读取文本内容

读取文本文件的内容。

**请求**

```http
GET /files/:id/content
```

**响应**

```json
{
  "content": "文件的文本内容..."
}
```

**示例**

```bash
curl http://localhost:8914/files/550e8400-e29b-41d4-a716-446655440000/content
```

---

### 6. 搜索文件

根据多个条件搜索文件。

**请求**

```http
GET /files/search
```

**查询参数**

| 参数 | 类型 | 说明 |
|------|------|------|
| filename | string | 文件名（模糊匹配） |
| mimeType | string | 文件类型 |
| userId | string | 用户ID |
| topicId | string | 主题ID |
| minSize | number | 最小大小（字节） |
| maxSize | number | 最大大小（字节） |
| startDate | string | 开始日期 (ISO 8601) |
| endDate | string | 结束日期 (ISO 8601) |
| limit | number | 每页数量（默认20） |
| offset | number | 偏移量（默认0） |
| sortBy | string | 排序字段（created_at, size, filename） |
| sortOrder | string | 排序方向（asc, desc） |

**响应**

```json
{
  "files": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "filename": "example.txt",
      "mimeType": "text/plain",
      "size": 1024,
      "userId": "user123",
      "topicId": "topic456",
      "createdAt": "2026-02-04T00:00:00Z"
    }
  ],
  "total": 100,
  "limit": 20,
  "offset": 0
}
```

**示例**

```bash
# 搜索文件名包含 "test" 的文件
curl "http://localhost:8914/files/search?filename=test"

# 搜索特定用户的 PDF 文件
curl "http://localhost:8914/files/search?userId=user123&mimeType=application/pdf"

# 分页搜索
curl "http://localhost:8914/files/search?limit=10&offset=20"
```

---

### 7. 构建 PageIndex

为文档构建结构化索引。

**请求**

```http
POST /files/:id/index
```

**响应**

```json
{
  "success": true
}
```

**示例**

```bash
curl -X POST http://localhost:8914/files/550e8400-e29b-41d4-a716-446655440000/index
```

---

### 8. 获取文档结构

获取文档的 PageIndex 结构树。

**请求**

```http
GET /files/:id/structure
```

**响应**

```json
{
  "structure": [
    {
      "id": "660e8400-e29b-41d4-a716-446655440000",
      "fileId": "550e8400-e29b-41d4-a716-446655440000",
      "nodeType": "heading",
      "title": "第一章 介绍",
      "content": "这是第一章的内容...",
      "level": 1,
      "position": 0,
      "parentId": null,
      "path": "第一章 介绍",
      "semanticTags": ["章节", "介绍"],
      "metadata": {},
      "createdAt": "2026-02-04T00:00:00Z"
    },
    {
      "id": "770e8400-e29b-41d4-a716-446655440000",
      "fileId": "550e8400-e29b-41d4-a716-446655440000",
      "nodeType": "heading",
      "title": "1.1 背景",
      "content": "背景介绍...",
      "level": 2,
      "position": 1,
      "parentId": "660e8400-e29b-41d4-a716-446655440000",
      "path": "第一章 介绍/1.1 背景",
      "semanticTags": ["小节", "背景"],
      "metadata": {},
      "createdAt": "2026-02-04T00:00:00Z"
    }
  ]
}
```

**示例**

```bash
curl http://localhost:8914/files/550e8400-e29b-41d4-a716-446655440000/structure
```

---

### 9. 健康检查

检查服务健康状态。

**请求**

```http
GET /health
```

**响应**

```json
{
  "status": "healthy",
  "database": true,
  "timestamp": "2026-02-04T00:00:00Z"
}
```

**示例**

```bash
curl http://localhost:8914/health
```

---

## 数据模型

### FileMetadata

```typescript
interface FileMetadata {
  id: string;                    // UUID
  filename: string;              // 存储文件名
  originalFilename: string;      // 原始文件名
  mimeType: string;              // MIME类型
  size: number;                  // 文件大小（字节）
  contentHash: string;           // SHA-256哈希
  storagePath: string;           // 存储路径
  userId?: string;               // 用户ID
  topicId?: string;              // 主题ID
  customMetadata?: any;          // 自定义元数据
  referenceCount: number;        // 引用计数
  isDeleted: boolean;            // 是否已删除
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
  deletedAt?: Date;              // 删除时间
}
```

### PageIndexEntry

```typescript
interface PageIndexEntry {
  id: string;                    // UUID
  fileId: string;                // 文件ID
  nodeType: string;              // 节点类型（heading, paragraph等）
  title?: string;                // 标题
  content?: string;              // 内容
  level?: number;                // 层级（标题级别）
  position: number;              // 位置序号
  parentId?: string;             // 父节点ID
  path?: string;                 // 路径（如：第一章/1.1）
  semanticTags?: string[];       // 语义标签
  metadata?: any;                // 元数据
  createdAt: Date;               // 创建时间
}
```

## 最佳实践

### 1. 文件去重

系统会自动检测相同内容的文件（基于 SHA-256 哈希）。重复上传相同文件时：

- 不会创建新的物理文件
- 会增加引用计数
- 返回 `isDuplicate: true`

### 2. 引用计数

- 每次上传相同文件，引用计数 +1
- 每次软删除，引用计数 -1
- 引用计数为 0 时，文件被标记为删除
- 硬删除会立即物理删除文件

### 3. 软删除 vs 硬删除

- **软删除**: 标记为删除，保留数据，可恢复
- **硬删除**: 物理删除文件和元数据，不可恢复

建议：
- 日常操作使用软删除
- 定期清理使用硬删除

### 4. PageIndex 使用

支持的文档格式：
- Markdown (`.md`)
- 纯文本 (`.txt`)

自动提取：
- 标题层级
- 段落结构
- 章节路径
- 语义标签

### 5. 搜索优化

- 文件名搜索使用 PostgreSQL `pg_trgm` 扩展，支持模糊匹配
- 组合多个条件可以精确定位文件
- 使用分页避免一次加载过多数据

## 限制

- 单文件最大大小: 100MB（可配置 `MAX_FILE_SIZE`）
- 批量上传最多: 无限制（建议不超过100个）
- 搜索结果最大: 1000条
- PageIndex 最大节点数: 10000个

## 错误码

| 状态码 | 说明 |
|--------|------|
| 400 | 请求参数错误 |
| 404 | 文件不存在 |
| 410 | 文件已被删除 |
| 413 | 文件过大 |
| 500 | 服务器内部错误 |
