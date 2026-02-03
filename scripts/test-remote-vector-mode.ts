/**
 * 测试远程向量存储模式
 * 验证文档上传和向量处理功能
 */

import { readdir } from 'fs/promises';
import { join } from 'path';

const KNOWLEDGE_API = 'http://localhost:8912';
const VECTOR_API = 'http://localhost:8914';
const UPLOADS_DIR = join(process.cwd(), 'packages/knowledge-service/data/uploads');

/**
 * 检查服务健康状态
 */
async function checkHealth() {
    console.log('\n=== 检查服务健康状态 ===\n');
    
    // 检查向量存储服务
    try {
        const vectorRes = await fetch(`${VECTOR_API}/health`);
        const vectorHealth = await vectorRes.json();
        console.log('✓ 向量存储服务:', vectorHealth);
    } catch (error: any) {
        console.error('✗ 向量存储服务不可用:', error.message);
        process.exit(1);
    }
    
    // 检查知识库服务
    try {
        const knowledgeRes = await fetch(`${KNOWLEDGE_API}/health`);
        const knowledgeHealth = await knowledgeRes.json();
        console.log('✓ 知识库服务:', knowledgeHealth);
    } catch (error: any) {
        console.error('✗ 知识库服务不可用:', error.message);
        process.exit(1);
    }
}

/**
 * 获取向量统计信息
 */
async function getVectorStats() {
    const res = await fetch(`${VECTOR_API}/stats`);
    return await res.json();
}

/**
 * 创建测试数据集
 */
async function createTestDataset() {
    console.log('\n=== 创建测试数据集 ===\n');
    
    const timestamp = Date.now();
    const res = await fetch(`${KNOWLEDGE_API}/api/datasets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: `远程向量测试_${timestamp}`,
            description: '用于测试远程向量存储模式',
        }),
    });
    
    if (!res.ok) {
        const error = await res.json().catch(() => ({ error: res.statusText }));
        console.error('创建数据集失败:', error);
        throw new Error(`创建数据集失败: ${res.status} - ${JSON.stringify(error)}`);
    }
    
    const result = await res.json();
    const dataset = result.data;
    console.log('✓ 数据集创建成功:', dataset);
    return dataset.id;
}

/**
 * 上传测试文档
 */
async function uploadDocument(datasetId: string, filePath: string) {
    const file = Bun.file(filePath);
    const fileName = filePath.split('/').pop() || 'unknown';
    
    const formData = new FormData();
    formData.append('files', file, fileName);
    
    const res = await fetch(`${KNOWLEDGE_API}/api/datasets/${datasetId}/documents`, {
        method: 'POST',
        body: formData,
    });
    
    if (!res.ok) {
        const error = await res.text();
        throw new Error(`上传失败: ${error}`);
    }
    
    const result = await res.json();
    // 返回第一个成功上传的文档
    return result.data.documents[0];
}

/**
 * 等待文档处理完成
 */
async function waitForProcessing(documentId: string, maxWait: number = 60000) {
    const startTime = Date.now();
    
    while (Date.now() - startTime < maxWait) {
        const res = await fetch(`${KNOWLEDGE_API}/api/documents/${documentId}`);
        const doc = await res.json();
        
        if (doc.status === 'completed') {
            return doc;
        } else if (doc.status === 'failed') {
            throw new Error(`文档处理失败: ${doc.error_message}`);
        }
        
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    throw new Error('文档处理超时');
}

/**
 * 测试向量搜索
 */
async function testSearch(datasetId: string, query: string) {
    console.log(`\n搜索测试: "${query}"`);
    
    const res = await fetch(`${KNOWLEDGE_API}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            query,
            datasetIds: [datasetId],
            options: {
                topK: 3,
            },
        }),
    });
    
    if (!res.ok) {
        throw new Error(`搜索失败: ${res.status}`);
    }
    
    const response = await res.json();
    const results = response.data.results || [];
    console.log(`找到 ${results.length} 个结果:`);
    results.forEach((r: any, i: number) => {
        console.log(`  ${i + 1}. 相似度: ${r.score.toFixed(3)} - ${r.content.substring(0, 50)}...`);
    });
    
    return results;
}

/**
 * 主测试流程
 */
async function main() {
    try {
        console.log('='.repeat(60));
        console.log('远程向量存储模式测试');
        console.log('='.repeat(60));
        
        // 1. 检查服务健康状态
        await checkHealth();
        
        // 2. 获取初始统计
        const initialStats = await getVectorStats();
        console.log('\n初始向量统计:', initialStats);
        
        // 3. 创建测试数据集
        const datasetId = await createTestDataset();
        
        // 4. 查找测试文档
        console.log('\n=== 查找测试文档 ===\n');
        const files = await readdir(UPLOADS_DIR);
        const testFiles = files
            .filter(f => f.endsWith('.txt') || f.endsWith('.md'))
            .slice(0, 3); // 只测试前3个文档
        
        if (testFiles.length === 0) {
            console.log('未找到测试文档，跳过上传测试');
            return;
        }
        
        console.log(`找到 ${testFiles.length} 个测试文档:`, testFiles);
        
        // 5. 上传并处理文档
        console.log('\n=== 上传并处理文档 ===\n');
        const documents = [];
        
        for (const file of testFiles) {
            const filePath = join(UPLOADS_DIR, file);
            console.log(`\n处理文档: ${file}`);
            
            try {
                // 上传
                const doc = await uploadDocument(datasetId, filePath);
                console.log(`  ✓ 上传成功: ${doc.id}`);
                
                // 等待处理
                console.log('  等待处理...');
                const processed = await waitForProcessing(doc.id);
                console.log(`  ✓ 处理完成: ${processed.chunk_count} 个块`);
                
                documents.push(processed);
            } catch (error: any) {
                console.error(`  ✗ 处理失败:`, error.message);
            }
        }
        
        // 6. 获取最终统计
        console.log('\n=== 向量统计 ===\n');
        const finalStats = await getVectorStats();
        console.log('最终向量统计:', finalStats);
        console.log(`新增向量数: ${finalStats.total_vectors - initialStats.total_vectors}`);
        
        // 7. 测试搜索
        if (documents.length > 0) {
            console.log('\n=== 测试向量搜索 ===\n');
            await testSearch(datasetId, 'AI 技术');
            await testSearch(datasetId, '测试文档');
        }
        
        console.log('\n' + '='.repeat(60));
        console.log('✓ 测试完成');
        console.log('='.repeat(60));
        
    } catch (error: any) {
        console.error('\n✗ 测试失败:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

main();
