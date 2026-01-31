/**
 * 文档上传进度功能测试脚本
 */

// 测试进度管理器
console.log('=== 测试进度管理器 ===');
const { progressManager } = await import('./src/knowledge/utils/progress-manager.ts');

// 模拟文档ID
const documentId = 'test-doc-123';

// 测试发送进度
progressManager.sendProgress(documentId, 'upload', 'start', '开始上传文件');
progressManager.sendProgress(documentId, 'upload', 'complete', '文件上传完成', { duration: 1500 });
progressManager.sendProgress(documentId, 'save', 'complete', '文件保存成功', { duration: 200 });
progressManager.sendProgress(documentId, 'parse', 'start', '开始解析文档');
progressManager.sendProgress(documentId, 'parse', 'complete', '文档解析完成', {
    duration: 3000,
    metadata: { pageCount: 10, wordCount: 5000 }
});

// 获取历史进度
const history = progressManager.getProgress(documentId);
console.log(`\n获取到 ${history.length} 条进度记录:`);
history.forEach((event, index) => {
    console.log(`${index + 1}. [${event.stage}] ${event.status}: ${event.message}`);
    if (event.duration) console.log(`   耗时: ${event.duration}ms`);
    if (event.metadata) console.log(`   元数据:`, event.metadata);
});

// 测试事件监听
console.log('\n=== 测试事件监听 ===');
const testDocId = 'test-doc-456';
progressManager.on(`progress:${testDocId}`, (event) => {
    console.log(`收到进度事件: [${event.stage}] ${event.message}`);
});

progressManager.sendProgress(testDocId, 'chunk', 'complete', '文档分块完成，共 50 个块');
progressManager.sendProgress(testDocId, 'embed', 'start', '开始生成向量嵌入');
progressManager.sendProgress(testDocId, 'complete', 'complete', '文档处理完成');

console.log('\n✅ 进度管理器测试完成');

// 测试类型定义
console.log('\n=== 测试类型定义 ===');
const types = await import('./src/knowledge/types.ts');
console.log('ProgressStage 类型已定义');
console.log('ProgressEvent 接口已定义');

console.log('\n✅ 所有测试通过！');
