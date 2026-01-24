---
name: "部门管理"
description: "查询、新增、修改、删除数据库中的部门信息"
version: "1.0.0"
---

## 功能说明

此技能用于管理 personnel_db 数据库中的部门信息，支持完整的 CRUD 操作。

## 使用场景

- 查询公司所有部门
- 添加新部门
- 修改部门信息
- 删除部门

## 使用方法

Agent 可以通过自然语言调用：
- "查看所有部门"
- "列出部门信息"
- "新增一个名为XX的部门"
- "创建部门：研发部，代码为 RD"
- "修改部门XX的名称为YY"
- "删除ID为X的部门"

## 参数说明

- `action`: 操作类型（list/get/create/update/delete）
- `id`: 部门ID（用于 get/update/delete）
- `name`: 部门名称
- `code`: 部门代码
- `description`: 部门描述
- `parent_id`: 上级部门ID

## 返回值

返回 JSON 格式的操作结果，包含 success 状态和 data 数据。
