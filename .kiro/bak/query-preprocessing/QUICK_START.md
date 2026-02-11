# 查询预处理 - 快速启动指南

## 🚀 5 分钟快速上手

### 1. 环境准备

确保已安装依赖：

```bash
cd packages/agent-service
bun install
```

### 2. 配置环境变量

在 `packages/agent-service/.env` 中添加：

```bash
# 预处理配置
PREPROCESS_ENABLED=true
PREPROCESS_NORMALIZATION=true
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
PREPROCESS_SPELL_CHECK=true

# 注意：查询预处理会复用主系统的 DashScope LLM 配置
# 无需额外配置 LLM 服务
```

**LLM 配置复用**：查询预处理的 LLM 功能（扩展和改写）会自动使用主系统的 DashScope 配置，无需额外设置。

### 3. 基础使用

```typescript
import { getQueryPreprocessor } from './preprocessing';

// 创建预处理器
const preprocessor = getQueryPreprocessor();

// 预处理查询
const result = await preprocessor.preprocess('检索精度不高');

console.log('原始查询:', result.original);
console.log('规范化:', result.normalized);
console.log('扩展查询:', result.expanded);
console.log('识别实体:', result.entities);
```

### 4. 在搜索中使用

预处理已自动集成到搜索服务中：

```typescript
import { SearchService } from './search-service';

const searchService = new SearchService(pool);

const results = await searchService.search({
  query: '知识库检索精度',
  datasetIds: ['dataset-1'],
});

// 查看预处理信息
console.log('预处理结果:', results.preprocessed);
```

## 📋 常用配置

### 快速模式（推荐生产环境）

```typescript
const preprocessor = getQueryPreprocessor({
  modules: {
    normalization: true,
    spellCheck: true,
    entityRecognition: true,
    expansion: false,      // 禁用以提升速度
    rewrite: false,        // 禁用以提升速度
  },
});
```

**性能**: 50-150ms  
**适用**: 实时搜索、高并发场景

### 完整模式（推荐开发环境）

```typescript
const preprocessor = getQueryPreprocessor({
  modules: {
    normalization: true,
    spellCheck: true,
    entityRecognition: true,
    expansion: true,
    rewrite: true,
  },
});
```

**性能**: 500-1000ms  
**适用**: 离线分析、精度优先场景

## 🧪 测试

### 运行测试脚本

```bash
bun run packages/agent-service/src/knowledge/preprocessing/test-preprocessing.ts
```

### 运行示例

```bash
bun run packages/agent-service/src/knowledge/preprocessing/examples.ts
```

## 📊 查看效果

### 示例 1: 规范化

```typescript
输入: "这是一个测试查询"
输出: "测试 查询"
移除: ["这", "是", "一个"]
```

### 示例 2: 拼写纠错

```typescript
输入: "serach query"
输出: "search query"
纠正: serach -> search (置信度: 0.95)
```

### 示例 3: 实体识别

```typescript
输入: "2024年1月1日在北京召开会议"
实体:
  - 2024年1月1日 [date] 权重:1.3
  - 北京 [location] 权重:1.6
```

### 示例 4: 查询扩展

```typescript
输入: "搜索精度"
扩展:
  1. 检索准确度
  2. 查询精确度
  3. 搜索准确率
```

## 🔧 常见问题

### Q: LLM 调用失败？

**A**: 查询预处理会复用主系统的 DashScope 配置，确保以下配置正确：

```bash
# 检查 DashScope 配置
DASHSCOPE_API_KEY=your_api_key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
DASHSCOPE_MODEL=deepseek-v3

# 测试 API 连接
curl -X POST https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions \
  -H "Authorization: Bearer $DASHSCOPE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"deepseek-v3","messages":[{"role":"user","content":"test"}]}'
```

### Q: 预处理太慢？

**A**: 使用快速模式，禁用 LLM 相关模块：

```typescript
config.modules.expansion = false;
config.modules.rewrite = false;
```

### Q: 如何添加自定义词典？

**A**: 

```typescript
import { 
  getNormalizationModule,
  getSpellCheckModule,
  getExpansionModule 
} from './preprocessing';

// 添加停用词
const normalizer = getNormalizationModule();
normalizer.addStopwords(['自定义词'], 'zh');

// 添加专业术语
const spellChecker = getSpellCheckModule();
spellChecker.addToDictionary(['Kubernetes', 'PostgreSQL'], 100);

// 添加同义词
const expander = getExpansionModule();
expander.addSynonyms('容器', ['Docker', 'Container']);
```

## 📚 下一步

- 阅读 [完整文档](../../packages/agent-service/src/knowledge/preprocessing/README.md)
- 查看 [使用示例](../../packages/agent-service/src/knowledge/preprocessing/examples.ts)
- 了解 [设计文档](./design.md)
- 查看 [API 文档](../../packages/agent-service/KNOWLEDGE_API.md)

## 💡 最佳实践

1. **生产环境使用快速模式**，禁用 LLM 模块
2. **启用缓存**，提升重复查询性能
3. **根据场景调整配置**，平衡精度和速度
4. **添加领域词典**，提升专业领域准确率
5. **监控性能指标**，及时发现问题

## 🎯 预期效果

- ✅ 检索精度提升 20-30%
- ✅ 支持模糊查询和口语化表达
- ✅ 自动纠正拼写错误
- ✅ 识别关键实体并加权
- ✅ 生成语义相关的查询变体

## 📞 获取帮助

- 查看 [故障排查](../../packages/agent-service/src/knowledge/preprocessing/README.md#故障排查)
- 查看 [常见问题](../../packages/agent-service/src/knowledge/preprocessing/README.md#常见问题)
- 提交 Issue

---

**开始使用查询预处理，提升您的知识库检索体验！** 🚀
