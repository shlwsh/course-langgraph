# 配置管理指南

## 📋 概述

本项目使用统一的环境变量配置文件，位于项目根目录的 `.env` 文件中。所有模块（API、Web、Skills 等）都会自动加载此配置。

## 🚀 快速开始

### 1. 复制示例配置

```bash
cp .env.example .env
```

### 2. 编辑配置文件

打开 `.env` 文件，至少需要配置以下必需项：

```env
# DashScope API 密钥（必需）
DASHSCOPE_API_KEY=your_api_key_here

# 数据库连接（必需）
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db
```

### 3. 验证配置

启动项目时，系统会自动验证配置的有效性：

```bash
bun run dev
```

如果配置有误，系统会在启动时报错并提示需要修改的配置项。

## 📁 配置文件结构

```
项目根目录/
├── .env                 # 实际配置文件（不提交到 Git）
├── .env.example         # 配置示例文件（提交到 Git）
└── packages/agent-service/
    └── src/config/
        └── index.ts     # 配置加载和验证逻辑
```

## 🔧 配置分类

### 1. DashScope API 配置

```env
# API 密钥
DASHSCOPE_API_KEY=sk-xxx

# API 基础 URL
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1

# 模型选择
DASHSCOPE_MODEL=deepseek-v3

# LLM 参数
LLM_TEMPERATURE=0.7
REQUEST_TIMEOUT=60000
```

**可用模型**：
- `deepseek-v3`: DeepSeek V3 模型（推荐）
- `qwen-vl-plus`: 通义千问视觉增强版
- `deepseek-r1`: DeepSeek R1 推理模型
- `deepseek-v3.2-exp`: DeepSeek V3.2 实验版

### 2. 日志配置

```env
# 日志级别: DEBUG, INFO, WARN, ERROR
LOG_LEVEL=DEBUG

# 是否输出到文件
LOG_TO_FILE=true
```

### 3. 端口配置

```env
# Agent 服务端口
API_PORT=3000

# Web 前端端口
WEB_PORT=5173
```

### 4. 技能系统配置

```env
# 是否启用技能系统
SKILLS_ENABLED=true

# 技能目录路径
SKILLS_DIR=../../skills
```

### 5. 追踪系统配置

```env
# 运行环境: development | production | test
NODE_ENV=development

# 本地追踪文件路径
TRACES_FILE_PATH=./logs/traces.jsonl

# Langfuse 配置（生产环境）
# LANGFUSE_PUBLIC_KEY=pk-xxx
# LANGFUSE_SECRET_KEY=sk-xxx
# LANGFUSE_HOST=https://cloud.langfuse.com
```

### 6. 数据库配置

```env
# PostgreSQL 连接字符串
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db
```

### 7. 工具和 MCP 服务配置

```env
# db-tool 二进制路径
DB_TOOL_PATH=../../tools/db-tool/target/release/db-tool

# MCP 服务配置
MCP_PERSONNEL_URL=http://localhost:3001
MCP_PERSONNEL_PATH=../../mcp-server-personnel/target/release/mcp-server-personnel
```

### 8. 知识库检索系统配置

#### LanceDB 向量存储

```env
LANCEDB_PATH=./data/lancedb
LANCEDB_TABLE_NAME=knowledge_embeddings
ENABLE_VECTOR_SEARCH=true
```

#### Embedding 配置

```env
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=bge-m3
OLLAMA_BASE_URL=http://localhost:11434
```

#### Reranker 配置

```env
ENABLE_RERANKER=true
RERANKER_MODEL=qllama/bge-reranker-v2-m3
RERANKER_TOP_K=10
```

### 9. 查询预处理配置

```env
# 预处理总开关
PREPROCESS_ENABLED=true

# 模块开关
PREPROCESS_NORMALIZATION=true
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
PREPROCESS_REWRITE=false
PREPROCESS_SPELL_CHECK=true

# 参数配置
PREPROCESS_MAX_EXPANSIONS=3
PREPROCESS_ENTITY_WEIGHT_BOOST=1.5
PREPROCESS_REWRITE_THRESHOLD=0.6
PREPROCESS_CACHE_ENABLED=true
PREPROCESS_CACHE_TTL=3600
```

**注意**：查询预处理的 LLM 功能（扩展和改写）会复用 DashScope 配置，无需额外配置。

## 🔒 安全最佳实践

### 1. 保护敏感信息

- ✅ **永远不要**将 `.env` 文件提交到 Git
- ✅ `.env` 文件已被 `.gitignore` 忽略
- ✅ 使用 `.env.example` 作为配置模板
- ✅ 敏感信息（API Key、密码）只存储在 `.env` 中

### 2. 环境隔离

不同环境使用不同的配置：

```bash
# 开发环境
.env

# 生产环境
.env.production

# 测试环境
.env.test
```

### 3. 配置验证

项目使用 `zod` 进行配置验证，确保：
- 必需配置项存在
- 配置值类型正确
- URL 格式有效
- 端口号在有效范围内

## 🛠️ 配置加载机制

### 加载顺序

1. 系统读取根目录的 `.env` 文件
2. `packages/agent-service/src/config/index.ts` 加载并验证配置
3. 配置对象导出供其他模块使用

### 代码示例

```typescript
// packages/agent-service/src/config/index.ts
import * as dotenv from "dotenv";
import * as path from "path";

// 加载根目录 .env
dotenv.config({ path: path.join(__dirname, "../../../../.env") });

// 验证和导出配置
export const config = configSchema.parse(process.env);
```

### 使用配置

```typescript
import { config } from './config';

// 使用配置
const apiKey = config.DASHSCOPE_API_KEY;
const model = config.DASHSCOPE_MODEL;
```

## 📝 常见问题

### Q1: 为什么配置文件在根目录而不是 packages/agent-service 目录？

**A**: 统一配置管理有以下优势：
- 避免配置重复
- 便于维护和更新
- 所有模块共享同一配置
- 减少配置不一致的风险

### Q2: 如何在不同环境使用不同配置？

**A**: 可以创建多个配置文件：

```bash
# 开发环境
cp .env.example .env

# 生产环境
cp .env.example .env.production
```

然后在启动时指定：

```bash
# 使用生产配置
NODE_ENV=production bun run dev
```

### Q3: 配置更新后需要重启服务吗？

**A**: 是的，配置文件在服务启动时加载，修改后需要重启服务才能生效。

### Q4: 如何查看当前使用的配置？

**A**: 可以在代码中打印配置对象：

```typescript
import { config } from './config';
console.log('当前配置:', config);
```

或者查看日志输出，系统启动时会显示关键配置信息。

## 🔗 相关文档

- [项目 README](../README.md)
- [技术架构说明](../ARCHITECTURE.md)
- [版本管理规则](./version-management-rules.md)
- [查询预处理配置](../packages/agent-service/src/knowledge/preprocessing/README.md)

## 📞 获取帮助

如果遇到配置问题：

1. 检查 `.env.example` 文件，确保所有必需配置都已设置
2. 查看启动日志，系统会提示缺失或错误的配置项
3. 参考本文档的配置说明
4. 查看相关模块的文档

---

**最后更新**: 2024-02-01  
**维护者**: AI Assistant
