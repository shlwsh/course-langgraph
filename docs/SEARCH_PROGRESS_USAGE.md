# 知识库检索实时进度功能使用指南

## 快速开始

### 1. 启动服务

确保后端 API 服务正在运行：

```bash
# 在项目根目录
bun run dev
```

### 2. 访问检索页面

在浏览器中打开前端应用，导航到"知识库检索"页面。

### 3. 执行搜索

1. 在搜索框中输入关键词
2. 选择要搜索的知识库（默认全选）
3. 点击"搜索"按钮或按 Enter 键

### 4. 查看实时进度

搜索过程中，页面会实时显示以下信息：

#### ✅ 阶段 1: 查询预处理
- 原始查询
- 标准化结果
- 查询扩展（同义词、相关词）
- 实体识别（人名、地名、组织等）
- 处理耗时

#### ✅ 阶段 2: 多路召回
- 关键词搜索结果数
- PageIndex 推理结果数
- 向量相似度结果数
- 扩展查询结果数
- 各方法执行状态

#### ✅ 阶段 3: 权重计算与合并
- 向量权重（可视化进度条）
- 关键词权重（可视化进度条）
- PageIndex 权重（可视化进度条）
- 合并后结果数
- 最高得分

#### ✅ 阶段 4: Reranker 精排
- 候选结果数量
- 精排后结果数量
- 精排耗时

#### ✅ 阶段 5: 过滤与分页
- 总结果数
- 返回结果数

### 5. 查看搜索结果

搜索完成后，页面会显示：
- 总耗时统计
- 搜索结果列表
- 每个结果的详细信息：
  - 文件名
  - 相似度得分
  - 内容片段
  - 相关性因子（向量、关键词、PageIndex 得分）
  - 块索引

## 测试脚本

### 命令行测试

使用提供的测试脚本验证流式搜索功能：

```bash
bun run packages/agent-service/test-stream-search.ts
```

测试脚本会：
1. 发送搜索请求到 API
2. 实时接收并打印所有进度事件
3. 显示最终搜索结果
4. 统计总事件数和耗时

### 自定义测试

修改 `test-stream-search.ts` 中的搜索参数：

```typescript
const searchQuery = {
    query: '你的搜索关键词',
    datasetIds: ['dataset-id-1'], // 或留空搜索全部
    options: {
        searchMode: 'hybrid', // 'keyword' | 'pageindex' | 'hybrid'
        limit: 10
    },
    preprocessConfig: {
        enableNormalization: true,
        enableExpansion: true,
        enableEntityRecognition: true
    }
};
```

## API 使用示例

### JavaScript/TypeScript

```typescript
const response = await fetch('http://localhost:3000/api/search/stream', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json'
    },
    body: JSON.stringify({
        query: '人工智能',
        datasetIds: [],
        options: {
            searchMode: 'hybrid',
            limit: 10
        }
    })
});

const reader = response.body?.getReader();
const decoder = new TextDecoder();
let buffer = '';

while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
        if (line.startsWith('data:')) {
            const data = JSON.parse(line.substring(5));
            console.log('进度事件:', data);
        }
    }
}
```

### cURL

```bash
curl -X POST http://localhost:3000/api/search/stream \
  -H "Content-Type: application/json" \
  -d '{
    "query": "人工智能",
    "datasetIds": [],
    "options": {
      "searchMode": "hybrid",
      "limit": 10
    }
  }' \
  --no-buffer
```

## 事件格式

### 阶段事件 (stage)

```json
{
  "stage": "preprocessing",
  "status": "complete",
  "message": "查询预处理完成",
  "details": {
    "original": "人工智能",
    "normalized": "人工智能",
    "expansions": ["AI", "机器学习"],
    "entities": [
      { "text": "人工智能", "type": "TECHNOLOGY" }
    ],
    "processingTime": 45
  },
  "timestamp": "2026-02-01T14:30:00.000Z"
}
```

### 召回事件 (recall)

```json
{
  "method": "keyword",
  "status": "complete",
  "message": "关键词搜索完成",
  "count": 50,
  "timestamp": "2026-02-01T14:30:00.100Z"
}
```

### 权重事件 (merge)

```json
{
  "status": "weights",
  "message": "权重配置",
  "weights": {
    "vectorWeight": 0.4,
    "keywordWeight": 0.3,
    "pageIndexWeight": 0.3
  },
  "timestamp": "2026-02-01T14:30:00.200Z"
}
```

### 完成事件 (complete)

```json
{
  "searchId": "uuid",
  "query": "人工智能",
  "searchMode": "hybrid",
  "totalResults": 85,
  "returnedResults": 10,
  "searchTime": 1250,
  "results": [...],
  "timestamp": "2026-02-01T14:30:01.250Z"
}
```

## 常见问题

### Q: 为什么某些阶段显示"跳过"？

A: 某些功能可能被禁用，例如：
- Reranker 被禁用（`ENABLE_RERANKER=false`）
- 向量搜索被禁用（`ENABLE_VECTOR_SEARCH=false`）
- 没有选择知识库

### Q: 如何提高搜索速度？

A: 可以尝试：
- 减少选择的知识库数量
- 使用 `keyword` 或 `pageindex` 模式而非 `hybrid`
- 禁用查询预处理的某些模块
- 禁用 Reranker

### Q: 进度信息不显示怎么办？

A: 检查：
- 浏览器是否支持 SSE（Server-Sent Events）
- 网络连接是否正常
- 浏览器控制台是否有错误信息
- 后端服务是否正常运行

### Q: 如何调整权重配置？

A: 目前权重是自动配置的：
- 启用向量搜索时：向量 40%，关键词 30%，PageIndex 30%
- 禁用向量搜索时：关键词 50%，PageIndex 50%

未来版本将支持用户自定义权重。

## 性能指标

典型搜索性能（参考值）：

- **查询预处理**: 30-100ms
- **多路召回**: 100-500ms
  - 关键词搜索: 50-150ms
  - PageIndex 搜索: 50-150ms
  - 向量搜索: 100-300ms
- **结果合并**: 10-50ms
- **Reranker 精排**: 200-800ms
- **过滤分页**: <10ms

**总耗时**: 通常在 500-1500ms 之间

## 相关文档

- [详细技术文档](./KNOWLEDGE_SEARCH_PROGRESS.md)
- [查询预处理模块](../packages/agent-service/src/knowledge/preprocessing/README.md)
- [知识库架构](./KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md)
