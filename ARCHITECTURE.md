# 技术架构说明 (Technical Architecture)

本项目采用模块化、分层的技术架构，旨在构建一个高性能、易于扩展且具有高度可观察性的 Agent 系统。

---

## 1. 总体架构图 (High-Level View)

```mermaid
graph TD
    subgraph Client [前端展示层 - Vue 3]
        UI[Chat UI - App.vue]
        VC[Vite Proxy / Axios]
    end

    subgraph Server [后端接入层 - Hono]
        API[REST API /chat]
        LOGS[REST API /logs]
    end

    subgraph Engine [多智能体决策层 - LangGraph]
        LG[StateGraph / AgentState]
        Supervisor[Supervisor Agent - 调度员]
        LogAnalyst[LogAnalyst Agent - 专家]
        ToolNode[ToolNode - 执行器]
        Logger[Custom Logger]
    end

    subgraph Provider [基础模型层 - LLM]
        LLM[DeepSeek / Qwen / GPT]
    end

    UI --> VC
    VC -->|HTTP| API
    API --> LG
    LG --> Supervisor
    Supervisor --"分发意图"--> LogAnalyst
    LogAnalyst --"使用工具"--> ToolNode
    ToolNode --"读取日志"--> Logger
    ToolNode --> LogAnalyst
    LogAnalyst --"反馈结果"--> Supervisor
    Supervisor --"返回答复"--> API
```

---

## 2. 关键组件详解

### 🚀 运行时：Bun
- **职责**：作为前后端的统一运行时和包管理器，提供极速启动和原生 TS 支持。

### 🔥 后端框架：Hono
- **职责**：构建轻量级 API。在本项目中同时负责 `/api` 业务接口和 `/logs` 系统监控接口。支持全栈一站式托管。

### 🧠 编排引擎：LangGraph (Multi-Agent)
- **职责**：管理多智能体协同逻辑和复杂状态流转。
- **架构模式**：采用 **Supervisor-Worker** 模式。
    - **Supervisor (调度员)**：系统的指挥中心，解析用户意图并分派任务给最合适的专家。
    - **LogAnalyst (日志专家)**：专注运维领域，拥有读取与分析本地日志的专有权限。
- **AgentState**：扩展了全局状态，记录当前消息流及下一步的执行节点（Routing）。

### 🧩 接口层：LangChain Core
- **职责**：抽象 LLM 调用，集成 `tools`（工具调用）和 `bindTools` 机制。

### 📊 观测系统：Custom Logger & API
- **全链路追踪**：不仅记录通信耗时，还详细记录了多智能体之间任务交接的过程，方便开发者调试 Agent 的“思考链路”。

---

## 3. 热加载与开发体验 (HMR)

1.  **前端热重载 (Vite)**：秒级 UI 更新。
2.  **后端热重载 (Bun --watch)**：修改 `graph.ts` 等逻辑代码后，服务自动热重启，即时生效。

---

## 4. 统一服务化方案
- **开发环境**：Vite + Hono 独立运行，提供最优 HMR 体验。
- **生产环境**：Hono 通过 `serveStatic` 插件一键托管前端打包后的静态资源，实现单进程部署。
