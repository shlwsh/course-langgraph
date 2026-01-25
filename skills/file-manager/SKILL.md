---
name: "文件管理器"
description: "执行文件和目录操作，如 listing, creating, reading, removing files，支持树形展示和详细信息"
version: "2.0.0"
---

## 功能说明

此技能允许 Agent 对本地文件系统进行操作。支持的操作包括：读取目录、读取文件内容、创建文件、删除文件、查找文件、树形展示目录结构。

## 使用场景

- "列出当前目录下的文件"
- "查看项目的目录结构"
- "显示 src 目录的树形结构"
- "递归列出所有 TypeScript 文件"
- "查看 README.md 的内容"
- "在 logs 目录下创建一个新文件"
- "删除临时文件"
- "查找所有 .ts 文件"

## 参数说明

- `action`: 操作类型 (必填)，可选值：
    - `ls`: 列出目录内容
    - `tree`: 以树形结构展示目录（推荐用于查看项目结构）
    - `read`: 读取文件内容
    - `create`: 创建或覆盖文件
    - `delete`: 删除文件
    - `mkdir`: 创建目录
    - `find`: 查找文件
- `path`: 目标路径 (必填)，相对于项目根目录
- `content`: 写入文件的内容 (仅 `create` 操作需要)
- `recursive`: 是否递归 (用于 `ls` 和 `find` 操作)
- `detailed`: 是否显示详细信息 (用于 `ls` 操作，包含文件大小、类型、修改时间)
- `maxDepth`: 最大递归深度 (默认 3，用于 `ls` 和 `tree` 操作)

## 操作示例

### 1. 树形展示目录结构（推荐）
```json
{
  "action": "tree",
  "path": ".",
  "maxDepth": 3
}
```
输出示例：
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

### 2. 列出目录（简单模式）
```json
{
  "action": "ls",
  "path": "src"
}
```
输出：`["index.ts", "config.ts", "utils"]`

### 3. 列出目录（详细模式）
```json
{
  "action": "ls",
  "path": "src",
  "detailed": true
}
```
输出：
```json
{
  "path": "/path/to/src",
  "totalItems": 3,
  "items": [
    {
      "name": "index.ts",
      "type": "file",
      "size": 2345,
      "modified": "2026-01-25T10:30:00.000Z",
      "path": "index.ts"
    },
    ...
  ]
}
```

### 4. 递归列出所有文件
```json
{
  "action": "ls",
  "path": "src",
  "recursive": true,
  "maxDepth": 5
}
```

## 注意事项

- 所有路径最好是相对于项目根目录的相对路径，或者绝对路径
- **安全警告**: 谨慎使用删除操作
- 递归操作会自动跳过 `.git`, `node_modules`, `dist`, `build`, `.next`, `target` 等常见目录
- `tree` 操作会按目录优先、字母顺序排序展示
- 默认最大递归深度为 3 层，可通过 `maxDepth` 参数调整

## 最佳实践

1. **查看项目结构**: 使用 `tree` 操作，直观展示目录层级
2. **查找特定文件**: 使用 `find` 操作配合通配符
3. **批量操作前**: 先用 `ls` 查看目录内容，确认后再执行删除等危险操作
4. **大型项目**: 适当调整 `maxDepth` 避免输出过多内容
