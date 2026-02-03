# 文件管理器技能

一个功能强大的文件系统操作技能，支持目录浏览、文件操作、树形展示等功能。

## 版本

v2.0.0 - 新增树形展示和详细信息功能

## 主要功能

### 1. 树形展示 (tree)
以直观的树形结构展示目录层级，自动显示文件大小。

**特点**:
- 目录优先排序
- 自动跳过常见的忽略目录（node_modules, .git 等）
- 显示文件大小（B, KB, MB, GB）
- 支持自定义递归深度

### 2. 目录列表 (ls)
列出目录内容，支持简单模式和详细模式。

**简单模式**: 返回文件名数组
**详细模式**: 返回包含文件类型、大小、修改时间的详细信息

### 3. 文件操作
- **read**: 读取文件内容
- **create**: 创建或覆盖文件
- **delete**: 删除文件或目录
- **mkdir**: 创建目录
- **find**: 查找文件

## 在 Agent 会话中使用

### 示例对话 1: 查看项目结构

**用户**: "显示当前项目的目录结构"

**Agent 响应**: 
```
我来查看项目的目录结构...

[调用技能: file-manager]
{
  "action": "tree",
  "path": ".",
  "maxDepth": 3
}

项目结构如下：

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

项目包含 2 个主要包（api 和 web），以及多个技能模块。
```

### 示例对话 2: 查看特定目录

**用户**: "看看 skills 目录下有什么"

**Agent 响应**:
```
让我查看 skills 目录的内容...

[调用技能: file-manager]
{
  "action": "ls",
  "path": "skills",
  "detailed": true
}

skills 目录包含以下内容：

📁 db-departments (目录)
📁 example-skill (目录)
📁 file-manager (目录) - 文件管理器技能
📁 log-viewer (目录) - 日志查看器技能
📁 personnel-search (目录)
📁 system-monitor (目录) - 系统监控技能

共 6 个技能模块。
```

### 示例对话 3: 递归查找文件

**用户**: "找出所有的 TypeScript 配置文件"

**Agent 响应**:
```
我来查找项目中的 TypeScript 配置文件...

[调用技能: file-manager]
{
  "action": "find",
  "path": ".",
  "content": "tsconfig*.json",
  "recursive": true
}

找到以下 TypeScript 配置文件：
- ./tsconfig.json
- ./packages/agent-service/tsconfig.json
- ./packages/web/tsconfig.json

共 3 个配置文件。
```

## 技术实现

### 核心功能

1. **安全路径解析**: 所有路径都相对于项目根目录解析
2. **智能过滤**: 自动跳过 `.git`, `node_modules`, `dist` 等目录
3. **格式化输出**: 文件大小自动转换为人类可读格式
4. **错误处理**: 优雅处理无权限访问的文件

### 性能优化

- 默认最大深度限制为 3 层
- 跳过大型依赖目录
- 异步文件操作

## 配置说明

### 默认忽略的目录
```typescript
['.git', 'node_modules', '.DS_Store', 'dist', 'build', '.next', 'target']
```

### 默认参数
- `maxDepth`: 3
- `recursive`: false
- `detailed`: false

## 测试

运行测试脚本：
```bash
bun run skills/file-manager/test.ts
```

## 更新日志

### v2.0.0 (2026-01-25)
- ✨ 新增 `tree` 操作，支持树形展示目录结构
- ✨ 新增 `detailed` 参数，支持显示文件详细信息
- ✨ 新增 `maxDepth` 参数，控制递归深度
- ✨ `ls` 操作支持递归模式
- 🎨 优化输出格式，文件大小自动格式化
- 🔧 自动跳过常见的忽略目录
- 📝 完善文档和使用示例

### v1.0.0
- 基础文件操作功能
