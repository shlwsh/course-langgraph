/**
 * 预处理模块测试脚本
 * 运行: bun run packages/agent-service/src/knowledge/preprocessing/test-preprocessing.ts
 */

import { getQueryPreprocessor } from './query-preprocessor';
import { getNormalizationModule } from './normalization-module';
import { getSpellCheckModule } from './spell-check-module';
import { getEntityRecognitionModule } from './entity-recognition-module';
import { getExpansionModule } from './expansion-module';

async function testNormalization() {
  console.log('\n=== 测试规范化模块 ===');
  const normalizer = getNormalizationModule();
  
  const testCases = [
    '这是一个测试查询',
    'This is a test query',
    '如何提高搜索精度？',
    'How to improve search accuracy',
  ];

  for (const query of testCases) {
    const result = await normalizer.normalize(query);
    console.log(`\n原始: ${query}`);
    console.log(`规范化: ${result.normalized}`);
    console.log(`移除停用词: ${result.removedStopwords.join(', ')}`);
    console.log(`语言: ${result.language}`);
  }
}

async function testSpellCheck() {
  console.log('\n=== 测试拼写检查模块 ===');
  const spellChecker = getSpellCheckModule();
  
  const testCases = [
    'serach query',
    'docment retrieval',
    'knowlege base',
  ];

  for (const query of testCases) {
    const result = await spellChecker.check(query);
    console.log(`\n原始: ${query}`);
    console.log(`纠正: ${result.corrected}`);
    console.log(`有错误: ${result.hasMistakes}`);
    if (result.corrections.length > 0) {
      console.log('纠正详情:');
      result.corrections.forEach(c => {
        console.log(`  ${c.original} -> ${c.suggestion} (置信度: ${c.confidence.toFixed(2)})`);
      });
    }
  }
}

async function testEntityRecognition() {
  console.log('\n=== 测试实体识别模块 ===');
  const entityRecognizer = getEntityRecognitionModule();
  
  const testCases = [
    '2024年1月1日在北京召开会议',
    '阿里巴巴公司的API文档',
    '下午3点开会讨论PostgreSQL优化',
    '100万用户使用该系统',
  ];

  for (const query of testCases) {
    const entities = await entityRecognizer.recognize(query);
    console.log(`\n查询: ${query}`);
    console.log(`识别实体数: ${entities.length}`);
    entities.forEach(entity => {
      console.log(`  - ${entity.text} [${entity.type}] 权重:${entity.weight.toFixed(2)} 置信度:${entity.confidence.toFixed(2)}`);
    });
  }
}

async function testExpansion() {
  console.log('\n=== 测试查询扩展模块 ===');
  const expander = getExpansionModule();
  
  const testCases = [
    '搜索精度',
    '知识库优化',
    '文档检索',
  ];

  for (const query of testCases) {
    console.log(`\n原始查询: ${query}`);
    try {
      const result = await expander.expand(query, 3);
      console.log('扩展查询:');
      result.expansions.forEach((exp, i) => {
        console.log(`  ${i + 1}. ${exp}`);
      });
      
      if (result.synonyms.size > 0) {
        console.log('同义词:');
        for (const [word, syns] of result.synonyms.entries()) {
          console.log(`  ${word}: ${syns.join(', ')}`);
        }
      }
    } catch (error: any) {
      console.log(`  扩展失败: ${error.message}`);
    }
  }
}

async function testFullPreprocessing() {
  console.log('\n=== 测试完整预处理流程 ===');
  
  // 快速模式（不使用 LLM）
  const fastPreprocessor = getQueryPreprocessor({
    modules: {
      normalization: true,
      spellCheck: true,
      entityRecognition: true,
      expansion: false,
      rewrite: false,
    },
  });

  const testCases = [
    '检索精度不高',
    '如何优化知识库搜索',
    '2024年的API文档在哪里',
    'serach for docments',
  ];

  for (const query of testCases) {
    console.log(`\n原始查询: ${query}`);
    const result = await fastPreprocessor.preprocess(query);
    
    console.log(`规范化: ${result.normalized}`);
    
    if (result.spellCorrected && result.spellCorrected !== query) {
      console.log(`拼写纠正: ${result.spellCorrected}`);
    }
    
    if (result.entities.length > 0) {
      console.log(`识别实体: ${result.entities.map(e => e.text).join(', ')}`);
    }
    
    if (result.expanded.length > 0) {
      console.log(`扩展查询: ${result.expanded.join(', ')}`);
    }
    
    console.log(`处理时间: ${result.metadata.processingTime}ms`);
    console.log(`应用模块: ${result.metadata.modulesApplied.join(', ')}`);
    console.log(`置信度: ${result.metadata.confidence.toFixed(2)}`);
  }
}

async function testCaching() {
  console.log('\n=== 测试缓存机制 ===');
  const preprocessor = getQueryPreprocessor({
    options: {
      cacheEnabled: true,
      cacheTTL: 60,
    },
  });

  const query = '测试缓存查询';

  // 第一次调用
  console.log('\n第一次调用:');
  const result1 = await preprocessor.preprocess(query);
  console.log(`处理时间: ${result1.metadata.processingTime}ms`);
  console.log(`使用缓存: ${result1.metadata.cached}`);

  // 第二次调用（应该使用缓存）
  console.log('\n第二次调用:');
  const result2 = await preprocessor.preprocess(query);
  console.log(`处理时间: ${result2.metadata.processingTime}ms`);
  console.log(`使用缓存: ${result2.metadata.cached}`);

  // 缓存统计
  const stats = preprocessor.getCacheStats();
  console.log(`\n缓存统计:`);
  console.log(`  缓存大小: ${stats.size}`);
}

async function runAllTests() {
  console.log('开始测试查询预处理模块...\n');
  
  try {
    await testNormalization();
    await testSpellCheck();
    await testEntityRecognition();
    await testExpansion();
    await testFullPreprocessing();
    await testCaching();
    
    console.log('\n\n✅ 所有测试完成！');
  } catch (error: any) {
    console.error('\n\n❌ 测试失败:', error.message);
    console.error(error.stack);
  }
}

// 运行测试
runAllTests();
