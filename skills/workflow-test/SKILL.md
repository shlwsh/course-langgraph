---
name: 工作流测试
description: 测试工作流文件支持功能
version: 1.0.0
author: System
workflowFile: workflow.yaml
---

# 工作流测试技能

这是一个用于测试工作流文件支持功能的技能。

## 功能说明

- 接收文本输入
- 转换为大写
- 返回处理结果

## 使用示例

```json
{
  "text": "hello world"
}
```

预期输出:

```json
{
  "result": "HELLO WORLD"
}
```
