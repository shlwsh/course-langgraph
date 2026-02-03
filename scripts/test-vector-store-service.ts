#!/usr/bin/env bun

/**
 * 向量存储服务测试脚本
 * 测试本地模式和远程模式的切换
 */

import { config } from 'dotenv';

config();

interface TestResult {
    name: string;
    success: boolean;
    message: string;
    duration?: number;
}

const results: TestResult[] = [];

/**
 * 测试远程向量存储服务健康检查
 */
async function testRemoteHealth(): Promise<TestResult> {
    const startTime = Date.now();
    const url = process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8914';
    
    try {
        const response = await fetch(`${url}/health`, {
            signal: AbortSignal.timeout(5000),
        });
        
        if (!response.ok) {
            return {
                name: '远程服务健康检查',
                success: false,
                message: `HTTP ${response.status}`,
                duration: Date.now() - startTime,
            };
        }
        
        const data = await response.json();
        
        return {
            name: '远程服务健康检查',
            success: true,
            message: `状态: ${data.status}, 后端: ${data.backend}`,
            duration: Date.now() - startTime,
        };
    } catch (error: any) {
        return {
            name: '远程服务健康检查',
            success: false,
            message: error.message,
            duration: Date.now() - startTime,
        };
    }
}

/**
 * 测试向量添加
 */
async function testAddVectors(): Promise<TestResult> {
    const startTime = Date.now();
    const url = process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8914';
    
    try {
        const testVectors = {
            vectors: [
                {
                    chunk_id: 'test_chunk_1',
                    document_id: 'test_doc_1',
                    dataset_id: 'test_dataset',
                    embedding: Array(1024).fill(0).map(() => Math.random()),
                    content: '这是测试内容 1',
                    metadata: { model: 'test-model' },
                },
                {
                    chunk_id: 'test_chunk_2',
                    document_id: 'test_doc_1',
                    dataset_id: 'test_dataset',
                    embedding: Array(1024).fill(0).map(() => Math.random()),
                    content: '这是测试内容 2',
                    metadata: { model: 'test-model' },
                },
            ],
        };
        
        const response = await fetch(`${url}/vectors`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(testVectors),
            signal: AbortSignal.timeout(10000),
        });
        
        if (!response.ok) {
            const error = await response.json().catch(() => ({ error: response.statusText }));
            return {
                name: '向量添加测试',
                success: false,
                message: error.error || `HTTP ${response.status}`,
                duration: Date.now() - startTime,
            };
        }
        
        const data = await response.json();
        
        return {
            name: '向量添加测试',
            success: true,
            message: `成功添加 ${data.count} 个向量`,
            duration: Date.now() - startTime,
        };
    } catch (error: any) {
        return {
            name: '向量添加测试',
            success: false,
            message: error.message,
            duration: Date.now() - startTime,
        };
    }
}

/**
 * 测试向量搜索
 */
async function testSearch(): Promise<TestResult> {
    const startTime = Date.now();
    const url = process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8914';
    
    try {
        const searchRequest = {
            embedding: Array(1024).fill(0).map(() => Math.random()),
            dataset_id: 'test_dataset',
            limit: 5,
        };
        
        const response = await fetch(`${url}/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(searchRequest),
            signal: AbortSignal.timeout(10000),
        });
        
        if (!response.ok) {
            const error = await response.json().catch(() => ({ error: response.statusText }));
            return {
                name: '向量搜索测试',
                success: false,
                message: error.error || `HTTP ${response.status}`,
                duration: Date.now() - startTime,
            };
        }
        
        const data = await response.json();
        
        return {
            name: '向量搜索测试',
            success: true,
            message: `找到 ${data.results.length} 个结果`,
            duration: Date.now() - startTime,
        };
    } catch (error: any) {
        return {
            name: '向量搜索测试',
            success: false,
            message: error.message,
            duration: Date.now() - startTime,
        };
    }
}

/**
 * 测试统计信息
 */
async function testStats(): Promise<TestResult> {
    const startTime = Date.now();
    const url = process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8914';
    
    try {
        const response = await fetch(`${url}/stats`, {
            signal: AbortSignal.timeout(5000),
        });
        
        if (!response.ok) {
            return {
                name: '统计信息测试',
                success: false,
                message: `HTTP ${response.status}`,
                duration: Date.now() - startTime,
            };
        }
        
        const data = await response.json();
        
        return {
            name: '统计信息测试',
            success: true,
            message: `总向量数: ${data.total_vectors}, 数据集数: ${data.datasets.length}`,
            duration: Date.now() - startTime,
        };
    } catch (error: any) {
        return {
            name: '统计信息测试',
            success: false,
            message: error.message,
            duration: Date.now() - startTime,
        };
    }
}

/**
 * 测试删除操作
 */
async function testDelete(): Promise<TestResult> {
    const startTime = Date.now();
    const url = process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8914';
    
    try {
        const response = await fetch(`${url}/vectors/document/test_doc_1`, {
            method: 'DELETE',
            signal: AbortSignal.timeout(5000),
        });
        
        if (!response.ok && response.status !== 204) {
            const error = await response.json().catch(() => ({ error: response.statusText }));
            return {
                name: '删除操作测试',
                success: false,
                message: error.error || `HTTP ${response.status}`,
                duration: Date.now() - startTime,
            };
        }
        
        return {
            name: '删除操作测试',
            success: true,
            message: '删除成功',
            duration: Date.now() - startTime,
        };
    } catch (error: any) {
        return {
            name: '删除操作测试',
            success: false,
            message: error.message,
            duration: Date.now() - startTime,
        };
    }
}

/**
 * 打印测试结果
 */
function printResults() {
    console.log('\n' + '='.repeat(80));
    console.log('向量存储服务测试结果');
    console.log('='.repeat(80) + '\n');
    
    const successCount = results.filter(r => r.success).length;
    const totalCount = results.length;
    
    results.forEach((result, index) => {
        const icon = result.success ? '✅' : '❌';
        const duration = result.duration ? ` (${result.duration}ms)` : '';
        console.log(`${index + 1}. ${icon} ${result.name}${duration}`);
        console.log(`   ${result.message}\n`);
    });
    
    console.log('='.repeat(80));
    console.log(`总计: ${successCount}/${totalCount} 通过`);
    console.log('='.repeat(80) + '\n');
    
    if (successCount === totalCount) {
        console.log('🎉 所有测试通过！');
        process.exit(0);
    } else {
        console.log('⚠️  部分测试失败');
        process.exit(1);
    }
}

/**
 * 主函数
 */
async function main() {
    console.log('开始测试向量存储服务...\n');
    console.log(`服务地址: ${process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8914'}\n`);
    
    // 执行测试
    results.push(await testRemoteHealth());
    
    if (results[0].success) {
        results.push(await testAddVectors());
        results.push(await testSearch());
        results.push(await testStats());
        results.push(await testDelete());
    } else {
        console.log('\n❌ 服务不可用，跳过其他测试\n');
    }
    
    // 打印结果
    printResults();
}

main().catch(error => {
    console.error('测试执行失败:', error);
    process.exit(1);
});
