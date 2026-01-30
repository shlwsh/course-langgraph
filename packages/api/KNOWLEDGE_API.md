# 知识库 API 测试文档

## API 端点

基础 URL: `http://localhost:3000/api`

## 1. 获取所有知识库

**请求**
```http
GET /api/datasets
```

**响应示例**
```json
{
  "success": true,
  "data": {
    "datasets": [],
    "total": 0
  }
}
```

## 2. 创建知识库

**请求**
```http
POST /api/datasets
Content-Type: application/json

{
  "name": "测试知识库",
  "description": "这是一个测试知识库",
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

**响应示例**
```json
{
  "success": true,
  "data": {
    "id": "dataset_1738234659123_abc123",
    "name": "测试知识库",
    "description": "这是一个测试知识库",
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
    },
    "documentCount": 0,
    "totalSize": 0,
    "createdAt": "2026-01-30T10:37:39.123Z",
    "updatedAt": "2026-01-30T10:37:39.123Z"
  },
  "message": "知识库创建成功"
}
```

## 3. 获取知识库详情

**请求**
```http
GET /api/datasets/{id}
```

**响应示例**
```json
{
  "success": true,
  "data": {
    "id": "dataset_1738234659123_abc123",
    "name": "测试知识库",
    "description": "这是一个测试知识库",
    "accessLevel": "private",
    "indexingConfig": { ... },
    "documentCount": 0,
    "totalSize": 0,
    "createdAt": "2026-01-30T10:37:39.123Z",
    "updatedAt": "2026-01-30T10:37:39.123Z"
  }
}
```

## 4. 更新知识库

**请求**
```http
PUT /api/datasets/{id}
Content-Type: application/json

{
  "name": "更新后的知识库名称",
  "description": "更新后的描述"
}
```

**响应示例**
```json
{
  "success": true,
  "data": {
    "id": "dataset_1738234659123_abc123",
    "name": "更新后的知识库名称",
    "description": "更新后的描述",
    "accessLevel": "private",
    "indexingConfig": { ... },
    "documentCount": 0,
    "totalSize": 0,
    "createdAt": "2026-01-30T10:37:39.123Z",
    "updatedAt": "2026-01-30T10:38:00.456Z"
  },
  "message": "知识库更新成功"
}
```

## 5. 删除知识库

**请求**
```http
DELETE /api/datasets/{id}
```

**响应示例**
```json
{
  "success": true,
  "message": "知识库删除成功"
}
```

## 错误响应

### 400 Bad Request - 验证错误
```json
{
  "success": false,
  "error": "知识库名称不能为空"
}
```

### 404 Not Found - 资源不存在
```json
{
  "success": false,
  "error": "知识库不存在"
}
```

### 500 Internal Server Error - 服务器错误
```json
{
  "success": false,
  "error": "创建知识库失败"
}
```

## 使用 curl 测试

### 创建知识库
```bash
curl -X POST http://localhost:3000/api/datasets \
  -H "Content-Type: application/json" \
  -d '{
    "name": "我的知识库",
    "description": "测试知识库",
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
  }'
```

### 获取所有知识库
```bash
curl http://localhost:3000/api/datasets
```

### 获取知识库详情
```bash
curl http://localhost:3000/api/datasets/{id}
```

### 更新知识库
```bash
curl -X PUT http://localhost:3000/api/datasets/{id} \
  -H "Content-Type: application/json" \
  -d '{
    "name": "更新后的名称",
    "description": "更新后的描述"
  }'
```

### 删除知识库
```bash
curl -X DELETE http://localhost:3000/api/datasets/{id}
```

## 数据存储

知识库数据存储在文件系统中：
- **位置**: `packages/api/data/knowledge/datasets.json`
- **格式**: JSON 数组
- **持久化**: 每次创建、更新、删除操作后自动保存

## 功能特性

1. ✅ **CRUD 操作完整**
   - 创建知识库
   - 读取知识库列表和详情
   - 更新知识库信息
   - 删除知识库

2. ✅ **数据验证**
   - 名称不能为空
   - 名称唯一性检查
   - 访问级别验证

3. ✅ **默认值处理**
   - 自动设置默认的索引配置
   - 自动初始化文档计数和大小

4. ✅ **错误处理**
   - 完整的错误信息返回
   - HTTP 状态码正确设置
   - 详细的日志记录

5. ✅ **日志记录**
   - 所有操作都有日志记录
   - 包含调试和信息级别日志
