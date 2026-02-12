---
name: 部门管理与SQL查询
description: 查询、新增、修改、删除数据库中的部门信息，支持动态SQL查询
version: 2.0.1
author: sys
---

## 功能说明

此技能用于管理 personnel_db 数据库中的部门信息，支持完整的 CRUD 操作和动态 SQL 查询。

## 核心能力

### 1. 部门管理（CRUD）

- 查询所有部门列表
- 查询单个部门详情
- 创建新部门
- 更新部门信息
- 删除部门

### 2. 动态 SQL 查询

- 执行自定义 SELECT 查询
- 支持复杂的数据分析和统计
- 自动格式化查询结果为表格

## 使用场景

### 基础部门管理

- "查看所有部门"
- "列出部门信息"
- "查询ID为1的部门详情"
- "新增一个名为研发部的部门"
- "创建部门：市场部，代码为 MKT，描述为市场营销部门"
- "修改部门2的名称为技术部"
- "删除ID为5的部门"

### 高级SQL查询

- "查询所有有上级部门的部门"
- "统计每个部门的下级部门数量"
- "查询部门代码包含'R'的所有部门"
- "按创建时间倒序列出最近创建的5个部门"

## 参数说明

### 基础参数

- `action`: 操作类型
  - `list`: 列出所有部门
  - `get`: 查询单个部门
  - `create`: 创建新部门
  - `update`: 更新部门
  - `delete`: 删除部门
  - `query`: 执行自定义SQL查询

### 部门操作参数

- `id`: 部门ID（用于 get/update/delete）
- `name`: 部门名称
- `code`: 部门代码
- `description`: 部门描述
- `parent_id`: 上级部门ID

### SQL查询参数

- `sql`: 自定义SQL查询语句（仅支持SELECT语句）

## 使用示例

### 示例 1：查询所有部门

```json
{
  "action": "list"
}
```

### 示例 2：创建新部门

```json
{
  "action": "create",
  "name": "人力资源部",
  "code": "HR",
  "description": "负责人力资源管理",
  "parent_id": null
}
```

### 示例 3：更新部门信息

```json
{
  "action": "update",
  "id": 1,
  "name": "研发中心",
  "description": "技术研发与创新"
}
```

### 示例 4：自定义SQL查询

```json
{
  "action": "query",
  "sql": "SELECT name, code, COUNT(*) OVER() as total FROM departments WHERE parent_id IS NULL"
}
```

### 示例 5：复杂统计查询

```json
{
  "action": "query",
  "sql": "SELECT d1.name as parent_dept, COUNT(d2.id) as sub_dept_count FROM departments d1 LEFT JOIN departments d2 ON d1.id = d2.parent_id GROUP BY d1.id, d1.name ORDER BY sub_dept_count DESC"
}
```

## 返回值

返回 JSON 格式的操作结果：

```json
{
  "success": true,
  "data": "格式化的结果数据（表格或文本）"
}
```

或错误情况：

```json
{
  "success": false,
  "error": "错误信息"
}
```

## 安全说明

- 自定义SQL查询仅支持 SELECT 语句
- 不支持 INSERT、UPDATE、DELETE、DROP 等修改操作
- 所有数据库操作都会记录日志
- 使用参数化查询防止SQL注入

## 技术实现

- 使用原生 PostgreSQL 连接池
- 支持事件分发（SQL查询事件）
- 自动格式化查询结果为 Markdown 表格
- 完善的错误处理和日志记录