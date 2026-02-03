# 文档管理工具栏优化

## 更新概述

将顶部"文档管理"标题改为功能丰富的工具栏，集成了所有文档操作功能，提供更高效的批量操作体验。

## 主要变更

### 1. 顶部区域改造

#### 旧版
```
┌─────────────────────────────────────────┐
│  知识库 / demo                           │
│  文档管理                                │
└─────────────────────────────────────────┘
```

#### 新版
```
┌─────────────────────────────────────────────────────────────────┐
│  知识库 / demo  │  [上传文档] [批量处理] [批量删除] [下载文档] │ [刷新] [全选] │
└─────────────────────────────────────────────────────────────────┘
```

### 2. 工具栏功能

#### 主要操作按钮

1. **上传文档** (蓝色主按钮)
   - 图标: Upload
   - 功能: 打开文件选择对话框
   - 快捷方式: 点击右侧上传区域

2. **批量处理** (普通按钮)
   - 图标: RefreshCw
   - 功能: 重新处理选中的文档
   - 状态: 未选择文档时禁用
   - 确认: 需要用户确认

3. **批量删除** (红色危险按钮)
   - 图标: Trash2
   - 功能: 删除选中的文档
   - 状态: 未选择文档时禁用
   - 确认: 需要用户确认

4. **下载文档** (普通按钮)
   - 图标: Download
   - 功能: 下载选中的文档
   - 状态: 未选择文档时禁用
   - 行为: 自动触发浏览器下载

#### 辅助操作按钮

5. **刷新** (图标按钮)
   - 图标: RotateCw
   - 功能: 刷新文档列表和知识库信息
   - 提示: "刷新列表"

6. **全选/取消全选** (图标按钮)
   - 图标: CheckSquare / Square
   - 功能: 切换全选状态
   - 提示: "全选" / "取消全选"

### 3. 按钮状态

#### 启用状态
- 正常背景色
- 可点击
- 悬停效果（上移 + 阴影）

#### 禁用状态
- 半透明（opacity: 0.5）
- 不可点击
- 无悬停效果

#### 按钮类型

**主按钮 (btn-primary)**
- 背景: 蓝色 (#58a6ff)
- 文字: 白色
- 用途: 主要操作（上传文档）

**危险按钮 (btn-danger)**
- 背景: 红色半透明
- 文字: 红色 (#ef4444)
- 用途: 删除操作

**普通按钮**
- 背景: 灰色
- 文字: 默认颜色
- 用途: 常规操作

**图标按钮 (btn-icon-only)**
- 只显示图标
- 正方形
- 用途: 辅助操作

## 功能详解

### 1. 上传文档

#### 触发方式
- 点击工具栏"上传文档"按钮
- 点击右侧上传区域
- 拖拽文件到上传区域

#### 流程
1. 打开文件选择对话框
2. 选择一个或多个文件
3. 文件验证（类型、大小、安全扫描）
4. 上传到服务器
5. 建立 SSE 连接监听处理进度
6. 底部显示处理进度

### 2. 批量处理

#### 使用场景
- 文档处理失败，需要重新处理
- 文档已完成，需要更新处理结果
- 批量重新索引文档

#### 流程
1. 选择一个或多个文档（勾选复选框）
2. 点击"批量处理"按钮
3. 确认操作
4. 为每个文档发起重新处理请求
5. 建立 SSE 连接监听进度
6. 底部显示所有文档的处理进度

#### 特点
- 并行处理多个文档
- 实时进度反馈
- 自动刷新文档状态

### 3. 批量删除

#### 使用场景
- 清理无用文档
- 删除错误上传的文档
- 批量管理文档

#### 流程
1. 选择一个或多个文档
2. 点击"批量删除"按钮
3. 确认删除（显示数量）
4. 并行删除所有选中文档
5. 刷新列表和统计信息

#### 安全措施
- 需要用户确认
- 显示删除数量
- 不可撤销警告

### 4. 下载文档

#### 使用场景
- 备份文档
- 导出文档
- 本地查看文档

#### 流程
1. 选择一个或多个文档
2. 点击"下载文档"按钮
3. 自动触发浏览器下载
4. 每个文档间隔 300ms（避免浏览器阻止）

#### 技术实现
```typescript
async function downloadDocuments() {
  for (const docId of selectedDocuments.value) {
    const doc = documents.value.find(d => d.id === docId);
    if (!doc) continue;

    const downloadUrl = `${API_BASE}/documents/${docId}/download`;
    
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = doc.originalFilename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    await new Promise(resolve => setTimeout(resolve, 300));
  }
}
```

### 5. 刷新列表

#### 使用场景
- 查看最新文档状态
- 同步服务器数据
- 更新统计信息

#### 流程
1. 点击刷新按钮
2. 重新加载文档列表
3. 重新加载知识库信息
4. 更新界面显示

### 6. 全选/取消全选

#### 使用场景
- 快速选择所有文档
- 批量操作前的准备
- 快速取消选择

#### 行为
- 未全选时: 选择所有文档
- 已全选时: 取消所有选择
- 图标自动切换

## 视觉设计

### 1. 布局
```css
.top-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 2rem;
  gap: 1rem;
}
```

### 2. 按钮样式
```css
.btn-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  transition: all 0.2s;
}
```

### 3. 悬停效果
```css
.btn-action:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}
```

### 4. 分隔线
```css
.toolbar-divider {
  width: 1px;
  height: 24px;
  background: var(--border);
}
```

## 交互优化

### 1. 按钮禁用逻辑
```typescript
// 需要选择文档的操作
:disabled="selectedDocuments.length === 0"

// 应用于：批量处理、批量删除、下载文档
```

### 2. 确认对话框
```typescript
// 批量处理
if (!confirm(`确定要重新处理选中的 ${count} 个文档吗？`))

// 批量删除
if (!confirm(`确定要删除选中的 ${count} 个文档吗？`))
```

### 3. 操作反馈
```typescript
// 成功提示
alert(`已启动 ${count} 个文档的重新处理`)
alert(`已开始下载 ${count} 个文档`)

// 失败提示
alert('批量重新处理失败')
alert('下载文档失败')
```

## 响应式设计

### 桌面端（> 1200px）
- 所有按钮显示文字 + 图标
- 按钮横向排列
- 充足的间距

### 平板端（768px - 1200px）
- 主要按钮显示文字 + 图标
- 辅助按钮仅显示图标
- 适当的间距

### 移动端（< 768px）
- 所有按钮仅显示图标
- 按钮紧凑排列
- 使用 tooltip 提示

## 键盘快捷键（未来功能）

| 快捷键 | 功能 |
|--------|------|
| Ctrl/Cmd + U | 上传文档 |
| Ctrl/Cmd + R | 批量处理 |
| Ctrl/Cmd + D | 批量删除 |
| Ctrl/Cmd + S | 下载文档 |
| Ctrl/Cmd + A | 全选 |
| F5 | 刷新列表 |

## API 端点

### 下载文档
```
GET /api/documents/:id/download
```

**响应**: 文件流

**Headers**:
- Content-Type: application/octet-stream
- Content-Disposition: attachment; filename="xxx.pdf"

## 性能优化

### 1. 批量操作并行化
```typescript
const promises = selectedDocuments.value.map(id => 
  fetch(`${API_BASE}/documents/${id}/reprocess`, { method: 'POST' })
);
await Promise.all(promises);
```

### 2. 下载间隔控制
```typescript
// 避免浏览器阻止多个下载
await new Promise(resolve => setTimeout(resolve, 300));
```

### 3. 防抖节流
```typescript
// 刷新按钮防抖（未来实现）
const debouncedRefresh = debounce(refreshDocuments, 1000);
```

## 用户体验提升

### 对比

| 功能 | 旧版 | 新版 |
|------|------|------|
| 上传文档 | 右侧卡片 | 工具栏 + 右侧卡片 |
| 批量处理 | ❌ | ✅ |
| 批量删除 | 左侧面板 | 工具栏 |
| 下载文档 | ❌ | ✅ |
| 刷新列表 | 手动刷新页面 | 一键刷新 |
| 全选 | 逐个勾选 | 一键全选 |

### 改进点

1. **操作集中**: 所有操作在顶部工具栏，易于发现
2. **状态清晰**: 按钮禁用状态明确
3. **反馈及时**: 操作后立即提示
4. **效率提升**: 批量操作节省时间
5. **空间优化**: 移除重复的操作按钮

## 未来改进

### 短期（1-2 周）
- [ ] 添加搜索框到工具栏
- [ ] 添加排序下拉菜单
- [ ] 添加筛选按钮
- [ ] 支持键盘快捷键

### 中期（1-2 月）
- [ ] 添加导出功能（CSV/Excel）
- [ ] 添加批量标签功能
- [ ] 添加批量移动功能
- [ ] 添加操作历史记录

### 长期（3-6 月）
- [ ] 自定义工具栏
- [ ] 工具栏布局保存
- [ ] 快捷操作面板
- [ ] 批量编辑元数据

## 相关文件

- `packages/web/src/views/DocumentsView.vue` - 主视图组件
- `packages/agent-service/src/knowledge/api.ts` - 后端 API（需添加下载端点）

## 更新日志

**版本**: 1.2.1  
**日期**: 2026-02-01  
**作者**: AI Assistant  
**状态**: ✅ 已完成

### 变更内容
- ✅ 移除"文档管理"标题
- ✅ 添加功能工具栏
- ✅ 添加上传文档按钮
- ✅ 添加批量处理功能
- ✅ 添加批量删除功能
- ✅ 添加下载文档功能
- ✅ 添加刷新列表按钮
- ✅ 添加全选/取消全选按钮
- ✅ 优化按钮状态和交互
- ✅ 移除左侧面板重复按钮

### 注意事项
- 下载功能需要后端实现 `/api/documents/:id/download` 端点
- 批量操作会并行执行，注意服务器负载
- 下载多个文件时有 300ms 间隔

---

**反馈**: 如有问题或建议，请联系开发团队
