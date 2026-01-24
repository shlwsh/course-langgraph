# Bun LangGraph Agent System

这是一个基于 **LangGraph** 和 **Vue 3** 构建的正向研究性 Agent 系统。项目采用了现代化的前后端分离架构，旨在探索智能体（Agent）的决策流程与状态管理。

---

## 📂 项目结构

项目采用了基于 **层次化解耦** 的设计模式，更多技术架构详情请参考 [技术架构说明 (ARCHITECTURE.md)](./ARCHITECTURE.md)。

### 1. 根目录 (Root)
- `package.json`: 整个项目的管理入口，使用 Bun Workspaces 模式。
- `ARCHITECTURE.md`: 技术架构详细说明。
- `README.md`: 项目主文档。
- `scripts/`: 公用维护脚本（清理、Git 自动化）。
- `docs/`: 存放项目详细设计与实现文档。

### 2. 后端 - API 服务 (packages/api/)
基于 **Hono** 和 **Bun** 开发。
- **`src/main.ts`**: 服务启动入口。
- **`src/agents/`**: 核心逻辑层，包含 LangGraph 状态图与工具定义。
- **`src/config/`**: 环境配置、模型初始化。
- **`src/routes/`**: API 路由定义。
- **`src/utils/`**: 日志系统、助手函数。

### 3. 前端 - Web 应用 (packages/web/)
基于 **Vue 3 (Vite)** 开发。
- **`src/`**: 前端源代码（组件、主逻辑）。
- **`vite.config.ts`**: 配置了开发代理，无缝对接后端接口。

---

## 🛰️ 交互原理：从 Web 到 Agent

本项目的核心价值在于如何将前端交互与复杂的 Agent 状态图联系起来：

### 第一步：前端捕获与发送
用户在 UI 输入消息后，`frontend/src/App.vue` 调用 `axios.post('/api/chat', { message: userMsg })`。
> **技术细节**：Vite 代理将 `/api/chat` 路径映射到后端 `localhost:3000/chat`。

### 第二步：后端接收与触发
`backend/src/server.ts` 接收到消息，调用 `graph.invoke({ messages: [new HumanMessage(message)] })`。此时控制权交给了 LangGraph。

### 第三步：多智能体思考流 (Multi-Agent Flow)
在 `backend/src/graph.ts` 中，采用了 **Supervisor (调度员) + Specialist (专家)** 协作模式：
1. **Supervisor 识别意图**：如果检测到与日志、系统报错相关的需求，将任务指派给 `LogAnalyst`。
2. **LogAnalyst 诊断**：日志专家调用 `read_project_logs` 工具读取物理日志，并进行专业诊断。
3. **反馈与汇总**：专家将分析结果交还给调度员，由其汇总成最终的人性化回复。
4. **流程结束**：Graph 运行至 `END` 节点。

### 第四步：响应返回
后端将最终生成的回复以 JSON 格式返回给前端。前端更新 UI，用户看到 Agent 的回复。

---

## 🛠️ 快速上手

### 1. 环境准备
确保已安装 [Bun](https://bun.sh/)。

### 2. 安装所有依赖
```bash
bun run install:all
```

### 3. 配置环境文件
在 `backend/` 目录下创建 `.env` 文件并配置您的 API Key：
```env
# DashScope (通义千问) 或其他兼容 OpenAI 接口的模型
DASHSCOPE_API_KEY=your_api_key_here
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
DASHSCOPE_MODEL=deepseek-v3
```

### 4. 启动项目
```bash
bun run dev
```
启动后访问：[http://localhost:5173](http://localhost:5173)

### 5. 故障排除
如果在启动时遇到“端口已被占用”的错误，可以一键清理 3000 和 5173 端口：
```bash
bun run clean
```

---

## 🤖 自动化运维

项目集成了专有的 Git 自动化脚本：
```bash
bun run mygit
```
该命令会自动：检测代码变更 -> AI 总结变动原因 -> 生成规范提交信息 -> 自动 Commit 并在有远程库时 Push。

---

## 📝 开发者备注
- 后端所有日志均会记录在 `backend/logs/app.log`，调试 Agent 决策链时极其有用。
- 后端服务默认运行在 `3000` 端口，前端运行在 `5173` 端口。
