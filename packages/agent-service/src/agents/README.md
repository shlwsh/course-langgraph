# 多智能体协同系统文档

## 概述

本系统基于 LangGraph 构建了一个多智能体协同架构，采用 **Supervisor 模式**实现智能任务调度和工具执行。系统通过状态图（StateGraph）管理多个专业化节点的协作流程，实现了灵活的任务分发和执行机制。

## 系统架构

### 核心组件

```
┌─────────────────────────────────────────────────────────────┐
│                      用户请求入口                              │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
            ┌────────────────┐
            │   Supervisor   │  调度员节点
            │   (调度决策)    │  - 分析用户需求
            └────────┬───────┘  - 决定路由方向
                     │
         ┌───────────┴───────────┐
         │                       │
         ▼                       ▼
    ┌─────────┐            ┌──────────┐
    │   END   │            │  Tool    │  工具执行器节点
    │ (直接回复)│            │ Executor │  - 选择合适工具
    └─────────┘            └────┬─────┘  - 调用工具执行
                                │
                                ▼
                          ┌──────────┐
                          │  Tools   │  动态工具节点
                          │ (工具调用) │  - 执行具体工具
                          └────┬─────┘  - 返回执行结果
                               │
                               ▼
                          ┌──────────┐
                          │  Tool    │  返回工具执行器
                          │ Executor │  - 处理工具结果
                          └────┬─────┘  - 生成用户回复
                               │
                               ▼
                          ┌─────────┐
                          │   END   │
                          │ (结束)   │
                          └─────────┘
```

### 状态定义

系统使用 `AgentState` 管理整个执行流程的状态：

```typescript
const AgentState = Annotation.Root({
    ...MessagesAnnotation.spec,  // 消息历史
    next: Annotation<string>,     // 下一个节点
    source: Annotation<string>,   // 来源节点
});
```

**状态字段说明：**
- `messages`: 对话消息历史（包括用户消息、AI 回复、工具调用等）
- `next`: 路由目标，决定下一步执行哪个节点
- `source`: 记录当前状态来自哪个节点，用于追踪和调试

## 节点详解

### 1. Supervisor Node（调度员节点）

**职责：** 智能分析用户请求，决定任务处理方式

**决策逻辑：**
```
用户请求 → 分析需求 → 决策路由
                      ├─→ ROUTE:tool_executor (需要工具执行)
                      └─→ ROUTE:end (直接回复用户)
```

**实现要点：**
- 使用 LLM 分析用户意图
- 根据可用工具列表做出智能决策
- 通过特定格式标记（`ROUTE:`）指定路由方向
- 对于直接回复，会清理路由标记后返回自然语言

**示例场景：**
- 用户问候、闲聊 → `ROUTE:end`（直接回复）
- 查询日志、文件操作 → `ROUTE:tool_executor`（调用工具）
- 部门管理、系统监控 → `ROUTE:tool_executor`（调用工具）

### 2. Tool Executor Node（工具执行器节点）

**职责：** 选择并调用合适的工具，处理工具执行结果

**执行流程：**
```
接收任务 → 判断状态
           ├─→ 已有工具结果 → 生成用户回复 → END
           └─→ 需要调用工具 → 选择工具 → 调用 Tools 节点
```

**智能特性：**
1. **工具选择优化**：根据用户请求构建具体提示，帮助 LLM 选择正确工具
2. **结果格式化检测**：
   - 检测代码块（```）
   - 检测 Markdown 表格（`|---|`）
   - 检测预格式化列表
   - 已格式化内容直接返回，避免重复处理
3. **智能回复生成**：对未格式化结果进行简洁包装

**工具提示模板：**
```typescript
可用的工具说明：
- read_project_logs / log_viewer: 读取和分析项目日志
- file_manager: 文件和目录操作
  * action="tree" → 查看目录树形结构
  * action="ls" → 列出目录详细信息
  * action="read" → 读取文件内容
- db_departments: 部门管理
  * action="list" → 查询所有部门
- system_monitor: 系统监控
  * metric="all" → 查看系统状态
```

### 3. Dynamic Tool Node（动态工具节点）

**职责：** 实际执行工具调用

**特点：**
- 动态加载工具列表（支持运行时更新）
- 使用 LangGraph 的 `ToolNode` 执行工具
- 确保工具系统已初始化
- 记录详细的执行日志

**工具初始化流程：**
```typescript
启动时 → initializeTools()
         ├─→ 加载内置工具（readLogsTool）
         ├─→ 加载技能工具（loadSkillTools）
         └─→ 合并工具列表 → 标记已初始化
```

## 工具系统

### 内置工具

#### 1. read_project_logs
- **功能**：读取项目运行日志
- **参数**：`lines`（可选，默认 10 行）
- **使用场景**：系统状态查询、错误排查

### 动态技能工具

系统支持从技能系统动态加载工具，当前支持：

#### 2. file_manager（文件管理器）
```typescript
{
  action: 'ls' | 'read' | 'create' | 'delete' | 'mkdir' | 'find' | 'tree',
  path: string,
  content?: string,      // 仅 create 需要
  recursive?: boolean,   // ls 和 find 使用
  detailed?: boolean,    // ls 使用
  maxDepth?: number      // 默认 3
}
```

#### 3. db_departments（部门管理）
```typescript
{
  action: 'list' | 'get' | 'create' | 'update' | 'delete' | 'init',
  id?: number,
  name?: string,
  code?: string,
  description?: string,
  parent_id?: number
}
```

#### 4. log_viewer（日志查看器）
```typescript
{
  lines?: number,    // 默认 50
  filter?: string    // 过滤关键词
}
```

#### 5. system_monitor（系统监控）
```typescript
{
  metric?: 'cpu' | 'memory' | 'disk' | 'all'
}
```

## 执行流程图

### 完整流程示例

```
用户: "查看项目目录结构"
  │
  ▼
┌─────────────────┐
│   START         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Supervisor     │ 分析: 需要文件操作工具
│  决策: tool_    │ 输出: ROUTE:tool_executor
│  executor       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Tool Executor   │ 选择工具: file_manager
│ 调用工具        │ 参数: {action: "tree", path: "."}
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Tools Node     │ 执行: file_manager.tree()
│  执行工具       │ 返回: 树形结构字符串
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Tool Executor   │ 检测: 已格式化（包含 ├──）
│ 处理结果        │ 包装: ```...```
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│     END         │ 返回给用户
└─────────────────┘
```

### 路由决策表

| 节点 | 条件 | 目标节点 |
|------|------|----------|
| Supervisor | `ROUTE:tool_executor` | Tool Executor |
| Supervisor | `ROUTE:end` | END |
| Tool Executor | 有工具调用 | Tools |
| Tool Executor | 无工具调用 / 已有结果 | END |
| Tools | 工具执行完成 | Tool Executor |

## 技术实现

### 核心依赖

```typescript
import { StateGraph, START, END, MessagesAnnotation, Annotation } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { ChatOpenAI } from "@langchain/openai";
```

### 状态图构建

```typescript
export const graph = new StateGraph(AgentState)
    .addNode("supervisor", supervisorNode)
    .addNode("tool_executor", toolExecutorNode)
    .addNode("tools", dynamicToolNode)
    .addEdge(START, "supervisor")
    .addConditionalEdges("supervisor", routeNext, {
        "tool_executor": "tool_executor",
        [END]: END
    })
    .addConditionalEdges("tool_executor", routeNext, {
        "tools": "tools",
        [END]: END
    })
    .addConditionalEdges("tools", routeAfterTools, {
        "tool_executor": "tool_executor"
    })
    .compile();
```

### 追踪与监控

系统集成了 Langfuse 追踪功能：

#### invokeWithTracing（同步调用）
```typescript
await invokeWithTracing(messages, { sessionId: "xxx" });
```

#### streamWithTracing（流式调用）
```typescript
const stream = await streamWithTracing(messages, { sessionId: "xxx" });
for await (const chunk of stream) {
    // 处理流式响应
}
```

**追踪元数据：**
- `sessionId`: 会话标识
- `timestamp`: 时间戳
- 自动记录所有节点执行和工具调用

## 日志系统

系统使用分级日志记录关键信息：

```typescript
logger.debug("调试信息", { context });  // 详细执行流程
logger.info("重要信息", { context });   // 关键决策点
logger.warn("警告信息", { context });   // 异常但可处理
logger.error("错误信息", { context });  // 执行失败
```

**日志记录点：**
- 工具系统初始化
- 调度员决策过程
- 工具选择和执行
- 结果格式化处理
- 错误和异常情况

## 配置说明

### 环境变量

系统依赖以下配置（在 `config/model.ts` 中定义）：

```typescript
DASHSCOPE_MODEL       // LLM 模型名称
DASHSCOPE_API_KEY     // API 密钥
DASHSCOPE_BASE_URL    // API 基础 URL
LLM_TEMPERATURE       // 温度参数（0-1）
REQUEST_TIMEOUT       // 请求超时时间
```

### 工具配置

工具通过技能系统动态加载，配置位于 `skills/` 目录。

## 使用示例

### 基本调用

```typescript
import { graph } from "./agents/graph";
import { HumanMessage } from "@langchain/core/messages";

const result = await graph.invoke({
    messages: [new HumanMessage("查看最近的日志")]
});

console.log(result.messages[result.messages.length - 1].content);
```

### 带追踪的调用

```typescript
import { invokeWithTracing } from "./agents/graph";
import { HumanMessage } from "@langchain/core/messages";

const result = await invokeWithTracing(
    [new HumanMessage("列出所有部门")],
    { sessionId: "user-123" }
);
```

### 流式调用

```typescript
import { streamWithTracing } from "./agents/graph";
import { HumanMessage } from "@langchain/core/messages";

const stream = await streamWithTracing(
    [new HumanMessage("查看系统状态")],
    { sessionId: "user-123" }
);

for await (const chunk of stream) {
    const lastMessage = chunk.messages[chunk.messages.length - 1];
    console.log(lastMessage.content);
}
```

## 扩展指南

### 添加新工具

1. 在 `skills/` 目录创建新技能
2. 在 `tools.ts` 的 `loadSkillTools()` 中添加对应的 schema
3. 系统会自动加载并集成新工具

### 添加新节点

1. 定义节点函数：
```typescript
async function newNode(state: typeof AgentState.State) {
    // 节点逻辑
    return { messages: [...], next: "target_node" };
}
```

2. 注册到状态图：
```typescript
graph.addNode("new_node", newNode)
     .addEdge("source_node", "new_node");
```

### 自定义路由逻辑

修改 `routeNext` 或 `routeAfterTools` 函数：

```typescript
function customRoute(state: typeof AgentState.State) {
    // 自定义路由逻辑
    if (condition) return "node_a";
    return "node_b";
}
```

## 性能优化

1. **工具初始化**：启动时异步加载，避免阻塞
2. **结果缓存**：已格式化内容直接返回，减少 LLM 调用
3. **日志分级**：生产环境可调整日志级别
4. **超时控制**：配置合理的请求超时时间

## 故障排查

### 常见问题

**Q: 工具未被调用**
- 检查工具是否已初始化（查看日志）
- 确认 Supervisor 的路由决策
- 验证工具描述是否清晰

**Q: 工具调用失败**
- 查看 `tools.ts` 中的错误日志
- 检查工具参数是否正确
- 验证技能系统是否正常

**Q: 响应格式异常**
- 检查 Tool Executor 的格式化逻辑
- 查看工具返回的原始数据
- 调整格式检测规则

### 调试技巧

1. 启用 DEBUG 日志级别
2. 使用 Langfuse 查看完整追踪
3. 检查每个节点的 `next` 状态
4. 验证消息历史的完整性

## 最佳实践

1. **明确的工具描述**：确保 LLM 能准确理解工具用途
2. **合理的提示工程**：在 Supervisor 和 Tool Executor 中使用清晰的提示
3. **完善的错误处理**：每个节点都应处理异常情况
4. **详细的日志记录**：便于追踪和调试
5. **性能监控**：使用追踪系统监控执行效率

## 相关文档

- [技能系统指南](../../docs/skills-guide.md)
- [工具开发指南](../../docs/tools-guide.md)
- [多智能体策略](../../docs/multi-agent-strategy.md)
- [Langfuse 集成设计](../../docs/langfuse-integration-design.md)

## 版本历史

- **v1.0**: 初始版本，实现 Supervisor + Tool Executor 架构
- 支持动态工具加载
- 集成 Langfuse 追踪
- 智能结果格式化

---

**维护者**: TraeWork Team  
**最后更新**: 2026-01-25
