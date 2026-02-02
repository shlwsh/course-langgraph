/**
 * 查询预处理模块使用示例
 */

import { getQueryPreprocessor } from './query-preprocessor';
import type { PreprocessConfig } from './types';

// ============================================
// 示例 1: 基础使用
// ============================================

export async function example1_BasicUsage() {
  console.log('=== 示例 1: 基础使用 ===\n');
  
  const preprocessor = getQueryPreprocessor();
  
  const query = '检索精度不高怎么办';
  const result = await preprocessor.preprocess(query);
  
  console.log('原始查询:', result.original);
  console.log('规范化查询:', result.normalized);
  console.log('扩展查询:', result.expanded);
  console.log('识别实体:', result.entities.map(e => `${e.text}(${e.type})`));
  console.log('处理时间:', result.metadata.processingTime, 'ms');
}

// ============================================
// 示例 2: 自定义配置
// ============================================

export async function example2_CustomConfig() {
  console.log('\n=== 示例 2: 自定义配置 ===\n');
  
  // 快速模式：仅规范化和拼写检查
  const fastConfig: Partial<PreprocessConfig> = {
    modules: {
      normalization: true,
      spellCheck: true,
      expansion: false,
      entityRecognition: false,
      rewrite: false,
    },
  };
  
  const preprocessor = getQueryPreprocessor(fastConfig);
  
  const query = 'serach for docments';
  const result = await preprocessor.preprocess(query);
  
  console.log('原始查询:', result.original);
  console.log('规范化查询:', result.normalized);
  console.log('拼写纠正:', result.spellCorrected);
  console.log('应用模块:', result.metadata.modulesApplied);
}

// ============================================
// 示例 3: 运行时配置
// ============================================

export async function example3_RuntimeConfig() {
  console.log('\n=== 示例 3: 运行时配置 ===\n');
  
  const preprocessor = getQueryPreprocessor();
  
  // 为特定查询使用不同配置
  const query = '如何优化搜索';
  
  const result = await preprocessor.preprocess(query, {
    modules: {
      expansion: true,
      entityRecognition: false, // 本次禁用实体识别
    },
    options: {
      maxExpansions: 5, // 本次使用更多扩展
    },
  });
  
  console.log('扩展查询数量:', result.expanded.length);
  console.log('扩展查询:', result.expanded);
}

// ============================================
// 示例 4: 批量处理
// ============================================

export async function example4_BatchProcessing() {
  console.log('\n=== 示例 4: 批量处理 ===\n');
  
  const preprocessor = getQueryPreprocessor();
  
  const queries = [
    '知识库搜索',
    '文档检索',
    '向量相似度',
    '语义匹配',
  ];
  
  console.log('批量处理', queries.length, '个查询...\n');
  
  const results = await Promise.all(
    queries.map(q => preprocessor.preprocess(q))
  );
  
  results.forEach((result, i) => {
    console.log(`${i + 1}. ${queries[i]}`);
    console.log(`   规范化: ${result.normalized}`);
    console.log(`   扩展数: ${result.expanded.length}`);
    console.log(`   实体数: ${result.entities.length}`);
    console.log(`   耗时: ${result.metadata.processingTime}ms\n`);
  });
}

// ============================================
// 示例 5: 缓存使用
// ============================================

export async function example5_Caching() {
  console.log('\n=== 示例 5: 缓存使用 ===\n');
  
  const preprocessor = getQueryPreprocessor({
    options: {
      cacheEnabled: true,
      cacheTTL: 3600,
    },
  });
  
  const query = '测试查询';
  
  // 第一次调用
  console.log('第一次调用...');
  const start1 = Date.now();
  const result1 = await preprocessor.preprocess(query);
  const time1 = Date.now() - start1;
  console.log('耗时:', time1, 'ms');
  console.log('使用缓存:', result1.metadata.cached);
  
  // 第二次调用（使用缓存）
  console.log('\n第二次调用...');
  const start2 = Date.now();
  const result2 = await preprocessor.preprocess(query);
  const time2 = Date.now() - start2;
  console.log('耗时:', time2, 'ms');
  console.log('使用缓存:', result2.metadata.cached);
  console.log('加速比:', (time1 / time2).toFixed(2), 'x');
  
  // 查看缓存统计
  const stats = preprocessor.getCacheStats();
  console.log('\n缓存统计:');
  console.log('  大小:', stats.size);
}

// ============================================
// 示例 6: 错误处理
// ============================================

export async function example6_ErrorHandling() {
  console.log('\n=== 示例 6: 错误处理 ===\n');
  
  const preprocessor = getQueryPreprocessor();
  
  const query = '测试查询';
  
  try {
    const result = await preprocessor.preprocess(query);
    console.log('预处理成功');
    console.log('置信度:', result.metadata.confidence);
  } catch (error: any) {
    console.error('预处理失败:', error.message);
    
    // 降级方案：使用原始查询
    console.log('使用降级方案：原始查询');
    const fallbackResult = {
      original: query,
      normalized: query,
      expanded: [],
      entities: [],
      metadata: {
        processingTime: 0,
        modulesApplied: [],
        confidence: 0,
        cached: false,
      },
    };
    
    console.log('降级结果:', fallbackResult);
  }
}

// ============================================
// 示例 7: 与搜索服务集成
// ============================================

export async function example7_SearchIntegration() {
  console.log('\n=== 示例 7: 与搜索服务集成 ===\n');
  
  // 模拟搜索请求
  const searchQuery = {
    query: '知识库检索精度优化',
    datasetIds: ['dataset-1'],
    options: {
      searchMode: 'hybrid' as const,
      limit: 10,
    },
    // 自定义预处理配置
    preprocessConfig: {
      modules: {
        normalization: true,
        expansion: true,
        entityRecognition: true,
        spellCheck: true,
        rewrite: false,
      },
      options: {
        maxExpansions: 3,
      },
    },
  };
  
  console.log('搜索查询:', searchQuery.query);
  console.log('预处理配置:', searchQuery.preprocessConfig);
  
  // 在实际使用中，SearchService 会自动应用预处理
  // const searchService = new SearchService(pool);
  // const results = await searchService.search(searchQuery);
  // console.log('预处理信息:', results.preprocessed);
}

// ============================================
// 示例 8: 模块独立使用
// ============================================

export async function example8_IndividualModules() {
  console.log('\n=== 示例 8: 模块独立使用 ===\n');
  
  const { 
    getNormalizationModule,
    getSpellCheckModule,
    getEntityRecognitionModule,
  } = await import('./index');
  
  const query = '2024年的API文档在哪里';
  
  // 1. 规范化
  const normalizer = getNormalizationModule();
  const normalized = await normalizer.normalize(query);
  console.log('规范化:', normalized.normalized);
  
  // 2. 拼写检查
  const spellChecker = getSpellCheckModule();
  const spellChecked = await spellChecker.check(query);
  console.log('拼写检查:', spellChecked.hasMistakes ? '有错误' : '无错误');
  
  // 3. 实体识别
  const entityRecognizer = getEntityRecognitionModule();
  const entities = await entityRecognizer.recognize(query);
  console.log('识别实体:', entities.map(e => `${e.text}(${e.type})`));
}

// ============================================
// 示例 9: 性能监控
// ============================================

export async function example9_PerformanceMonitoring() {
  console.log('\n=== 示例 9: 性能监控 ===\n');
  
  const preprocessor = getQueryPreprocessor();
  
  const queries = [
    '短查询',
    '这是一个中等长度的查询文本',
    '这是一个比较长的查询文本，包含了更多的信息和上下文，用于测试预处理性能',
  ];
  
  console.log('性能测试:\n');
  
  for (const query of queries) {
    const result = await preprocessor.preprocess(query);
    
    console.log(`查询长度: ${query.length} 字符`);
    console.log(`处理时间: ${result.metadata.processingTime}ms`);
    console.log(`应用模块: ${result.metadata.modulesApplied.length} 个`);
    console.log(`置信度: ${result.metadata.confidence.toFixed(2)}`);
    console.log('---');
  }
}

// ============================================
// 示例 10: 自定义词典
// ============================================

export async function example10_CustomDictionaries() {
  console.log('\n=== 示例 10: 自定义词典 ===\n');
  
  const { 
    getNormalizationModule,
    getSpellCheckModule,
    getExpansionModule,
  } = await import('./index');
  
  // 1. 添加自定义停用词
  const normalizer = getNormalizationModule();
  normalizer.addStopwords(['自定义', '停用词'], 'zh');
  console.log('已添加自定义停用词');
  
  // 2. 添加专业术语到拼写检查
  const spellChecker = getSpellCheckModule();
  spellChecker.addToDictionary([
    'Kubernetes',
    'PostgreSQL',
    'TypeScript',
    'LangChain',
    'Ollama',
  ], 100);
  console.log('已添加专业术语');
  
  // 3. 添加领域同义词
  const expander = getExpansionModule();
  expander.addSynonyms('容器', ['Docker', 'Container', 'Pod']);
  expander.addSynonyms('数据库', ['DB', 'Database', '存储']);
  console.log('已添加领域同义词');
  
  // 测试
  const query = 'Kubernetes容器数据库';
  const preprocessor = getQueryPreprocessor();
  const result = await preprocessor.preprocess(query);
  
  console.log('\n测试查询:', query);
  console.log('规范化:', result.normalized);
  console.log('扩展:', result.expanded);
}

// ============================================
// 运行所有示例
// ============================================

export async function runAllExamples() {
  console.log('查询预处理模块 - 使用示例\n');
  console.log('='.repeat(50));
  
  try {
    await example1_BasicUsage();
    await example2_CustomConfig();
    await example3_RuntimeConfig();
    await example4_BatchProcessing();
    await example5_Caching();
    await example6_ErrorHandling();
    await example7_SearchIntegration();
    await example8_IndividualModules();
    await example9_PerformanceMonitoring();
    await example10_CustomDictionaries();
    
    console.log('\n' + '='.repeat(50));
    console.log('所有示例运行完成！');
  } catch (error: any) {
    console.error('\n示例运行失败:', error.message);
    console.error(error.stack);
  }
}

// 如果直接运行此文件
if (import.meta.main) {
  runAllExamples();
}
