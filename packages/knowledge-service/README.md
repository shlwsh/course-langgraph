# 知识库服务

独立的知识库管理服务，提供文档管理、向量搜索、嵌入生成等功能。

## 功能特性

- 📚 数据集管理
- 📄 文档上传和解析（支持 PDF、DOCX、TXT、MD）
- ✂️ 智能文档分块
- 🔍 向量搜索和混合搜索
- 🧠 向量嵌入生成（Ollama BGE-M3）
- 🎯 搜索结果重排序（BGE-Reranker-V2-M3）
- 🔄 数据源同步（Notion、Web 爬虫）
- 📊 查询预处理和优化

## 快速开始

### 安装依赖

```bash
cd packages/knowledge-service
bun install
```

### 配置环境变量

**重要**：知识库服务使用项目根目录的 `.env` 文件，无需单独配置。

确保项目根目录的 `.env` 文件包含以下配置：

```bash
# 知识库服务端口
KNOWLEDGE_PORT=3100

# 数据库配置
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/personnel_db

# Ollama 配置
OLLAMA_BASE_URL=http://localhost:11434
EMBEDDING_MODEL=qllama/bge-m3:f16
RERANKER_MODEL=qllama/bge-reranker-v2-m3:latest

# 文件上传配置
UPLOAD_DIR=./data/uploads
MAX_FILE_SIZE=52428800

# LanceDB 配置
LANCEDB_PATH=./data/lancedb
```

### 初始化数据库

```bash
bun run migrate
```

### 启动服务

```bash
# 开发模式
bun run dev

# 生产模式
bun run start
```

服务将在 `http://localhost:3100` 启动。

## API 接口

### 数据集管理

- `GET /api/datasets` - 获取数据集列表
- `POST /api/datasets` - 创建数据集
- `GET /api/datasets/:id` - 获取数据集详情
- `PUT /api/datasets/:id` - 更新数据集
- `DELETE /api/datasets/:id` - 删除数据集

### 文档管理

- `GET /api/datasets/:id/documents` - 获取文档列表
- `POST /api/datasets/:id/documents` - 上传文档
- `GET /api/documents/:id` - 获取文档详情
- `DELETE /api/documents/:id` - 删除文档

### 搜索

- `POST /api/search` - 搜索文档
- `POST /api/search/stream` - 流式搜索

### 数据源配置

- `GET /api/datasets/:id/datasource` - 获取数据源配置
- `PUT /api/datasets/:id/datasource` - 更新数据源配置
- `POST /api/datasets/:id/sync` - 触发同步

## 配置说明

### 日志配置

知识库服务支持独立的日志配置，可在项目根目录的 `.env` 文件中设置：

```bash
# 知识库服务日志配置
KNOWLEDGE_LOG_LEVEL=INFO          # 日志级别：DEBUG, INFO, WARN, ERROR
KNOWLEDGE_LOG_DIR=./logs          # 日志目录
KNOWLEDGE_LOG_FILE=knowledge-service.log  # 日志文件名
KNOWLEDGE_LOG_CONSOLE=true        # 是否输出到控制台
KNOWLEDGE_LOG_FILE_ENABLED=true   # 是否写入文件
```

如果不配置这些选项，将使用通用的日志配置（`LOG_LEVEL`、`LOG_DIR` 等）。

### 日志级别说明

- `DEBUG`：详细的调试信息
- `INFO`：一般信息（默认）
- `WARN`：警告信息
- `ERROR`：错误信息

日志级别从低到高，设置某个级别后，只会记录该级别及以上的日志。

## 技术栈

- **运行时**: Bun
- **框架**: Hono
- **数据库**: PostgreSQL
- **向量数据库**: LanceDB
- **AI 模型**: Ollama (BGE-M3, BGE-Reranker-V2-M3)
- **文档解析**: pdf-parse, mammoth, pdfjs-dist

## 目录结构

```
src/
├── api/              # API 路由
├── config/           # 配置
├── core/             # 核心功能
├── preprocessing/    # 查询预处理
├── repository/       # 数据访问层
├── service/          # 业务逻辑层
├── sync/             # 数据同步
├── utils/            # 工具函数
├── types/            # 类型定义
└── main.ts           # 入口文件
```

## 开发指南

### 添加新的文档解析器

在 `src/core/parsers/` 目录下创建新的解析器：

```typescript
export class CustomParser implements DocumentParser {
    async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
        // 实现解析逻辑
    }
    
    supportedExtensions(): string[] {
        return ['.custom']
    }
}
```

### 添加新的数据源

在 `src/sync/` 目录下创建新的同步服务：

```typescript
export class CustomSyncService {
    async sync(config: CustomSyncConfig): Promise<SyncResult> {
        // 实现同步逻辑
    }
}
```

## 性能优化

- 批量处理：默认批次大小 10
- 超时控制：嵌入生成 90 秒
- 重试机制：失败自动重试 3 次
- 连接池：PostgreSQL 连接池管理

## 监控和日志

日志文件位于 `logs/` 目录：
- `app.log` - 应用日志
- `traces.jsonl` - 追踪日志

## 许可证

MIT
