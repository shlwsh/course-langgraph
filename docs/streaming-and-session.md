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

| 类型 | 说明 | 字段 |
|------|------|------|
| `session` | 会话标识 | sessionId |
| `node_start` | 节点开始 | node, timestamp |
| `node_complete` | 节点完成 | node, duration |
| `tool_call` | 工具调用 | name, args, timestamp |
| `message` | 消息更新 | role, content |
| `done` | 执行完成 | totalDuration, sessionId |
| `error` | 错误 | message |

---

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
