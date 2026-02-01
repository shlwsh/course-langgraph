# 查询预处理模块

查询预处理模块通过智能处理用户查询，显著提升知识库检索的精度和用户体验。

## 功能特性

### 1. 查询规范化 (Normalization)
- **停用词过滤**：去除无意义的停用词，保留核心语义
- **词干化**：将词汇还原为词根形式，提高匹配率
- **大小写规范化**：统一大小写，保留专有名词
- **语言检测**：自动识别中英文混合查询

### 2. 拼写检查 (Spell Check)
- **错误检测**：识别常见拼写错误
- **自动纠正**：基于编辑距离算法提供纠正建议
- **自定义词典**：支持添加专业术语，避免误判

### 3. 实体识别 (Entity Recognition)
- **命名实体识别**：识别人名、地名、组织名
- **时间实体**：识别日期、时间表达
- **数字实体**：识别数字、百分比、金额
- **专业术语**：识别技术术语和领域概念
- **实体加权**：为重要实体提升搜索权重

### 4. 查询扩展 (Expansion)
- **同义词扩展**：基于同义词库生成查询变体
- **LLM 驱动扩展**：使用大语言模型生成语义相关的查询
- **智能排序**：根据相关性对扩展查询排序

### 5. 查询改写 (Rewrite)
- **质量评估**：评估查询的清晰度和完整性
- **意图识别**：识别查询类型（事实、定义、操作等）
- **智能改写**：将口语化查询改写为精确表达

## 快速开始

### 基础使用

```typescript
import { getQueryPreprocessor } from './preprocessing';

// 创建预处理器实例
const preprocessor = getQueryPreprocessor();

// 预处理查询
const result = await preprocessor.preprocess('检索精度不高');

console.log('原始查询:', result.original);
console.log('规范化查询:', result.normalized);
console.log('扩展查询:', result.expanded);
console.log('识别实体:', result.entities);
console.log('处理时间:', result.metadata.processingTime, 'ms');
```

### 自定义配置

```typescript
import { getQueryPreprocessor } from './preprocessing';

const preprocessor = getQueryPreprocessor({
  enabled: true,
  modules: {
    normalization: true,
    expansion: true,
    entityRecognition: true,
    rewrite: false,        // 禁用改写（较慢）
    spellCheck: true,
  },
  options: {
    maxExpansions: 5,      // 最多生成5个扩展查询
    entityWeightBoost: 2.0, // 实体权重提升2倍
    rewriteThreshold: 0.6,
    cacheEnabled: true,
    cacheTTL: 3600,
  },
});

const result = await preprocessor.preprocess('如何优化搜索');
```

### 在搜索中使用

```typescript
import { SearchService } from './search-service';

const searchService = new SearchService(pool);

// 搜索会自动应用预处理
const results = await searchService.search({
  query: '知识库检索精度',
  datasetIds: ['dataset-1'],
  options: {
    searchMode: 'hybrid',
    limit: 10,
  },
  // 可选：自定义预处理配置
  preprocessConfig: {
    modules: {
      expansion: true,
      entityRecognition: true,
    },
  },
});

// 查看预处理信息
console.log('预处理结果:', results.preprocessed);
```

## 模块详解

### NormalizationModule

规范化模块负责清理和标准化查询文本。

```typescript
import { getNormalizationModule } from './preprocessing';

const normalizer = getNormalizationModule();

const result = await normalizer.normalize('这是一个测试查询');
// {
//   normalized: '测试 查询',
//   removedStopwords: ['这', '是', '一个'],
//   stemmedWords: Map {},
//   language: 'zh'
// }

// 添加自定义停用词
normalizer.addStopwords(['自定义', '停用词'], 'zh');
```

### SpellCheckModule

拼写检查模块检测并纠正拼写错误。

```typescript
import { getSpellCheckModule } from './preprocessing';

const spellChecker = getSpellCheckModule();

const result = await spellChecker.check('serach query');
// {
//   corrected: 'search query',
//   corrections: [
//     {
//       original: 'serach',
//       suggestion: 'search',
//       confidence: 0.95,
//       position: [0, 6]
//     }
//   ],
//   hasMistakes: true
// }

// 添加自定义词典
spellChecker.addToDictionary(['专业术语', 'API', 'SDK'], 100);
```

### EntityRecognitionModule

实体识别模块识别查询中的关键实体。

```typescript
import { getEntityRecognitionModule } from './preprocessing';

const entityRecognizer = getEntityRecognitionModule();

const entities = await entityRecognizer.recognize('2024年1月1日在北京召开会议');
// [
//   {
//     text: '2024年1月1日',
//     type: 'date',
//     position: [0, 11],
//     weight: 1.3,
//     confidence: 0.95
//   },
//   {
//     text: '北京',
//     type: 'location',
//     position: [12, 14],
//     weight: 1.6,
//     confidence: 0.85
//   }
// ]

// 自定义实体权重
entityRecognizer.setEntityWeights({
  date: 1.5,
  location: 2.0,
  term: 2.5,
});
```

### ExpansionModule

查询扩展模块生成语义相关的查询变体。

```typescript
import { getExpansionModule } from './preprocessing';

const expander = getExpansionModule();

const result = await expander.expand('搜索精度', 3);
// {
//   expansions: [
//     '检索准确度',
//     '查询精确度',
//     '搜索准确率'
//   ],
//   synonyms: Map {
//     '搜索' => ['检索', '查找', '查询'],
//     '精度' => ['准确度', '精确度', '准确率']
//   },
//   relatedPhrases: []
// }

// 添加自定义同义词
expander.addSynonyms('优化', ['改进', '提升', '增强']);
```

### RewriteModule

查询改写模块评估并改写查询。

```typescript
import { getRewriteModule } from './preprocessing';

const rewriter = getRewriteModule();

const result = await rewriter.rewrite('咋提高搜索啊');
// {
//   rewritten: '如何提高搜索精度',
//   intent: 'howto',
//   quality: 0.85,
//   alternatives: []
// }
```

## 性能优化

### 缓存机制

预处理器内置了智能缓存，避免重复处理相同查询：

```typescript
const preprocessor = getQueryPreprocessor({
  options: {
    cacheEnabled: true,
    cacheTTL: 3600, // 缓存1小时
  },
});

// 第一次调用：执行完整预处理
const result1 = await preprocessor.preprocess('测试查询');
console.log('缓存:', result1.metadata.cached); // false

// 第二次调用：使用缓存
const result2 = await preprocessor.preprocess('测试查询');
console.log('缓存:', result2.metadata.cached); // true

// 清空缓存
preprocessor.clearCache();

// 查看缓存统计
const stats = preprocessor.getCacheStats();
console.log('缓存大小:', stats.size);
```

### 并行处理

预处理器自动并行执行独立的模块，提升性能：

```typescript
// 规范化、拼写检查、实体识别会并行执行
// 扩展和改写依赖规范化结果，会在之后执行
const result = await preprocessor.preprocess('查询文本');
```

### 模块选择

根据需求选择性启用模块：

```typescript
// 快速模式：仅规范化和拼写检查
const fastPreprocessor = getQueryPreprocessor({
  modules: {
    normalization: true,
    spellCheck: true,
    expansion: false,
    entityRecognition: false,
    rewrite: false,
  },
});

// 完整模式：启用所有模块
const fullPreprocessor = getQueryPreprocessor({
  modules: {
    normalization: true,
    spellCheck: true,
    expansion: true,
    entityRecognition: true,
    rewrite: true,
  },
});
```

## 环境变量配置

在 `.env` 文件中配置预处理选项：

```bash
# 预处理开关
PREPROCESS_ENABLED=true

# 模块开关
PREPROCESS_NORMALIZATION=true
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
PREPROCESS_REWRITE=false
PREPROCESS_SPELL_CHECK=true

# 参数配置
PREPROCESS_MAX_EXPANSIONS=3
PREPROCESS_ENTITY_WEIGHT_BOOST=1.5
PREPROCESS_CACHE_ENABLED=true
PREPROCESS_CACHE_TTL=3600

# LLM 配置（复用主系统的 DashScope 配置）
# 预处理模块会自动使用以下配置：
# DASHSCOPE_API_KEY=your_api_key
# DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
# DASHSCOPE_MODEL=deepseek-v3
```

## 监控和调试

### 查看预处理信息

```typescript
const result = await preprocessor.preprocess('测试查询');

console.log('元数据:', result.metadata);
// {
//   processingTime: 245,
//   modulesApplied: ['normalization', 'spellCheck', 'entityRecognition', 'expansion'],
//   confidence: 0.85,
//   cached: false
// }
```

### 日志记录

预处理过程会自动记录到知识库日志系统：

```typescript
// 日志会包含：
// - 预处理开始/结束
// - 各模块执行时间
// - 识别的实体数量
// - 生成的扩展查询数量
// - 错误信息（如果有）
```

## 最佳实践

### 1. 根据场景选择模块

```typescript
// 实时搜索：快速响应优先
const realtimeConfig = {
  modules: {
    normalization: true,
    spellCheck: true,
    expansion: false,
    entityRecognition: false,
    rewrite: false,
  },
};

// 离线分析：精度优先
const offlineConfig = {
  modules: {
    normalization: true,
    spellCheck: true,
    expansion: true,
    entityRecognition: true,
    rewrite: true,
  },
};
```

### 2. 合理设置扩展数量

```typescript
// 短查询：多扩展
if (query.length < 10) {
  config.options.maxExpansions = 5;
}

// 长查询：少扩展
if (query.length > 50) {
  config.options.maxExpansions = 2;
}
```

### 3. 自定义领域词典

```typescript
// 添加领域特定的停用词
normalizer.addStopwords(['常见', '通用', '词汇'], 'zh');

// 添加专业术语到拼写检查词典
spellChecker.addToDictionary([
  'Kubernetes', 'PostgreSQL', 'TypeScript', 'LangChain'
], 100);

// 添加领域同义词
expander.addSynonyms('容器', ['Docker', 'Container', 'Pod']);
```

### 4. 错误处理

```typescript
try {
  const result = await preprocessor.preprocess(query);
  // 使用预处理结果
} catch (error) {
  console.error('预处理失败:', error);
  // 降级：使用原始查询
  const fallbackResult = {
    original: query,
    normalized: query,
    expanded: [],
    entities: [],
    metadata: { processingTime: 0, modulesApplied: [], confidence: 0, cached: false },
  };
}
```

## 性能指标

典型性能表现（基于 DashScope API）：

| 模块 | 平均耗时 | 说明 |
|------|---------|------|
| 规范化 | 10-30ms | 快速 |
| 拼写检查 | 20-50ms | 快速 |
| 实体识别 | 30-100ms | 中等 |
| 查询扩展 | 200-500ms | 较慢（LLM） |
| 查询改写 | 300-800ms | 较慢（LLM） |
| **总计（全模块）** | **500-1000ms** | 可接受 |
| **总计（快速模式）** | **50-150ms** | 快速 |

## 故障排查

### 问题：LLM 调用失败

```bash
# 检查 DashScope API Key 是否配置
echo $DASHSCOPE_API_KEY

# 测试 DashScope 连接
curl -X POST https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions \
  -H "Authorization: Bearer $DASHSCOPE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"deepseek-v3","messages":[{"role":"user","content":"test"}]}'
```

### 问题：预处理太慢

```typescript
// 1. 禁用 LLM 相关模块
config.modules.expansion = false;
config.modules.rewrite = false;

// 2. 启用缓存
config.options.cacheEnabled = true;

// 3. 减少扩展数量
config.options.maxExpansions = 2;
```

### 问题：内存占用过高

```typescript
// 定期清理缓存
setInterval(() => {
  preprocessor.clearCache();
}, 3600000); // 每小时清理一次
```

## 扩展开发

### 添加自定义模块

```typescript
// 创建自定义模块
class CustomModule {
  async process(query: string): Promise<any> {
    // 自定义处理逻辑
    return { processed: query };
  }
}

// 在预处理器中使用
// （需要修改 QueryPreprocessor 类）
```

### 集成外部 NLP 服务

```typescript
// 例如：集成 spaCy、NLTK 等
import { NLPService } from 'external-nlp';

class AdvancedEntityRecognizer extends EntityRecognitionModule {
  private nlpService: NLPService;
  
  async recognize(query: string) {
    const entities = await this.nlpService.extractEntities(query);
    return this.convertToStandardFormat(entities);
  }
}
```

## 相关文档

- [知识库 API 文档](../KNOWLEDGE_API.md)
- [搜索服务文档](../README.md)
- [向量搜索文档](../vector-search-service.ts)
- [Reranker 文档](../rerank-service.ts)

## 许可证

MIT
