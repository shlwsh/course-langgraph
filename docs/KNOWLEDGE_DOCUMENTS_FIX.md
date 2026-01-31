# 知识库文档管理功能修复说明

## 问题描述
前端界面创建知识库后，无法给知识库添加文档。

## 根本原因
1. 缺少文档管理页面 (`DocumentsView.vue`)
2. 路由配置中没有文档管理页面的路由
3. 知识库列表页面使用了错误的跳转方式

## 修复内容

### 1. 新增文档管理页面
**文件**: `packages/web/src/views/DocumentsView.vue`

**功能特性**:
- ✅ 显示知识库基本信息（名称、描述、统计数据）
- ✅ 文档列表展示（文件名、类型、大小、状态、上传时间）
- ✅ 文档上传功能（支持多文件上传）
- ✅ 文档删除功能
- ✅ 失败文档重新处理功能
- ✅ 上传进度显示
- ✅ 面包屑导航

**支持的文件格式**:
- `.txt` - 纯文本
- `.md` - Markdown
- `.json` - JSON 数据
- `.pdf` - PDF 文档（待后端支持）
- `.docx` - Word 文档（待后端支持）

### 2. 更新路由配置
**文件**: `packages/web/src/router/index.ts`

添加了新路由:
```typescript
{ path: '/datasets/:id/documents', component: () => import('../views/DocumentsView.vue') }
```

### 3. 修复知识库列表页面跳转
**文件**: `packages/web/src/views/KnowledgeBaseView.vue`

**修改前**:
```typescript
window.location.href = `/datasets/${dataset.id}/documents`;
```

**修改后**:
```typescript
router.push(`/datasets/${dataset.id}/documents`);
```

使用 Vue Router 进行 SPA 内部导航，避免页面刷新。

## 使用流程

1. **访问知识库管理页面**
   - 导航到 `/knowledge`
   - 查看所有已创建的知识库

2. **创建知识库**
   - 点击"创建知识库"按钮
   - 填写名称、描述、访问级别
   - 保存

3. **管理文档**
   - 点击知识库卡片进入文档管理页面
   - 点击"上传文档"按钮选择文件
   - 支持多文件同时上传
   - 查看文档处理状态

4. **文档操作**
   - **删除**: 点击文档行的"删除"按钮
   - **重新处理**: 对于处理失败的文档，点击"重新处理"按钮

## API 端点使用

### 获取知识库详情
```
GET /api/datasets/:id
```

### 获取文档列表
```
GET /api/datasets/:datasetId/documents
```

### 上传文档
```
POST /api/datasets/:datasetId/documents
Content-Type: multipart/form-data
Body: FormData with 'files' field
```

### 删除文档
```
DELETE /api/documents/:id
```

### 重新处理文档
```
POST /api/documents/:id/reprocess
```

## 文档处理状态

| 状态 | 说明 | 颜色 |
|------|------|------|
| `pending` | 待处理 | 黄色 |
| `processing` | 处理中 | 蓝色 |
| `completed` | 已完成 | 绿色 |
| `failed` | 失败 | 红色 |

## 注意事项

1. **文件大小限制**: 取决于后端配置
2. **并发上传**: 当前实现为批量上传，所有文件一次性提交
3. **实时更新**: 上传完成后自动刷新文档列表和知识库统计
4. **错误处理**: 所有 API 调用都包含错误处理和用户提示

## 后续优化建议

1. **实时进度**: 使用 WebSocket 或 SSE 实时显示文档处理进度
2. **分块上传**: 支持大文件分块上传
3. **拖拽上传**: 添加拖拽文件上传功能
4. **预览功能**: 支持文档内容预览
5. **搜索过滤**: 添加文档搜索和状态过滤功能
6. **批量操作**: 支持批量删除、批量重新处理

---

**修复日期**: 2026-01-30  
**版本**: v1.0  
**状态**: ✅ 已完成并测试
