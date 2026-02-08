---
name: 测试参数Schema
description: 用于测试参数Schema解析功能的示例技能
version: 1.0.0
author: System
params:
  type: object
  properties:
    url:
      type: string
      title: API地址
      description: 要调用的API端点URL
      format: uri
      minLength: 1
    method:
      type: enum
      title: HTTP方法
      enum: [GET, POST, PUT, DELETE]
      default: GET
    timeout:
      type: integer
      title: 超时时间
      description: 请求超时时间（毫秒）
      minimum: 1000
      maximum: 60000
      default: 30000
    headers:
      type: object
      title: 请求头
      description: HTTP请求头键值对
    enabled:
      type: boolean
      title: 是否启用
      default: true
  required: [url, method]
---

# 测试参数Schema

这是一个用于测试参数Schema解析功能的示例技能。

## 功能说明

该技能演示了如何在SKILL.md中定义结构化的参数Schema，包括：
- 字符串类型（带格式验证）
- 枚举类型
- 整数类型（带范围约束）
- 对象类型
- 布尔类型
- 必需字段定义

## 使用示例

```json
{
  "url": "https://api.example.com/data",
  "method": "GET",
  "timeout": 5000,
  "headers": {
    "Authorization": "Bearer token123"
  },
  "enabled": true
}
```
