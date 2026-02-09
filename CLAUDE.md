# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

这是一个基于 **LangGraph** 的多智能体系统，使用 **Bun**、**Vue 3** 和 **Rust** 构建。采用 Supervisor-Worker 智能体架构，具有可扩展的技能系统、流式输出和带查询预处理的高级知识库检索系统。

**核心架构**：Monorepo 结构，包含 packages（agent-service/knowledge-service/file-service/vector-store-service/web）、外部 Rust 工具（db-tool、mcp-server-personnel、vector-store-service[Rust]）和基于插件的技能系统。

## 常用命令

### 开发命令
```bash
# 启动所有服务（向量库、文件服务、知识库、MCP、API、前端）
bun run dev

# 单独启动各服务
bun run dev:api          # API 服务 (8910)
bun run dev:web          # 前端服务 (8911)
bun run dev:knowledge    # 知识库服务 (8912)
bun run dev:mcp          # MCP 服务 (8913)
bun run dev:file         # 文件服务 (8914)
bun run dev:vector       # 向量库服务 (TS版)
bun run dev:vector-rust  # 向量库服务 (Rust版)

# 清理端口（如果服务启动失败）
bun run clean
bun run killports        # 替代方案：通过 TS 脚本清理
```

### 数据库操作
```bash
# 知识库服务数据库迁移
cd packages/knowledge-service
bun run migrate:up
bun run migrate:down

# 文件服务数据库迁移
cd packages/file-service
bun run migrate:up
```

### 测试
```bash
# 运行某个包的测试（使用 bun:test）
cd packages/knowledge-service && bun test
cd packages/file-service && bun test

# 文件服务特殊测试
cd packages/file-service
bun run test:integration     # 集成测试
bun run test:properties      # 属性测试

# 向量库服务使用 vitest（唯一例外）
cd packages/vector-store-service && bunx vitest

# 手动测试脚本
cd packages/knowledge-service
bun run src/core/test.ts                              # 知识库搜索
bun run src/core/preprocessing/test-preprocessing.ts  # 查询预处理

# 健康检查
cd packages/agent-service && bun run health
```

### TypeScript 类型检查
```bash
# 检查所有包类型
bun run typecheck

# 检查 API 包类型
bun run typecheck:api

# 检查 Web 包类型
bun run typecheck:web

# 或使用 VSCode 任务：Ctrl+Shift+B
```

### Rust 检查和构建
```bash
# 检查所有 Rust 项目
bun run rust:check

# Clippy 检查
bun run rust:clippy

# 格式化检查
bun run rust:fmt

# 构建 Release 版本
bun run rust:build

# 运行测试
bun run rust:test
```

### LSP 验证
```bash
# 验证 TypeScript 和 Rust LSP 配置
bun run verify-lsp
```

### 版本管理
```bash
# 升级版本（格式：10.YYYYMMDD.NNN）
bun run updateproject

# 手动调整版本
bun run scripts/adjust-version.ts
```

### 数据库备份/恢复
```bash
bun run backup           # 备份数据库
bun run restore          # 恢复数据库
```

### 会话管理
```bash
bun run savesession      # 保存当前会话（带 AI 总结）
bun run loadsession      # 加载最近的会话
```

## 关键开发规则

### 1. 始终使用 Bun（不要用 Node/npm/pnpm）
- 使用 `bun` 而不是 `node` 或 `ts-node`
- 使用 `bun install` 而不是 `npm install`
- 使用 `bun run` 而不是 `npm run`
- 使用 `bunx` 而不是 `npx`
- Bun 自动加载 `.env` - 不要使用 dotenv 包
- Bun 内置 API：`Bun.serve()`（替代 express）、`Bun.file`（替代 fs）、`bun:sqlite`、`Bun.redis`、`Bun.sql`

### 2. 语言规范
- **所有交互和输出使用中文**（注释、日志、提交信息、文档）
- 变量名/函数名/类名使用英文
- 提交信息格式：`类型: 简短描述`（如 `修复: 文档上传超时问题`、`新增: 批量处理进度显示`）
- 日志内容使用中文，使用统一的日志服务（不要用 console.log）
- 新生成的设计及说明文档放到 `docs/` 目录下，以当前日期作为子文件夹

### 3. 数据库规范
- 新增数据库表名前缀默认为 `bun`
- 数据结构变更时同步更新数据库设计文档，并生成升级脚本
- 升级脚本在服务启动时自动同步，注意幂等性
- 调用 psql 时必须传递用户及密码

### 4. 外部工具必须实现 `check` 接口
所有外部工具（CLI 或 MCP 服务）必须提供返回 JSON 的 `check` 命令：
```json
{
  "success": true,
  "data": {
    "version": "1.0.0",
    "status": "ok",
    "database": "connected"
  },
  "error": null
}
```

API 服务在启动时会验证所有工具，对网络服务使用重试逻辑（默认 5 次，间隔 2 秒）。

### 5. 技能系统
- 技能位于 `skills/` 目录
- 每个技能需要一个带 YAML frontmatter 的 `SKILL.md` 文件
- 技能在服务重启时自动加载
- 永远不要修改核心 agent 代码来添加技能 - 使用技能系统

### 6. 配置管理
- **唯一配置源**：根目录的 `.env` 文件（永远不要提交此文件）
- 所有模块从根目录的 `.env` 加载配置
- 使用 `.env.example` 作为模板
- 数据库 URL 格式：`postgres://user:pass@host:port/dbname`

### 7. 流式输出与安全过滤
- 使用 `/api/chat/stream` 进行基于 SSE 的流式传输
- 系统自动过滤用户界面中的内部路由标签（如 `ROUTE:`）
- 非流式工具结果通过 `on_chain_end` 捕获并推送到 SSE 流

## 架构深度解析

### 多智能体系统（LangGraph）
- **Supervisor（调度员）**：意图识别和任务路由
- **ToolExecutor（工具执行器）**：所有技术任务的通用工具执行节点
- **状态图**：定义在 `packages/agent-service/src/agents/graph.ts`
- **工具集**：定义在 `packages/agent-service/src/agents/tools.ts`
- **会话管理**：使用 LangGraph Checkpointer 持久化到 PostgreSQL

### 知识库检索（三阶段架构）

#### 第零阶段：查询预处理
位于 `packages/knowledge-service/src/core/preprocessing/`

**模块**：
- **规范化**：停用词过滤（350+ 词）、词干化、大小写规范化
- **拼写检查**：基于 Levenshtein 距离的纠错
- **实体识别**：日期、地点、人名、技术术语，权重提升（1.1-2.0x）
- **查询扩展**：同义词扩展 + LLM 驱动的查询变体
- **查询改写**：质量评估 + 意图识别 + LLM 改写

**性能**：
- 快速模式：50-150ms（推荐生产环境）
- 完整模式：500-1000ms（包含 LLM）
- 精度提升：+20-30%

**配置**：使用主系统的 DashScope 配置（无需单独配置 LLM）

#### 第一阶段：混合召回
- **向量搜索**（40%）：通过 Ollama 使用 bge-m3，LanceDB 存储，余弦相似度
- **关键词搜索**（30%）：PostgreSQL ts_rank，TF-IDF
- **PageIndex 搜索**（30%）：结构化内容 + 语义标签加权（2x）
- **扩展查询召回**：使用预处理生成的扩展进行多路召回（0.2 权重）

#### 第二阶段：Reranker 精排
- **模型**：bge-reranker-v2-m3（Ollama 本地部署）
- **参数量**：567.75M，Q8_0 量化
- **精度提升**：+25-35%
- **响应时间**：1-2s（50 个候选）

**总体性能**：
- 查询预处理：50-150ms
- 召回阶段：150-300ms
- Reranker 阶段：1000-2000ms
- **总计**：1200-2500ms
- **总精度提升**：+45-65%

### 文件服务架构
位于 `packages/file-service/`

**核心功能**：
- **智能存储**：按用户/主题/日期组织，基于 SHA-256 哈希去重
- **引用计数**：自动管理文件生命周期，避免数据丢失
- **PageIndex**：自动提取文档结构（Markdown、纯文本）
- **搜索引擎**：文件名模糊搜索、多条件过滤、分页排序
- **软删除**：安全的删除机制，支持数据恢复

**集成方式**：
- 知识库服务通过 HTTP 调用文件服务获取 PageIndex
- Agent 服务可通过技能系统调用文件服务 API

### 外部工具集成

#### db-tool（Rust CLI）
- 位置：`tools/db-tool/`
- 用途：高性能 PostgreSQL 操作
- 构建：`cd tools/db-tool && cargo build --release`
- 必须实现 `check` 命令

#### mcp-server-personnel（Rust MCP 服务）
- 位置：`mcp-server-personnel/`
- 用途：遵循 MCP 标准的人员信息服务
- 端口：8913
- 启动时自动同步数据库 schema
- 必须实现健康检查端点

### 监控与可观测性
- **Tracer Factory**：环境感知（开发环境用本地 JSONL 或 PostgreSQL，生产环境用 Langfuse）
- **LocalFileTracer**：高性能 JSONL 日志记录在 `./logs/traces.jsonl`
- **PostgresTracer**：结构化追踪数据存储在 PostgreSQL
- **TraceAnalyzer**：分析 traces 的 token、延迟、错误率
- **Monitor Dashboard**：内置仪表盘在 `/monitor`

### 会话管理
- 使用 LangGraph Checkpointer 持久化到 PostgreSQL
- 通过 `thread_id` 标识会话
- 支持多轮对话上下文自动保持
- 通过脚本持久化导出到 `sessions/` 目录
- AI 驱动的会话总结

## 重要文件位置

### 配置
- `packages/agent-service/src/config/index.ts` - 环境变量验证（基于 zod）
- `packages/agent-service/src/config/model.ts` - LLM 模型实例化
- `packages/agent-service/src/config/logger.ts` - 日志配置
- `packages/agent-service/src/config/health-check.ts` - 健康检查服务

### Agent 系统
- `packages/agent-service/src/agents/graph.ts` - LangGraph 状态图定义
- `packages/agent-service/src/agents/tools.ts` - 工具定义和绑定
- `packages/agent-service/src/session.ts` - 多轮对话管理

### 知识库服务
- `packages/knowledge-service/src/core/api.ts` - REST API 端点
- `packages/knowledge-service/src/core/search-service.ts` - 混合搜索编排
- `packages/knowledge-service/src/core/preprocessing/query-preprocessor.ts` - 查询预处理管道
- `packages/knowledge-service/src/core/document-service.ts` - 文档处理
- `packages/knowledge-service/src/core/rerank-service.ts` - Reranker 集成
- `packages/knowledge-service/src/core/parsers/` - 文档解析器（PDF、DOCX）

### 文件服务
- `packages/file-service/src/main.ts` - 服务入口
- `packages/file-service/src/core/file-manager.ts` - 文件管理器
- `packages/file-service/src/core/metadata-service.ts` - 元数据服务
- `packages/file-service/src/core/pageindex-service.ts` - PageIndex 服务
- `packages/file-service/src/core/search-engine.ts` - 搜索引擎

### 技能系统
- `packages/agent-service/src/skills/loader.ts` - 动态技能发现
- `packages/agent-service/src/skills/parser.ts` - SKILL.md 解析
- `packages/agent-service/src/skills/executor.ts` - 技能执行引擎

### 向量库服务
- `packages/vector-store-service/` - TS 版向量库服务
- `vector-store-service/` - Rust 版向量库服务

### 前端
- `packages/web/src/App.vue` - 主 UI 入口
- `packages/web/src/layout/TabLayout.vue` - 标签页布局
- `packages/web/src/components/` - UI 组件
- 前端使用 Vue 3 + TypeScript + Element Plus + Vite

## 常见开发模式

### 添加新技能
1. 创建目录：`skills/my-skill/`
2. 创建带 YAML frontmatter 的 `SKILL.md`：
```yaml
---
name: "我的技能"
description: "功能描述"
version: "1.0.0"
---
```
3. 创建带 `execute()` 函数的 `scripts/process.ts`
4. 重启 API 服务 - 技能自动加载

### 添加知识库 API 端点
1. 在 `packages/knowledge-service/src/core/api.ts` 中添加路由
2. 在相应服务中实现逻辑（document-service、search-service 等）
3. 使用 `repository.ts` 进行数据库操作
4. 返回标准化 JSON：`{ success: boolean, data: any, message?: string }`

### 集成新的外部工具
1. 实现返回 JSON 状态的 `check` 命令
2. 将工具路径添加到 `.env`：`MY_TOOL_PATH=/path/to/tool`
3. 在 `packages/agent-service/src/config/health-check.ts` 启动检查中添加验证
4. 在 `skills/` 中创建技能以向 agents 暴露工具
5. 在 `docs/conventions/tools.md` 中记录

### 配置查询预处理
环境变量（全部可选，有默认值）：
```bash
PREPROCESS_ENABLED=true
PREPROCESS_NORMALIZATION=true
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
PREPROCESS_SPELL_CHECK=true
PREPROCESS_REWRITE=false  # 较慢，生产环境禁用
PREPROCESS_MAX_EXPANSIONS=3
PREPROCESS_ENTITY_WEIGHT_BOOST=1.5
PREPROCESS_CACHE_ENABLED=true
PREPROCESS_CACHE_TTL=3600
```

预处理自动使用主系统的 DashScope 配置进行 LLM 功能。

### 添加文件服务功能
1. 在 `packages/file-service/src/api/` 中添加路由
2. 在 `packages/file-service/src/core/` 中实现核心逻辑
3. 使用 `MetadataService` 管理元数据
4. 使用 `LocalStorage` 处理文件存储
5. 更新 `packages/file-service/docs/API.md` 文档

## 版本管理系统

**格式**：`10.YYYYMMDD.NNN`
- 主版本：固定为 `10`
- 日期：`YYYYMMDD` 格式
- 序号：`001-999`（同一天内递增，新的一天重置）

**文件**：
- `version.json` - 当前版本
- `version-history.json` - 版本历史（最多 100 条）
- `version-config.json` - 配置参数

**API 端点**：
- `GET /api/version` - 获取当前版本
- `POST /api/version/upgrade` - 升级版本（需要管理员权限）
- `GET /api/version/history` - 版本历史

## 故障排查

### 服务无法启动
```bash
# 清理端口
bun run clean

# 检查端口是否被占用（macOS/Linux）
lsof -i :8910 -i :8911 -i :8912 -i :8913 -i :8914

# 检查端口是否被占用（Windows）
netstat -ano | findstr "8910 8911 8912 8913 8914"
```

### 数据库连接问题
1. 验证 PostgreSQL 是否运行
2. 检查 `.env` 中的 `DATABASE_URL`
3. 测试连接：`psql $DATABASE_URL`
4. 检查数据库是否存在：`psql -l | grep personnel_db`

### 找不到外部工具
1. 检查 `.env` 中的工具路径
2. 验证二进制文件存在且有执行权限
3. 手动测试：`./tools/db-tool/target/release/db-tool check`
4. 检查 Rust 工具是否已编译：`cd tools/db-tool && cargo build --release`

### 知识库搜索无结果
1. 检查文档处理状态：`SELECT processing_status FROM knowledge_documents`
2. 验证已创建分块：`SELECT COUNT(*) FROM document_chunks`
3. 检查向量嵌入：`SELECT COUNT(*) FROM document_embeddings`
4. 验证 Ollama 服务：`curl http://localhost:11434/api/tags`
5. 测试 embedding 模型：`ollama run bge-m3`

### 查询预处理太慢
1. 禁用 LLM 模块：设置 `PREPROCESS_EXPANSION=false` 和 `PREPROCESS_REWRITE=false`
2. 启用缓存：`PREPROCESS_CACHE_ENABLED=true`
3. 减少扩展数量：`PREPROCESS_MAX_EXPANSIONS=2`

### 文件服务问题
1. 检查存储目录权限：`ls -la packages/file-service/data/uploads`
2. 验证数据库表：`\dt files_*` 在 psql 中
3. 检查文件服务日志：`tail -f packages/file-service/logs/file-service.log`
4. 测试健康检查：`curl http://localhost:8914/health`

### MCP 服务连接失败
1. 检查服务是否运行：`curl http://localhost:8913/health`
2. 查看 MCP 日志：`tail -f mcp-server-personnel/logs/*.log`
3. 验证数据库同步：检查 `employees` 和 `departments` 表是否存在
4. 重新编译：`cd mcp-server-personnel && cargo build --release`

## 重要文档参考

### 核心文档
- `ARCHITECTURE.md` - 详细的系统架构和图表
- `README.md` - 项目概述和快速开始
- `docs/CONFIGURATION.md` - 配置管理指南
- `docs/DATABASE_DESIGN.md` - 数据库设计规范

### 知识库模块
- `docs/KNOWLEDGE_QUICK_START.md` - 知识库 5 分钟指南
- `docs/KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md` - 检索系统深度解析
- `packages/knowledge-service/src/core/preprocessing/README.md` - 查询预处理指南
- `docs/KNOWLEDGE_FINAL_REPORT.md` - 完整功能报告

### 文件服务
- `packages/file-service/README.md` - 文件服务概述
- `packages/file-service/docs/API.md` - 完整 API 参考
- `docs/FILE_SERVICE_INTEGRATION.md` - 集成指南
- `docs/OCR_SETUP_GUIDE.md` - OCR 配置指南

### TypeScript 开发
- `docs/TYPESCRIPT_LSP_QUICK_REF.md` - TypeScript LSP 快速参考
- `docs/TYPESCRIPT_LSP_GUIDE.md` - TypeScript LSP 完整配置指南

### 监控与工具
- `docs/monitor-guide.md` - 监控与观测性指南
- `docs/conventions/tools.md` - 外部工具开发标准
- `docs/langfuse-integration-design.md` - Langfuse 监控集成设计

### Agent 与技能
- `docs/skills-guide.md` - 技能系统指南
- `docs/streaming-and-session.md` - 流式输出和会话管理
- `docs/agent-graph-analysis.md` - Agent 状态图逻辑分析

### 其他
- `docs/version-management-rules.md` - 版本管理规则
- `mcp-server-personnel/README.md` - MCP 服务架构
- `docs/DATA_SYNC_GUIDE.md` - 数据自动同步指南

## 代码风格

- **无 ESLint/Prettier**：项目未配置代码格式化或 lint 工具
- TypeScript 使用严格模式
- 优先使用 `interface` 而非 `type`
- 使用 `async/await` 而非 `Promise.then()`
- 所有异步操作设置超时（默认 60s，Ollama 调用 90s）
- 失败操作默认重试 3 次，使用指数退避

## 项目交互规范

**重要**：在本项目中，所有上下文交互和文档输出都应使用中文。
