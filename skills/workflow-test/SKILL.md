---
name: "工作流测试技能"
description: "用于测试工作流创建技能功能的示例技能"
version: "1.0.0"
author: "Agent System"
---

## 功能说明

这是一个通过工作流自动创建的测试技能，用于验证技能创建工作流的完整性。

## 使用场景

- "使用工作流测试技能处理数据"
- "执行工作流测试"
- "测试技能系统"

## 参数说明

- `action`: 操作类型（必填）
  - `test`: 测试操作
  - `echo`: 回显操作
  - `validate`: 验证操作
- `input`: 输入数据（可选）
- `message`: 消息内容（可选）

## 使用示例

### 示例 1：测试操作

```json
{
  "action": "test",
  "input": "测试数据"
}
```

### 示例 2：回显操作

```json
{
  "action": "echo",
  "message": "Hello, World!"
}
```

### 示例 3：验证操作

```json
{
  "action": "validate",
  "input": {
    "data": "需要验证的数据",
    "rules": ["required", "string"]
  }
}
```

## 返回值

返回 JSON 格式的操作结果：

```json
{
  "success": true,
  "data": "操作结果",
  "timestamp": "2026-02-09T12:00:00.000Z"
}
```

或错误情况：

```json
{
  "success": false,
  "error": "错误信息"
}
```

## 注意事项

- 确保提供正确的操作类型
- 输入数据格式需符合要求
- 所有操作都会记录详细日志
- 支持异步操作和错误重试

## 技术实现

- 使用 TypeScript 实现
- 支持异步操作
- 完善的错误处理和日志记录
- 兼容技能系统的 input 参数格式
