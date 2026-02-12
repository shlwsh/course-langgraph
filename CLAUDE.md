# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

基于 **LangGraph** 的多智能体系统，使用 **Bun**、**Vue 3** 和 **Rust** 构建。采用 Supervisor-Worker 架构，具有可扩展的技能系统、工作流 DSL 引擎、流式输出和三阶段知识库检索。

**Monorepo 结构**：Bun workspaces (`packages/*`) + Cargo workspace (`mcp-server-personnel`, `tools/db-tool`)。

## 服务端口

| 服务 | 端口 | 启动命令 |
|------|------|----------|
| agent-service (API) | 8910 | `bun run dev:api` |
| web (前端) | 8911 | `bun run dev:web` |
| knowledge-service | 8912 | `bun run dev:knowledge` |
| mcp-server-personnel | 8913 | `bun run dev:mcp` |
| file-service | 8914 | `bun run dev:file` |
| vector-store-service (TS) | - | `bun run dev:vector` |
| vector-store-service (Rust) | - | `bun run dev:vector-rust` |

启动所有服务：`bun run dev`

## 常用命令

### 开发
```bash
bun run dev              # 启动所有服务（concurrently）
bun run clean            # 清理端口（shell 脚本）
bun run killports        # 清理端口（TS 脚本）
bun run createskill      # 创建新技能脚手架
```

### 测试
```bash
# 各包使用 bun:test
cd packages/knowledge-service && bun test
cd packages/file-service && bun test
cd packages/file-service && bun run test:integration   # 集成测试
cd packages/file-service && bun run test:properties    # 属性测试

# 向量库服务是唯一使用 vitest 的包
cd packages/vector-store-service && bunx vitest

# 前端 E2E 测试（Playwright）
cd packages/web && bunx playwright test

# 健康检查
cd packages/agent-service && bun run health
```

### TypeScript 类型检查
```bash
bun run typecheck        # 检查所有包（agent-service + web）
bun run typecheck:api    # 仅检查 agent-service
bun run typecheck:web    # 仅检查 web（使用 vue-tsc）
```

### Rust
```bash
bun run rust:check       # cargo check --workspace
bun run rust:clippy      # clippy 检查（-D warnings）
bun run rust:fmt         # 格式化检查
bun run rust:build       # release 构建
bun run rust:test        # 运行测试
```

### 数据库
```bash
# 迁移
cd packages/knowledge-service && bun run migrate:up
cd packages/file-service && bun run migrate:up

# 备份/恢复
bun run backup
bun run restore
```

### 版本管理
```bash
bun run updateproject    # 升级版本（格式：10.YYYYMMDD.NNN）
```

## 关键开发规则

### 1. 始终使用 Bun
- `bun` 替代 `node`/`ts-node`，`bun install` 替代 `npm install`，`bunx` 替代 `npx`
- Bun 自动加载 `.env`，不要使用 dotenv 包
- Bun 内置 API：`Bun.serve()`（替代 express）、`Bun.file`（替代 fs）、`bun:sqlite`、`Bun.redis`、`Bun.sql`
- 注意：所有 HTTP 服务使用 **Hono** 框架（非 Bun.serve 直接路由），前端使用 **Vite**（非 Bun HTML imports）

### 2. 语言规范
- **所有交互和输出使用中文**（注释、日志、提交信息、文档）
- 变量名/函数名/类名使用英文
- 提交信息格式：`类型: 简短描述`（如 `修复: 文档上传超时问题`）
- 日志内容使用中文，使用统一的日志服务（不要用 console.log）
- 新生成的设计及说明文档放到 `docs/` 目录下，以当前日期作为子文件夹

### 3. 数据库规范
- 新增数据库表名前缀默认为 `bun`
- 数据结构变更时同步更新数据库设计文档，并生成升级脚本
- 升级脚本在服务启动时自动同步，注意幂等性
- 调用 psql 时必须传递用户及密码

### 4. 外部工具必须实现 `check` 接口
所有外部工具必须提供返回 `{ success, data: { version, status, database }, error }` 的 JSON `check` 命令。API 服务在启动时验证所有工具（重试 5 次，间隔 2 秒）。

### 5. 技能系统
- 技能位于 `skills/` 目录，每个需要带 YAML frontmatter 的 `SKILL.md`
- 技能在服务重启时自动加载，永远不要修改核心 agent 代码来添加技能
- 使用 `bun run createskill` 创建技能脚手架

### 6. 配置管理
- **唯一配置源**：根目录 `.env`（永远不要提交），使用 `.env.example` 作为模板
- 所有模块从根目录 `.env` 加载配置
- 环境变量验证基于 zod：`packages/agent-service/src/config/index.ts`

## 架构

### 多智能体系统（LangGraph）

核心文件：`packages/agent-service/src/agents/graph.ts`

- **Supervisor 节点**：意图识别和任务路由，将技能元数据注入 prompt
- **动态工具节点**：延迟加载技能工具，维护工具注册表
- **工具集**：`packages/agent-service/src/agents/tools.ts`（技能执行、日志查看、技能手册查询）
- **会话管理**：LangGraph Checkpointer 持久化到 PostgreSQL，通过 `thread_id` 标识
- **分布式锁**：基于 PostgreSQL 的会话级锁，防止并发处理冲突
- **流式输出**：SSE (`/api/chat/stream`)，系统自动过滤内部路由标签

### 工作流 DSL 系统

后端执行器：`packages/agent-service/src/workflow/executor.ts`
前端类型/解析：`packages/web/src/types/workflow-dsl.ts`、`packages/web/src/utils/workflow-dsl-parser.ts`

- **节点类型**：input、output、condition、transform、api、loop、parallel、skill、script、database
- **边类型**：data、control、default（支持条件路由）
- **变量系统**：节点引用、环境变量、会话变量、系统变量
- 支持技能到工作流转换、AI 工作流生成、版本管理
- DSL 规范文档：`workflow-docs/03-dsl-specification.md`

### 知识库检索（三阶段）

1. **查询预处理** (`packages/knowledge-service/src/core/preprocessing/`)：规范化、拼写检查、实体识别、查询扩展/改写
2. **混合召回**：向量搜索 40%（bge-m3/LanceDB） + 关键词搜索 30%（PostgreSQL ts_rank） + PageIndex 30%
3. **Reranker 精排**：bge-reranker-v2-m3（Ollama 本地部署）

### 文件服务

`packages/file-service/` - SHA-256 哈希去重、引用计数、PageIndex 文档结构提取、软删除。知识库服务通过 HTTP 调用文件服务获取 PageIndex。

### 外部工具

- **db-tool**（`tools/db-tool/`）：Rust CLI，高性能 PostgreSQL 操作
- **mcp-server-personnel**（`mcp-server-personnel/`）：Rust MCP 服务，人员信息管理，启动时自动同步 schema

### 监控

- **Tracer Factory**：开发环境用 LocalFileTracer（`./logs/traces.jsonl`）或 PostgresTracer，生产环境用 Langfuse
- **Monitor Dashboard**：`/monitor` 路径

### 前端

Vue 3 + TypeScript + Element Plus + Vite，使用 Vue Flow 进行工作流可视化，Monaco Editor 编辑代码，Playwright E2E 测试。

## 关键文件速查

### 配置与启动
- `packages/agent-service/src/config/index.ts` - 环境变量验证（zod）
- `packages/agent-service/src/config/model.ts` - LLM 模型实例化
- `packages/agent-service/src/config/health-check.ts` - 启动时健康检查

### Agent 核心
- `packages/agent-service/src/agents/graph.ts` - LangGraph 状态图
- `packages/agent-service/src/agents/tools.ts` - 工具定义
- `packages/agent-service/src/session.ts` - 多轮对话管理
- `packages/agent-service/src/workflow/executor.ts` - 工作流执行引擎

### 技能系统
- `packages/agent-service/src/skills/loader.ts` - 动态发现与加载
- `packages/agent-service/src/skills/executor.ts` - 技能执行引擎

### 知识库
- `packages/knowledge-service/src/core/api.ts` - REST API
- `packages/knowledge-service/src/core/search-service.ts` - 混合搜索编排
- `packages/knowledge-service/src/core/preprocessing/query-preprocessor.ts` - 查询预处理管道

### 文件服务
- `packages/file-service/src/core/file-manager.ts` - 文件管理
- `packages/file-service/src/core/pageindex-service.ts` - PageIndex 提取

## 常见开发模式

### 添加新技能
1. 运行 `bun run createskill` 或手动创建 `skills/my-skill/`
2. 创建带 YAML frontmatter 的 `SKILL.md`（name、description、version）
3. 创建带 `execute()` 函数的 `scripts/process.ts`
4. 重启 API 服务 - 技能自动加载

### 添加 API 端点
- 知识库：在 `packages/knowledge-service/src/core/api.ts` 添加路由
- 文件服务：在 `packages/file-service/src/api/` 添加路由
- Agent 服务：在 `packages/agent-service/src/routes/` 添加路由
- 返回标准化 JSON：`{ success: boolean, data: any, message?: string }`

### 集成新的外部工具
1. 实现 `check` 命令返回 JSON 状态
2. 在 `.env` 添加工具路径
3. 在 `health-check.ts` 添加启动检查
4. 在 `skills/` 创建技能暴露给 agent

## 代码风格

- **无 ESLint/Prettier**
- TypeScript 严格模式，优先 `interface` 而非 `type`
- `async/await` 而非 `Promise.then()`
- 所有异步操作设置超时（默认 60s，Ollama 调用 90s），失败重试 3 次（指数退避）

## 故障排查

- **服务启动失败**：`bun run clean` 清理端口；Windows 用 `netstat -ano | findstr "8910 8911 8912 8913 8914"`
- **数据库连接**：检查 `.env` 中 `DATABASE_URL`，格式 `postgres://user:pass@host:port/dbname`
- **外部工具找不到**：检查 `.env` 中路径，确认 Rust 已编译（`cargo build --release`）
- **知识库搜索无结果**：验证文档处理状态、分块创建、向量嵌入，检查 Ollama 服务（`curl http://localhost:11434/api/tags`）
- **查询预处理慢**：禁用 `PREPROCESS_EXPANSION` 和 `PREPROCESS_REWRITE`，启用缓存

## 项目交互规范

**重要**：在本项目中，所有上下文交互和文档输出都应使用中文。
