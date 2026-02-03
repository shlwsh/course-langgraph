# 知识库检索实时进度 - 快速参考

## 🚀 快速开始

### 1. 启动服务
```bash
bun run dev
```

### 2. 访问页面
打开浏览器 → 知识库检索页面

### 3. 执行搜索
输入关键词 → 选择知识库 → 点击搜索

## 📊 进度阶段

| 阶段 | 说明 | 典型耗时 |
|------|------|---------|
| 1️⃣ 查询预处理 | 标准化、扩展、实体识别 | 30-100ms |
| 2️⃣ 多路召回 | 关键词、PageIndex、向量 | 100-500ms |
| 3️⃣ 权重合并 | 计算权重、合并结果 | 10-50ms |
| 4️⃣ Reranker | 精排 top-50 候选 | 200-800ms |
| 5️⃣ 过滤分页 | 应用过滤器、分页 | <10ms |

## 🎨 UI 元素

### 状态图标
- ✅ 绿色勾 = 完成
- 🔄 旋转圈 = 进行中
- ⚠️ 黄色叹号 = 警告
- ⏭️ 灰色箭头 = 跳过

### 信息展示
- **标签**: 扩展查询、实体识别
- **进度条**: 权重可视化
- **卡片**: 召回方法状态
- **统计**: 耗时、数量

## 🔧 API 端点

### 流式搜索
```
POST /api/search/stream
Content-Type: application/json

{
  "query": "搜索关键词",
  "datasetIds": ["id1", "id2"],
  "options": {
    "searchMode": "hybrid",
    "limit": 20
  }
}
```

### 响应格式 (SSE)
```
event: stage
data: {"stage":"preprocessing","status":"complete",...}

event: recall
data: {"method":"keyword","status":"complete","count":50}

event: complete
data: {"results":[...],"searchTime":870}
```

## 🧪 测试命令

```bash
# 运行测试脚本
bun run packages/agent-service/test-stream-search.ts

# 修改测试参数
# 编辑 packages/agent-service/test-stream-search.ts
```

## ⚙️ 配置

### 环境变量
```bash
# 向量搜索
ENABLE_VECTOR_SEARCH=true

# Reranker
ENABLE_RERANKER=true

# 预处理
PREPROCESS_ENABLED=true
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
```

### 搜索模式
- `keyword`: 仅关键词
- `pageindex`: 仅 PageIndex
- `hybrid`: 混合（推荐）

## 📈 性能优化

### 快速模式（推荐）
```bash
PREPROCESS_EXPANSION=false
PREPROCESS_REWRITE=false
ENABLE_RERANKER=false
```
**耗时**: 200-400ms

### 完整模式
```bash
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
ENABLE_RERANKER=true
```
**耗时**: 500-1500ms

## 🐛 故障排查

### 问题：进度不显示
- 检查浏览器是否支持 SSE
- 查看控制台错误
- 确认后端服务运行

### 问题：搜索慢
- 减少知识库数量
- 使用快速模式
- 禁用 Reranker

### 问题：结果不准确
- 启用查询扩展
- 启用实体识别
- 启用 Reranker

## 📚 相关文档

- [详细技术文档](./KNOWLEDGE_SEARCH_PROGRESS.md)
- [使用指南](./SEARCH_PROGRESS_USAGE.md)
- [更新日志](../CHANGELOG_SEARCH_VISUALIZATION.md)
- [查询预处理](../packages/agent-service/src/knowledge/preprocessing/README.md)

## 💡 提示

1. **生产环境使用快速模式**
2. **启用缓存提升性能**
3. **监控各阶段耗时**
4. **根据场景调整配置**
5. **查看详细日志定位问题**

---

**版本**: 1.1.0  
**更新**: 2026-02-01
