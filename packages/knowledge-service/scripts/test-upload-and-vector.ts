/**
 * 测试文件上传、向量保存和 PageIndex 处理
 */

import { readFileSync } from 'fs';
import { join } from 'path';

const API_BASE = 'http://localhost:8912/api';

async function testUploadAndVector() {
    console.log('=== 测试文件上传、向量保存和 PageIndex 处理 ===\n');

    try {
        // 1. 创建测试知识库
        console.log('1. 创建测试知识库...');
        const datasetResponse = await fetch(`${API_BASE}/datasets`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: `测试知识库_${Date.now()}`,
                description: '用于测试向量保存和 PageIndex',
                indexingConfig: {
                    chunkSize: 512,
                    chunkOverlap: 50,
                    enableVector: true,
                    enablePageIndex: true,
                    vectorModel: 'bge-m3'
                }
            })
        });

        if (!datasetResponse.ok) {
            throw new Error(`创建知识库失败: ${datasetResponse.status}`);
        }

        const datasetData = await datasetResponse.json();
        const datasetId = datasetData.data.id;
        console.log(`✅ 知识库创建成功: ${datasetId}\n`);

        // 2. 创建测试文件
        console.log('2. 准备测试文件...');
        const testContent = `# 测试文档

## 第一章：介绍
这是一个测试文档，用于验证向量保存和 PageIndex 功能。

## 第二章：技术架构
本系统采用 LanceDB 作为向量数据库，PostgreSQL 作为关系数据库。

### 2.1 向量存储
向量存储使用 LanceDB，支持高性能的相似度搜索。

### 2.2 PageIndex
PageIndex 用于结构化文档的快速导航和检索。

## 第三章：总结
系统功能完善，性能优异。
`;

        const blob = new Blob([testContent], { type: 'text/markdown' });
        const formData = new FormData();
        formData.append('files', blob, 'test-document.md');

        console.log('✅ 测试文件准备完成\n');

        // 3. 上传文件
        console.log('3. 上传文件...');
        const uploadResponse = await fetch(`${API_BASE}/datasets/${datasetId}/documents`, {
            method: 'POST',
            body: formData
        });

        if (!uploadResponse.ok) {
            throw new Error(`文件上传失败: ${uploadResponse.status}`);
        }

        const uploadData = await uploadResponse.json();
        const documentId = uploadData.data.documents[0].id;
        console.log(`✅ 文件上传成功: ${documentId}\n`);

        // 4. 等待处理完成
        console.log('4. 等待文档处理完成...');
        let processed = false;
        let attempts = 0;
        const maxAttempts = 30; // 最多等待30秒

        while (!processed && attempts < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            attempts++;

            const docResponse = await fetch(`${API_BASE}/documents/${documentId}`);
            if (!docResponse.ok) continue;

            const docData = await docResponse.json();
            const status = docData.data.processingStatus;

            console.log(`  状态: ${status} (${attempts}/${maxAttempts})`);

            if (status === 'completed') {
                processed = true;
                console.log(`✅ 文档处理完成 (耗时 ${attempts} 秒)\n`);
            } else if (status === 'failed') {
                throw new Error('文档处理失败');
            }
        }

        if (!processed) {
            throw new Error('文档处理超时');
        }

        // 5. 检查文档块
        console.log('5. 检查文档块...');
        const chunksResponse = await fetch(`${API_BASE}/documents/${documentId}/chunks`);
        if (!chunksResponse.ok) {
            throw new Error(`获取文档块失败: ${chunksResponse.status}`);
        }

        const chunksData = await chunksResponse.json();
        const chunks = chunksData.data;
        console.log(`✅ 文档块数量: ${chunks.length}`);
        console.log(`   示例块内容: ${chunks[0]?.content?.substring(0, 50)}...\n`);

        // 6. 检查向量存储
        console.log('6. 检查向量存储...');
        const { lanceDBVectorStore } = await import('../src/core/lancedb-vector-store');
        await lanceDBVectorStore.initialize();
        
        const stats = await lanceDBVectorStore.getStats(datasetId);
        console.log(`✅ 向量数量: ${stats.total}`);
        
        if (stats.total === 0) {
            console.log('❌ 警告: 向量库中没有数据！');
        } else if (stats.total !== chunks.length) {
            console.log(`⚠️  警告: 向量数量 (${stats.total}) 与文档块数量 (${chunks.length}) 不匹配`);
        } else {
            console.log('✅ 向量数量与文档块数量匹配\n');
        }

        // 7. 测试向量搜索
        console.log('7. 测试向量搜索...');
        const searchResponse = await fetch(`${API_BASE}/search/vector`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                datasetId,
                query: '向量存储',
                limit: 3
            })
        });

        if (!searchResponse.ok) {
            throw new Error(`向量搜索失败: ${searchResponse.status}`);
        }

        const searchData = await searchResponse.json();
        const results = searchData.data;
        console.log(`✅ 搜索结果数量: ${results.length}`);
        if (results.length > 0) {
            console.log(`   最相关结果: ${results[0].content.substring(0, 50)}...`);
            console.log(`   相似度: ${results[0].similarity.toFixed(4)}\n`);
        }

        // 8. 检查 PageIndex
        console.log('8. 检查 PageIndex...');
        const { pool } = await import('../src/config/database');
        
        const pageIndexResult = await pool.query(
            'SELECT * FROM page_index WHERE document_id = $1',
            [documentId]
        );
        
        console.log(`✅ PageIndex 条目数量: ${pageIndexResult.rows.length}`);
        if (pageIndexResult.rows.length > 0) {
            console.log('   示例条目:');
            pageIndexResult.rows.slice(0, 3).forEach((row, i) => {
                console.log(`   ${i + 1}. ${row.section_path.join(' > ')}`);
            });
        } else {
            console.log('⚠️  警告: PageIndex 中没有数据');
        }
        console.log();

        // 9. 清理测试数据
        console.log('9. 清理测试数据...');
        const deleteResponse = await fetch(`${API_BASE}/datasets/${datasetId}`, {
            method: 'DELETE'
        });

        if (deleteResponse.ok) {
            console.log('✅ 测试数据清理完成\n');
        }

        // 总结
        console.log('=== 测试总结 ===');
        console.log(`✅ 文档上传: 成功`);
        console.log(`✅ 文档处理: 成功`);
        console.log(`✅ 文档块生成: ${chunks.length} 个`);
        console.log(`${stats.total > 0 ? '✅' : '❌'} 向量保存: ${stats.total} 个`);
        console.log(`${results.length > 0 ? '✅' : '❌'} 向量搜索: ${results.length} 个结果`);
        console.log(`${pageIndexResult.rows.length > 0 ? '✅' : '⚠️ '} PageIndex: ${pageIndexResult.rows.length} 个条目`);

        if (stats.total > 0 && results.length > 0 && pageIndexResult.rows.length > 0) {
            console.log('\n🎉 所有测试通过！');
        } else {
            console.log('\n⚠️  部分功能可能存在问题，请检查日志');
        }

    } catch (error: any) {
        console.error('\n❌ 测试失败:', error.message);
        console.error('详细错误:', error);
    }
}

testUploadAndVector();
