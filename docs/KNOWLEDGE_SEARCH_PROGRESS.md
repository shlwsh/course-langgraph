# 知识库检索实时进度可视化

## 概述

知识库检索页面现已支持实时可视化展示整个检索处理过程，从查询预处理到最终结果返回，所有阶段的详细信息都会实时反馈给用户。

## 功能特性

### 1. 实时进度展示

检索过程分为以下 5 个主要阶段，每个阶段都会实时显示处理状态和详细信息：

#### 阶段 1: 查询预处理
- **显示内容**：
  - 原始查询文本
  - 标准化后的查询
  - 查询扩展结果（同义词、相关词）
  - 实体识别结果（人名、地名、组织等）
  - 处理耗时
  - 应用的模块列表
  - 置信度评分

#### 阶段 2: 多路召回
- **显示内容**：
  - 启用的召回方法（关键词、PageIndex、向量、扩展查询）
  - 每个方法的执行状态
  - 每个方法召回的结果数量
  - 总召回耗时

- **召回方法**：
  - **关键词搜索**: 基于 PostgreSQL 全文搜索
  - **PageIndex 推理**: 基于文档结构和语义标签
  - **向量相似度**: 基于 embedding 的语义搜索
  - **扩展查询**: 使用扩展后的查询词进行额外召回

#### 阶段 3: 权重计算与结果合并
- **显示内容**：
  - 各召回方法的权重配置（可视化进度条）
    - 向量权重
    - 关键词权重
    - PageIndex 权重
  - 合并后的结果数量
  - 最高得分
  - 合并耗时

#### 阶段 4: Reranker 精排
- **显示内容**：
  - 候选结果数量
  - 精排后的结果数量
  - 精排耗时
  - 如果 Reranker 被禁用，显示跳过状态

#### 阶段 5: 过滤与分页
- **显示内容**：
  - 总结果数
  - 返回的结果数量
  - 应用的过滤条件

### 2. 总体统计

搜索完成后显示：
- 总耗时（毫秒）
- 返回结果数量

### 3. 详细结果展示

每个搜索结果显示：
- 文件名
- 相似度得分
- 内容片段
- 相关性因子（向量得分、关键词得分、PageIndex 得分）
- 块索引

## 技术实现

### 后端实现

#### 1. 流式搜索 API

新增 SSE (Server-Sent Events) 端点：

```typescript
POST /api/search/stream
```

**请求体**：
```json
{
  "query": "搜索关键词",
  "datasetIds": ["dataset-id-1", "dataset-id-2"],
  "options": {
    "searchMode": "hybrid",
    "limit": 20
  },
  "preprocessConfig": {
    "enableNormalization": true,
    "enableExpansion": true,
    "enableEntityRecognition": true
  }
}
```

**响应事件类型**：

1. `start` - 搜索开始
2. `stage` - 阶段状态更新
3. `recall` - 召回方法状态更新
4. `merge` - 权重配置和合并信息
5. `complete` - 搜索完成，包含最终结果
6. `error` - 错误信息

#### 2. SearchService 新方法

```typescript
async *streamSearchWithProgress(query: SearchQuery): AsyncGenerator<{ type: string; data: any }>
```

该方法在执行搜索的每个关键步骤时，都会 yield 一个进度事件，包含：
- 事件类型
- 阶段名称
- 状态（start/complete/warning/skipped）
- 详细信息
- 耗时统计

### 前端实现

#### 1. 实时事件处理

使用 Fetch API 的 ReadableStream 读取 SSE 响应：

```typescript
const response = await fetch('/api/search/stream', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(searchParams)
})

const reader = response.body?.getReader()
const decoder = new TextDecoder()

// 逐行读取和解析 SSE 事件
while (true) {
  const { done, value } = await reader.read()
  if (done) break
  
  // 解析 SSE 格式数据
  // 更新 UI 状态
}
```

#### 2. 进度状态管理

使用 Vue 3 响应式状态跟踪各阶段进度：

```typescript
const progressStages = ref<{
  preprocessing?: ProgressStage
  recall?: ProgressStage
  merge?: ProgressStage
  rerank?: ProgressStage
  filter?: ProgressStage
}>({})

const recallMethods = ref<RecallMethod[]>([])
```

#### 3. UI 组件

- **进度容器**: 展示所有阶段的处理进度
- **阶段卡片**: 每个阶段独立显示，包含状态图标、标题、耗时
- **详细信息**: 可展开查看每个阶段的详细数据
- **权重可视化**: 使用进度条展示各召回方法的权重
- **结果列表**: 展示最终搜索结果及相关性因子

## 使用方法

### 1. 访问检索页面

在 Web 界面中导航到"知识库检索"页面。

### 2. 输入搜索关键词

在搜索框中输入要查询的关键词。

### 3. 选择知识库

选择一个或多个要搜索的知识库（默认选择全部）。

### 4. 执行搜索

点击"搜索"按钮或按 Enter 键开始搜索。

### 5. 查看实时进度

搜索过程中，页面会实时显示：
- 当前处理阶段
- 各阶段的详细信息
- 召回方法的执行状态
- 权重配置
- 中间结果统计

### 6. 查看最终结果

搜索完成后，页面会显示：
- 总耗时统计
- 搜索结果列表
- 每个结果的详细信息和相关性得分

## 配置选项

### 环境变量

```bash
# 启用/禁用向量搜索
ENABLE_VECTOR_SEARCH=true

# 启用/禁用 Reranker
ENABLE_RERANKER=true
```

### 搜索模式

- `keyword`: 仅关键词搜索
- `pageindex`: 仅 PageIndex 推理搜索
- `hybrid`: 混合搜索（默认，推荐）

### 预处理配置

```typescript
{
  enableNormalization: true,      // 启用查询标准化
  enableExpansion: true,          // 启用查询扩展
  enableEntityRecognition: true,  // 启用实体识别
  enableSpellCheck: false,        // 启用拼写检查
  enableRewrite: false            // 启用查询重写
}
```

## 性能优化

1. **并行召回**: 所有召回方法并行执行，减少总耗时
2. **流式传输**: 使用 SSE 实时传输进度，无需等待全部完成
3. **增量渲染**: 前端增量更新 UI，避免阻塞
4. **候选截断**: Reranker 仅对 top-50 候选进行精排

## 故障排查

### 问题：进度信息不显示

**解决方案**：
- 检查浏览器是否支持 SSE
- 检查网络连接
- 查看浏览器控制台错误信息

### 问题：某个阶段显示警告

**解决方案**：
- 查看阶段详细信息中的错误消息
- 检查相关服务是否正常运行
- 查看后端日志

### 问题：搜索速度慢

**解决方案**：
- 减少选择的知识库数量
- 禁用不必要的召回方法
- 优化数据库索引
- 考虑禁用 Reranker

## 示例场景

### 场景 1: 简单关键词搜索

**输入**: "人工智能"

**预期进度**:
1. 预处理: 标准化为 "人工智能"
2. 召回: 关键词搜索 50 条，PageIndex 30 条
3. 合并: 权重计算后合并为 65 条
4. Reranker: 精排 top-50，返回 top-10
5. 结果: 10 条高质量结果

### 场景 2: 复杂查询

**输入**: "如何使用 Python 进行数据分析"

**预期进度**:
1. 预处理: 
   - 标准化: "python 数据分析"
   - 扩展: ["python 数据处理", "python 数据科学"]
   - 实体: [Python (技术), 数据分析 (领域)]
2. 召回: 
   - 关键词: 45 条
   - PageIndex: 28 条
   - 向量: 60 条
   - 扩展查询: 35 条
3. 合并: 120 条去重后 85 条
4. Reranker: 精排返回 20 条
5. 结果: 20 条相关结果

## 未来改进

1. **可配置权重**: 允许用户自定义各召回方法的权重
2. **历史记录**: 保存搜索历史和进度信息
3. **性能分析**: 提供详细的性能分析报告
4. **A/B 测试**: 支持不同搜索策略的对比测试
5. **导出功能**: 导出搜索结果和进度信息

## 相关文档

- [知识库模块技术实现方案](./knowledge/知识库模块技术实现方案.md)
- [查询预处理模块](../packages/agent-service/src/knowledge/preprocessing/README.md)
- [Reranker 服务](./KNOWLEDGE_RERANKER_STATUS.md)
- [向量搜索服务](./KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md)
