# 监控与观测性指南 (Monitoring & Observability Guide)

本指南介绍了项目中的实时监控系统、追踪系统以及如何使用监控仪表盘。

---

## 1. 监控架构概览

系统采用多层次的监控方案：

1. **应用日志 (`app.log`)**：非结构化文本日志，记录服务启动、请求处理和错误。
2. **结构化追踪 (`traces.jsonl`)**：结构化 JSON 数据，记录 Agent 的全链路执行过程（节点切换、模型耗时、Token 消耗、工具参数等）。
3. **外部观测性 (Langfuse)**：生产环境下，自动将追踪数据同步至 Langfuse 云端，进行深度性能评估。

---

## 2. 追踪系统 (Tracing System)

### 2.1 追踪模式
系统根据 `NODE_ENV` 环境变量自动切换追踪模式：

- **开发环境 (`development`)**：
  - 数据存储在 `packages/agent-service/logs/traces.jsonl`。
  - 零外部依赖，使用 `LocalFileTracer` 记录。
- **生产环境 (`production`)**：
  - 数据发送至 Langfuse 平台。
  - 需要配置 `LANGFUSE_PUBLIC_KEY` 和 `LANGFUSE_SECRET_KEY`。

### 2.2 追踪事件格式
每个事件都包含 `runId` 以追踪同一个对话请求的完整路径。

```json
{
  "id": "uuid",
  "runId": "对话级唯一ID",
  "type": "llm_end",
  "timestamp": "ISO-TIMESTAMP",
  "duration": 1200,
  "data": {
    "name": "deepseek-v3",
    "tokenUsage": { "totalTokens": 240 }
  }
}
```

---

## 3. 监控仪表盘 (Monitor Dashboard)

### 3.1 访问方式
启动项目后，访问：`http://localhost:3000/monitor`

### 3.2 核心功能
仪表盘通过读取 `traces.jsonl` 实时分析以下指标：

- **调用概览**：总请求量、总 Token 消耗、平均执行时长。
- **调用追踪 (Tracing)**：显示最近的对话请求记录，支持点击查看详细执行链路。
- **Token 分析**：统计过去 14 天的 Token 使用趋势及模型消耗分布。
- **延迟分析**：统计 P50、P90、P99 延迟，识别性能瓶颈。
- **错误监控**：实时记录并汇总 Agent 执行过程中的各类异常。

---

## 4. 常用监控 API

| 路径 | 说明 |
|------|------|
| `GET /api/monitor/overview` | 获取所有统计指标的概览数据 |
| `GET /api/monitor/traces` | 获取分页后的详细追踪列表 |
| `GET /api/monitor/stats/tokens` | 获取 Token 消耗统计与趋势 |
| `GET /api/monitor/stats/latency` | 获取服务延迟概率分布 |
| `GET /api/monitor/stats/errors` | 获取错误频率与最近错误日志 |

---

## 5. 配置说明

在 `.env` 中调整监控行为：

```env
# 追踪模式
NODE_ENV=development

# 本地追踪保存位置
TRACES_FILE_PATH=./logs/traces.jsonl

# Langfuse 配置 (生产环境)
LANGFUSE_PUBLIC_KEY=pk-xxx
LANGFUSE_SECRET_KEY=sk-xxx
LANGFUSE_HOST=https://cloud.langfuse.com
```

---

## 6. 自定义分析
如果您需要开发自定义的分析工具，可以利用 `packages/agent-service/src/monitor/analyzer.ts` 中的 `TraceAnalyzer` 类。它提供了一套完整的异步 API 用于解析和聚类追踪数据。
