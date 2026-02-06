# 内置技能参考文档

本文档详细介绍系统中所有内置技能的功能、参数、使用方法和示例。

## 目录

1. [file-manager - 文件管理器](#1-file-manager---文件管理器)
2. [log-viewer - 日志查看器](#2-log-viewer---日志查看器)
3. [db-departments - 部门管理](#3-db-departments---部门管理)
4. [system-monitor - 系统监控](#4-system-monitor---系统监控)
5. [example-skill - 示例技能](#5-example-skill---示例技能)

---

## 1. file-manager - 文件管理器

### 概述

文件管理器提供全面的文件系统操作功能，支持目录浏览、文件读写、树形展示等操作。

**版本**: 2.0.0  
**作者**: TraeWork Team

### 功能特性

- ✅ 目录列表（简单/详细/递归模式）
- ✅ 树形结构展示
- ✅ 文件内容读取
- ✅ 文件创建和写入
- ✅ 文件和目录删除
- ✅ 目录创建
- ✅ 文件查找
- ✅ 自动过滤常见忽略目录

### 参数说明

```typescript
interface FileManagerParams {
    action: 'ls' | 'read' | 'create' | 'delete' | 'mkdir' | 'find' | 'tree';
    path: string;
    content?: string;      // 仅 create 需要
    recursive?: boolean;   // ls 和 find 使用
    detailed?: boolean;    // ls 使用
    maxDepth?: number;     // 默认 3
}
```

| 参数 | 类型 | 必需 | 默认值 | 说明 |
|------|------|------|--------|------|
| action | string | ✅ | - | 操作类型 |
| path | string | ✅ | - | 目标路径（相对于项目根目录） |
| content | string | ❌ | - | 文件内容（仅 create 操作） |
| recursive | boolean | ❌ | false | 是否递归 |
| detailed | boolean | ❌ | false | 是否显示详细信息 |
| maxDepth | number | ❌ | 3 | 最大递归深度（1-10） |

### 操作类型详解

#### 1. ls - 列出目录

**简单模式**：
```json
{
  "action": "ls",
  "path": "src"
}
```

返回：
```json
{
  "success": true,
  "data": ["index.ts", "config.ts", "utils"]
}
```

**详细模式**：
```json
{
  "action": "ls",
  "path": "src",
  "detailed": true
}
```

返回：
```json
{
  "success": true,
  "data": {
    "path": "/path/to/src",
    "totalItems": 3,
    "items": [
      {
        "name": "index.ts",
        "type": "file",
        "size": 2345,
        "modified": "2026-01-25T10:30:00.000Z",
        "path": "index.ts"
      }
    ]
  }
}
```

**递归模式**：
```json
{
  "action": "ls",
  "path": "src",
  "recursive": true,
  "maxDepth": 5
}
```

#### 2. tree - 树形展示

```json
{
  "action": "tree",
  "path": ".",
  "maxDepth": 3
}
```

返回：
```
my-project/
├── src/
│   ├── index.ts (2.3KB)
│   ├── config.ts (1.1KB)
│   └── utils/
│       ├── helper.ts (856B)
│       └── logger.ts (1.5KB)
├── package.json (1.2KB)
└── README.md (3.4KB)
```

#### 3. read - 读取文件

```json
{
  "action": "read",
  "path": "README.md"
}
```

返回：
```json
{
  "success": true,
  "data": "# My Project\n\nProject description..."
}
```

#### 4. create - 创建文件

```json
{
  "action": "create",
  "path": "logs/test.log",
  "content": "Log entry 1\nLog entry 2"
}
```

返回：
```json
{
  "success": true,
  "data": "File created at /path/to/logs/test.log"
}
```

#### 5. delete - 删除文件/目录

```json
{
  "action": "delete",
  "path": "temp/cache"
}
```

返回：
```json
{
  "success": true,
  "data": "Deleted /path/to/temp/cache"
}
```

⚠️ **警告**：删除操作不可恢复，请谨慎使用。

#### 6. mkdir - 创建目录

```json
{
  "action": "mkdir",
  "path": "logs/archive"
}
```

返回：
```json
{
  "success": true,
  "data": "Directory created at /path/to/logs/archive"
}
```

#### 7. find - 查找文件

```json
{
  "action": "find",
  "path": "src",
  "content": "*.ts",
  "recursive": true
}
```

返回：
```json
{
  "success": true,
  "data": [
    "src/index.ts",
    "src/config.ts",
    "src/utils/helper.ts"
  ]
}
```

### 使用场景

**自然语言触发示例**：
- "列出当前目录下的文件"
- "查看项目的目录结构"
- "显示 src 目录的树形结构"
- "递归列出所有 TypeScript 文件"
- "查看 README.md 的内容"
- "在 logs 目录下创建一个新文件"
- "删除临时文件"
- "查找所有 .ts 文件"

### 安全特性

- ✅ 路径安全检查（防止目录遍历）
- ✅ 自动过滤敏感目录（.git, node_modules 等）
- ✅ 递归深度限制（最大 10 层）
- ✅ 错误安全处理

### 注意事项

1. 所有路径相对于项目根目录
2. 删除操作不可恢复
3. 递归操作会跳过常见忽略目录
4. 树形展示按目录优先、字母顺序排序

---

## 2. log-viewer - 日志查看器

### 概述

日志查看器用于读取和分析项目日志文件，支持行数限制和关键词过滤。

**版本**: 1.0.0  
**作者**: TraeWork Team

### 功能特性

- ✅ 读取最后 N 行日志
- ✅ 关键词过滤
- ✅ 自动格式化输出

### 参数说明

```typescript
interface LogViewerParams {
    lines?: number;    // 默认 50
    filter?: string;   // 过滤关键词
}
```

| 参数 | 类型 | 必需 | 默认值 | 说明 |
|------|------|------|--------|------|
| lines | number | ❌ | 50 | 要读取的日志行数 |
| filter | string | ❌ | - | 过滤关键词 |

### 使用示例

#### 基本用法

```json
{
  "lines": 20
}
```

返回最后 20 行日志。

#### 关键词过滤

```json
{
  "lines": 100,
  "filter": "ERROR"
}
```

返回最后 100 行中包含 "ERROR" 的日志。

### 使用场景

**自然语言触发示例**：
- "查看最近的日志"
- "显示最后 10 条日志"
- "查看包含错误的日志"
- "显示最近 50 条系统日志"

### 日志格式

系统日志采用 JSON 格式：

```json
{
  "level": "info",
  "timestamp": "2026-01-26T10:30:00.000Z",
  "message": "Server started",
  "context": {
    "port": 3000
  }
}
```

### 注意事项

1. 日志文件位置：`packages/agent-service/logs/app.log`
2. 如果日志文件不存在，会返回错误提示
3. 大型日志文件可能需要较长读取时间

---

## 3. db-departments - 部门管理

### 概述

部门管理技能通过调用 Rust 编写的本地数据库工具，提供组织架构的 CRUD 操作。

**版本**: 1.0.0  
**作者**: TraeWork Team

### 功能特性

- ✅ 查询所有部门
- ✅ 查询单个部门详情
- ✅ 创建新部门
- ✅ 更新部门信息
- ✅ 删除部门
- ✅ 初始化数据库

### 参数说明

```typescript
interface DepartmentParams {
    action?: 'list' | 'get' | 'create' | 'update' | 'delete' | 'init';
    id?: number;
    name?: string;
    code?: string;
    description?: string;
    parent_id?: number;
}
```

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| action | string | ❌ | 操作类型（默认 list） |
| id | number | ❌ | 部门 ID（get/update/delete 需要） |
| name | string | ❌ | 部门名称（create/update 需要） |
| code | string | ❌ | 部门代码 |
| description | string | ❌ | 部门描述 |
| parent_id | number | ❌ | 上级部门 ID |

### 操作类型详解

#### 1. list - 查询所有部门

```json
{
  "action": "list"
}
```

返回：
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "技术部",
      "code": "TECH",
      "description": "技术研发部门",
      "parent_id": null
    },
    {
      "id": 2,
      "name": "前端组",
      "code": "FE",
      "description": "前端开发组",
      "parent_id": 1
    }
  ]
}
```

#### 2. get - 查询单个部门

```json
{
  "action": "get",
  "id": 1
}
```

返回：
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "技术部",
    "code": "TECH",
    "description": "技术研发部门",
    "parent_id": null
  }
}
```

#### 3. create - 创建部门

```json
{
  "action": "create",
  "name": "财务部",
  "code": "FIN",
  "description": "财务管理部门"
}
```

返回：
```json
{
  "success": true,
  "data": {
    "id": 3,
    "name": "财务部",
    "code": "FIN",
    "description": "财务管理部门",
    "parent_id": null
  }
}
```

#### 4. update - 更新部门

```json
{
  "action": "update",
  "id": 3,
  "description": "财务与审计部门"
}
```

返回：
```json
{
  "success": true,
  "data": {
    "id": 3,
    "name": "财务部",
    "code": "FIN",
    "description": "财务与审计部门",
    "parent_id": null
  }
}
```

#### 5. delete - 删除部门

```json
{
  "action": "delete",
  "id": 3
}
```

返回：
```json
{
  "success": true,
  "data": "Department deleted successfully"
}
```

#### 6. init - 初始化数据库

```json
{
  "action": "init"
}
```

创建数据库表结构并插入示例数据。

### 使用场景

**自然语言触发示例**：
- "列出所有部门"
- "查询技术部的信息"
- "创建一个财务部"
- "修改部门 3 的描述"
- "删除部门 5"
- "初始化部门数据库"

### 技术实现

部门管理技能调用 Rust 工具：`tools/db-departments/target/release/db-departments`

数据库文件：`tools/db-departments/departments.db`（SQLite）

### 注意事项

1. 删除部门前请确认没有子部门
2. 部门代码应唯一
3. 首次使用需要执行 init 操作

---

## 4. system-monitor - 系统监控

### 概述

系统监控技能提供实时的系统资源使用情况查询。

**版本**: 1.0.0  
**作者**: TraeWork Team

### 功能特性

- ✅ CPU 使用率
- ✅ 内存使用情况
- ✅ 磁盘使用情况
- ✅ 综合系统状态

### 参数说明

```typescript
interface SystemMonitorParams {
    metric?: 'cpu' | 'memory' | 'disk' | 'all';
}
```

| 参数 | 类型 | 必需 | 默认值 | 说明 |
|------|------|------|--------|------|
| metric | string | ❌ | 'all' | 要查询的指标类型 |

### 使用示例

#### 查询所有指标

```json
{
  "metric": "all"
}
```

返回：
```json
{
  "success": true,
  "data": {
    "cpu": {
      "usage": 45.2,
      "cores": 8
    },
    "memory": {
      "total": 16384,
      "used": 8192,
      "free": 8192,
      "usage": 50.0
    },
    "disk": {
      "total": 512000,
      "used": 256000,
      "free": 256000,
      "usage": 50.0
    }
  }
}
```

#### 查询单个指标

```json
{
  "metric": "cpu"
}
```

返回：
```json
{
  "success": true,
  "data": {
    "usage": 45.2,
    "cores": 8
  }
}
```

### 使用场景

**自然语言触发示例**：
- "查看系统状态"
- "显示 CPU 使用率"
- "查看内存使用情况"
- "磁盘空间还有多少"
- "系统资源使用情况"

### 指标说明

- **CPU**：
  - `usage`: 使用率百分比
  - `cores`: CPU 核心数

- **Memory**：
  - `total`: 总内存（MB）
  - `used`: 已用内存（MB）
  - `free`: 可用内存（MB）
  - `usage`: 使用率百分比

- **Disk**：
  - `total`: 总磁盘空间（MB）
  - `used`: 已用空间（MB）
  - `free`: 可用空间（MB）
  - `usage`: 使用率百分比

### 注意事项

1. 指标为实时数据
2. 磁盘指标为项目所在分区的数据
3. 高负载时查询可能略有延迟

---

## 5. example-skill - 示例技能

### 概述

示例技能用于演示技能系统的基本结构和使用方法，适合作为开发新技能的模板。

**版本**: 1.0.0  
**作者**: Agent System

### 功能特性

- ✅ 简单的输入输出示例
- ✅ 基本的参数处理
- ✅ 标准的返回格式

### 参数说明

```typescript
interface ExampleSkillParams {
    input: string;
}
```

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| input | string | ✅ | 输入数据 |

### 使用示例

```json
{
  "input": "test data"
}
```

返回：
```json
{
  "success": true,
  "data": "Processed: test data"
}
```

### 使用场景

**自然语言触发示例**：
- "使用示例技能处理数据"
- "执行示例技能"

### 技术细节

此技能通过 `scripts/process.ts` 实现核心逻辑，展示了：
- 参数接口定义
- 基本的输入验证
- 统一的返回格式
- 错误处理机制

### 开发参考

开发新技能时，可以参考此示例的结构：

```typescript
export interface SkillParams {
    input: string;
}

export async function execute(params: SkillParams) {
    try {
        // 参数验证
        if (!params.input) {
            return {
                success: false,
                error: "Missing input parameter"
            };
        }
        
        // 业务逻辑
        const result = `Processed: ${params.input}`;
        
        // 返回结果
        return {
            success: true,
            data: result
        };
    } catch (error: any) {
        return {
            success: false,
            error: error.message
        };
    }
}
```

---

## 附录

### A. 通用返回格式

所有技能遵循统一的返回格式：

```typescript
interface SkillResult {
    success: boolean;      // 执行是否成功
    data?: any;            // 成功时的数据
    error?: string;        // 失败时的错误信息
    warning?: string;      // 警告信息（可选）
}
```

### B. 错误代码

常见错误及其含义：

| 错误信息 | 含义 | 解决方案 |
|---------|------|----------|
| Missing parameter: xxx | 缺少必需参数 | 检查参数是否完整 |
| Invalid parameter type | 参数类型错误 | 检查参数类型 |
| File not found | 文件不存在 | 检查文件路径 |
| Permission denied | 权限不足 | 检查文件权限 |
| Operation failed | 操作失败 | 查看详细日志 |

### C. 性能指标

各技能的典型性能指标：

| 技能 | 平均响应时间 | 内存占用 |
|------|-------------|---------|
| file-manager (ls) | 10-50ms | < 10MB |
| file-manager (tree) | 50-200ms | < 20MB |
| log-viewer | 20-100ms | < 5MB |
| db-departments | 5-20ms | < 5MB |
| system-monitor | 10-30ms | < 5MB |

### D. 相关文档

- [架构设计](./01-architecture.md)
- [开发指南](./02-development-guide.md)
- [安全机制](./03-security.md)
- [最佳实践](./04-best-practices.md)

---

**维护者**: TraeWork Team  
**最后更新**: 2026-01-26
