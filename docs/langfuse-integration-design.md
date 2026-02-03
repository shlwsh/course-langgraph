# Langfuse 监控集成设计方案

## 一、概述

本方案旨在为现有的 LangGraph 多智能体系统引入 **Langfuse** 观测性框架，实现对 Agent 执行全链路的监控、追踪和分析。采用**适配器模式**，在开发环境使用本地文件追踪器，在生产环境无缝切换到 Langfuse 云服务。

```mermaid
graph TD
    subgraph "LangGraph Agent Engine"
        A[Chat API] --> B[StateGraph]
        B --> C{Supervisor}
        C -->|日志分析| D[LogAnalyst]
        C -->|工具执行| E[ToolExecutor]
        D --> F[Tools Node]
        E --> F
    end
    
    subgraph "Tracer Factory 追踪器工厂"
        G{NODE_ENV?}
        G -->|development| H[LocalFileTracer]
        G -->|production| I[LangfuseTracer]
    end
    
    B -.->|注入 Callbacks| G
    
    H --> J[(traces.jsonl)]
    I --> K[Langfuse Cloud/Docker]
    
    J --> L[Agent Monitor<br/>监控分析工具]
    K --> M[Langfuse Dashboard]
```

---

## 二、核心目标

| 目标 | 描述 |
|------|------|
| **全链路追踪** | 记录每次 Agent 调用的完整执行路径，包括节点切换、工具调用、LLM 请求等 |
| **Token 消耗统计** | 追踪每次 LLM 调用的 Token 使用量和成本 |
| **延迟分析** | 记录各节点、工具、LLM 的执行耗时 |
| **环境自适应** | 开发环境轻量化（本地文件），生产环境全功能（Langfuse） |
| **可视化分析** | 提供基于 Hono 的简易监控工具和仪表盘 |

---

## 三、系统架构

### 3.1 目录结构

```
packages/agent-service/src/
├── tracing/                    # [新增] 追踪模块
│   ├── index.ts                # 导出入口
│   ├── tracer-factory.ts       # 追踪器工厂函数
│   ├── local-file-tracer.ts    # 本地文件追踪器
│   └── types.ts                # 类型定义
├── monitor/                    # [新增] 监控分析工具
│   ├── index.ts                # 监控服务入口
│   ├── routes.ts               # API 路由
│   ├── analyzer.ts             # 数据分析逻辑
│   └── views/                  # 前端界面
│       └── dashboard.html      # 监控仪表盘
└── ...
```

### 3.2 组件关系

```mermaid
classDiagram
    class TracerFactory {
        +getTracer(): BaseCallbackHandler
    }
    
    class LocalFileTracer {
        -filePath: string
        +handleChainStart()
        +handleChainEnd()
        +handleToolStart()
        +handleToolEnd()
        +handleLLMStart()
        +handleLLMEnd()
    }
    
    class LangfuseHandler {
        +publicKey: string
        +secretKey: string
        +baseUrl: string
    }
    
    class TraceAnalyzer {
        +parseTraces(): Trace[]
        +getTokenStats(): TokenStats
        +getLatencyStats(): LatencyStats
        +getNodeFlow(): NodeFlow[]
    }
    
    class MonitorRoutes {
        +GET /api/monitor/traces
        +GET /api/monitor/stats
        +GET /api/monitor/dashboard
    }
    
    TracerFactory ..> LocalFileTracer : 开发环境
    TracerFactory ..> LangfuseHandler : 生产环境
    TraceAnalyzer --> LocalFileTracer : 读取日志
    MonitorRoutes --> TraceAnalyzer : 分析数据
```

---

## 四、详细设计

### 4.1 追踪数据模型

```typescript
// packages/agent-service/src/tracing/types.ts

/** 单条追踪事件 */
interface TraceEvent {
  id: string;              // 事件唯一ID
  runId: string;           // 本次运行ID (对应一次完整Agent调用)
  parentRunId?: string;    // 父运行ID (用于嵌套调用)
  type: TraceEventType;    // 事件类型
  timestamp: string;       // ISO 时间戳
  duration?: number;       // 执行耗时 (ms)
  data: TraceEventData;    // 事件数据
}

/** 事件类型 */
type TraceEventType = 
  | 'graph_start'    // StateGraph 开始
  | 'graph_end'      // StateGraph 结束
  | 'node_start'     // 节点开始
  | 'node_end'       // 节点结束
  | 'llm_start'      // LLM 调用开始
  | 'llm_end'        // LLM 调用结束
  | 'tool_start'     // 工具调用开始
  | 'tool_end'       // 工具调用结束
  | 'error';         // 错误事件

/** 事件数据 */
interface TraceEventData {
  name?: string;           // 节点/工具/模型名称
  input?: any;             // 输入数据
  output?: any;            // 输出数据
  tokenUsage?: TokenUsage; // Token 使用量
  error?: string;          // 错误信息
  metadata?: Record<string, any>; // 额外元数据
}

/** Token 使用量 */
interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}
```

### 4.2 本地文件追踪器

```typescript
// packages/agent-service/src/tracing/local-file-tracer.ts

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import { appendFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { randomUUID } from "node:crypto";
import type { TraceEvent, TraceEventType, TokenUsage } from "./types";

export class LocalFileTracer extends BaseCallbackHandler {
  name = "local_file_tracer";
  private filePath: string;
  private runStartTimes = new Map<string, number>();

  constructor(filePath = "./logs/traces.jsonl") {
    super();
    this.filePath = filePath;
  }

  // === Graph 级别事件 ===
  async handleChainStart(
    chain: { id: string[] },
    inputs: any,
    runId: string,
    parentRunId?: string
  ) {
    this.runStartTimes.set(runId, Date.now());
    await this.log("graph_start", runId, {
      name: chain.id?.join("/") || "unknown",
      input: this.truncate(inputs),
      parentRunId,
    });
  }

  async handleChainEnd(outputs: any, runId: string) {
    const duration = this.getDuration(runId);
    await this.log("graph_end", runId, {
      output: this.truncate(outputs),
      duration,
    });
  }

  async handleChainError(error: Error, runId: string) {
    const duration = this.getDuration(runId);
    await this.log("error", runId, {
      error: error.message,
      duration,
    });
  }

  // === LLM 级别事件 ===
  async handleLLMStart(
    llm: { id: string[] },
    prompts: string[],
    runId: string,
    parentRunId?: string
  ) {
    this.runStartTimes.set(runId, Date.now());
    await this.log("llm_start", runId, {
      name: llm.id?.join("/") || "unknown",
      input: prompts.map(p => this.truncate(p, 500)),
      parentRunId,
    });
  }

  async handleLLMEnd(output: any, runId: string) {
    const duration = this.getDuration(runId);
    const tokenUsage = this.extractTokenUsage(output);
    
    await this.log("llm_end", runId, {
      output: this.truncate(output?.generations?.[0]?.[0]?.text || "", 500),
      duration,
      tokenUsage,
    });
  }

  // === Tool 级别事件 ===
  async handleToolStart(
    tool: { id: string[] },
    input: string,
    runId: string,
    parentRunId?: string
  ) {
    this.runStartTimes.set(runId, Date.now());
    await this.log("tool_start", runId, {
      name: tool.id?.join("/") || "unknown",
      input: this.truncate(input),
      parentRunId,
    });
  }

  async handleToolEnd(output: string, runId: string) {
    const duration = this.getDuration(runId);
    await this.log("tool_end", runId, {
      output: this.truncate(output),
      duration,
    });
  }

  async handleToolError(error: Error, runId: string) {
    const duration = this.getDuration(runId);
    await this.log("error", runId, {
      error: error.message,
      duration,
    });
  }

  // === 内部工具方法 ===
  private async log(
    type: TraceEventType,
    runId: string,
    data: Partial<TraceEvent["data"]> & { parentRunId?: string; duration?: number }
  ) {
    const event: TraceEvent = {
      id: randomUUID(),
      runId,
      parentRunId: data.parentRunId,
      type,
      timestamp: new Date().toISOString(),
      duration: data.duration,
      data: {
        name: data.name,
        input: data.input,
        output: data.output,
        tokenUsage: data.tokenUsage,
        error: data.error,
      },
    };

    // 确保目录存在
    await mkdir(dirname(this.filePath), { recursive: true });
    // 追加写入 JSONL
    await appendFile(this.filePath, JSON.stringify(event) + "\n");
  }

  private getDuration(runId: string): number | undefined {
    const startTime = this.runStartTimes.get(runId);
    if (startTime) {
      this.runStartTimes.delete(runId);
      return Date.now() - startTime;
    }
    return undefined;
  }

  private extractTokenUsage(output: any): TokenUsage | undefined {
    const usage = output?.llmOutput?.tokenUsage || output?.llmOutput?.usage;
    if (usage) {
      return {
        promptTokens: usage.prompt_tokens || usage.promptTokens || 0,
        completionTokens: usage.completion_tokens || usage.completionTokens || 0,
        totalTokens: usage.total_tokens || usage.totalTokens || 0,
      };
    }
    return undefined;
  }

  private truncate(data: any, maxLength = 1000): any {
    const str = typeof data === "string" ? data : JSON.stringify(data);
    if (str && str.length > maxLength) {
      return str.slice(0, maxLength) + "...[truncated]";
    }
    return data;
  }
}
```

### 4.3 追踪器工厂

```typescript
// packages/agent-service/src/tracing/tracer-factory.ts

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import { LocalFileTracer } from "./local-file-tracer";
import { logger } from "../config";

let tracerInstance: BaseCallbackHandler | null = null;

export async function getTracer(): Promise<BaseCallbackHandler> {
  if (tracerInstance) return tracerInstance;

  const env = process.env.NODE_ENV || "development";
  const tracesPath = process.env.TRACES_FILE_PATH || "./logs/traces.jsonl";

  if (env === "production") {
    // 生产环境：使用 Langfuse
    try {
      const { LangfuseHandler } = await import("langfuse-langchain");
      
      tracerInstance = new LangfuseHandler({
        publicKey: process.env.LANGFUSE_PUBLIC_KEY!,
        secretKey: process.env.LANGFUSE_SECRET_KEY!,
        baseUrl: process.env.LANGFUSE_HOST || "https://cloud.langfuse.com",
      });
      
      logger.info("🔌 Langfuse 追踪器已连接", {
        host: process.env.LANGFUSE_HOST || "https://cloud.langfuse.com",
      });
    } catch (error: any) {
      logger.warn("Langfuse 初始化失败，回退到本地追踪器", {
        error: error.message,
      });
      tracerInstance = new LocalFileTracer(tracesPath);
    }
  } else {
    // 开发环境：使用本地文件
    tracerInstance = new LocalFileTracer(tracesPath);
    logger.info("📂 本地文件追踪器已启用", { path: tracesPath });
  }

  return tracerInstance;
}

// 重置追踪器（用于测试）
export function resetTracer() {
  tracerInstance = null;
}
```

### 4.4 集成到 Agent Graph

```typescript
// packages/agent-service/src/agents/graph.ts (修改)

import { getTracer } from "../tracing";

// ... 现有代码 ...

// 导出带追踪的调用方法
export async function invokeWithTracing(
  messages: BaseMessage[],
  options?: { sessionId?: string }
) {
  const tracer = await getTracer();
  
  return graph.invoke(
    { messages },
    { 
      callbacks: [tracer],
      metadata: {
        sessionId: options?.sessionId,
        timestamp: new Date().toISOString(),
      }
    }
  );
}

export async function streamWithTracing(
  messages: BaseMessage[],
  options?: { sessionId?: string }
) {
  const tracer = await getTracer();
  
  return graph.stream(
    { messages },
    {
      streamMode: "values",
      callbacks: [tracer],
      metadata: {
        sessionId: options?.sessionId,
        timestamp: new Date().toISOString(),
      }
    }
  );
}
```

---

## 五、监控分析工具

### 5.1 数据分析器

```typescript
// packages/agent-service/src/monitor/analyzer.ts

import { readFile } from "node:fs/promises";
import type { TraceEvent, TokenUsage } from "../tracing/types";

export class TraceAnalyzer {
  private tracesPath: string;

  constructor(tracesPath = "./logs/traces.jsonl") {
    this.tracesPath = tracesPath;
  }

  /** 读取所有追踪事件 */
  async getAllTraces(): Promise<TraceEvent[]> {
    try {
      const content = await readFile(this.tracesPath, "utf-8");
      return content
        .trim()
        .split("\n")
        .filter(Boolean)
        .map(line => JSON.parse(line) as TraceEvent);
    } catch {
      return [];
    }
  }

  /** 按 runId 分组获取完整调用链 */
  async getTracesByRun(): Promise<Map<string, TraceEvent[]>> {
    const traces = await this.getAllTraces();
    const grouped = new Map<string, TraceEvent[]>();
    
    for (const trace of traces) {
      const runTraces = grouped.get(trace.runId) || [];
      runTraces.push(trace);
      grouped.set(trace.runId, runTraces);
    }
    
    // 按时间排序
    for (const [, events] of grouped) {
      events.sort((a, b) => 
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
    }
    
    return grouped;
  }

  /** Token 使用统计 */
  async getTokenStats(): Promise<{
    total: TokenUsage;
    byModel: Record<string, TokenUsage>;
    dailyTrend: Array<{ date: string; tokens: number }>;
  }> {
    const traces = await this.getAllTraces();
    const llmEndEvents = traces.filter(t => t.type === "llm_end");
    
    const total: TokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    const byModel: Record<string, TokenUsage> = {};
    const dailyMap = new Map<string, number>();
    
    for (const event of llmEndEvents) {
      const usage = event.data.tokenUsage;
      if (!usage) continue;
      
      // 累计总量
      total.promptTokens += usage.promptTokens;
      total.completionTokens += usage.completionTokens;
      total.totalTokens += usage.totalTokens;
      
      // 按模型统计
      const modelName = event.data.name || "unknown";
      if (!byModel[modelName]) {
        byModel[modelName] = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
      }
      byModel[modelName].promptTokens += usage.promptTokens;
      byModel[modelName].completionTokens += usage.completionTokens;
      byModel[modelName].totalTokens += usage.totalTokens;
      
      // 按天统计
      const date = event.timestamp.split("T")[0];
      dailyMap.set(date, (dailyMap.get(date) || 0) + usage.totalTokens);
    }
    
    const dailyTrend = Array.from(dailyMap.entries())
      .map(([date, tokens]) => ({ date, tokens }))
      .sort((a, b) => a.date.localeCompare(b.date));
    
    return { total, byModel, dailyTrend };
  }

  /** 延迟统计 */
  async getLatencyStats(): Promise<{
    avgGraphLatency: number;
    avgLLMLatency: number;
    avgToolLatency: number;
    percentiles: { p50: number; p90: number; p99: number };
  }> {
    const traces = await this.getAllTraces();
    
    const graphDurations = traces
      .filter(t => t.type === "graph_end" && t.duration)
      .map(t => t.duration!);
    const llmDurations = traces
      .filter(t => t.type === "llm_end" && t.duration)
      .map(t => t.duration!);
    const toolDurations = traces
      .filter(t => t.type === "tool_end" && t.duration)
      .map(t => t.duration!);
    
    const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    const percentile = (arr: number[], p: number) => {
      if (!arr.length) return 0;
      const sorted = [...arr].sort((a, b) => a - b);
      const idx = Math.ceil(sorted.length * p / 100) - 1;
      return sorted[Math.max(0, idx)];
    };
    
    return {
      avgGraphLatency: Math.round(avg(graphDurations)),
      avgLLMLatency: Math.round(avg(llmDurations)),
      avgToolLatency: Math.round(avg(toolDurations)),
      percentiles: {
        p50: percentile(graphDurations, 50),
        p90: percentile(graphDurations, 90),
        p99: percentile(graphDurations, 99),
      },
    };
  }

  /** 错误统计 */
  async getErrorStats(): Promise<{
    totalErrors: number;
    errorsByType: Record<string, number>;
    recentErrors: TraceEvent[];
  }> {
    const traces = await this.getAllTraces();
    const errors = traces.filter(t => t.type === "error");
    
    const errorsByType: Record<string, number> = {};
    for (const e of errors) {
      const errorMsg = e.data.error || "unknown";
      const key = errorMsg.slice(0, 50);
      errorsByType[key] = (errorsByType[key] || 0) + 1;
    }
    
    return {
      totalErrors: errors.length,
      errorsByType,
      recentErrors: errors.slice(-10).reverse(),
    };
  }

  /** 节点执行流统计 */
  async getNodeFlowStats(): Promise<{
    nodeVisits: Record<string, number>;
    nodeAvgDuration: Record<string, number>;
    flowPatterns: Array<{ pattern: string; count: number }>;
  }> {
    const tracesByRun = await this.getTracesByRun();
    
    const nodeVisits: Record<string, number> = {};
    const nodeDurations: Record<string, number[]> = {};
    const flowPatterns = new Map<string, number>();
    
    for (const [, events] of tracesByRun) {
      const nodeNames: string[] = [];
      
      for (const event of events) {
        if (event.type === "node_end" && event.data.name) {
          const name = event.data.name;
          nodeNames.push(name);
          nodeVisits[name] = (nodeVisits[name] || 0) + 1;
          
          if (event.duration) {
            if (!nodeDurations[name]) nodeDurations[name] = [];
            nodeDurations[name].push(event.duration);
          }
        }
      }
      
      // 记录执行流模式
      if (nodeNames.length > 0) {
        const pattern = nodeNames.join(" → ");
        flowPatterns.set(pattern, (flowPatterns.get(pattern) || 0) + 1);
      }
    }
    
    const nodeAvgDuration: Record<string, number> = {};
    for (const [name, durations] of Object.entries(nodeDurations)) {
      nodeAvgDuration[name] = Math.round(
        durations.reduce((a, b) => a + b, 0) / durations.length
      );
    }
    
    return {
      nodeVisits,
      nodeAvgDuration,
      flowPatterns: Array.from(flowPatterns.entries())
        .map(([pattern, count]) => ({ pattern, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    };
  }
}
```

### 5.2 监控 API 路由

```typescript
// packages/agent-service/src/monitor/routes.ts

import { Hono } from "hono";
import { TraceAnalyzer } from "./analyzer";

const monitor = new Hono();
const analyzer = new TraceAnalyzer();

// 获取所有追踪（分页）
monitor.get("/traces", async (c) => {
  const limit = parseInt(c.req.query("limit") || "50");
  const offset = parseInt(c.req.query("offset") || "0");
  
  const tracesByRun = await analyzer.getTracesByRun();
  const runIds = Array.from(tracesByRun.keys()).reverse();
  const paginatedIds = runIds.slice(offset, offset + limit);
  
  const traces = paginatedIds.map(runId => ({
    runId,
    events: tracesByRun.get(runId),
  }));
  
  return c.json({
    status: "success",
    data: {
      traces,
      total: runIds.length,
      limit,
      offset,
    },
  });
});

// Token 统计
monitor.get("/stats/tokens", async (c) => {
  const stats = await analyzer.getTokenStats();
  return c.json({ status: "success", data: stats });
});

// 延迟统计
monitor.get("/stats/latency", async (c) => {
  const stats = await analyzer.getLatencyStats();
  return c.json({ status: "success", data: stats });
});

// 错误统计
monitor.get("/stats/errors", async (c) => {
  const stats = await analyzer.getErrorStats();
  return c.json({ status: "success", data: stats });
});

// 节点流统计
monitor.get("/stats/nodes", async (c) => {
  const stats = await analyzer.getNodeFlowStats();
  return c.json({ status: "success", data: stats });
});

// 综合概览
monitor.get("/overview", async (c) => {
  const [tokens, latency, errors, nodes] = await Promise.all([
    analyzer.getTokenStats(),
    analyzer.getLatencyStats(),
    analyzer.getErrorStats(),
    analyzer.getNodeFlowStats(),
  ]);
  
  const tracesByRun = await analyzer.getTracesByRun();
  
  return c.json({
    status: "success",
    data: {
      summary: {
        totalRuns: tracesByRun.size,
        totalTokens: tokens.total.totalTokens,
        totalErrors: errors.totalErrors,
        avgLatency: latency.avgGraphLatency,
      },
      tokens,
      latency,
      errors,
      nodes,
    },
  });
});

export { monitor };
```

### 5.3 监控仪表盘 UI

```html
<!-- packages/agent-service/src/monitor/views/dashboard.html -->
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Agent Monitor - 监控仪表盘</title>
  <style>
    :root {
      --bg-primary: #0d1117;
      --bg-secondary: #161b22;
      --bg-tertiary: #21262d;
      --text-primary: #c9d1d9;
      --text-secondary: #8b949e;
      --accent-blue: #58a6ff;
      --accent-green: #3fb950;
      --accent-orange: #d29922;
      --accent-red: #f85149;
      --border: #30363d;
    }
    
    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg-primary);
      color: var(--text-primary);
      min-height: 100vh;
    }
    
    .header {
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border);
      padding: 16px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    
    .header h1 {
      font-size: 20px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .header .status {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--text-secondary);
      font-size: 14px;
    }
    
    .header .status .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--accent-green);
      animation: pulse 2s infinite;
    }
    
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }
    
    .container {
      padding: 24px;
      max-width: 1400px;
      margin: 0 auto;
    }
    
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    
    .stat-card {
      background: var(--bg-secondary);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 20px;
    }
    
    .stat-card .label {
      color: var(--text-secondary);
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 8px;
    }
    
    .stat-card .value {
      font-size: 32px;
      font-weight: 600;
    }
    
    .stat-card .trend {
      font-size: 12px;
      margin-top: 8px;
    }
    
    .stat-card .trend.up { color: var(--accent-green); }
    .stat-card .trend.down { color: var(--accent-red); }
    
    .panel {
      background: var(--bg-secondary);
      border: 1px solid var(--border);
      border-radius: 8px;
      margin-bottom: 16px;
    }
    
    .panel-header {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    
    .panel-content {
      padding: 20px;
    }
    
    .trace-list {
      list-style: none;
    }
    
    .trace-item {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      cursor: pointer;
      transition: background 0.2s;
    }
    
    .trace-item:hover {
      background: var(--bg-tertiary);
    }
    
    .trace-item:last-child {
      border-bottom: none;
    }
    
    .trace-item .run-id {
      font-family: monospace;
      color: var(--accent-blue);
      font-size: 14px;
    }
    
    .trace-item .meta {
      display: flex;
      gap: 16px;
      margin-top: 4px;
      font-size: 12px;
      color: var(--text-secondary);
    }
    
    .event-timeline {
      position: relative;
      padding-left: 24px;
    }
    
    .event-timeline::before {
      content: '';
      position: absolute;
      left: 7px;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--border);
    }
    
    .event-item {
      position: relative;
      padding: 8px 0;
    }
    
    .event-item::before {
      content: '';
      position: absolute;
      left: -20px;
      top: 12px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--accent-blue);
      border: 2px solid var(--bg-secondary);
    }
    
    .event-item.error::before { background: var(--accent-red); }
    .event-item.tool::before { background: var(--accent-orange); }
    .event-item.llm::before { background: var(--accent-green); }
    
    .event-item .type {
      font-size: 12px;
      color: var(--text-secondary);
      text-transform: uppercase;
    }
    
    .event-item .name {
      font-weight: 500;
      margin: 2px 0;
    }
    
    .event-item .duration {
      font-size: 12px;
      color: var(--accent-blue);
    }
    
    .chart-container {
      height: 200px;
      display: flex;
      align-items: flex-end;
      gap: 4px;
      padding-top: 20px;
    }
    
    .chart-bar {
      flex: 1;
      background: var(--accent-blue);
      border-radius: 4px 4px 0 0;
      min-height: 4px;
      transition: height 0.3s;
    }
    
    .chart-bar:hover {
      opacity: 0.8;
    }
    
    .tabs {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }
    
    .tab {
      padding: 8px 16px;
      background: transparent;
      border: 1px solid var(--border);
      border-radius: 6px;
      color: var(--text-secondary);
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .tab:hover {
      background: var(--bg-tertiary);
    }
    
    .tab.active {
      background: var(--accent-blue);
      border-color: var(--accent-blue);
      color: white;
    }
    
    .loading {
      text-align: center;
      padding: 40px;
      color: var(--text-secondary);
    }
    
    .error-badge {
      background: var(--accent-red);
      color: white;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
    }
    
    @media (max-width: 768px) {
      .stats-grid {
        grid-template-columns: 1fr 1fr;
      }
      
      .stat-card .value {
        font-size: 24px;
      }
    }
  </style>
</head>
<body>
  <header class="header">
    <h1>🔍 Agent Monitor</h1>
    <div class="status">
      <span class="dot"></span>
      <span id="lastUpdate">更新中...</span>
    </div>
  </header>
  
  <div class="container">
    <!-- 统计卡片 -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="label">总调用次数</div>
        <div class="value" id="totalRuns">-</div>
      </div>
      <div class="stat-card">
        <div class="label">Token 消耗</div>
        <div class="value" id="totalTokens">-</div>
      </div>
      <div class="stat-card">
        <div class="label">平均延迟</div>
        <div class="value" id="avgLatency">-</div>
        <div class="trend" id="latencyTrend"></div>
      </div>
      <div class="stat-card">
        <div class="label">错误数量</div>
        <div class="value" id="totalErrors">-</div>
      </div>
    </div>
    
    <!-- 选项卡 -->
    <div class="tabs">
      <button class="tab active" data-tab="traces">调用追踪</button>
      <button class="tab" data-tab="tokens">Token 分析</button>
      <button class="tab" data-tab="latency">延迟分析</button>
      <button class="tab" data-tab="errors">错误日志</button>
    </div>
    
    <!-- 追踪列表面板 -->
    <div class="panel" id="tracesPanel">
      <div class="panel-header">
        <span>最近调用</span>
        <button onclick="loadData()" style="background:var(--accent-blue);border:none;color:white;padding:6px 12px;border-radius:4px;cursor:pointer;">刷新</button>
      </div>
      <div class="panel-content">
        <ul class="trace-list" id="traceList">
          <li class="loading">加载中...</li>
        </ul>
      </div>
    </div>
    
    <!-- Token 分析面板 -->
    <div class="panel" id="tokensPanel" style="display:none;">
      <div class="panel-header">Token 使用趋势</div>
      <div class="panel-content">
        <div class="chart-container" id="tokenChart"></div>
      </div>
    </div>
    
    <!-- 延迟分析面板 -->
    <div class="panel" id="latencyPanel" style="display:none;">
      <div class="panel-header">延迟分布</div>
      <div class="panel-content" id="latencyContent">
        <p>P50: <span id="p50">-</span>ms</p>
        <p>P90: <span id="p90">-</span>ms</p>
        <p>P99: <span id="p99">-</span>ms</p>
      </div>
    </div>
    
    <!-- 错误日志面板 -->
    <div class="panel" id="errorsPanel" style="display:none;">
      <div class="panel-header">最近错误</div>
      <div class="panel-content">
        <ul class="trace-list" id="errorList"></ul>
      </div>
    </div>
  </div>
  
  <script>
    let currentData = null;
    
    async function loadData() {
      try {
        const res = await fetch('/api/monitor/overview');
        const { data } = await res.json();
        currentData = data;
        renderStats(data);
        renderTraces();
        renderTokenChart(data.tokens.dailyTrend);
        renderLatency(data.latency);
        renderErrors(data.errors.recentErrors);
        document.getElementById('lastUpdate').textContent = 
          `最后更新: ${new Date().toLocaleTimeString()}`;
      } catch (err) {
        console.error('加载数据失败:', err);
      }
    }
    
    function renderStats(data) {
      document.getElementById('totalRuns').textContent = data.summary.totalRuns.toLocaleString();
      document.getElementById('totalTokens').textContent = data.summary.totalTokens.toLocaleString();
      document.getElementById('avgLatency').textContent = data.summary.avgLatency + 'ms';
      document.getElementById('totalErrors').textContent = data.summary.totalErrors;
    }
    
    async function renderTraces() {
      const res = await fetch('/api/monitor/traces?limit=20');
      const { data } = await res.json();
      const list = document.getElementById('traceList');
      
      if (!data.traces.length) {
        list.innerHTML = '<li class="loading">暂无追踪数据</li>';
        return;
      }
      
      list.innerHTML = data.traces.map(trace => {
        const events = trace.events || [];
        const duration = events.find(e => e.type === 'graph_end')?.duration || '-';
        const hasError = events.some(e => e.type === 'error');
        const timestamp = events[0]?.timestamp || '';
        
        return `
          <li class="trace-item" onclick="showTraceDetail('${trace.runId}')">
            <div class="run-id">${trace.runId.slice(0, 8)}...</div>
            <div class="meta">
              <span>⏱ ${duration}ms</span>
              <span>📅 ${new Date(timestamp).toLocaleString()}</span>
              ${hasError ? '<span class="error-badge">错误</span>' : ''}
            </div>
          </li>
        `;
      }).join('');
    }
    
    function renderTokenChart(dailyTrend) {
      const container = document.getElementById('tokenChart');
      if (!dailyTrend.length) {
        container.innerHTML = '<div class="loading">暂无数据</div>';
        return;
      }
      
      const maxTokens = Math.max(...dailyTrend.map(d => d.tokens));
      container.innerHTML = dailyTrend.slice(-14).map(d => {
        const height = (d.tokens / maxTokens * 180) + 20;
        return `<div class="chart-bar" style="height:${height}px" title="${d.date}: ${d.tokens}"></div>`;
      }).join('');
    }
    
    function renderLatency(latency) {
      document.getElementById('p50').textContent = latency.percentiles.p50;
      document.getElementById('p90').textContent = latency.percentiles.p90;
      document.getElementById('p99').textContent = latency.percentiles.p99;
    }
    
    function renderErrors(errors) {
      const list = document.getElementById('errorList');
      if (!errors.length) {
        list.innerHTML = '<li class="loading">暂无错误</li>';
        return;
      }
      
      list.innerHTML = errors.map(e => `
        <li class="trace-item">
          <div class="run-id">${e.runId.slice(0, 8)}...</div>
          <div style="color:var(--accent-red);margin-top:4px;">${e.data.error || '未知错误'}</div>
          <div class="meta">
            <span>📅 ${new Date(e.timestamp).toLocaleString()}</span>
          </div>
        </li>
      `).join('');
    }
    
    function showTraceDetail(runId) {
      alert('查看详情: ' + runId + '\n(可扩展为弹窗或跳转详情页)');
    }
    
    // 选项卡切换
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        
        const panels = ['traces', 'tokens', 'latency', 'errors'];
        panels.forEach(p => {
          document.getElementById(p + 'Panel').style.display = 
            p === tab.dataset.tab ? 'block' : 'none';
        });
      });
    });
    
    // 初始加载 + 自动刷新
    loadData();
    setInterval(loadData, 10000);
  </script>
</body>
</html>
```

---

## 六、环境配置

### 6.1 环境变量

```bash
# .env 新增配置

# === 追踪系统配置 ===
# 追踪模式: development (本地文件) | production (Langfuse)
NODE_ENV=development

# 本地追踪文件路径
TRACES_FILE_PATH=./logs/traces.jsonl

# === Langfuse 配置 (生产环境) ===
LANGFUSE_PUBLIC_KEY=pk-xxx
LANGFUSE_SECRET_KEY=sk-xxx
LANGFUSE_HOST=https://cloud.langfuse.com
# 或自托管: http://localhost:3000
```

### 6.2 依赖安装

```bash
# 安装 Langfuse SDK (生产环境)
bun add langfuse langfuse-langchain
```

---

## 七、实施计划

| 阶段 | 任务 | 优先级 | 预计工时 |
|------|------|--------|----------|
| 1 | 实现 `LocalFileTracer` 和追踪器工厂 | P0 | 2h |
| 2 | 集成到 Agent Graph (修改 invoke/stream) | P0 | 1h |
| 3 | 实现 `TraceAnalyzer` 数据分析器 | P0 | 2h |
| 4 | 实现监控 API 路由 | P1 | 1h |
| 5 | 开发监控仪表盘 UI | P1 | 2h |
| 6 | 添加 Langfuse 生产环境支持 | P2 | 1h |
| 7 | 编写单元测试 | P2 | 1h |
| **总计** | | | **10h** |

---

## 八、API 接口汇总

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/monitor/traces` | 获取追踪列表（分页） |
| GET | `/api/monitor/stats/tokens` | Token 使用统计 |
| GET | `/api/monitor/stats/latency` | 延迟统计 |
| GET | `/api/monitor/stats/errors` | 错误统计 |
| GET | `/api/monitor/stats/nodes` | 节点执行流统计 |
| GET | `/api/monitor/overview` | 综合概览数据 |
| GET | `/monitor` | 监控仪表盘 UI |

---

## 九、预期效果

### 开发环境
- 零外部依赖，仅需 Bun 运行时
- 追踪数据存储在 `logs/traces.jsonl`
- 通过 `http://localhost:3000/monitor` 查看监控仪表盘

### 生产环境
- 设置 `NODE_ENV=production` 自动切换到 Langfuse
- 享受 Langfuse 完整的评估、数据集、成本分析功能
- 代码零修改，仅需配置环境变量

---

> 本设计方案参考 [langfuse-001.md](file:///Users/smz/trae_work/my-langgraph-app/docs/langfuse-001.md) 的适配器模式思路，结合现有 Agent 引擎架构进行定制开发。
