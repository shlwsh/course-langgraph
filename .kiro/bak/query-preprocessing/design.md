# 查询预处理优化 - 设计文档

## 1. 系统架构

### 1.1 整体架构

```
用户查询
    ↓
QueryPreprocessor (查询预处理器)
    ├── NormalizationModule (规范化模块)
    ├── ExpansionModule (扩展模块)
    ├── EntityRecognitionModule (实体识别模块)
    ├── RewriteModule (改写模块)
    └── SpellCheckModule (拼写检查模块)
    ↓
PreprocessedQuery (预处理后的查询)
    ↓
SearchService (现有搜索服务)
    ├── keywordSearch
    ├── vectorSearch
    └── pageIndexSearch
    ↓
搜索结果
```

### 1.2 模块职责

#### QueryPreprocessor（主控制器）
- 协调各个预处理模块
- 管理预处理流程
- 缓存预处理结果
- 记录预处理日志

#### NormalizationModule（规范化模块）
- 停用词过滤
- 词干化/词形还原
- 大小写规范化
- 标点符号处理

#### ExpansionModule（扩展模块）
- 同义词生成
- 查询变体生成
- 上下文感知扩展

#### EntityRecognitionModule（实体识别模块）
- 命名实体识别
- 实体类型分类
- 实体权重计算

#### RewriteModule（改写模块）
- LLM 驱动的查询改写
- 查询意图识别
- 查询质量评估

#### SpellCheckModule（拼写检查模块）
- 拼写错误检测
- 纠错建议生成
- 自定义词典管理

## 2. 数据模型

### 2.1 核心类型定义

```typescript
// 预处理配置
export interface PreprocessConfig {
  enabled: boolean;
  modules: {
    normalization: boolean;
    expansion: boolean;
    entityRecognition: boolean;
    rewrite: boolean;
    spellCheck: boolean;
  };
  options: {
    maxExpansions: number;          // 最大扩展数量
    entityWeightBoost: number;      // 实体权重提升倍数
    rewriteThreshold: number;       // 改写阈值
    cacheEnabled: boolean;          // 是否启用缓存
    cacheTTL: number;               // 缓存过期时间（秒）
  };
}

// 预处理结果
export interface PreprocessedQuery {
  original: string;                 // 原始查询
  normalized: string;               // 规范化后的查询
  expanded: string[];               // 扩展查询列表
  entities: RecognizedEntity[];     // 识别的实体
  rewritten?: string;               // 改写后的查询
  spellCorrected?: string;          // 拼写纠正后的查询
  metadata: PreprocessMetadata;     // 预处理元数据
}

// 识别的实体
export interface RecognizedEntity {
  text: string;                     // 实体文本
  type: EntityType;                 // 实体类型
  position: [number, number];       // 在原查询中的位置
  weight: number;                   // 权重
  confidence: number;               // 置信度
}

// 实体类型
export type EntityType = 
  | 'person'          // 人名
  | 'location'        // 地名
  | 'organization'    // 组织名
  | 'date'            // 日期
  | 'time'            // 时间
  | 'number'          // 数字
  | 'term'            // 专业术语
  | 'other';          // 其他

// 预处理元数据
export interface PreprocessMetadata {
  processingTime: number;           // 处理时间（ms）
  modulesApplied: string[];         // 应用的模块
  confidence: number;               // 整体置信度
  suggestions?: string[];           // 改进建议
  cached: boolean;                  // 是否来自缓存
}

// 规范化结果
export interface NormalizationResult {
  normalized: string;
  removedStopwords: string[];
  stemmedWords: Map<string, string>;
}

// 扩展结果
export interface ExpansionResult {
  expansions: string[];
  synonyms: Map<string, string[]>;
  relatedPhrases: string[];
}

// 改写结果
export interface RewriteResult {
  rewritten: string;
  intent: QueryIntent;
  quality: number;                  // 0-1
  alternatives: string[];
}

// 查询意图
export type QueryIntent = 
  | 'factual'         // 事实查询
  | 'definition'      // 定义查询
  | 'howto'           // 操作查询
  | 'comparison'      // 比较查询
  | 'opinion'         // 观点查询
  | 'other';          // 其他

// 拼写检查结果
export interface SpellCheckResult {
  corrected: string;
  corrections: SpellCorrection[];
  hasMistakes: boolean;
}

// 拼写纠正
export interface SpellCorrection {
  original: string;
  suggestion: string;
  confidence: number;
  position: [number, number];
}
```

### 2.2 配置存储

```typescript
// 停用词配置
export interface StopwordsConfig {
  chinese: string[];
  english: string[];
  custom: string[];
}

// 同义词配置
export interface SynonymsConfig {
  general: Map<string, string[]>;
  domain: Map<string, string[]>;
}

// 实体权重配置
export interface EntityWeightsConfig {
  person: number;
  location: number;
  organization: number;
  date: number;
  time: number;
  number: number;
  term: number;
  other: number;
}
```

## 3. 核心算法

### 3.1 查询规范化算法

```typescript
/**
 * 查询规范化流程
 * 1. 分词
 * 2. 停用词过滤
 * 3. 词干化/词形还原
 * 4. 大小写规范化
 */
async function normalizeQuery(query: string): Promise<NormalizationResult> {
  // 1. 检测语言
  const language = detectLanguage(query);
  
  // 2. 分词
  const tokens = tokenize(query, language);
  
  // 3. 过滤停用词（保留否定词）
  const filteredTokens = filterStopwords(tokens, language);
  
  // 4. 词干化/词形还原
  const stemmedTokens = stem(filteredTokens, language);
  
  // 5. 大小写规范化（保留专有名词）
  const normalizedTokens = normalizeCase(stemmedTokens);
  
  // 6. 重组查询
  const normalized = normalizedTokens.join(' ');
  
  return {
    normalized,
    removedStopwords: tokens.filter(t => !filteredTokens.includes(t)),
    stemmedWords: new Map(/* ... */),
  };
}
```

### 3.2 查询扩展算法

```typescript
/**
 * 查询扩展流程
 * 1. 提取关键词
 * 2. 生成同义词
 * 3. 生成相关短语
 * 4. 使用 LLM 生成变体
 * 5. 过滤和排序
 */
async function expandQuery(
  query: string,
  maxExpansions: number
): Promise<ExpansionResult> {
  // 1. 提取关键词
  const keywords = extractKeywords(query);
  
  // 2. 从同义词库获取同义词
  const synonyms = await getSynonyms(keywords);
  
  // 3. 使用 LLM 生成查询变体
  const llmExpansions = await generateLLMExpansions(query, maxExpansions);
  
  // 4. 合并和去重
  const allExpansions = [...synonyms, ...llmExpansions];
  const uniqueExpansions = deduplicateExpansions(allExpansions);
  
  // 5. 计算相关性并排序
  const rankedExpansions = rankExpansions(query, uniqueExpansions);
  
  // 6. 返回 top-N
  return {
    expansions: rankedExpansions.slice(0, maxExpansions),
    synonyms: new Map(/* ... */),
    relatedPhrases: [],
  };
}

/**
 * 使用 LLM 生成查询扩展
 */
async function generateLLMExpansions(
  query: string,
  count: number
): Promise<string[]> {
  const prompt = `
请为以下查询生成 ${count} 个语义相关的变体查询。
要求：
1. 保持原查询的核心意图
2. 使用同义词或相关表达
3. 包含更正式和更口语化的表达
4. 每个变体一行

原查询：${query}

变体查询：
`;

  const response = await callLLM(prompt);
  return parseExpansions(response);
}
```

### 3.3 实体识别算法

```typescript
/**
 * 实体识别流程
 * 1. 使用 NER 模型识别实体
 * 2. 实体类型分类
 * 3. 计算实体权重
 * 4. 实体消歧
 */
async function recognizeEntities(query: string): Promise<RecognizedEntity[]> {
  // 1. 使用 NER 模型
  const rawEntities = await nerModel.recognize(query);
  
  // 2. 分类和过滤
  const classifiedEntities = classifyEntities(rawEntities);
  
  // 3. 计算权重
  const weightedEntities = calculateEntityWeights(classifiedEntities);
  
  // 4. 实体消歧（如果需要）
  const disambiguatedEntities = await disambiguateEntities(weightedEntities);
  
  return disambiguatedEntities;
}

/**
 * 计算实体权重
 */
function calculateEntityWeights(
  entities: RecognizedEntity[]
): RecognizedEntity[] {
  return entities.map(entity => ({
    ...entity,
    weight: getEntityWeight(entity.type) * entity.confidence,
  }));
}
```

### 3.4 查询改写算法

```typescript
/**
 * 查询改写流程
 * 1. 评估查询质量
 * 2. 识别查询意图
 * 3. 使用 LLM 改写
 * 4. 验证改写结果
 */
async function rewriteQuery(query: string): Promise<RewriteResult> {
  // 1. 评估查询质量
  const quality = assessQueryQuality(query);
  
  // 2. 如果质量足够高，不需要改写
  if (quality > 0.8) {
    return {
      rewritten: query,
      intent: identifyIntent(query),
      quality,
      alternatives: [],
    };
  }
  
  // 3. 识别查询意图
  const intent = await identifyIntent(query);
  
  // 4. 使用 LLM 改写
  const rewritten = await llmRewrite(query, intent);
  
  // 5. 生成备选改写
  const alternatives = await generateAlternatives(query, intent, 2);
  
  return {
    rewritten,
    intent,
    quality: assessQueryQuality(rewritten),
    alternatives,
  };
}

/**
 * 使用 LLM 改写查询
 */
async function llmRewrite(query: string, intent: QueryIntent): Promise<string> {
  const prompt = `
请将以下用户查询改写为更精确、更适合搜索的表达。

查询意图：${intent}
原查询：${query}

要求：
1. 保持原查询的核心意图
2. 使用更正式、更精确的表达
3. 优化关键词选择
4. 只返回改写后的查询，不要解释

改写后的查询：
`;

  const response = await callLLM(prompt);
  return response.trim();
}
```

### 3.5 拼写检查算法

```typescript
/**
 * 拼写检查流程
 * 1. 分词
 * 2. 检查每个词的拼写
 * 3. 生成纠错建议
 * 4. 计算编辑距离
 */
async function checkSpelling(query: string): Promise<SpellCheckResult> {
  const tokens = tokenize(query);
  const corrections: SpellCorrection[] = [];
  
  for (const token of tokens) {
    // 跳过数字、标点等
    if (!isWord(token)) continue;
    
    // 检查是否在词典中
    if (!isInDictionary(token)) {
      // 生成建议
      const suggestions = generateSuggestions(token);
      
      if (suggestions.length > 0) {
        corrections.push({
          original: token,
          suggestion: suggestions[0],
          confidence: calculateConfidence(token, suggestions[0]),
          position: getTokenPosition(query, token),
        });
      }
    }
  }
  
  // 应用纠正
  let corrected = query;
  for (const correction of corrections) {
    corrected = corrected.replace(correction.original, correction.suggestion);
  }
  
  return {
    corrected,
    corrections,
    hasMistakes: corrections.length > 0,
  };
}

/**
 * 生成拼写建议（基于编辑距离）
 */
function generateSuggestions(word: string): string[] {
  const candidates = dictionary.filter(dictWord => {
    const distance = levenshteinDistance(word, dictWord);
    return distance <= 2; // 最多2个编辑距离
  });
  
  // 按编辑距离和词频排序
  return candidates.sort((a, b) => {
    const distA = levenshteinDistance(word, a);
    const distB = levenshteinDistance(word, b);
    if (distA !== distB) return distA - distB;
    return getWordFrequency(b) - getWordFrequency(a);
  });
}
```

## 4. 集成方案

### 4.1 与 SearchService 集成

```typescript
// 在 search-service.ts 中
export class SearchService {
  private preprocessor: QueryPreprocessor;
  
  constructor(private pool: Pool) {
    this.preprocessor = new QueryPreprocessor();
  }
  
  async search(query: SearchQuery): Promise<SearchResult> {
    const logger = getKnowledgeLogger();
    const searchId = crypto.randomUUID();
    
    // ===== 新增：查询预处理 =====
    logger.startTimer('preprocess');
    const preprocessed = await this.preprocessor.preprocess(
      query.query,
      query.options?.preprocessConfig
    );
    logger.endTimer('preprocess');
    
    logger.info('查询预处理完成', {
      original: query.query,
      normalized: preprocessed.normalized,
      expansions: preprocessed.expanded,
      entities: preprocessed.entities.length,
    });
    
    // 使用预处理后的查询
    const enhancedQuery = {
      ...query,
      query: preprocessed.normalized,
      expandedQueries: preprocessed.expanded,
      entities: preprocessed.entities,
    };
    // ===== 预处理结束 =====
    
    // 原有搜索逻辑...
    const results = await this.hybridSearch(enhancedQuery);
    
    return {
      ...results,
      preprocessed, // 返回预处理信息
    };
  }
}
```

### 4.2 与 VectorSearchService 集成

```typescript
// 在 vector-search-service.ts 中
export class VectorSearchService {
  async search(
    query: string,
    datasetId: string,
    limit: number,
    entities?: RecognizedEntity[]
  ): Promise<VectorSearchResult[]> {
    // 生成查询向量
    const queryEmbedding = await embeddingService.embedText(query);
    
    // 如果有实体，生成实体向量并加权
    if (entities && entities.length > 0) {
      const entityEmbeddings = await this.generateEntityEmbeddings(entities);
      // 合并查询向量和实体向量（加权）
      const combinedEmbedding = this.combineEmbeddings(
        queryEmbedding,
        entityEmbeddings,
        entities
      );
      return await this.vectorSearch(combinedEmbedding, datasetId, limit);
    }
    
    return await this.vectorSearch(queryEmbedding, datasetId, limit);
  }
  
  private combineEmbeddings(
    queryEmbedding: number[],
    entityEmbeddings: number[][],
    entities: RecognizedEntity[]
  ): number[] {
    // 加权组合向量
    const combined = queryEmbedding.map((val, idx) => {
      let weightedSum = val;
      for (let i = 0; i < entityEmbeddings.length; i++) {
        weightedSum += entityEmbeddings[i][idx] * entities[i].weight;
      }
      return weightedSum / (1 + entities.reduce((sum, e) => sum + e.weight, 0));
    });
    return combined;
  }
}
```

### 4.3 扩展查询的使用

```typescript
// 在混合搜索中使用扩展查询
private async hybridSearch(query: EnhancedSearchQuery): Promise<SearchResultItem[]> {
  const searches: Promise<SearchResultItem[]>[] = [];
  
  // 1. 使用原始（规范化后的）查询
  searches.push(this.keywordSearch(query));
  searches.push(this.vectorSearch(query));
  
  // 2. 使用扩展查询（如果有）
  if (query.expandedQueries && query.expandedQueries.length > 0) {
    for (const expandedQuery of query.expandedQueries) {
      searches.push(
        this.keywordSearch({ ...query, query: expandedQuery })
      );
    }
  }
  
  // 3. 合并所有结果
  const allResults = await Promise.all(searches);
  const merged = this.mergeMultipleResults(allResults);
  
  return merged;
}
```

## 5. 性能优化

### 5.1 缓存策略

```typescript
export class QueryPreprocessor {
  private cache: Map<string, PreprocessedQuery>;
  private cacheTTL: number = 3600; // 1小时
  
  async preprocess(
    query: string,
    config?: PreprocessConfig
  ): Promise<PreprocessedQuery> {
    // 生成缓存键
    const cacheKey = this.generateCacheKey(query, config);
    
    // 检查缓存
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      if (!this.isCacheExpired(cached)) {
        return { ...cached, metadata: { ...cached.metadata, cached: true } };
      }
    }
    
    // 执行预处理
    const result = await this.doPreprocess(query, config);
    
    // 存入缓存
    this.cache.set(cacheKey, result);
    
    return result;
  }
}
```

### 5.2 并行处理

```typescript
async doPreprocess(
  query: string,
  config?: PreprocessConfig
): Promise<PreprocessedQuery> {
  const startTime = Date.now();
  
  // 并行执行各个模块（互不依赖的）
  const [
    normalizationResult,
    spellCheckResult,
    entities,
  ] = await Promise.all([
    this.normalizationModule.normalize(query),
    this.spellCheckModule.check(query),
    this.entityRecognitionModule.recognize(query),
  ]);
  
  // 使用规范化后的查询进行扩展和改写
  const normalizedQuery = normalizationResult.normalized;
  
  const [
    expansionResult,
    rewriteResult,
  ] = await Promise.all([
    this.expansionModule.expand(normalizedQuery),
    this.rewriteModule.rewrite(normalizedQuery),
  ]);
  
  return {
    original: query,
    normalized: normalizedQuery,
    expanded: expansionResult.expansions,
    entities,
    rewritten: rewriteResult.rewritten,
    spellCorrected: spellCheckResult.corrected,
    metadata: {
      processingTime: Date.now() - startTime,
      modulesApplied: this.getAppliedModules(config),
      confidence: this.calculateConfidence(/* ... */),
      cached: false,
    },
  };
}
```

### 5.3 LLM 调用优化

```typescript
// 使用本地 Ollama 模型减少延迟
export class LLMService {
  private model: ChatOllama;
  
  constructor() {
    this.model = new ChatOllama({
      baseUrl: config.OLLAMA_BASE_URL,
      model: 'qwen2.5:7b', // 使用快速的本地模型
      temperature: 0.3,
    });
  }
  
  async call(prompt: string, maxTokens: number = 100): Promise<string> {
    const response = await this.model.invoke(prompt, {
      max_tokens: maxTokens,
      timeout: 5000, // 5秒超时
    });
    return response.content;
  }
}

// 批量处理 LLM 请求
async function batchLLMCalls(prompts: string[]): Promise<string[]> {
  // 将多个请求合并为一个
  const batchPrompt = prompts.map((p, i) => `[${i}] ${p}`).join('\n\n');
  const response = await llmService.call(batchPrompt);
  return parseB atchResponse(response, prompts.length);
}
```

## 6. 配置管理

### 6.1 默认配置

```typescript
export const DEFAULT_PREPROCESS_CONFIG: PreprocessConfig = {
  enabled: true,
  modules: {
    normalization: true,
    expansion: true,
    entityRecognition: true,
    rewrite: false,        // 默认关闭，因为较慢
    spellCheck: true,
  },
  options: {
    maxExpansions: 3,
    entityWeightBoost: 1.5,
    rewriteThreshold: 0.6,
    cacheEnabled: true,
    cacheTTL: 3600,
  },
};
```

### 6.2 环境变量配置

```bash
# .env
PREPROCESS_ENABLED=true
PREPROCESS_NORMALIZATION=true
PREPROCESS_EXPANSION=true
PREPROCESS_ENTITY_RECOGNITION=true
PREPROCESS_REWRITE=false
PREPROCESS_SPELL_CHECK=true
PREPROCESS_MAX_EXPANSIONS=3
PREPROCESS_ENTITY_WEIGHT_BOOST=1.5
PREPROCESS_CACHE_ENABLED=true
PREPROCESS_CACHE_TTL=3600
```

### 6.3 运行时配置

```typescript
// 支持在搜索请求中动态配置
const searchQuery: SearchQuery = {
  query: '检索精度不高',
  datasetIds: ['dataset-1'],
  options: {
    preprocessConfig: {
      enabled: true,
      modules: {
        normalization: true,
        expansion: true,
        entityRecognition: false, // 本次搜索禁用实体识别
        rewrite: true,            // 本次搜索启用改写
        spellCheck: true,
      },
      options: {
        maxExpansions: 5,         // 本次搜索使用更多扩展
      },
    },
  },
};
```

## 7. 监控与日志

### 7.1 预处理指标

```typescript
export interface PreprocessMetrics {
  totalQueries: number;
  cachedQueries: number;
  avgProcessingTime: number;
  moduleMetrics: {
    normalization: ModuleMetrics;
    expansion: ModuleMetrics;
    entityRecognition: ModuleMetrics;
    rewrite: ModuleMetrics;
    spellCheck: ModuleMetrics;
  };
}

export interface ModuleMetrics {
  callCount: number;
  avgDuration: number;
  successRate: number;
  errorCount: number;
}
```

### 7.2 日志记录

```typescript
logger.info('查询预处理完成', {
  original: query,
  normalized: preprocessed.normalized,
  expansionCount: preprocessed.expanded.length,
  entityCount: preprocessed.entities.length,
  rewritten: preprocessed.rewritten !== query,
  spellCorrected: preprocessed.spellCorrected !== query,
  processingTime: preprocessed.metadata.processingTime,
  cached: preprocessed.metadata.cached,
});
```

## 8. 测试策略

### 8.1 单元测试

- 测试每个预处理模块的独立功能
- 测试边界情况和异常输入
- 测试性能指标

### 8.2 集成测试

- 测试预处理与搜索服务的集成
- 测试端到端的查询流程
- 测试缓存机制

### 8.3 性能测试

- 测试预处理延迟
- 测试并发处理能力
- 测试缓存命中率

### 8.4 效果测试

- A/B 测试预处理前后的检索精度
- 收集用户反馈
- 分析预处理对不同类型查询的影响

## 9. 部署方案

### 9.1 渐进式部署

1. **阶段1**：部署规范化和拼写检查模块（低风险）
2. **阶段2**：部署实体识别模块
3. **阶段3**：部署查询扩展模块
4. **阶段4**：部署查询改写模块（需要 LLM）

### 9.2 降级方案

```typescript
// 如果预处理失败，降级到原始查询
async search(query: SearchQuery): Promise<SearchResult> {
  let preprocessed: PreprocessedQuery;
  
  try {
    preprocessed = await this.preprocessor.preprocess(query.query);
  } catch (error) {
    logger.error('预处理失败，使用原始查询', { error });
    preprocessed = {
      original: query.query,
      normalized: query.query,
      expanded: [],
      entities: [],
      metadata: { /* ... */ },
    };
  }
  
  // 继续搜索...
}
```

## 10. 未来扩展

### 10.1 个性化预处理
- 基于用户历史查询优化预处理策略
- 学习用户的查询习惯和偏好

### 10.2 多语言支持
- 扩展到日语、韩语等其他语言
- 支持跨语言查询

### 10.3 查询会话理解
- 理解多轮对话中的查询上下文
- 支持指代消解

### 10.4 自适应优化
- 基于搜索结果反馈自动调整预处理参数
- 使用强化学习优化预处理策略
