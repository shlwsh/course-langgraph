# Bun LangGraph Agent System - 核心开发与运维指南

本项目是一个基于 **LangGraph** 和 **Vue 3** 构建的高性能多智能体 (Multi-Agent) 系统，采用 **Monorepo** 架构。它集成了动态技能系统、三阶段知识库检索、统一文件服务以及全链路监控。

## 🚀 快速启动

### 1. 环境准备
- **Runtime**: [Bun](https://bun.sh/) (必须使用 Bun，禁止使用 npm/yarn/node)
- **Database**: PostgreSQL 14+
- **LLM**: DashScope (DeepSeek V3) + Ollama (本地 Embedding/Reranker)
- **Rust**: 需安装 Rust 环境以编译 `db-tool` 和 `mcp-server-personnel`

### 2. 初始化与安装
```bash
bun install                  # 安装所有依赖
cp .env.example .env         # 配置环境变量（必需）
bun run build:mcp            # 编译 Rust MCP 服务
```

### 3. 一键启动
```bash
bun run dev                  # 启动所有服务（API, Web, Knowledge, File, MCP, Vector）
```

---

## 📂 项目架构与端口

| 模块 | 路径 | 端口 | 说明 |
| :--- | :--- | :--- | :--- |
| **Agent Service** | `packages/agent-service` | 8910 | 核心大脑，处理对话、技能调度与监控 |
| **Web UI** | `packages/web` | 8911 | Vue 3 前端，支持流式对话与可视化监控 |
| **Knowledge Service** | `packages/knowledge-service` | 8912 | 知识库管理，支持文档解析、向量检索与精排 |
| **MCP Personnel** | `mcp-server-personnel` | 8913 | Rust 实现的人事管理服务 (MCP 协议) |
| **File Service** | `packages/file-service` | 8914 | 统一文件存储、去重、PageIndex 索引与软删除 |
| **Skills** | `skills/` | - | 插件化技能包目录 |
| **DB Tool** | `tools/db-tool` | - | Rust 实现的高性能数据库操作 CLI |

---

## 🛠️ 核心开发规范 (Mandates)

### 1. 运行时与工具链
- **始终使用 Bun**: 无论是运行脚本 (`bun run`)、安装依赖 (`bun install`) 还是执行测试 (`bun test`)。
- **外部工具校验**: 所有外部二进制工具 (如 `db-tool`) 必须实现 `check` 接口。系统启动时会进行 5 次重试效验。
- **Rust 编译**: 修改 Rust 模块后，需运行 `bun run build:mcp` 或 `cargo build --release`。

### 2. 交互与文档
- **全中文规范**: 所有 AI 交互、注释、日志输出、提交信息及新生成的文档**必须使用简体中文**。
- **提交格式**: `类型: 简短描述` (例如 `修复: 优化知识库检索精度`)。

### 3. 数据库与迁移
- **表名前缀**: 新增表默认为 `bun_` 前缀。
- **迁移驱动**: 严禁手动修改生产库结构。必须在相应包的 `migrations/` 下创建 SQL，系统启动时自动执行，需保证**幂等性**。
- **备份/恢复**: 使用 `bun run backup` 和 `bun run restore` 管理 `personnel_db`。

### 4. 技能系统 (Skills)
- **动态加载**: 技能位于根目录 `skills/`，通过 `SKILL.md` 的 YAML 配置进行动态发现。
- **禁止修改核心**: 严禁通过修改 Agent 核心代码来添加业务逻辑，应始终封装为 Skill。
- **脚手架**: 使用 `bun run createskill` 快速创建新技能。

### 5. 知识库检索 (Three-Stage)
1. **预处理**: `preprocessing/` 模块进行规范化、纠错与查询扩展。
2. **混合检索**: 向量 (40%) + 关键词 (30%) + PageIndex (30%)。
3. **Reranker 精排**: 本地 Ollama 驱动的 `bge-reranker-v2-m3`。

---

## 📖 常用运维命令

### 服务管理
- `bun run dev`: 并行启动所有微服务。
- `bun run clean`: 强制清理占用端口 (8910-8914)。
- `bun run typecheck`: 全局 TypeScript 类型检查。

### 自动化与 AI
- `bun run mygit`: AI 辅助自动生成提交信息并提交 Git。
- `bun run updateproject`: 按照 `10.YYYYMMDD.NNN` 格式升级项目版本。
- `bun run savesession`: 保存当前 AI 会话上下文至 `sessions/`。

### 调试与监控
- **日志查看**: `tail -f packages/agent-service/logs/app.log`。
- **链路追踪**: 访问 `http://localhost:8910/monitor` 或查看 `logs/traces.jsonl`。
- **健康检查**: 访问 `http://localhost:8910/api/health`。

---

## ⚠️ 注意事项
- **环境变量**: 根目录 `.env` 是唯一真相来源，所有子包均从此处加载配置。
- **流式输出**: `/api/chat/stream` 自动过滤 `ROUTE:` 内部标签，确保 UI 纯净。
- **文件存储**: 文件上传后由 `file-service` 统一管理，基于 SHA-256 去重，删除为逻辑删除。

---
**Gemini CLI 提示**: 在处理此项目时，请优先参考 `CLAUDE.md` 获取最新的技术决策，参考 `ARCHITECTURE.md` 理解系统流转。
