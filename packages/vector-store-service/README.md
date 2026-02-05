# 向量存储服务

统一的向量存储服务，使用 TypeScript 实现，支持多种向量数据库后端的透明切换。

**运行时**：Node.js（为避免 Bun 与 LanceDB 的兼容性问题）

## 功能特性

- **统一接口**：提供统一的 HTTP API，屏蔽底层向量数据库差异
- **多后端支持**：支持 LanceDB、Weaviate 等多种向量数据库
- **透明切换**：通过配置即可切换不同的向量数据库后端
- **独立部署**：可以独立扩展和升级，不影响其他服务
- **类型安全**：使用 TypeScript 提供完整的类型定义
- **Node.js 运行**：使用 Node.js 运行以确保与 LanceDB 的完全兼容

## 架构说明

本服务作为统一的向量存储接口层，知识库服务通过 HTTP API 调用本服务，实现向量的存储和检索。

```
知识库服务 (Knowledge Service)
    ↓ HTTP API
向量存储服务 (Vector Store Service)
    ↓ 后端适配
LanceDB / Weaviate / 其他向量库
```

## 项目结构

```
packages/vector-store-service/
├── package.json            # 项目配置
├── README.md              # 说明文档
├── .env                   # 环境配置
└── src/
    ├── main.ts            # 主入口文件
    ├── types.ts           # 类型定义
    └── backends/          # 后端实现
        ├── lancedb.ts     # LanceDB 后端
        └── weaviate.ts    # Weaviate 后端
```

## 环境配置

在 `.env` 文件中配置：

```bash
# 服务端口
VECTOR_STORE_PORT=8914

# 后端类型: lancedb | weaviate
VECTOR_BACKEND=lancedb

# LanceDB 配置
LANCEDB_PATH=./data/lancedb
LANCEDB_TABLE_NAME=knowledge_embeddings
VECTOR_DIMENSION=1024

# Weaviate 配置（如果使用 weaviate 后端）
# WEAVIATE_URL=http://localhost:8080
# WEAVIATE_CLASS=KnowledgeVector
```

## API 接口

### 健康检查

```http
GET /health

响应:
{
  "status": "healthy",
  "backend": "lancedb",
  "message": "连接正常"
}
```

### 添加向量

```http
POST /vectors
Content-Type: application/json

{
  "vectors": [
    {
      "chunk_id": "chunk_1",
      "document_id": "doc_1",
      "dataset_id": "dataset_1",
      "embedding": [0.1, 0.2, ...],
      "content": "文本内容",
      "metadata": {
        "model": "bge-m3"
      }
    }
  ]
}

响应:
{
  "count": 1
}
```

### 搜索向量

```http
POST /search
Content-Type: application/json

{
  "embedding": [0.1, 0.2, ...],
  "dataset_id": "dataset_1",
  "limit": 10
}

响应:
{
  "results": [
    {
      "chunk_id": "chunk_1",
      "document_id": "doc_1",
      "dataset_id": "dataset_1",
      "content": "文本内容",
      "similarity": 0.95,
      "metadata": {}
    }
  ]
}
```

### 删除文档向量

```http
DELETE /vectors/document/:documentId

响应:
{
  "success": true
}
```

### 删除数据集向量

```http
DELETE /vectors/dataset/:datasetId

响应:
{
  "success": true
}
```

### 获取统计信息

```http
GET /stats

响应:
{
  "total_vectors": 100,
  "datasets": [
    {
      "dataset_id": "dataset_1",
      "vector_count": 50
    }
  ]
}
```

## 启动服务

### 开发模式

```bash
# 在项目根目录安装所有依赖（包括向量服务）
bun install

# 启动开发服务器（支持热重载）
bun run dev:vector

# 或者在向量服务目录中直接启动
cd packages/vector-store-service
bun run dev
```

### 生产模式

```bash
# 构建
cd packages/vector-store-service
bun run build

# 启动服务（使用 Node.js）
bun run start
```

## 技术说明

### 为什么使用 Node.js 而不是 Bun？

虽然项目其他部分使用 Bun 运行，但向量存储服务使用 Node.js 是因为：

1. **兼容性问题**：LanceDB 的 JavaScript 绑定在 Bun 环境下存在 "Buffer is already detached" 错误
2. **稳定性优先**：Node.js 对 LanceDB 的支持更加成熟和稳定
3. **微服务架构**：通过 HTTP API 通信，运行时差异对其他服务透明

### 依赖管理

- 使用 Bun 安装依赖（`bun install`）
- 使用 tsx + Node.js 运行服务（`bunx tsx`）
- 这种混合方式兼顾了包管理的便利性和运行时的稳定性

## 使用示例

### 在知识库服务中配置

在知识库服务的 `.env` 文件中配置：

```bash
# 启用远程向量存储模式
VECTOR_STORE_MODE=remote

# 向量存储服务地址
VECTOR_STORE_SERVICE_URL=http://localhost:8914
```

### 验证服务

```bash
# 检查服务健康状态
curl http://localhost:8914/health

# 查看向量统计
curl http://localhost:8914/stats
```

## 后端支持

### LanceDB

- **类型**：本地向量数据库
- **特点**：高性能、低延迟、易于部署
- **适用场景**：单机部署、开发测试

### Weaviate

- **类型**：分布式向量数据库
- **特点**：可扩展、高可用、功能丰富
- **适用场景**：生产环境、大规模部署

## 开发状态

✅ **已完成实现，可投入使用**

- ✅ LanceDB 后端完整实现
- ✅ Weaviate 后端完整实现
- ✅ HTTP API 服务
- ✅ 健康检查和统计
- ✅ 错误处理机制
- ✅ 与知识库服务集成

## 性能说明

- 向量添加：批量操作，支持一次添加多个向量
- 向量搜索：使用向量数据库的原生搜索能力
- 并发处理：基于 Bun 的高性能异步 I/O

## 故障排查

### 服务无法启动

1. 检查端口是否被占用：`lsof -i :8914`
2. 检查环境配置是否正确
3. 查看服务日志

### 向量添加失败

1. 检查向量维度是否匹配（默认 1024）
2. 检查数据格式是否正确
3. 查看后端数据库状态

### 搜索返回空结果

1. 确认向量已成功添加
2. 检查 dataset_id 是否正确
3. 验证查询向量的质量

## 许可证

MIT
