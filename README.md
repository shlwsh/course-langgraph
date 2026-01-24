# Bun LangGraph Agent System

这是一个基于 **LangGraph** 和 **Vue 3** 构建的多智能体 Agent 系统。项目采用 Monorepo 架构，支持流式输出、技能扩展和多轮对话记忆。

---

## ✨ 核心特性

- **多智能体协作**：Supervisor + Specialist 模式，智能分派任务
- **Skills 技能系统**：可扩展的技能模块，无需修改核心代码
- **流式输出**：实时显示 Agent 思考过程和工具调用
- **多轮对话记忆**：会话上下文自动保持
- **可视化面板**：执行状态、耗时统计、流程图

---

## 📂 项目结构

```
my-langgraph-app/
├── packages/
│   ├── api/                    # 后端 API 服务
│   │   ├── src/
│   │   │   ├── agents/         # 多智能体逻辑
│   │   │   ├── config/         # 环境配置
│   │   │   ├── skills/         # 技能加载器
│   │   │   ├── main.ts         # 服务入口
│   │   │   └── session.ts      # 会话管理
│   │   └── .env                # 环境变量
│   └── web/                    # 前端应用
│       └── src/
│           ├── components/     # Vue 组件
│           └── App.vue         # 主界面
├── skills/                     # 技能模块目录
│   ├── example-skill/
│   └── log-viewer/
├── scripts/                    # 运维脚本
└── docs/                       # 文档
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

---

## 📖 详细文档

- [技术架构说明](./ARCHITECTURE.md)
- [日志系统实现](./docs/log-system-implementation.md)
- [多智能体策略](./docs/multi-agent-strategy.md)

---

## 🤖 自动化运维

```bash
bun run mygit   # AI 智能提交
bun run clean   # 端口清理
```
