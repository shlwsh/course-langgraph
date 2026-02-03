#!/usr/bin/env bun

/**
 * 文档处理验证脚本（本地模式）
 * 验证本地向量存储模式下的文档处理功能
 */

import { config } from 'dotenv';

config();

const KNOWLEDGE_SERVICE_URL = process.env.KNOWLEDGE_SERVICE_URL || 'http://localhost:8912';

interface TestResult {
    filename: string;
    success: boolean;
    message: string;
    documentId?: string;
    chunkCount?: number;
    duration?: number;
}

const results: TestResult[] = [];

/**
 * 检查知识库服务健康状态
 */
async function checkKnowledgeServiceHealth(): Promise<boolean> {
    try {
        const response = await fetch(`${KNOWLEDGE_SERVICE_URL}/health`, {
            signal: AbortSignal.timeout(5000),
        });
        
        if (!response.ok) {
            console.log(`❌ 知识库服务不可用: HTTP ${response.status}`);
            return false;
        }
        
        console.log(`✅ 知识库服务健康\n`);
        return true;
    } catch (error: any) {
        console.log(`❌ 知识库服务连接失败: ${error.message}\n`);
        return false;
    }
}

/**
 * 获取或创建测试数据集
 */
async function getOrCreateDataset(): Promise<string> {
    try {
        // 尝试获取现有数据集
        const response = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/datasets`);
        
        if (response.ok) {
            const result = await response.json();
            const datasets = result.data?.datasets || result.data || [];
            if (datasets.length > 0) {
                console.log(`使用现有数据集: ${datasets[0].name} (${datasets[0].id})\n`);
                return datasets[0].id;
            }
        }
        
        throw new Error('没有找到数据集，请先创建数据集');
    } catch (error: any) {
        throw new Error(`获取数据集失败: ${error.message}`);
    }
}

/**
 * 重新处理文档
 */
async function reprocessDocument(documentId: string, filename: string): Promise<TestResult> {
    const startTime = Date.now();
    
    try {
        console.log(`  处理: ${filename}`);
        
        const response = await fetch(
            `${KNOWLEDGE_SERVICE_URL}/api/documents/${documentId}/reprocess`,
            {
                method: 'POST',
                signal: AbortSignal.timeout(120000), // 2分钟超时
            }
        );
        
        if (!response.ok) {
            const error = await response.json().catch(() => ({ error: response.statusText }));
            return {
                filename,
                success: false,
                message: error.error || `HTTP ${response.status}`,
                duration: Date.now() - startTime,
            };
        }
        
        // 等待处理完成
        let attempts = 0;
        const maxAttempts = 30; // 最多等待30秒
        
        while (attempts < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            const docResponse = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/documents/${documentId}`);
            if (!docResponse.ok) {
                continue;
            }
            
            const doc = await docResponse.json();
            
            if (doc.processingStatus === 'completed') {
                return {
                    filename,
                    success: true,
                    message: '处理成功',
                    documentId,
                    chunkCount: doc.chunkCount,
                    duration: Date.now() - startTime,
                };
            }
            
            if (doc.processingStatus === 'failed') {
                return {
                    filename,
                    success: false,
                    message: doc.errorMessage || '处理失败',
                    documentId,
                    duration: Date.now() - startTime,
                };
            }
            
            attempts++;
        }
        
        return {
            filename,
            success: false,
            message: '处理超时',
            documentId,
            duration: Date.now() - startTime,
        };
    } catch (error: any) {
        return {
            filename,
            success: false,
            message: error.message,
            duration: Date.now() - startTime,
        };
    }
}

/**
 * 获取数据集中的所有文档
 */
async function getDocuments(datasetId: string): Promise<any[]> {
    try {
        const response = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/datasets/${datasetId}/documents`);
        
        if (!response.ok) {
            throw new Error(`获取文档列表失败: HTTP ${response.status}`);
        }
        
        const result = await response.json();
        return result.data?.documents || result.data || [];
    } catch (error: any) {
        console.log(`⚠️  获取文档列表失败: ${error.message}`);
        return [];
    }
}

/**
 * 打印测试结果
 */
function printResults() {
    console.log('\n' + '='.repeat(100));
    console.log('文档处理验证结果');
    console.log('='.repeat(100) + '\n');
    
    const successCount = results.filter(r => r.success).length;
    const totalCount = results.length;
    
    results.forEach((result, index) => {
        const icon = result.success ? '✅' : '❌';
        const duration = result.duration ? ` (${(result.duration / 1000).toFixed(1)}s)` : '';
        const chunks = result.chunkCount ? `, ${result.chunkCount} 个块` : '';
        
        console.log(`${index + 1}. ${icon} ${result.filename}${duration}${chunks}`);
        console.log(`   ${result.message}`);
        if (result.documentId) {
            console.log(`   文档ID: ${result.documentId}`);
        }
        console.log();
    });
    
    console.log('='.repeat(100));
    console.log(`总计: ${successCount}/${totalCount} 成功`);
    console.log('='.repeat(100) + '\n');
    
    if (successCount === totalCount) {
        console.log('🎉 所有文档处理成功！');
        process.exit(0);
    } else {
        console.log(`⚠️  ${totalCount - successCount} 个文档处理失败`);
        process.exit(1);
    }
}

/**
 * 主函数
 */
async function main() {
    console.log('='.repeat(100));
    console.log('文档处理验证脚本（本地模式）');
    console.log('='.repeat(100) + '\n');
    
    console.log(`知识库服务: ${KNOWLEDGE_SERVICE_URL}`);
    console.log(`向量存储模式: 本地 LanceDB\n`);
    
    // 检查服务健康状态
    console.log('检查服务健康状态...\n');
    
    const knowledgeServiceHealthy = await checkKnowledgeServiceHealth();
    if (!knowledgeServiceHealthy) {
        console.log('❌ 知识库服务不可用，请先启动服务');
        process.exit(1);
    }
    
    // 获取数据集
    console.log('获取数据集...\n');
    const datasetId = await getOrCreateDataset();
    
    // 获取已上传的文档
    console.log('获取已上传的文档...\n');
    const documents = await getDocuments(datasetId);
    
    if (documents.length === 0) {
        console.log('⚠️  没有找到已上传的文档');
        console.log('请先上传文档到知识库');
        process.exit(1);
    }
    
    console.log(`找到 ${documents.length} 个文档\n`);
    console.log('开始重新处理文档...\n');
    
    // 重新处理每个文档（限制数量避免时间过长）
    const maxDocuments = 5;
    const documentsToProcess = documents.slice(0, maxDocuments);
    
    if (documents.length > maxDocuments) {
        console.log(`⚠️  文档数量较多，仅处理前 ${maxDocuments} 个文档\n`);
    }
    
    for (const doc of documentsToProcess) {
        const result = await reprocessDocument(doc.id, doc.originalFilename);
        results.push(result);
        
        // 每处理一个文档后暂停一下
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    // 打印结果
    printResults();
}

main().catch(error => {
    console.error('验证执行失败:', error);
    process.exit(1);
});
