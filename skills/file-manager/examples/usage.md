# 文件管理器技能使用示例

## 示例 1: 查看项目目录结构

**用户请求**: "显示当前项目的目录结构"

**Agent 调用**:
```json
{
  "skill": "file-manager",
  "params": {
    "action": "tree",
    "path": ".",
    "maxDepth": 3
  }
}
```

**返回结果**:
```
my-langgraph-app/
├── packages/
│   ├── api/
│   │   ├── src/
│   │   └── package.json (1.2KB)
│   └── web/
│       ├── src/
│       └── package.json (1.5KB)
├── skills/
│   ├── file-manager/
│   ├── log-viewer/
│   └── system-monitor/
├── package.json (2.1KB)
└── README.md (4.5KB)
```

## 示例 2: 列出特定目录的详细信息

**用户请求**: "查看 src 目录下有哪些文件，显示详细信息"

**Agent 调用**:
```json
{
  "skill": "file-manager",
  "params": {
    "action": "ls",
    "path": "packages/agent-service/src",
    "detailed": true
  }
}
```

**返回结果**:
```json
{
  "path": "/path/to/packages/agent-service/src",
  "totalItems": 5,
  "items": [
    {
      "name": "index.ts",
      "type": "file",
      "size": 3456,
      "modified": "2026-01-25T10:30:00.000Z",
      "path": "index.ts"
    },
    {
      "name": "routes",
      "type": "directory",
      "modified": "2026-01-25T09:15:00.000Z",
      "path": "routes"
    },
    {
      "name": "config.ts",
      "type": "file",
      "size": 1234,
      "modified": "2026-01-24T16:20:00.000Z",
      "path": "config.ts"
    }
  ]
}
```

## 示例 3: 递归查找所有 TypeScript 文件

**用户请求**: "找出项目中所有的 TypeScript 文件"

**Agent 调用**:
```json
{
  "skill": "file-manager",
  "params": {
    "action": "ls",
    "path": ".",
    "recursive": true,
    "maxDepth": 5
  }
}
```

然后 Agent 可以过滤出 `.ts` 文件。

## 示例 4: 查看特定目录的树形结构

**用户请求**: "显示 skills 目录的结构"

**Agent 调用**:
```json
{
  "skill": "file-manager",
  "params": {
    "action": "tree",
    "path": "skills",
    "maxDepth": 2
  }
}
```

**返回结果**:
```
skills/
├── file-manager/
│   ├── scripts/
│   ├── examples/
│   └── SKILL.md (2.3KB)
├── log-viewer/
│   ├── scripts/
│   └── SKILL.md (1.8KB)
└── system-monitor/
    ├── scripts/
    └── SKILL.md (1.5KB)
```

## 示例 5: 简单列出目录内容

**用户请求**: "列出当前目录下的文件和文件夹"

**Agent 调用**:
```json
{
  "skill": "file-manager",
  "params": {
    "action": "ls",
    "path": "."
  }
}
```

**返回结果**:
```json
["packages", "skills", "scripts", "docs", "package.json", "README.md", "tsconfig.json"]
```

## 使用建议

1. **查看项目结构**: 优先使用 `tree` 操作，输出更直观
2. **需要详细信息**: 使用 `ls` + `detailed: true`
3. **大型项目**: 适当限制 `maxDepth` 避免输出过多
4. **特定目录**: 指定具体的 `path` 参数，避免扫描整个项目
