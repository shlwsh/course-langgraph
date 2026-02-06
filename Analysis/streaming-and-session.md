# 流式输出与会话管理

## 流式输出 API

### 端点
`POST /api/chat/stream`

### 请求格式
```json
{
  "message": "用户消息",
  "sessionId": "可选，会话ID"
}
```

### 响应格式（SSE）
```
data: {"type":"session","sessionId":"session_xxx"}
data: {"type":"node_start","node":"supervisor","timestamp":"..."}
data: {"type":"tool_call","name":"log_viewer","args":"{}"}
data: {"type":"node_complete","node":"supervisor","duration":123}
data: {"type":"message","role":"ai","content":"回复内容"}
data: {"type":"done","totalDuration":456,"sessionId":"..."}
```

---

## 事件类型

| 类型            | 说明     | 字段                     |
| --------------- | -------- | ------------------------ |
| `session`       | 会话标识 | sessionId                |
| `node_start`    | 节点开始 | node, timestamp          |
| `node_complete` | 节点完成 | node, duration           |
| `tool_call`     | 工具调用 | name, args, timestamp    |
| `message`       | 消息更新 | role, content            |
| `done`          | 执行完成 | totalDuration, sessionId |
| `error`         | 错误     | message                  |

---

## 消息处理优化

为了提供最佳的用户体验，流式输出包含以下高级处理逻辑：

### 1. 安全过滤机制
系统会自动识别并从消息流中过滤掉所有以 `ROUTE:` 打头的内部调度标签（如 `ROUTE:log_analyst`, `ROUTE:end`）。这确保了用户只能看到自然语言回复，而内部路由逻辑对前端是透明的。

### 2. 非流式消息补偿
在 Agent 工作流中，某些节点可能会直接返回预格式化的 `AIMessage`（例如来自工具执行器的表格结果），这些消息不会触发 LLM 的 `on_chat_model_stream` 事件。
后端 API 会自动监听 `on_chain_end` 事件，通过补偿机制将这些直接返回的消息封装为 `message` 类型推送到 SSE 流，确保所有回复内容都能在前端实时呈现。

## 会话管理

### 会话生命周期
- 自动创建：首次请求时生成
- 自动续期：每次请求更新活跃时间
- 自动过期：30 分钟无活动后清理

### 会话统计 API
`GET /api/sessions`

```json
{
  "status": "success",
  "data": {
    "activeSessions": 2,
    "sessions": [
      {
        "id": "session_xxx",
        "messageCount": 5,
        "createdAt": "...",
        "lastActiveAt": "..."
      }
    ]
  }
}
```

---

## 前端集成

### 中断流式响应
```javascript
const controller = new AbortController();

fetch('/api/chat/stream', {
  method: 'POST',
  body: JSON.stringify({ message, sessionId }),
  signal: controller.signal
});

// 中断
controller.abort();
```

### 解析 SSE
```javascript
const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  
  const lines = decoder.decode(value).split('\n');
  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const data = JSON.parse(line.slice(6));
      // 处理事件
    }
  }
}
```
