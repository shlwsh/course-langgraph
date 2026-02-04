# 知识库服务

独立的知识库管理服务，提供文档管理、向量搜索、嵌入生成等功能。

## 功能特性

- 📚 数据集管理
- 📄 文档上传和解析（支持 PDF、DOCX、TXT、MD）
- 🔍 三级降级 OCR 策略（Kreuzberg → Kreuzberg OCR → Tesseract OCR）
- 📁 文件分级存储（按用户/知识库/日期/文档组织）
- ✂️ 智能文档分块
- 🔍 向量搜索和混合搜索
- 🧠 向量嵌入生成（Ollama BGE-M3）
- 🎯 搜索结果重排序（BGE-Reranker-V2-M3）
- 🔄 数据源同步（Notion、Web 爬虫）
- 📊 查询预处理和优化
- ✅ 文档处理验证（6 项检查）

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
KNOWLEDGE_PORT=8912

# 数据库配置
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/personnel_db

# Ollama 配置
OLLAMA_BASE_URL=http://localhost:11434
EMBEDDING_MODEL=qllama/bge-m3:f16
RERANKER_MODEL=qllama/bge-reranker-v2-m3:latest

# 文件存储配置（分级存储）
UPLOAD_DIR=./packages/knowledge-service/data/uploads
MAX_FILE_SIZE=52428800

# 文件存储结构：{UPLOAD_DIR}/{userId}/{datasetId}/{date}/{documentId}/
# - original.{ext}: 原始文件
# - content.md: Markdown 文件

# OCR 配置
ENABLE_OCR=auto                   # auto: 智能检测, always: 总是使用, never: 禁用
TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata
OCR_LANGUAGE=eng+chi_sim          # 支持中英文混合
OCR_DPI=300                       # 标准质量
OCR_IMAGE_FORMAT=png              # 图片格式

# LanceDB 配置
LANCEDB_PATH=./packages/knowledge-service/data/lancedb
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
- **文档解析**: Kreuzberg (智能提取)
- **OCR 引擎**: Tesseract OCR (中英文识别)
- **PDF 工具**: Poppler (PDF 转图片)

## 目录结构

```
src/
├── core/                         # 核心功能
│   ├── api.ts                    # 知识库 API 路由
│   ├── datasource-api.ts         # 数据源 API 路由
│   ├── document-service.ts       # 文档管理服务
│   ├── document-verification.ts  # 文档处理验证器
│   ├── embedding-service.ts      # 嵌入生成服务
│   ├── search-service.ts         # 搜索服务
│   ├── rerank-service.ts         # 重排序服务
│   ├── vector-search-service.ts  # 向量搜索服务
│   ├── lancedb-vector-store.ts   # LanceDB 向量存储
│   ├── repository.ts             # 数据库仓库
│   ├── chunker.ts                # 文档分块器
│   ├── parser.ts                 # 文档解析器工厂
│   ├── parsers/                  # 各类文档解析器
│   │   ├── pdf-parser.ts         # PDF 解析（Kreuzberg）
│   │   └── docx-parser.ts        # DOCX 解析
│   ├── ocr-service.ts            # OCR 服务（三级降级）
│   ├── tesseract-ocr.ts          # Tesseract OCR 实现
│   ├── preprocessing/            # 查询预处理模块
│   ├── sync/                     # 数据同步模块
│   ├── utils/                    # 工具函数
│   └── types.ts                  # 类型定义
├── config/                       # 配置
└── main.ts                       # 入口文件
```

## 开发指南

### 文档处理流程

1. **文档上传** → 创建文档记录，获取 documentId
2. **分级存储** → 保存到 `{userId}/{datasetId}/{date}/{documentId}/`
3. **文档解析** → 三级降级策略：
   - 级别 1：Kreuzberg 快速提取（< 1秒）
   - 级别 2：Kreuzberg OCR（5-15秒/页）
   - 级别 3：Tesseract OCR（10-30秒/页）
4. **生成 Markdown** → 保存为 `content.md`
5. **文档分块** → 智能分块算法
6. **向量嵌入** → 批量生成嵌入（10个/批）
7. **创建索引** → PageIndex 结构化索引
8. **验证结果** → 6 项检查确保处理成功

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

在 `src/core/sync/` 目录下创建新的同步服务：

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

## 文件分级存储

知识库服务采用分级存储策略，便于文件管理和追溯：

### 存储结构

```
{UPLOAD_DIR}/
  └── {userId}/              # 用户 ID
      └── {datasetId}/       # 知识库 ID
          └── {date}/        # 日期 (YYYY-MM-DD)
              └── {documentId}/  # 文档 ID
                  ├── original.{ext}  # 原始文件
                  └── content.md      # Markdown 文件
```

### 示例

```
./packages/knowledge-service/data/uploads/
  └── 00000000-0000-0000-0000-000000000000/
      └── 47328a76-6392-4f91-9f1a-2b2743c5c942/
          └── 2026-02-04/
              └── 54a732b6-8ccb-48f1-a17b-b826af3f9c49/
                  ├── original.pdf
                  └── content.md
```

### 数据库存储

- `filename` 字段存储相对路径：`userId/datasetId/date/documentId/original.ext`
- 便于文件定位和管理
- 支持文件迁移和备份

### 优势

1. **清晰的组织结构** - 按用户、知识库、日期分层
2. **便于追溯** - 可快速定位特定时间的文档
3. **易于管理** - 支持按用户或知识库批量操作
4. **避免冲突** - 使用 UUID 确保唯一性
5. **支持扩展** - 可轻松添加其他文件（如缩略图、摘要等）

## OCR 处理策略

知识库服务采用三级降级策略，确保各种类型的文档都能被正确处理：

### 级别 1：快速文本提取（Kreuzberg）
- **适用场景**：有文本层的 PDF、Word、Markdown 等
- **处理速度**：< 1 秒
- **准确率**：100%（直接提取原始文本）
- **优先级**：最高

### 级别 2：Kreuzberg OCR
- **适用场景**：扫描版 PDF（无文本层）
- **处理速度**：5-15 秒/页
- **准确率**：85-95%
- **特点**：内置 OCR 引擎，无需额外配置

### 级别 3：Tesseract OCR
- **适用场景**：Kreuzberg OCR 失败的文档
- **处理速度**：10-30 秒/页
- **准确率**：80-90%
- **特点**：使用 Poppler 将 PDF 转为图片，再进行 OCR

### 配置 OCR

详细的 OCR 配置和安装指南，请参考：[OCR 设置指南](../../docs/OCR_SETUP_GUIDE.md)

### 验证文档处理

每个文档处理完成后，系统会自动进行 6 项验证：

1. ✅ 文件存储验证 - 原始文件是否正确保存
2. ✅ Markdown 文件验证 - content.md 是否生成
3. ✅ 数据库记录验证 - 文档状态是否为 completed
4. ✅ 文档分块验证 - 分块数量和 token 统计
5. ✅ PageIndex 验证 - 索引是否创建
6. ✅ 向量嵌入验证 - 向量数据库是否正常

验证结果会记录到日志文件中，便于排查问题。

## 监控和日志

日志文件位于 `logs/` 目录：
- `app.log` - 应用日志
- `traces.jsonl` - 追踪日志

## 许可证

MIT
