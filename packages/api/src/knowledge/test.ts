/**
 * 知识库模块集成测试
 */

import pool from '../config/database';
import { repository, documentService, searchService } from './index';

async function testKnowledgeBase() {
    console.log('🧪 开始测试知识库模块...\n');

    try {
        // 生成测试用户 ID
        const testUserId = crypto.randomUUID();
        console.log('👤 测试用户 ID:', testUserId);
        console.log('');

        // 测试 1: 创建知识库
        console.log('📝 测试 1: 创建知识库');
        const dataset = await repository.createDataset(
            {
                name: '测试知识库_' + Date.now(),
                description: '这是一个测试知识库',
                accessLevel: 'private',
                indexingConfig: {
                    enableVector: false,
                    enablePageIndex: true,
                    enableKeyword: true,
                    chunkSize: 512,
                    chunkOverlap: 50,
                    searchWeights: {
                        vectorWeight: 0,
                        keywordWeight: 0.5,
                        pageIndexWeight: 0.5,
                    },
                },
            },
            testUserId
        );
        console.log('✅ 知识库创建成功:', dataset.id);
        console.log('   名称:', dataset.name);
        console.log('   配置:', dataset.indexingConfig);
        console.log('');

        // 测试 2: 获取知识库列表
        console.log('📝 测试 2: 获取知识库列表');
        const datasets = await repository.listDatasets(testUserId);
        console.log('✅ 找到', datasets.length, '个知识库');
        console.log('');

        // 测试 3: 创建测试文档
        console.log('📝 测试 3: 创建测试文档');
        const testContent = `# API 文档

## 认证
使用 Bearer Token 进行认证。

## 端点
- GET /api/users - 获取用户列表
- POST /api/users - 创建用户
- PUT /api/users/:id - 更新用户
- DELETE /api/users/:id - 删除用户

## 示例
\`\`\`javascript
fetch('/api/users', {
  headers: {
    'Authorization': 'Bearer YOUR_TOKEN'
  }
});
\`\`\`
`;

        // 创建临时文件
        const testFile = new Blob([testContent], { type: 'text/markdown' });
        const filename = 'test-api-doc.md';

        const document = await documentService.uploadDocument({
            datasetId: dataset.id,
            file: testFile,
            filename,
            metadata: { category: 'api', version: '1.0' },
        });

        console.log('✅ 文档上传成功:', document.id);
        console.log('   文件名:', document.originalFilename);
        console.log('   状态:', document.processingStatus);
        console.log('');

        // 等待文档处理完成
        console.log('⏳ 等待文档处理...');
        await new Promise((resolve) => setTimeout(resolve, 2000));

        // 测试 4: 获取文档详情
        console.log('📝 测试 4: 获取文档详情');
        const docDetail = await documentService.getDocument(document.id);
        if (docDetail) {
            console.log('✅ 文档详情获取成功');
            console.log('   状态:', docDetail.processingStatus);
            console.log('   块数:', docDetail.chunkCount);
            console.log('');
        }

        // 测试 5: 获取文档块
        console.log('📝 测试 5: 获取文档块');
        const chunks = await repository.getDocumentChunks(document.id);
        console.log('✅ 找到', chunks.length, '个文档块');
        if (chunks.length > 0) {
            console.log('   第一个块预览:', chunks[0].content.substring(0, 50) + '...');
            console.log('   块类型:', chunks[0].chunkType);
            console.log('   Token 数:', chunks[0].tokenCount);
        }
        console.log('');

        // 测试 6: 搜索功能
        console.log('📝 测试 6: 搜索功能');
        const searchResult = await searchService.search({
            query: '认证',
            datasetIds: [dataset.id],
            options: {
                searchMode: 'hybrid',
                limit: 5,
                highlightQuery: true,
            },
        });

        console.log('✅ 搜索完成');
        console.log('   查询:', searchResult.query);
        console.log('   结果数:', searchResult.totalResults);
        console.log('   搜索时间:', searchResult.searchTime, 'ms');
        console.log('   搜索模式:', searchResult.searchMode);

        if (searchResult.results.length > 0) {
            console.log('\n   前 3 个结果:');
            searchResult.results.slice(0, 3).forEach((result, index) => {
                console.log(`   ${index + 1}. 分数: ${result.score.toFixed(4)}`);
                console.log(`      内容: ${result.content.substring(0, 60)}...`);
                if (result.highlightedContent) {
                    console.log(`      高亮: ${result.highlightedContent.substring(0, 60)}...`);
                }
            });
        }
        console.log('');

        // 测试 7: 关键词搜索
        console.log('📝 测试 7: 关键词搜索');
        const keywordResult = await searchService.search({
            query: 'API',
            datasetIds: [dataset.id],
            options: {
                searchMode: 'keyword',
                limit: 5,
            },
        });
        console.log('✅ 关键词搜索完成');
        console.log('   结果数:', keywordResult.totalResults);
        console.log('');

        // 测试 8: PageIndex 搜索
        console.log('📝 测试 8: PageIndex 搜索');
        const pageIndexResult = await searchService.search({
            query: '端点',
            datasetIds: [dataset.id],
            options: {
                searchMode: 'pageindex',
                limit: 5,
            },
        });
        console.log('✅ PageIndex 搜索完成');
        console.log('   结果数:', pageIndexResult.totalResults);
        console.log('');

        // 清理: 删除测试数据
        console.log('🧹 清理测试数据...');
        await documentService.deleteDocument(document.id);
        await repository.deleteDataset(dataset.id);
        console.log('✅ 测试数据已清理');
        console.log('');

        console.log('🎉 所有测试通过!');
    } catch (error: any) {
        console.error('❌ 测试失败:', error.message);
        console.error(error.stack);
    } finally {
        // 关闭数据库连接
        await pool.end();
    }
}

// 运行测试
testKnowledgeBase();
