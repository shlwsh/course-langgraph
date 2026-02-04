# 文件服务 (File Service)

独立的文件管理微服务，提供统一的文件存储、检索和 PageIndex 文档结构化索引功能。

## 特性

- 📁 **智能存储**: 按用户/主题/日期组织，支持文件去重
- 🔍 **强大搜索**: 文件名模糊搜索、多条件过滤、分页排序
- 📄 **PageIndex**: 自动提取文档结构，支持 Markdown 和纯文本
- 🔄 **引用计数**: 自动管理文件生命周期，避免数据丢失
- 🗑️ **软删除**: 安全的删除机制，支持数据恢复
- ⚡ **高性能**: 流式上传下载、连接池管理、自动重试

## 快速开始

### 1. 环境要求

- Bun >= 1.0
- PostgreSQL >= 14
- Node.js >= 18 (可选)

### 2. 安装依赖

```bash
cd packages/file-service
bun install
```

### 3. 配置环境变量

复制 `.env.example` 到 `.env` 并配置：

```bash
cp .env.example .env
```

主要配置项：

```env
# 服务端口
FILE_SERVICE_PORT=8914

# 数据库
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db

# 存储
STORAGE_TYPE=local
STORAGE_ROOT_PATH=./data/uploads
MAX_FILE_SIZE=104857600

# 日志
LOG_LEVEL=INFO
LOG_DIR=./logs
```

### 4. 运行数据库迁移

```bash
bun run migrate:up
```

### 5. 启动服务

```bash
# 开发模式（热重载）
bun run dev

# 生产模式
bun run start
```

服务将在 `http://localhost:8914` 启动。

## API 文档

### 文件管理

#### 上传文件

```http
POST /files
Content-Type: multipart/form-data

files: File[]
userId?: string
topicId?: string
```

响应：

```json
{
  "success": true,
  "files": [
    {
      "id": "uuid",
      "url": "/files/uuid",
      "metadata": {
        "filename": "example.txt",
        "size": 1024,
        "mimeType": "text/plain"
      },
      "isDuplicate": false
    }
  ]
}
```

#### 下载文件

```http
GET /files/:id
```

返回文件流，支持 Range 请求（断点续传）。

#### 获取元数据

```http
GET /files/:id/metadata
```

响应：

```json
{
  "id": "uuid",
  "filename": "example.txt",
  "originalFilename": "example.txt",
  "mimeType": "text/plain",
  "size": 1024,
  "contentHash": "sha256...",
  "userId": "user123",
  "topicId": "topic456",
  "referenceCount": 1,
  "isDeleted": false,
  "createdAt": "2026-02-04T00:00:00Z"
}
```

#### 删除文件

```http
DELETE /files/:id?hard=false
```

- `hard=false`: 软删除（默认）
- `hard=true`: 硬删除（物理删除）

#### 读取文本内容

```http
GET /files/:id/content
```

响应：

```json
{
  "content": "文件文本内容..."
}
```

### 搜索

#### 搜索文件

```http
GET /files/search?filename=test&mimeType=text/plain&limit=20&offset=0
```

查询参数：

- `filename`: 文件名（模糊匹配）
- `mimeType`: 文件类型
- `userId`: 用户ID
- `topicId`: 主题ID
- `minSize`: 最小大小（字节）
- `maxSize`: 最大大小（字节）
- `startDate`: 开始日期
- `endDate`: 结束日期
- `limit`: 每页数量（默认20）
- `offset`: 偏移量（默认0）
- `sortBy`: 排序字段（created_at, size, filename）
- `sortOrder`: 排序方向（asc, desc）

响应：

```json
{
  "files": [...],
  "total": 100,
  "limit": 20,
  "offset": 0
}
```

### PageIndex

#### 构建索引

```http
POST /files/:id/index
```

自动提取文档结构并建立索引。

#### 获取文档结构

```http
GET /files/:id/structure
```

响应：

```json
{
  "structure": [
    {
      "id": "uuid",
      "nodeType": "heading",
      "title": "第一章",
      "level": 1,
      "position": 0,
      "parentId": null,
      "path": "第一章",
      "semanticTags": ["章节"]
    }
  ]
}
```

### 健康检查

```http
GET /health
```

响应：

```json
{
  "status": "healthy",
  "database": true,
  "timestamp": "2026-02-04T00:00:00Z"
}
```

## 测试

```bash
# 运行所有测试
bun test

# 运行属性测试
bun run test:properties

# 运行集成测试
bun run test:integration
```

## 架构

```
文件服务
├── API 层 (Hono)
├── 核心服务
│   ├── FileManager (文件管理)
│   ├── MetadataService (元数据)
│   ├── SearchEngine (搜索)
│   ├── PageIndexService (文档索引)
│   └── ContentReader (内容读取)
├── 存储后端
│   └── LocalStorage (本地存储)
└── 数据库 (PostgreSQL)
    ├── files (文件元数据)
    ├── page_index_entries (文档结构)
    └── file_references (引用关系)
```

## 技术栈

- **运行时**: Bun
- **Web框架**: Hono
- **数据库**: PostgreSQL 14+
- **存储**: 本地文件系统
- **语言**: TypeScript

## 部署

### Docker 部署

```bash
# 构建镜像
docker build -t file-service .

# 运行容器
docker run -d \
  -p 8914:8914 \
  -e DATABASE_URL=postgres://... \
  -v ./data:/app/data \
  file-service
```

### Docker Compose

```bash
docker-compose up -d
```

## 开发

### 项目结构

```
src/
├── main.ts              # 服务入口
├── config/              # 配置
│   └── database.ts
├── core/                # 核心服务
│   ├── file-manager.ts
│   ├── metadata-service.ts
│   ├── search-engine.ts
│   ├── pageindex-service.ts
│   ├── content-reader.ts
│   ├── local-storage.ts
│   └── storage-backend.ts
├── models/              # 数据模型
├── parsers/             # 文档解析器
└── utils/               # 工具函数
```

### 添加新的存储后端

实现 `StorageBackend` 接口：

```typescript
export interface StorageBackend {
  store(content: Buffer, filename: string, userId?: string, topicId?: string): Promise<string>;
  retrieve(path: string): Promise<Buffer>;
  delete(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
}
```

## 许可证

MIT

## 贡献

欢迎提交 Issue 和 Pull Request！
