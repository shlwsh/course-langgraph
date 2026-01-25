# Bun LangGraph Agent System

这是一个基于 **LangGraph** 和 **Vue 3** 构建的多智能体 Agent 系统。项目采用 Monorepo 架构，支持流式输出、技能扩展和多轮对话记忆。

---

## ✨ 核心特性

- **多智能体协作**：Supervisor + Specialist 模式，智能分派任务
- **Skills 技能系统**：可扩展的技能模块，无需修改核心代码
- **流式输出**：实时显示 Agent 思考过程和工具调用
- **多轮对话记忆**：会话上下文自动保持
- **可视化面板**：执行状态、耗时统计、流程图
- **全链路监控**：集成 Langfuse 实现 Agent 调用全过程追踪
- **监控仪表盘**：内置可视化监控页面，查看 Token、延迟、错误统计

---

## 📂 项目结构

```
my-langgraph-app/
├── packages/
│   ├── api/                    # 后端 API 服务
│   │   ├── src/
│   │   ├── agents/         # 多智能体逻辑：图定义与工具绑定
│   │   ├── config/         # 配置管理：模型实例化与环境验证
│   │   ├── monitor/        # [新增] 监控系统：分析 API 与实时仪表盘数据源
│   │   ├── tracing/        # [新增] 追踪系统：本地 JSONL 与 Langfuse 适配器
│   │   ├── skills/         # 技能核心：动态 Skill 加载与执行引擎
│   │   ├── main.ts         # 服务入口：Hono 路由与静态托管
│   │   └── session.ts      # 会话管理：多轮对话上下文持久化
│   │   └── .env                # 后端专属配置
│   └── web/                    # 前端 Vue 3 + Vite 应用
│       └── src/
│           ├── components/     # UI 组件：流程图可视化、状态监测
│           └── App.vue         # 聊天主页面
├── skills/                     # 插件式技能包
│   ├── example-skill/         # 示例：基础 Skill 结构演示
│   ├── log-viewer/            # 工具：系统运行日志实时查看
│   └── db-departments/        # 业务：PostgreSQL 部门管理（调用 Rust 工具）
├── tools/                      # 核心 CLI 工具链
│   └── db-tool/               # Rust 实现：高性能数据库操作命令行
├── mcp-server-personnel/       # [新增] MCP 服务：Rust + Axum 人员信息服务
├── scripts/                    # 自动化脚本：运维、提交、清理
└── docs/                       # 系统详细设计与操作手册
```

---

## 🛠️ 快速上手

### 1. 环境准备
确保已安装 [Bun](https://bun.sh/)。

### 2. 安装依赖
```bash
bun install
cd packages/api && bun install
cd packages/web && bun install
```

### 3. 配置环境变量
编辑 `packages/api/.env`：
```env
DASHSCOPE_API_KEY=your_api_key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
DASHSCOPE_MODEL=deepseek-v3
API_PORT=3000
WEB_PORT=5173
SKILLS_ENABLED=true
NODE_ENV=development
TRACES_FILE_PATH=./logs/traces.jsonl
```

### 4. 启动项目
```bash
bun run dev
```
访问：[http://localhost:5173](http://localhost:5173)

### 5. 端口清理
```bash
bun run clean
```

---

## 🧩 Skills 技能系统

在 `skills/` 目录下创建新技能：

```
skills/my-skill/
├── SKILL.md              # 技能定义（必需）
├── scripts/
│   └── process.ts        # 执行脚本
└── examples/
    └── usage.md          # 使用示例
```

**SKILL.md 格式**：
```yaml
---
name: "技能名称"
description: "技能描述"
---

## 功能说明
...
```

服务重启后自动加载新技能。

---

## 🎯 API 端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/chat` | POST | 普通对话 |
| `/api/chat/stream` | POST | 流式对话 |
| `/api/logs` | GET | 系统日志 |
| `/api/sessions` | GET | 会话统计 |
| `/api/monitor/overview` | GET | 监控数据概览 |
| `/monitor` | GET | 监控仪表盘页面 |

---

## 📖 详细文档

- [技术架构说明](./ARCHITECTURE.md)
- [监控与观测性指南](./docs/monitor-guide.md)
- [Tools 外部工具库指南](./docs/tools-guide.md)
- [Langfuse 监控集成设计](./docs/langfuse-integration-design.md)
- [Skills 技能系统指南](./docs/skills-guide.md)
- [流式输出与会话管理](./docs/streaming-and-session.md)
- [日志系统实现](./docs/log-system-implementation.md)
- [MCP 服务技术架构](./docs/MCP_SERVER_ARCH.md)
- [数据自动同步指南](./docs/DATA_SYNC_GUIDE.md)

---

## 🤖 自动化运维

```bash
bun run mygit         # AI 智能提交
bun run clean         # 端口清理
bun run savesession   # 总结并保存会话 (工作流: /savesession)
bun run loadsession    # 加载最近会话 (工作流: /loadsession)
```
