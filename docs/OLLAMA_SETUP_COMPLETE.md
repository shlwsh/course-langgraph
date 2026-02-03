# Ollama 模型配置完成指南

## 当前状态

### ✅ 已完成
1. **Ollama 服务**: 正常运行
2. **已安装模型**:
   - `qllama/bge-m3:f16` (1.08 GB) - 嵌入模型
   - `qllama/bge-reranker-v2-m3:latest` (606 MB) - Reranker 模型
   - `qwen3:4b` (2.33 GB) - LLM 模型

3. **配置已更新**: .env 文件已更新为正确的模型名称

### 📝 最终配置

```bash
# 知识库检索系统配置
LANCEDB_PATH=./data/lancedb
LANCEDB_TABLE_NAME=knowledge_embeddings
ENABLE_VECTOR_SEARCH=true

# Embedding 配置
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=qllama/bge-m3:f16
OLLAMA_BASE_URL=http://localhost:11434

# Reranker 配置
ENABLE_RERANKER=true
RERANKER_MODEL=qllama/bge-reranker-v2-m3:latest
RERANKER_TOP_K=10
```

## 验证步骤

### 1. 验证 Ollama 服务

```bash
# 检查服务状态
curl http://localhost:11434/api/tags

# 应该返回已安装的模型列表
```

### 2. 验证嵌入模型

```bash
# 测试嵌入生成（首次可能较慢，需要加载模型）
curl http://localhost:11434/api/embeddings \
  -d '{"model":"qllama/bge-m3:f16","prompt":"测试文本"}'

# 应该返回包含 embedding 数组的 JSON
```

### 3. 验证 Reranker 模型

```bash
# 测试 Reranker
curl http://localhost:11434/api/embeddings \
  -d '{"model":"qllama/bge-reranker-v2-m3:latest","prompt":"查询文本"}'

# 应该返回包含 embedding 数组的 JSON
```

### 4. 运行自动化测试

```bash
# 运行 Ollama 测试脚本
bun run packages/agent-service/scripts/test-ollama.ts

# 应该显示所有测试通过
```

### 5. 测试文档上传

1. 启动 API 服务:
```bash
cd packages/agent-service
bun run dev
```

2. 启动 Web 服务:
```bash
cd packages/web
bun run dev
```

3. 访问 http://localhost:5173
4. 进入知识库
5. 上传一个测试文件
6. 观察处理进度

## 常见问题

### Q1: 首次使用模型很慢

**原因**: Ollama 需要加载模型到内存

**解决**: 
- 首次调用会较慢（10-30秒）
- 后续调用会快很多（< 1秒）
- 可以预热模型：
```bash
curl http://localhost:11434/api/embeddings \
  -d '{"model":"qllama/bge-m3:f16","prompt":"预热"}'
```

### Q2: 文档上传仍然卡死

**可能原因**:
1. 模型加载超时
2. 内存不足
3. 文件太大

**解决方案**:

**方案 A**: 增加超时时间
在 `packages/agent-service/src/knowledge/embedding-service.ts` 中增加超时：
```typescript
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 60000); // 60秒

try {
    const response = await fetch(url, {
        signal: controller.signal,
        // ...
    });
} finally {
    clearTimeout(timeout);
}
```

**方案 B**: 临时禁用向量搜索
```bash
# 修改 .env
ENABLE_VECTOR_SEARCH=false
```

**方案 C**: 使用更小的模型
```bash
# 安装更小的模型
ollama pull nomic-embed-text

# 修改 .env
EMBEDDING_MODEL=nomic-embed-text
```

### Q3: Reranker 处理慢

**原因**: Reranker 模型较大，处理需要时间

**解决**:
1. 减少候选数量:
```bash
RERANKER_TOP_K=5  # 从 10 减少到 5
```

2. 临时禁用 Reranker:
```bash
ENABLE_RERANKER=false
```

### Q4: 内存不足

**症状**: 
- Ollama 服务崩溃
- 系统变慢
- 模型加载失败

**解决**:
1. 关闭其他应用释放内存
2. 使用更小的模型
3. 一次只加载一个模型

## 性能优化

### 1. 模型预热

创建预热脚本 `packages/agent-service/scripts/warmup-models.sh`:

```bash
#!/bin/bash

echo "🔥 预热嵌入模型..."
curl -s http://localhost:11434/api/embeddings \
  -d '{"model":"qllama/bge-m3:f16","prompt":"warmup"}' > /dev/null

echo "✅ 嵌入模型已预热"

echo "🔥 预热 Reranker 模型..."
curl -s http://localhost:11434/api/embeddings \
  -d '{"model":"qllama/bge-reranker-v2-m3:latest","prompt":"warmup"}' > /dev/null

echo "✅ Reranker 模型已预热"
echo "🎉 所有模型已就绪"
```

### 2. 批量处理

在 `embedding-service.ts` 中实现批量嵌入：

```typescript
async batchEmbed(texts: string[]): Promise<number[][]> {
    const embeddings: number[][] = [];
    
    // 批量处理，每批 10 个
    for (let i = 0; i < texts.length; i += 10) {
        const batch = texts.slice(i, i + 10);
        const batchEmbeddings = await Promise.all(
            batch.map(text => this.embed(text))
        );
        embeddings.push(...batchEmbeddings);
    }
    
    return embeddings;
}
```

### 3. 缓存嵌入结果

```typescript
const embeddingCache = new Map<string, number[]>();

async embed(text: string): Promise<number[]> {
    const cacheKey = crypto.createHash('md5').update(text).digest('hex');
    
    if (embeddingCache.has(cacheKey)) {
        return embeddingCache.get(cacheKey)!;
    }
    
    const embedding = await this.generateEmbedding(text);
    embeddingCache.set(cacheKey, embedding);
    
    return embedding;
}
```

## 监控和调试

### 查看 Ollama 日志

```bash
# macOS
tail -f ~/Library/Logs/Ollama/server.log

# Linux
journalctl -u ollama -f
```

### 查看 API 日志

```bash
tail -f packages/agent-service/logs/app.log
```

### 监控资源使用

```bash
# 查看 Ollama 进程
ps aux | grep ollama

# 查看内存使用
top -pid $(pgrep ollama)
```

## 下一步

1. ✅ Ollama 模型已配置
2. ✅ 配置文件已更新
3. ⏳ 重启 API 服务
4. ⏳ 测试文档上传
5. ⏳ 验证向量搜索
6. ⏳ 验证 Reranker 功能

## 启动服务

```bash
# 终端 1: 启动 API
cd packages/agent-service
bun run dev

# 终端 2: 启动 Web
cd packages/web
bun run dev

# 终端 3: 监控日志
tail -f packages/agent-service/logs/app.log
```

## 测试清单

- [ ] Ollama 服务运行正常
- [ ] 嵌入模型可以生成向量
- [ ] Reranker 模型可以重排序
- [ ] 文档可以成功上传
- [ ] 文档处理不会卡死
- [ ] 向量搜索返回结果
- [ ] Reranker 提升搜索质量

## 相关文档

- [系统状态报告](./SYSTEM_STATUS_REPORT.md)
- [文档管理更新](./DOCUMENT_TOOLBAR_UPDATE.md)
- [搜索进度可视化](./KNOWLEDGE_SEARCH_PROGRESS.md)

---

**更新时间**: 2026-02-01  
**状态**: ✅ 配置完成，等待验证
