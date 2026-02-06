# 知识库检索系统 - 快速参考

## 🚀 快速开始

### 1. 部署 Ollama 模型

```bash
# 安装 Ollama
curl -fsSL https://ollama.com/install.sh | sh

# 拉取模型
ollama pull bge-m3
ollama pull qllama/bge-reranker-v2-m3

# 验证
ollama list
```

### 2. 配置环境变量

编辑 `.env` 文件：

```bash
# Embedding 配置
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=bge-m3
OLLAMA_BASE_URL=http://localhost:11434

# 向量搜索
ENABLE_VECTOR_SEARCH=true

# Reranker 配置
ENABLE_RERANKER=true
RERANKER_MODEL=qllama/bge-reranker-v2-m3
RERANKER_TOP_K=10
```

### 3. 启动服务

```bash
bun run dev
```

---

## 📊 系统架构

### 检索流程

```
查询 → 混合召回 → 结果合并 → Reranker 精排 → 最终结果
       (并行)      (加权)      (深度排序)
```

### 权重配置

- 向量搜索: **40%**
- 关键词搜索: **30%**
- PageIndex: **30%**

---

## 🔧 常用配置

### 禁用 Reranker

```bash
ENABLE_RERANKER=false
```

### 调整返回数量

```bash
RERANKER_TOP_K=20  # 默认 10
```

### 调整候选数

在 `search-service.ts` 中：

```typescript
const candidateCount = Math.min(mergedResults.length, 30);  // 默认 50
```

### 调整权重

在 `search-service.ts` 中：

```typescript
const weights = {
  vectorWeight: 0.5,      // 默认 0.4
  keywordWeight: 0.25,    // 默认 0.3
  pageIndexWeight: 0.25,  // 默认 0.3
};
```

---

## 📈 性能指标

| 指标 | 值 |
|------|---|
| 召回阶段 | 150-300ms |
| Reranker | 1-2s |
| 总响应时间 | 1.2-2.5s |
| 精度提升 | +25-35% |

---

## 🐛 故障排查

### Reranker 未启用

**症状**: 日志中没有 "执行 Rerank" 信息

**解决**:
```bash
# 检查配置
grep RERANKER .env

# 确认模型已部署
ollama list | grep reranker
```

### Ollama 连接失败

**症状**: "Ollama API error: ECONNREFUSED"

**解决**:
```bash
# 检查 Ollama 服务
curl http://localhost:11434/api/tags

# 重启 Ollama
systemctl restart ollama  # Linux
brew services restart ollama  # macOS
```

### 响应时间过长

**症状**: 搜索超过 3 秒

**解决**:
```typescript
// 减少候选数
const candidateCount = Math.min(mergedResults.length, 30);

// 或禁用 Reranker
ENABLE_RERANKER=false
```

---

## 📝 API 示例

### 基础搜索

```bash
curl -X POST http://localhost:3000/api/knowledge/search \
  -H "Content-Type: application/json" \
  -d '{
    "query": "糖尿病的治疗方法",
    "datasetIds": ["dataset-123"],
    "options": {
      "searchMode": "hybrid",
      "limit": 10
    }
  }'
```

### 流式搜索

```bash
curl -X POST http://localhost:3000/api/knowledge/search/stream \
  -H "Content-Type: application/json" \
  -d '{
    "query": "糖尿病的治疗方法",
    "datasetIds": ["dataset-123"]
  }'
```

---

## 🔍 日志查看

### 查看 Reranker 日志

```bash
# 实时日志
tail -f logs/api.log | grep Rerank

# 搜索历史
grep "执行 Rerank" logs/api.log
```

### 关键日志

```
[INFO] 执行 Rerank { query: "...", candidateCount: 50, topK: 10 }
[INFO] Rerank 完成 { scoreRange: "-2.3 - 5.7", topK: 10 }
```

---

## 📚 相关文档

| 文档 | 说明 |
|------|------|
| [检索系统架构](./KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md) | 详细技术架构 |
| [Reranker 更新报告](./KNOWLEDGE_RERANKER_UPDATE.md) | 更新说明 |
| [快速开始指南](./KNOWLEDGE_QUICK_START.md) | 5分钟上手 |
| [主 README](../README.md) | 项目总览 |

---

## 💡 最佳实践

### 医疗级应用

1. **提高向量权重**: `vectorWeight: 0.5`
2. **减少候选数**: `candidateCount: 30`
3. **添加医疗术语**: 在 PageIndex 中添加标签
4. **启用缓存**: 缓存常见查询

### 性能优化

1. **调整候选数**: 30-50 个最佳
2. **权重调优**: 根据实际效果调整
3. **监控日志**: 关注响应时间
4. **A/B 测试**: 对比不同配置

---

## 🎯 快速命令

```bash
# 查看配置
cat .env | grep -E "EMBEDDING|RERANKER"

# 检查模型
ollama list

# 查看日志
tail -f logs/api.log | grep -E "Rerank|Embedding"

# 重启服务
bun run dev
```

---

**提示**: 首次使用建议先阅读 [检索系统架构文档](./KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md) 了解完整架构。
