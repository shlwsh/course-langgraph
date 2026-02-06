# Agent 日志监控与工具调用实现方案

本文详细记录了项目中“日志回显”功能的两种实现路径，以及 Agent 如何利用工具增强其感知能力的设计方案。

---

## 1. 系统设计概览

系统通过两种互补的方式实现日志的可视化与智能化利用：
1. **监控轨（直接 API）**：用于开发者实时查看原始日志。
2. **协作轨（Agent Tooling）**：允许 Agent 智能分析日志内容并回答问题。

---

## 2. 关键组件实现

### 2.1 基础模型层：Custom Logger
- **文件路径**：`packages/agent-service/src/utils/logger.ts`
- **实现**：使用 `fs.appendFileSync` 将所有 API 请求、Agent 状态变动及其耗时持久化到 `packages/agent-service/logs/app.log`。它是所有监控数据的源头。

### 2.2 监控轨：Hono 日志接口
- **端点**：`GET /api/logs`
- **逻辑**：后端通过 `fs.readFileSync` 读取文件内容，使用 `.slice(-10)` 提取末尾数据，确保响应速度且不占用过多带宽。
- **前端集成**：`App.vue` 中的“查看实时日志”按钮，通过悬浮窗渲染这些原始文本。

### 2.3 协作轨：Agent 工具 (read_project_logs)
- **工具定义**：位于 `packages/agent-service/src/agents/tools.ts`。
- **语义引导**：通过描述词告诉模型——“当用户问及系统状态、错误或运行细节时，请调用此工具”。
- **架构集成**：
  - **Supervisor**：解析意图，判断是否调用日志专家。
  - **LogAnalyst**：执行工具调用，分析日志。
  - **ToolNode**：负责物理文件的 I/O 执行。

---

## 3. 多智能体决策流程 (Multi-Agent ReAct)

系统采用 **Supervisor-Worker** 模式，在 `packages/agent-service/src/agents/graph.ts` 中实现：

1. **Start** -> **Supervisor 节点**：LLM 决定下一步行动。
2. **任务流转**：
   - 如果需要日志 -> 跳转至 **LogAnalyst**。
   - **LogAnalyst** -> 调用 **Tools** (读取日志) -> 回到 **LogAnalyst** (生成诊断报告)。
   - **LogAnalyst** -> 回到 **Supervisor** (提交报告)。
3. **最终输出**：Supervisor 汇总回复并结束。

---

## 4. 技术优势

- **感知力增强**：Agent 不再只是一个“聊天机器人”，它具备了感知自身运行环境（日志）的能力。
- **前后端解耦**：前端既可以绕过 Agent 直接调接口看日志，也可以通过对话请求 Agent 深度分析日志。
- **安全性**：通过工具定义的约束（只读最后 N 行），防止了 Agent 意外读取过大文件导致内存崩溃。

---

## 5. 如何扩展
您可以模仿 `packages/agent-service/src/agents/tools.ts` 中的实现，添加例如 `read_config_tool`（读取配置文件）或 `analyze_repo_tool`（分析代码库结构）等新工具，只需在 `graph.ts` 中将新工具加入 `tools` 数组即可。
