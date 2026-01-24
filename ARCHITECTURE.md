# 技术架构说明 (Technical Architecture)

本项目采用 Monorepo 架构，基于 Bun Workspaces 管理多模块。

---

## 1. 系统架构图

```mermaid
graph TD
    subgraph Client [前端展示层]
        UI[Chat UI]
        FlowChart[Agent 流程图]
        StatusPanel[状态面板]
    end

    subgraph API [后端接入层 - Hono]
        Chat[/api/chat]
        Stream[/api/chat/stream]
        Logs[/api/logs]
        Sessions[/api/sessions]
    end

    subgraph Engine [多智能体决策层]
        Graph[LangGraph StateGraph]
        Supervisor[Supervisor 调度员]
        LogAnalyst[LogAnalyst 日志专家]
        ToolNode[ToolNode 执行器]
    end

    subgraph Skills [技能系统]
        Loader[SkillLoader]
        Parser[SkillParser]
        Executor[SkillExecutor]
    end

    subgraph Storage [存储层]
        Session[Session 会话存储]
        Logger[日志系统]
    end

    UI --> Stream
    Stream --> Graph
    Graph --> Supervisor
    Supervisor --> LogAnalyst
    LogAnalyst --> ToolNode
    ToolNode --> Skills
    Skills --> Loader --> Parser --> Executor
    Session --> Stream
    Logger --> Logs
```

---

## 2. 核心模块

### 2.1 多智能体系统
采用 **Supervisor-Worker** 模式：
- **Supervisor**：意图识别与任务分发
- **LogAnalyst**：日志分析专家
- **ToolNode**：工具执行节点

### 2.2 Skills 技能系统
动态加载外部技能模块：
- `loader.ts`：扫描技能目录
- `parser.ts`：解析 SKILL.md
- `executor.ts`：执行技能脚本

### 2.3 会话管理
`session.ts` 提供多轮对话支持：
- 内存 Map 存储
- 30 分钟自动过期
- 会话 ID 追踪

### 2.4 流式输出
`/api/chat/stream` 端点支持：
- 节点状态事件 (`node_start`/`node_complete`)
- 工具调用事件 (`tool_call`)
- 执行耗时统计

---

## 3. 事件流格式

```typescript
// 节点开始
{ type: 'node_start', node: 'supervisor', timestamp: '...' }

// 节点完成
{ type: 'node_complete', node: 'supervisor', duration: 123 }

// 工具调用
{ type: 'tool_call', name: 'read_project_logs', args: '{}' }

// 消息更新
{ type: 'message', role: 'ai', content: '...' }

// 完成
{ type: 'done', totalDuration: 456, sessionId: '...' }
```

---

## 4. 目录结构

```
packages/
├── api/
│   └── src/
│       ├── agents/      # graph.ts, tools.ts
│       ├── config/      # 配置与模型初始化
│       ├── skills/      # 技能系统
│       ├── utils/       # 日志、工具函数
│       ├── main.ts      # Hono 服务
│       └── session.ts   # 会话管理
└── web/
    └── src/
        ├── components/  # AgentFlowChart.vue
        └── App.vue      # 主界面
```

---

## 5. 配置说明

环境变量 (`.env`)：
| 变量 | 说明 | 默认值 |
|------|------|--------|
| `API_PORT` | API 端口 | 3000 |
| `WEB_PORT` | 前端端口 | 5173 |
| `SKILLS_ENABLED` | 启用技能 | true |
| `SKILLS_DIR` | 技能目录 | ../../skills |
