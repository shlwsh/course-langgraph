#!/usr/bin/env bun
/**
 * 知识库日志系统测试脚本
 * 测试日志记录、上下文传递和性能监控功能
 */

import { getKnowledgeLogger, createKnowledgeLogger } from './src/knowledge/utils/knowledge-logger';
import { withContext, generateRequestId } from './src/knowledge/utils/context';
import { Monitor } from './src/knowledge/utils/performance';

console.log('='.repeat(60));
console.log('知识库日志系统测试');
console.log('='.repeat(60));

// 测试 1: 基础日志功能
console.log('\n测试 1: 基础日志功能');
console.log('-'.repeat(60));

const logger1 = getKnowledgeLogger();
logger1.debug('这是一条 DEBUG 日志', { test: 'debug' });
logger1.info('这是一条 INFO 日志', { test: 'info' });
logger1.warn('这是一条 WARN 日志', { test: 'warn' });
logger1.error('这是一条 ERROR 日志', { test: 'error' });

// 测试 2: 上下文传递
console.log('\n测试 2: 上下文传递');
console.log('-'.repeat(60));

const logger2 = getKnowledgeLogger();
logger2.setContext({
    requestId: generateRequestId(),
    userId: 'user-123',
    datasetId: 'dataset-001',
    operation: 'test_context'
});

logger2.info('带上下文的日志', { message: '上下文会自动添加到日志中' });

// 测试 3: 性能监控
console.log('\n测试 3: 性能监控');
console.log('-'.repeat(60));

const logger3 = getKnowledgeLogger();
logger3.setContext({ operation: 'test_performance' });

logger3.startTimer('test_operation');
// 模拟耗时操作
await new Promise(resolve => setTimeout(resolve, 100));
const metrics = logger3.endTimer('test_operation');

logger3.logMetrics('test_operation', metrics);
logger3.info('性能测试完成', {
    duration: metrics.duration,
    memoryDelta: metrics.memoryUsage?.heapUsed
});

// 测试 4: 专用日志方法
console.log('\n测试 4: 专用日志方法');
console.log('-'.repeat(60));

const logger4 = getKnowledgeLogger();

// 文档上传日志
logger4.logUpload(
    { name: 'test.pdf', size: 1024000, type: 'application/pdf' },
    'started',
    { datasetId: 'dataset-001' }
);

logger4.logUpload(
    { name: 'test.pdf', size: 1024000 },
    'completed',
    { documentId: 'doc-001', duration: 1500 }
);

// 文档解析日志
logger4.logParsing('pdf', 'test.pdf', 0, { size: 1024000 });
logger4.logParsing('pdf', 'test.pdf', 50);
logger4.logParsing('pdf', 'test.pdf', 100, { pages: 10, sections: 25 });

// Embedding 日志
logger4.logEmbedding('bge-m3', 10, 2500, { avgDuration: 250 });

// 搜索日志
logger4.logSearch('糖尿病治疗', 'hybrid', 10, 1800, {
    vectorCount: 100,
    keywordCount: 85
});

// 测试 5: 进度记录
console.log('\n测试 5: 进度记录');
console.log('-'.repeat(60));

const logger5 = getKnowledgeLogger();
logger5.setContext({ operation: 'test_progress' });

for (let i = 1; i <= 10; i++) {
    logger5.logProgress('batch_processing', i, 10);
    await new Promise(resolve => setTimeout(resolve, 50));
}

// 测试 6: withContext 异步上下文
console.log('\n测试 6: withContext 异步上下文');
console.log('-'.repeat(60));

await withContext(
    {
        requestId: generateRequestId(),
        operation: 'async_test',
        userId: 'user-456'
    },
    async () => {
        const logger = getKnowledgeLogger();
        logger.info('异步上下文中的日志 1');

        await new Promise(resolve => setTimeout(resolve, 100));

        logger.info('异步上下文中的日志 2');
        logger.debug('上下文会在整个异步调用链中保持');
    }
);

// 测试 7: 性能监控装饰器（模拟）
console.log('\n测试 7: 性能监控装饰器');
console.log('-'.repeat(60));

class TestService {
    async slowOperation(): Promise<string> {
        const logger = getKnowledgeLogger();
        logger.startTimer('slow_operation');

        await new Promise(resolve => setTimeout(resolve, 200));

        const metrics = logger.endTimer('slow_operation');
        logger.logMetrics('slow_operation', metrics);

        return 'completed';
    }
}

const service = new TestService();
const result = await service.slowOperation();
console.log('操作结果:', result);

// 测试 8: 错误日志
console.log('\n测试 8: 错误日志');
console.log('-'.repeat(60));

const logger8 = getKnowledgeLogger();
logger8.setContext({
    requestId: generateRequestId(),
    operation: 'test_error'
});

try {
    throw new Error('这是一个测试错误');
} catch (error: any) {
    logger8.error('捕获到错误', {
        error: error.message,
        stack: error.stack
    });
}

// 测试 9: PageIndex 和向量操作日志
console.log('\n测试 9: PageIndex 和向量操作日志');
console.log('-'.repeat(60));

const logger9 = getKnowledgeLogger();

logger9.logPageIndex('结构分析', {
    documentId: 'doc-001',
    sections: 25,
    levels: 3
});

logger9.logPageIndex('语义标签提取', {
    documentId: 'doc-001',
    tags: ['医疗', '糖尿病', '治疗方案']
});

logger9.logVector('向量生成', {
    documentId: 'doc-001',
    chunkCount: 50,
    dimensions: 1024
});

logger9.logVector('向量存储', {
    documentId: 'doc-001',
    vectorCount: 50,
    duration: 850
});

// 测试 10: API 调用日志
console.log('\n测试 10: API 调用日志');
console.log('-'.repeat(60));

const logger10 = getKnowledgeLogger();

logger10.logApiCall('ollama/embed', 'POST', 200, 245, {
    model: 'bge-m3',
    inputLength: 512
});

logger10.logApiCall('ollama/embed', 'POST', 500, 1200, {
    model: 'bge-m3',
    error: 'Internal Server Error'
});

console.log('\n' + '='.repeat(60));
console.log('测试完成！');
console.log('='.repeat(60));
console.log('\n请检查 logs/app.log 文件查看完整日志输出');
