# Bun LangGraph Agent System

这是一个基于 **LangGraph** 和 **Vue 3** 构建的多智能体 Agent 系统。项目采用 Monorepo 架构，支持流式输出、技能扩展和多轮对话记忆。

---

## ✨ 核心特性

- **多智能体协作**：Supervisor + Specialist 模式，智能分派任务
- **Skills 技能系统**：可扩展的技能模块，无需修改核心代码
- **流式输出 & 安全过滤**：实时显示思考过程，自动过滤内部路由标记
- **预格式化渲染**：增强型 Markdown 支持，自动渲染部门/人员等业务表格
- **一键启动 & 健康检查**：单一命令启动全栈服务，启动时自动效验二进制工具及网络服务连通性
- **多轮对话记忆**：会话上下文自动保持
- **全链路监控**：集成 Langfuse 实现 Agent 调用全过程追踪
- **智能文档处理**：支持 TXT、MD、JSON、PDF、DOCX 等多格式文档，集成 Kreuzberg 和 Tesseract OCR ⭐ 新增
- **统一文件管理**：独立文件服务，提供文件存储、去重、搜索和 PageIndex 功能 ⭐ 新增

---

## 📂 项目结构

```
my-langgraph-app/
├── packages/
│   ├── agent-service/          # Agent 服务（端口 8910）
│   │   ├── src/
│   │   │   ├── agents/         # 多智能体逻辑：图定义与工具绑定
│   │   │   ├── config/         # 配置管理：模型实例化、环境验证、健康检查
│   │   │   ├── monitor/        # 监控系统：分析 API 与实时仪表盘数据源
│   │   │   ├── tracing/        # 追踪系统：本地 JSONL 与 Langfuse 适配器
│   │   │   ├── skills/         # 技能核心：动态 Skill 加载与执行引擎
│   │   │   ├── routes/         # API 路由：会话、日志、监控、版本等
│   │   │   ├── version/        # 版本管理：版本 API、存储、历史记录
│   │   │   ├── utils/          # 通用工具：包含工具校验器 (tool-validator.ts)
│   │   │   ├── main.ts         # 服务入口：Hono 路由、启动时工具效验
│   │   │   └── session.ts      # 会话管理：多轮对话上下文持久化
│   │   ├── scripts/            # 运维脚本：健康检查、系统状态检查
│   │   ├── data/               # 数据目录：LanceDB 向量库
│   │   ├── logs/               # 日志目录：应用日志、追踪日志
│   │   └── version-backups/    # 版本备份目录
│   │
│   ├── knowledge-service/      # 知识库服务（端口 8912）
│   │   ├── src/
│   │   │   ├── core/           # 核心功能：文档管理、向量搜索、嵌入生成
│   │   │   │   ├── preprocessing/  # 查询预处理模块 ⭐
│   │   │   │   ├── parsers/        # 文档解析器（PDF、DOCX）
│   │   │   │   ├── sync/           # 数据同步（Notion、网页爬虫）
│   │   │   │   └── utils/          # 工具函数
│   │   │   ├── config/         # 服务配置：数据库、日志、环境变量
│   │   │   └── main.ts         # 服务入口
│   │   ├── migrations/         # 数据库迁移脚本
│   │   ├── data/               # 数据目录：uploads、lancedb
│   │   └── logs/               # 日志目录
│   │
│   ├── file-service/           # 文件服务（端口 8914）⭐ 新增
│   │   ├── src/
│   │   │   ├── api/            # API 路由：文件、搜索、PageIndex
│   │   │   ├── core/           # 核心功能：文件管理、存储、元数据、PageIndex
│   │   │   ├── parsers/        # 文档解析器：文本、Markdown、结构提取
│   │   │   ├── models/         # 数据模型：文件、元数据、PageIndex
│   │   │   ├── utils/          # 工具函数：哈希、日志、重试
│   │   │   ├── config/         # 服务配置：数据库、存储、环境变量
│   │   │   └── main.ts         # 服务入口
│   │   ├── web/                # 前端界面：文件管理器、PageIndex 查看器
│   │   ├── migrations/         # 数据库迁移脚本
│   │   ├── data/               # 数据目录：文件存储
│   │   └── logs/               # 日志目录
│   │
│   └── web/                    # 前端 Vue 3 + Vite 应用（端口 8911）
│       ├── src/
│       │   ├── components/     # UI 组件
│       │   ├── views/          # 页面视图
│       │   ├── store/          # 状态管理
│       │   ├── router/         # 路由配置
│       │   └── utils/          # 工具函数
│       └── public/             # 静态资源
│
├── skills/                     # 插件式技能包
│   ├── example-skill/          # 基础示例
│   ├── log-viewer/             # 日志查看
│   ├── file-manager/           # 文件管理
│   ├── db-departments/         # 部门管理
│   ├── personnel-search/       # 人员搜索
│   └── system-monitor/         # 系统监控
│
├── tools/                      # 核心 CLI 工具链
│   └── db-tool/                # Rust 实现：高性能数据库操作命令行
│
├── mcp-server-personnel/       # MCP 服务：Rust + Axum 人员信息服务（端口 8913）
│
├── scripts/                    # 自动化脚本：运维、提交、清理
├── docs/                       # 系统详细设计与操作手册
├── sessions/                   # 会话历史存储
├── .kiro/                      # Kiro IDE 配置
├── .env                        # 全局统一配置文件
└── start-all.bat               # 一键启动所有服务（Windows）
```

---

## 🛠️ 快速上手

### 1. 环境准备

确保已安装 [Bun](https://bun.sh/)。

### 2. 安装依赖

```bash
# 根目录安装
bun install

# 各服务安装
cd packages/agent-service && bun install
cd packages/knowledge-service && bun install
cd packages/web && bun install
```

### 3. 配置环境变量

**重要**：项目使用统一的配置文件管理所有服务。

复制 `.env.example` 到 `.env` 并配置：

```bash
cp .env.example .env
```

主要配置项：

- `KNOWLEDGE_PORT=3100` - 知识库服务端口
- `API_PORT=3000` - Agent 服务端口
- `WEB_PORT=5173` - 前端服务端口
- `DATABASE_URL` - PostgreSQL 数据库连接
- `OLLAMA_BASE_URL` - Ollama 服务地址
- `EMBEDDING_MODEL` - 嵌入模型
- `RERANKER_MODEL` - 重排序模型

### 4. 编译 MCP 服务（首次运行）

MCP Personnel 服务使用 Rust 编写,首次运行需要编译:

```bash
# 编译 MCP 服务
bun run build:mcp

# 或手动编译
cd mcp-server-personnel
cargo build --release
```

### 5. 启动服务

#### 方式一：一键启动所有服务（推荐）

```bash
bun run dev
```

这将同时启动:

- 知识库服务 (8912端口)
- 文件服务 (8914端口) ⭐ 新增
- MCP Personnel 服务 (8913端口)
- Agent 服务 (8910端口)
- Web 前端服务 (8911端口)

#### 方式二：手动启动

```bash
# 终端 1：启动知识库服务
cd packages/knowledge-service
bun run dev

# 终端 2：启动 Agent 服务
cd packages/agent-service
bun run dev

# 终端 3：启动前端服务
cd packages/web
bun run dev
```

### 5. 访问应用

- 前端界面：http://localhost:8911
- 主 API：http://localhost:8910
- 知识库服务：http://localhost:8912
- MCP Personnel 服务：http://localhost:8913
- 文件服务：http://localhost:8914 ⭐ 新增

---

## 🏗️ 架构说明

### 微服务架构

项目采用微服务架构，各服务职责清晰：

1. **Agent 服务** (8910)
   - Agent 对话和任务分派
   - 技能系统执行
   - 会话管理
   - 监控和追踪
   - 版本管理
   - 健康检查和工具验证

2. **知识库服务** (8912)
   - 文档上传和解析（TXT、MD、JSON、PDF、DOCX）
   - 向量嵌入生成（bge-m3）
   - 混合搜索（向量 + 关键词 + PageIndex）
   - 查询预处理和优化（规范化、扩展、实体识别、拼写纠错）
   - Reranker 精排（bge-reranker-v2-m3）
   - 数据源同步（Notion、网页爬虫）

3. **MCP Personnel 服务** (8913)
   - 人员信息查询
   - 部门信息管理
   - 数据库同步
   - MCP 协议支持

4. **文件服务** (8914) ⭐ 新增
   - 统一文件管理和存储
   - 文档结构化索引（PageIndex）
   - 文件上传、下载、删除
   - 文件元数据管理
   - 文件去重和引用计数（基于 SHA-256 哈希）
   - 文件搜索（文件名、内容、结构）
   - 支持本地存储（可扩展到云存储）
   - 流式上传下载、连接池管理
   - 软删除机制，支持数据恢复

5. **前端服务** (8911)
   - Vue 3 单页应用
   - 实时流式对话
   - 知识库管理界面
   - 文档管理和预览
   - 文件管理界面 ⭐ 新增
   - 系统监控面板
   - 健康检查界面

### 服务通信

- 前端 → Agent 服务：直接调用
- 前端 → 知识库服务：通过 Agent 服务代理
- 前端 → 文件服务：直接调用或通过 Agent 服务代理 ⭐ 新增
- Agent 服务 → 知识库服务：HTTP 代理转发
- Agent 服务 → 文件服务：HTTP 调用 ⭐ 新增
- 知识库服务 → 文件服务：HTTP 调用（PageIndex 功能）⭐ 新增
- Agent 服务 → MCP 服务：HTTP/JSON-RPC 调用
- Agent 服务 → db-tool：CLI 命令调用

### 技术栈

- **运行时**: Bun (替代 Node.js)
- **后端框架**: Hono (轻量级 Web 框架)
- **前端框架**: Vue 3 + TypeScript + Vite
- **UI 组件**: Element Plus
- **Agent 框架**: LangGraph
- **LLM**: DashScope (deepseek-v3)
- **数据库**: PostgreSQL 14+
- **向量数据库**: LanceDB 0.23.0 (统一版本)
- **嵌入模型**: bge-m3 (Ollama, 1024维)
- **Reranker**: bge-reranker-v2-m3 (Ollama)
- **外部工具**: Rust CLI (db-tool, mcp-server-personnel)

### 数据库设计

项目采用规范化的数据库设计，所有表结构和命名遵循统一标准：

- **数据库名称**: `personnel_db`
- **核心模块**: 知识库、Agent、人员管理、系统管理
- **核心表**:
  - 知识库: `knowledge_datasets`, `knowledge_documents`, `document_chunks`, `document_embeddings`, `page_index_entries`
  - Agent: `bun_agent_runs`, `bun_agent_checkpoints`, `bun_sessions`, `bun_messages`
  - 人员: `employees`, `departments`
- **设计原则**:
  - ⚠️ 表名不可随意变更，必须通过迁移脚本修改
  - 所有变更必须保证结构同步的冥等性
  - 使用 UUID 主键、外键约束、索引优化
  - 统一时间戳字段 (`created_at`, `updated_at`)

详细设计规范请参考 [数据库设计文档](./docs/DATABASE_DESIGN.md)。

---

### 2. 安装依赖

```bash
bun install
cd packages/agent-service && bun install
cd packages/web && bun install
```

### 3. 配置环境变量

复制示例配置文件并修改：

```bash
cp .env.example .env
```

然后编辑 `.env` 文件，填入你的配置：

```env
# 必需配置
DASHSCOPE_API_KEY=your_api_key_here
DASHSCOPE_MODEL=deepseek-v3

# 数据库配置
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db

# 其他配置使用默认值即可
```

**注意**：

- 项目使用统一的配置文件（根目录的 `.env`）
- 所有模块都会自动加载此配置
- `.env` 文件已被 `.gitignore` 忽略，不会提交到版本控制
- 可参考 `.env.example` 查看完整配置选项

### 4. 启动项目

```bash
bun run dev
```

该命令将使用 `concurrently` 同时启动：

1. **Agent 服务 (Port 3000)**：包含 Agent 决策大脑
2. **Web 界面 (Port 5173)**：可视化聊天前端
3. **MCP 服务 (Port 3001)**：人员信息后台

> **注**：API 启动时会自动检测 `db-tool` 的可用性以及 `mcp-server-personnel` 的网络连通性。如果依赖服务未就绪，系统会进行重试探测，超时则安全退出。

### 5. TypeScript 开发环境（可选）

如果使用 VSCode 进行开发，项目已配置完整的 TypeScript LSP 支持：

```bash
# 验证 TypeScript LSP 配置
bun run verify:lsp

# 查看配置总结
bun run lsp:summary

# 运行类型检查
bun run typecheck
```

详细信息请参考：[TypeScript LSP 快速开始](./docs/TYPESCRIPT_LSP_QUICKSTART.md)

### 6. 端口清理

```bash
bun run clean
```

---

## 🧩 Skills 技能系统

### 技能结构

在 `skills/` 目录下创建新技能：

```
skills/my-skill/
├── SKILL.md              # 技能定义（必需）
├── scripts/
│   └── process.ts        # 执行脚本
├── examples/
│   └── usage.md          # 使用示例
└── .versions/            # 版本快照（自动生成）
    ├── v1.json
    └── v2.json
```

**SKILL.md 格式**：

```yaml
---
name: "技能名称"
description: "技能描述"
version: "1.0.0"
author: "作者名"
parameters:
  - name: 参数名
    type: 类型
    description: 描述
    required: true/false
returns:
  type: 返回类型
  description: 返回值描述
---
## 功能说明
...
```

服务重启后自动加载新技能。

### Skill 可视化管理系统 ⭐ 新增

**核心功能**：

- ✅ **可视化管理界面**：列表查看、详情展示、搜索过滤
- ✅ **双模式编辑**：文本编辑器（Monaco Editor）+ Workflow 可视化设计器（Vue Flow）
- ✅ **AI 智能辅助**：AI 生成 Skill、AI 代码分析和改进建议
- ✅ **版本管理**：自动版本快照、版本对比、版本回滚
- ✅ **导入导出**：ZIP 打包导出、拖拽导入、冲突处理
- ✅ **实时验证**：YAML 格式验证、TypeScript 语法检查
- ✅ **测试功能**：参数表单自动生成、结果展示、测试历史

**技术特性**：

- 支持双 AI 提供商（DashScope + Ollama）
- Workflow 与代码智能转换
- 完整的错误处理和日志系统
- 高性能缓存和优化策略

**访问地址**：

- 管理界面：http://localhost:8911/skills
- API 端点：http://localhost:8910/api/skills

**相关文档**：

- [Skill 可视化管理系统 P1 完成报告](./docs/20260208/SKILL_VISUAL_MANAGEMENT_P1_COMPLETE.md)
- [AI 服务集成文档](./docs/20260208/AI_SERVICE_INTEGRATION.md)
- [Workflow 设计器使用指南](./docs/20260208/WORKFLOW_DESIGNER_GUIDE.md)

---

## 🎯 API 端点

### 核心 API

| 端点                    | 方法 | 说明           |
| ----------------------- | ---- | -------------- |
| `/api/chat`             | POST | 普通对话       |
| `/api/chat/stream`      | POST | 流式对话       |
| `/api/logs`             | GET  | 系统日志       |
| `/api/sessions`         | GET  | 会话统计       |
| `/api/monitor/overview` | GET  | 监控数据概览   |
| `/monitor`              | GET  | 监控仪表盘页面 |

### 知识库 API ⭐ 新增

| 端点                                    | 方法 | 说明           |
| --------------------------------------- | ---- | -------------- |
| `/api/knowledge/datasets`               | GET  | 获取知识库列表 |
| `/api/knowledge/datasets`               | POST | 创建知识库     |
| `/api/knowledge/datasets/:id/documents` | GET  | 获取文档列表   |
| `/api/knowledge/datasets/:id/documents` | POST | 上传文档       |
| `/api/knowledge/search`                 | POST | 搜索文档       |
| `/api/knowledge/search/stream`          | POST | 流式搜索 (SSE) |

### 文件服务 API ⭐ 新增

| 端点                   | 方法   | 说明                      |
| ---------------------- | ------ | ------------------------- |
| `/files`               | POST   | 上传文件                  |
| `/files/:id`           | GET    | 下载文件                  |
| `/files/:id`           | DELETE | 删除文件（软删除/硬删除） |
| `/files/:id/metadata`  | GET    | 获取文件元数据            |
| `/files/:id/content`   | GET    | 读取文本内容              |
| `/files/search`        | GET    | 搜索文件                  |
| `/files/:id/index`     | POST   | 构建 PageIndex            |
| `/files/:id/structure` | GET    | 获取文档结构              |
| `/health`              | GET    | 健康检查                  |

---

## 📖 详细文档

### 核心系统

- [配置管理指南](./docs/CONFIGURATION.md) - 环境变量配置说明
- [版本管理规则](./docs/version-management-rules.md) - 项目版本号规范和管理流程
- [版本管理快速参考](./docs/version-quick-reference.md) - 版本管理常用命令和API
- [项目工具开发规范](./docs/conventions/tools.md)
- [MCP 服务技术架构](./mcp-server-personnel/README.md)
- [技术架构说明](./ARCHITECTURE.md)

### 文件服务 ⭐ 新增

- [文件服务 README](./packages/file-service/README.md) - 文件服务概述和快速开始
- [文件服务 API 文档](./packages/file-service/docs/API.md) - 完整 API 参考
- [文件服务集成指南](./docs/FILE_SERVICE_INTEGRATION.md) - 集成方法和故障排查
- [OCR 配置指南](./docs/OCR_SETUP_GUIDE.md) - Tesseract OCR 安装和配置

### TypeScript 开发 ⭐ 新增

- [TypeScript LSP 快速开始](./docs/TYPESCRIPT_LSP_QUICKSTART.md) - 5分钟配置指南
- [TypeScript LSP 完整指南](./docs/TYPESCRIPT_LSP_GUIDE.md) - 详细配置和故障排查
- [TypeScript LSP 快速参考](./docs/TYPESCRIPT_LSP_QUICK_REF.md) - 快捷键和命令速查
- [TypeScript LSP 使用指南](./docs/TYPESCRIPT_LSP_USAGE.md) - 日常使用技巧
- [TypeScript LSP 配置报告](./docs/TYPESCRIPT_LSP_REPORT.md) - 完整配置报告

### E2E 测试框架 ⭐ 新增

- [E2E 测试快速开始](./packages/web/tests/e2e/README.md) - 测试框架快速上手
- [服务管理指南](./packages/web/tests/e2e/docs/service-management-guide.md) - 服务检查、端口清理、问题排查
- [测试执行指南](./packages/web/tests/e2e/docs/test-execution-guide.md) - 测试执行流程和配置说明
- [技能管理测试指南](./packages/web/tests/e2e/docs/skill-management-test-guide.md) - 测试用例实现原理
- [E2E 测试框架搭建报告](./docs/20260211/E2E测试框架搭建完成.md) - 完整实现报告

### 监控与工具

- [监控与观测性指南](./docs/monitor-guide.md)
- [Tools 外部工具库指南](./docs/tools-guide.md)
- [Langfuse 监控集成设计](./docs/langfuse-integration-design.md)
- [日志系统实现](./docs/log-system-implementation.md)

### Agent 与技能

- [Skills 技能系统指南](./docs/skills-guide.md)
- [流式输出与会话管理](./docs/streaming-and-session.md)
- [Agent 状态图逻辑分析](./docs/agent-graph-analysis.md)

### 知识库模块 ⭐ 新增

- [快速开始指南](./docs/KNOWLEDGE_QUICK_START.md) - 5分钟上手知识库
- [完整功能报告](./docs/KNOWLEDGE_FINAL_REPORT.md) - 详细功能说明和开发总结
- [扩展功能指南](./docs/KNOWLEDGE_EXTENSION_GUIDE.md) - PDF/DOCX/向量搜索等扩展功能实现
- [集成报告](./docs/KNOWLEDGE_INTEGRATION.md) - 集成说明和测试方法
- [开发总结](./docs/KNOWLEDGE_SUMMARY.md) - 开发过程和技术要点
- [任务清单](./docs/KNOWLEDGE_TASKS.md) - 已完成和待办任务

### 其他

- [数据自动同步指南](./docs/DATA_SYNC_GUIDE.md)

---

## 🤖 自动化运维

```bash
bun run mygit          # AI 智能提交
bun run clean          # 端口清理
bun run savesession    # 总结并保存会话 (工作流: /savesession)
bun run loadsession    # 加载最近会话 (工作流: /loadsession)
bun run updateproject  # 升级项目版本
bun run backup         # 备份数据库 ⭐ 新增
bun run restore        # 恢复数据库 ⭐ 新增
```

### 数据库管理 ⭐ 新增

```bash
# 备份数据库（自动清理旧备份）
bun run backup

# 恢复数据库（自动使用最新备份）
bun run restore

# 或使用平台特定脚本
cd database
./restore.sh           # macOS/Linux
restore.bat            # Windows CMD
.\restore.ps1          # Windows PowerShell
```

**配置说明**：

- 数据库连接信息从项目根目录的 `.env` 文件读取
- 支持 `DATABASE_URL` 或单独的环境变量配置
- 备份文件存储在 `database` 目录
- 恢复时自动使用最新的 `.dump` 文件

详细说明请参考 [数据库备份与恢复文档](./database/README.md)。

### TypeScript 开发命令 ⭐ 新增

```bash
bun run verify:lsp     # 验证 TypeScript LSP 配置
bun run lsp:summary    # 显示 LSP 配置总结
bun run typecheck      # 检查所有包的类型错误
bun run typecheck:api  # 仅检查 API 包
bun run typecheck:web  # 仅检查 Web 包
```

### E2E 测试命令 ⭐ 新增

```bash
# 测试环境验证
cd packages/web
bun run test:verify-setup    # 验证测试环境配置
bun run test:check-services  # 检查所有服务状态

# 运行测试
bun run test:e2e             # 标准模式运行所有测试
bun run test:e2e:ui          # UI 模式（推荐，可视化调试）
bun run test:e2e:debug       # 调试模式（逐步执行）
bun run test:e2e:report      # 查看测试报告

# 运行特定测试
bun run test:e2e tests/e2e/skill-editor.spec.ts           # 技能编辑器测试
bun run test:e2e tests/e2e/skill-management.spec.ts       # 技能管理测试
bun run test:e2e tests/e2e/skill-editor-workflow.spec.ts  # 工作流编辑器测试

# 端口清理（如遇端口占用）
bun run test:cleanup-ports   # 清理所有测试服务端口
```

---

## 📋 版本信息

**当前版本**: 10.20260126.001

版本号格式: `主版本.日期.序号`

- 主版本: 10 (固定)
- 日期: YYYYMMDD 格式
- 序号: 001-999 (同日递增)

详细版本管理规则请参考 [版本管理文档](./docs/version-management-rules.md)。

---

## 📚 知识库管理模块

智能文档处理与混合搜索引擎,支持多格式文档的上传、解析、分块和智能搜索。

### ✨ 核心功能

- ✅ **多格式文档支持**: TXT, Markdown, JSON, PDF, DOCX
- ✅ **智能文档解析**: 集成 Kreuzberg 智能提取文档内容和结构 ⭐ 新增
- ✅ **OCR 文字识别**: 支持 Tesseract OCR，处理扫描版 PDF 和图片文档 ⭐ 新增
- ✅ **智能文档分块**: 考虑段落边界和文档结构的智能分块算法
- ✅ **二阶段检索架构**: 混合召回 + Reranker 精排，医疗级精度
- ✅ **查询预处理优化**: 规范化、扩展、实体识别、拼写纠错，精度提升 20-30% ⭐ 新增
- ✅ **混合搜索引擎**: 向量搜索 (40%) + 关键词搜索 (30%) + PageIndex (30%)
- ✅ **深度重排序**: 使用 bge-reranker-v2-m3 模型进行精排，精度提升 25-35%
- ✅ **本地 Embedding**: Ollama 部署 bge-m3 模型，1024 维向量
- ✅ **流式搜索**: 基于 SSE 的实时搜索结果推送
- ✅ **PageIndex 推理**: 基于文档结构的智能搜索，由文件服务提供 ⭐ 新增
- ✅ **异步处理**: 文档上传后异步处理,不阻塞用户操作
- ✅ **文件去重**: 基于 SHA-256 哈希自动检测和去重 ⭐ 新增
- ✅ **引用计数**: 自动管理文件生命周期，避免数据丢失 ⭐ 新增

### 🚀 快速开始

```bash
# 1. 执行数据库迁移
cd packages/agent-service
bun run scripts/migrate.ts up

# 2. 运行测试 (可选)
bun run src/knowledge/test.ts

# 3. 使用 API
curl -X POST http://localhost:3000/api/knowledge/datasets \
  -H "Content-Type: application/json" \
  -d '{"name": "我的知识库", "description": "测试知识库"}'
```

### 📡 API 端点

| 端点                                    | 方法   | 说明           |
| --------------------------------------- | ------ | -------------- |
| `/api/knowledge/datasets`               | GET    | 获取知识库列表 |
| `/api/knowledge/datasets`               | POST   | 创建知识库     |
| `/api/knowledge/datasets/:id`           | GET    | 获取知识库详情 |
| `/api/knowledge/datasets/:id/documents` | GET    | 获取文档列表   |
| `/api/knowledge/datasets/:id/documents` | POST   | 上传文档       |
| `/api/knowledge/documents/:id`          | GET    | 获取文档详情   |
| `/api/knowledge/documents/:id`          | DELETE | 删除文档       |
| `/api/knowledge/search`                 | POST   | 搜索文档       |
| `/api/knowledge/search/stream`          | POST   | 流式搜索 (SSE) |

### 📊 性能指标

- **文档上传**: < 500ms
- **文档处理**: 1-3s (异步)
- **查询预处理**: 50-150ms (快速模式) / 500-1000ms (完整模式) ⭐ 新增
- **召回阶段**: 150-300ms (三路并行)
- **Reranker 精排**: 1-2s (50个候选)
- **总响应时间**: 1.2-2.5s
- **精度提升**: +25-35% (Reranker) + 20-30% (查询预处理) ⭐ 新增
- **并发支持**: 100+ 用户
- **数据规模**: 支持 100,000+ 文档

### 📖 相关文档

- [快速开始指南](./docs/KNOWLEDGE_QUICK_START.md) - 5分钟上手
- [检索系统架构](./docs/KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md) - 二阶段检索详细说明
- [查询预处理文档](./packages/agent-service/src/knowledge/preprocessing/README.md) - 预处理模块详细说明 ⭐ 新增
- [查询预处理快速开始](./.kiro/specs/query-preprocessing/QUICK_START.md) - 预处理快速指南 ⭐ 新增
- [完整功能报告](./docs/KNOWLEDGE_FINAL_REPORT.md) - 详细功能说明
- [扩展功能指南](./docs/KNOWLEDGE_EXTENSION_GUIDE.md) - PDF/DOCX/向量搜索等扩展功能
- [集成报告](./docs/KNOWLEDGE_INTEGRATION.md) - 集成说明和测试方法
- [API 文档](./packages/agent-service/src/knowledge/README.md) - API 详细说明

### 🎯 使用示例

**创建知识库**:

```bash
curl -X POST http://localhost:3000/api/knowledge/datasets \
  -H "Content-Type: application/json" \
  -d '{
    "name": "技术文档库",
    "description": "API 文档和技术指南",
    "accessLevel": "private"
  }'
```

**上传文档**:

```bash
curl -X POST http://localhost:3000/api/knowledge/datasets/{datasetId}/documents \
  -F "files=@document.md"
```

**搜索文档**:

```bash
curl -X POST http://localhost:3000/api/knowledge/search \
  -H "Content-Type: application/json" \
  -d '{
    "query": "API 认证",
    "datasetIds": ["{datasetId}"],
    "options": {
      "searchMode": "hybrid",
      "limit": 10,
      "highlightQuery": true
    },
    "preprocessConfig": {
      "modules": {
        "normalization": true,
        "expansion": true,
        "entityRecognition": true
      }
    }
  }'
```

### ⚡ 核心技术

知识库检索系统采用业界领先的三阶段处理架构:

#### 第零阶段：查询预处理 ⭐ 新增

1. **规范化** - 停用词过滤、词干化、大小写规范化
2. **拼写检查** - 自动检测和纠正拼写错误
3. **实体识别** - 识别日期、时间、人名、地名、专业术语等
4. **查询扩展** - 同义词扩展 + LLM 驱动的查询变体生成
5. **查询改写** - 质量评估 + 意图识别 + LLM 智能改写

#### 第一阶段：混合召回

1. **向量搜索** - bge-m3 (Ollama), LanceDB, 余弦相似度
2. **关键词搜索** - PostgreSQL ts_rank, TF-IDF 算法
3. **PageIndex 搜索** - 结构化内容 + 语义标签加权
4. **扩展查询召回** - 使用预处理生成的扩展查询进行多路召回 ⭐ 新增

#### 第二阶段：深度重排序

- **模型**: bge-reranker-v2-m3 (Ollama 本地部署)
- **精度提升**: +25-35%
- **响应时间**: 1-2s (50个候选并行评分)

#### 配置示例

```bash
# Embedding 配置
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=bge-m3

# Reranker 配置
ENABLE_RERANKER=true
RERANKER_MODEL=qllama/bge-reranker-v2-m3
RERANKER_TOP_K=10

# 查询预处理配置 ⭐ 新增
PREPROCESS_ENABLED=true
PREPROCESS_NORMALIZATION=true
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
PREPROCESS_SPELL_CHECK=true
PREPROCESS_REWRITE=false
PREPROCESS_MAX_EXPANSIONS=3
PREPROCESS_CACHE_ENABLED=true

# LLM 配置（预处理模块复用主系统配置）
DASHSCOPE_API_KEY=your_api_key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
DASHSCOPE_MODEL=deepseek-v3
```

详细技术架构请参考 [检索系统架构文档](./docs/KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md)。
