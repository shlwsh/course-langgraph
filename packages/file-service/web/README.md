# 文件服务前端

文件服务的独立前端界面，提供文件管理和 PageIndex 查看功能。

## 技术栈

- Vue 3 + TypeScript
- Element Plus UI 组件库
- Vue Router
- Vite 构建工具

## 功能特性

### 文件管理器
- 文件列表显示（表格视图）
- 文件上传（拖拽上传、点击上传）
- 文件下载
- 文件删除（软删除/硬删除）
- 文件搜索（文件名、类型、大小、日期）
- 分页和排序
- 文件详情查看（元数据、引用计数）

### PageIndex 查看器
- 文档结构树显示
- 节点展开/折叠
- 节点详情显示（标题、内容、层级、路径）
- 语义标签显示
- 结构统计（节点数、层级数）
- 结构导出功能（JSON）

## 开发

### 安装依赖

```bash
bun install
```

### 启动开发服务器

```bash
bun run dev
```

访问 http://localhost:5173

### 构建生产版本

```bash
bun run build
```

### 预览生产构建

```bash
bun run preview
```

## 配置

默认连接到 `http://localhost:8914` 的文件服务后端。

如需修改后端地址，请编辑 `src/api/file-service.ts` 中的 `baseURL`。

## 路由

- `/files` - 文件管理器
- `/pageindex/:id` - PageIndex 查看器

## API 客户端

API 客户端位于 `src/api/file-service.ts`，提供以下方法：

- `uploadFiles()` - 上传文件
- `downloadFile()` - 下载文件
- `deleteFile()` - 删除文件
- `searchFiles()` - 搜索文件
- `getMetadata()` - 获取文件元数据
- `getStructure()` - 获取文档结构

所有方法都实现了自动重试机制（最多 3 次）。
