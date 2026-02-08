# Skill 管理 API 文档

## 概述

本文档描述了 Skill 可视化管理系统的后端 API 接口。所有接口的基础路径为 `/api/skills`。

**版本**: 1.0.0  
**更新日期**: 2026-02-08

---

## API 端点列表

### 1. 获取技能列表

**端点**: `GET /api/skills`

**描述**: 获取技能列表，支持搜索、分页和排序功能。

**查询参数**:
- `search` (string, 可选): 搜索关键词，匹配技能名称、描述或 ID
- `page` (number, 可选, 默认: 1): 页码
- `limit` (number, 可选, 默认: 20): 每页数量
- `sortBy` (string, 可选, 默认: 'name'): 排序字段，可选值: `name`, `id`
- `sortOrder` (string, 可选, 默认: 'asc'): 排序方向，可选值: `asc`, `desc`

**响应示例**:
```json
{
  "status": "success",
  "data": {
    "skills": [
      {
        "id": "example-skill",
        "name": "示例技能",
        "description": "这是一个示例技能"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 50,
      "totalPages": 3,
      "hasNext": true,
      "hasPrev": false
    }
  }
}
```

**性能要求**: 响应时间 < 500ms

---

### 2. 获取技能详情

**端点**: `GET /api/skills/:id`

**描述**: 获取单个技能的完整详情，包括元数据、内容、脚本和示例。

**路径参数**:
- `id` (string, 必需): 技能 ID

**响应示例**:
```json
{
  "status": "success",
  "data": {
    "id": "example-skill",
    "metadata": {
      "name": "示例技能",
      "description": "这是一个示例技能",
      "version": "1.0.0",
      "author": "作者名称",
      "params": {
        "type": "object",
        "properties": {
          "input": {
            "type": "string",
            "description": "输入参数"
          }
        },
        "required": ["input"]
      }
    },
    "content": "# 示例技能\n\n这是技能的详细说明...",
    "script": "export async function execute(params: any) { ... }",
    "scriptPath": "/path/to/script.ts",
    "examples": ["example1.json", "example2.json"],
    "hasExamples": true
  }
}
```

---

### 3. 验证技能定义

**端点**: `POST /api/skills/validate`

**描述**: 验证技能的 YAML frontmatter 和 TypeScript 脚本格式。

**请求体**:
```json
{
  "metadata": "name: 示例技能\ndescription: 描述",
  "script": "export async function execute(params: any) { ... }"
}
```

**响应示例**:
```json
{
  "status": "success",
  "data": {
    "valid": true,
    "errors": [],
    "warnings": [
      {
        "field": "script",
        "message": "未提供脚本内容"
      }
    ]
  }
}
```

**验证内容**:
- YAML frontmatter 格式
- 必需字段（name, description）
- 参数 Schema 格式
- TypeScript 基本语法（括号匹配、execute 函数存在）

---

### 4. 创建新技能

**端点**: `POST /api/skills`

**描述**: 创建新的技能，支持从模板创建或空白创建。

**请求体**:
```json
{
  "id": "my-new-skill",
  "name": "我的新技能",
  "description": "技能描述",
  "template": "basic",
  "metadata": {
    "version": "1.0.0",
    "author": "作者名称"
  },
  "script": "export async function execute(params: any) { ... }"
}
```

**字段说明**:
- `id` (string, 必需): 技能 ID，必须是 kebab-case 格式
- `name` (string, 必需): 技能名称
- `description` (string, 必需): 技能描述
- `template` (string, 可选): 模板名称，可选值: `basic`（默认为空白模板）
- `metadata` (object, 可选): 额外的元数据
- `script` (string, 可选): 脚本内容，如果不提供则使用模板

**响应示例**:
```json
{
  "status": "success",
  "message": "技能创建成功",
  "data": {
    "id": "my-new-skill",
    "name": "我的新技能",
    "description": "技能描述",
    "path": "/path/to/skills/my-new-skill"
  }
}
```

**错误响应**:
- `400`: 缺少必需字段或 ID 格式错误
- `409`: Skill ID 已存在

---

### 5. 更新技能

**端点**: `PUT /api/skills/:id`

**描述**: 更新技能信息，实现事务性保存（失败时自动回滚）。

**路径参数**:
- `id` (string, 必需): 技能 ID

**请求体**:
```json
{
  "metadata": "name: 更新后的名称\ndescription: 更新后的描述",
  "content": "# 更新后的内容\n\n...",
  "script": "export async function execute(params: any) { ... }"
}
```

**字段说明**:
- `metadata` (string, 可选): YAML frontmatter 内容
- `content` (string, 可选): SKILL.md 正文内容
- `script` (string, 可选): process.ts 脚本内容

**响应示例**:
```json
{
  "status": "success",
  "message": "技能更新成功"
}
```

**事务性保证**:
1. 先写入文件系统
2. 文件系统成功后更新数据库缓存
3. 任一失败则回滚文件系统

---

### 6. 删除技能

**端点**: `DELETE /api/skills/:id`

**描述**: 软删除技能，将技能目录移动到 `.trash` 目录。

**路径参数**:
- `id` (string, 必需): 技能 ID

**响应示例**:
```json
{
  "status": "success",
  "message": "技能删除成功",
  "data": {
    "id": "example-skill",
    "name": "示例技能",
    "trashPath": "/path/to/skills/.trash/example-skill_1234567890"
  }
}
```

**删除流程**:
1. 将技能目录移动到 `.trash` 目录（带时间戳）
2. 从数据库缓存中移除
3. 返回删除确认信息

---

### 7. 测试技能执行

**端点**: `POST /api/skills/:id/test`

**描述**: 测试技能执行，返回执行结果和耗时，并记录测试历史。

**路径参数**:
- `id` (string, 必需): 技能 ID

**请求体**:
```json
{
  "params": {
    "input": "测试输入"
  }
}
```

**响应示例**:
```json
{
  "status": "success",
  "data": {
    "success": true,
    "output": {
      "result": "执行结果"
    },
    "error": null,
    "duration": 123,
    "timestamp": "2026-02-08T10:30:00.000Z"
  }
}
```

**功能特性**:
- 参数验证（如果技能定义了参数 Schema）
- 执行耗时统计
- 测试历史记录（保存到数据库）

---

### 8. 刷新技能缓存

**端点**: `POST /api/skills/refresh`

**描述**: 从文件系统重新扫描所有技能并更新数据库缓存。

**响应示例**:
```json
{
  "status": "success",
  "message": "技能缓存刷新成功",
  "data": {
    "skills": [...],
    "count": 10
  }
}
```

---

### 9. 获取缓存统计

**端点**: `GET /api/skills/stats`

**描述**: 获取技能缓存的统计信息。

**响应示例**:
```json
{
  "status": "success",
  "data": {
    "total": 10,
    "lastUpdated": "2026-02-08T10:30:00.000Z"
  }
}
```

---

### 10. 清空缓存

**端点**: `POST /api/skills/clear`

**描述**: 清空数据库中的所有技能缓存记录。

**响应示例**:
```json
{
  "status": "success",
  "message": "技能缓存已清空"
}
```

---

### 11. 导入技能

**端点**: `POST /api/skills/import`

**描述**: 从指定文件夹导入技能。

**请求体**:
```json
{
  "path": "/path/to/skills"
}
```

**响应示例**:
```json
{
  "status": "success",
  "message": "技能导入成功",
  "data": {
    "success": true,
    "totalFound": 10,
    "validCount": 8,
    "invalidCount": 2,
    "duration": 1234,
    "validSkills": [...],
    "invalidSkills": [...]
  }
}
```

---

### 12. 获取导入统计

**端点**: `POST /api/skills/import/stats`

**描述**: 获取指定文件夹的技能统计信息（不执行导入）。

**请求体**:
```json
{
  "path": "/path/to/skills"
}
```

**响应示例**:
```json
{
  "status": "success",
  "data": {
    "totalFolders": 15,
    "skillFolders": 10,
    "totalFiles": 50,
    "path": "/path/to/skills"
  }
}
```

---

## 错误响应格式

所有错误响应遵循统一格式：

```json
{
  "status": "error",
  "message": "错误描述",
  "error": "详细错误信息"
}
```

**常见 HTTP 状态码**:
- `200`: 成功
- `201`: 创建成功
- `400`: 请求参数错误
- `404`: 资源不存在
- `409`: 资源冲突（如 ID 已存在）
- `500`: 服务器内部错误

---

## 数据模型

### SkillBrief（技能简要信息）

```typescript
interface SkillBrief {
  id: string;
  name: string;
  description: string;
}
```

### SkillMetadata（技能元数据）

```typescript
interface SkillMetadata {
  name: string;
  description: string;
  version?: string;
  author?: string;
  params?: ParameterSchema;
}
```

### ParameterSchema（参数 Schema）

```typescript
interface ParameterSchema {
  type: 'object';
  properties: Record<string, PropertySchema>;
  required?: string[];
}

interface PropertySchema {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'enum';
  title?: string;
  description?: string;
  default?: any;
  // 字符串约束
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: 'email' | 'uri' | 'date' | 'date-time' | 'uuid';
  // 数字约束
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  // 数组约束
  items?: PropertySchema;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  // 枚举值
  enum?: any[];
  // 对象嵌套
  properties?: Record<string, PropertySchema>;
}
```

---

## 使用示例

### 示例 1：搜索技能

```bash
curl "http://localhost:3000/api/skills?search=example&page=1&limit=10&sortBy=name&sortOrder=asc"
```

### 示例 2：创建技能

```bash
curl -X POST http://localhost:3000/api/skills \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my-skill",
    "name": "我的技能",
    "description": "技能描述",
    "template": "basic"
  }'
```

### 示例 3：测试技能

```bash
curl -X POST http://localhost:3000/api/skills/my-skill/test \
  -H "Content-Type: application/json" \
  -d '{
    "params": {
      "input": "测试数据"
    }
  }'
```

---

## 注意事项

1. **数据一致性**: 文件系统是唯一数据源（Single Source of Truth），数据库仅作为性能缓存
2. **事务性**: 更新操作保证事务性，失败时自动回滚
3. **软删除**: 删除操作不会永久删除文件，而是移动到 `.trash` 目录
4. **性能**: 列表接口优先从缓存读取，确保 500ms 内响应
5. **参数验证**: 如果技能定义了参数 Schema，测试时会自动验证参数

---

## 更新日志

### 2026-02-08
- 初始版本
- 实现了 12 个核心 API 端点
- 支持搜索、分页、排序
- 支持参数 Schema 验证
- 实现事务性保存和软删除
