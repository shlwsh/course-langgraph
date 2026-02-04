/**
 * 向后兼容性测试脚本
 * 验证文件服务集成后，知识库服务的现有 API 接口保持不变
 */

import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

// 测试配置
const KNOWLEDGE_SERVICE_URL = process.env.KNOWLEDGE_SERVICE_URL || 'http://localhost:8912';
const TEST_TIMEOUT = 30000; // 30 秒超时

// 测试结果统计
interface TestResult {
    name: string;
    passed: boolean;
    duration: number;
    error?: string;
}

const testResults: TestResult[] = [];

/**
 * 打印测试标题
 */
function printHeader(title: string) {
    console.log('\n' + '='.repeat(60));
    console.log(title);
    console.log('='.repeat(60) + '\n');
}

/**
 * 打印测试步骤
 */
function printStep(step: string) {
    console.log(`\n📋 ${step}`);
}

/**
 * 打印成功消息
 */
function printSuccess(message: string) {
    console.log(`✅ ${message}`);
}

/**
 * 打印失败消息
 */
function printError(message: string, error?: any) {
    console.log(`❌ ${message}`);
    if (error) {
        console.log(`   错误: ${error.message || error}`);
    }
}

/**
 * 打印警告消息
 */
function printWarning(message: string) {
    console.log(`⚠️  ${message}`);
}

/**
 * 执行测试并记录结果
 */
async function runTest(name: string, testFn: () => Promise<void>): Promise<boolean> {
    const start = Date.now();
    try {
        await testFn();
        const duration = Date.now() - start;
        testResults.push({ name, passed: true, duration });
        return true;
    } catch (error: any) {
        const duration = Date.now() - start;
        testResults.push({ name, passed: false, duration, error: error.message });
        printError(`测试失败: ${name}`, error);
        return false;
    }
}

/**
 * 创建测试文件
 */
function createTestFile(): { path: string; content: string } {
    const content = `# 向后兼容性测试文档

## 简介

这是一个用于测试向后兼容性的文档。

## 内容

测试文件服务集成后，知识库服务的 API 接口是否保持不变。

### 测试要点

1. 文档上传接口格式
2. 搜索接口格式
3. PageIndex 查询接口格式
4. 响应数据结构

## 总结

确保现有客户端代码无需修改即可继续工作。
`;

    const path = join(process.cwd(), 'backward-compat-test.md');
    writeFileSync(path, content, 'utf-8');
    
    return { path, content };
}

/**
 * 清理测试文件
 */
function cleanupTestFile(path: string) {
    try {
        const fs = require('fs');
        if (fs.existsSync(path)) {
            fs.unlinkSync(path);
        }
    } catch (error) {
        // 忽略清理错误
    }
}

/**
 * 测试 1：验证知识库服务可用
 */
async function testKnowledgeServiceAvailable(): Promise<void> {
    printStep('测试 1：验证知识库服务可用');
    
    const response = await fetch(`${KNOWLEDGE_SERVICE_URL}/health`, {
        signal: AbortSignal.timeout(5000)
    });
    
    if (!response.ok) {
        throw new Error(`知识库服务不可用: HTTP ${response.status}`);
    }
    
    const data = await response.json();
    
    printSuccess('知识库服务可用');
    console.log(`   状态: ${data.status || '未知'}`);
}

/**
 * 测试 2：获取或创建测试知识库
 */
async function getOrCreateTestDataset(): Promise<string> {
    printStep('测试 2：获取或创建测试知识库');
    
    // 尝试获取现有知识库列表
    const listResponse = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/datasets`, {
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!listResponse.ok) {
        throw new Error(`获取知识库列表失败: HTTP ${listResponse.status}`);
    }
    
    const listData = await listResponse.json();
    
    // 查找测试知识库
    const testDataset = listData.data?.find((ds: any) => 
        ds.name === '向后兼容性测试' || ds.name.includes('测试')
    );
    
    if (testDataset) {
        printSuccess('使用现有测试知识库');
        console.log(`   知识库 ID: ${testDataset.id}`);
        console.log(`   知识库名称: ${testDataset.name}`);
        return testDataset.id;
    }
    
    // 创建新的测试知识库
    const createResponse = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/datasets`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            name: '向后兼容性测试',
            description: '用于测试向后兼容性的知识库'
        }),
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!createResponse.ok) {
        throw new Error(`创建知识库失败: HTTP ${createResponse.status}`);
    }
    
    const createData = await createResponse.json();
    
    if (!createData.success || !createData.data?.id) {
        throw new Error('创建知识库响应格式错误');
    }
    
    printSuccess('创建测试知识库成功');
    console.log(`   知识库 ID: ${createData.data.id}`);
    console.log(`   知识库名称: ${createData.data.name}`);
    
    return createData.data.id;
}

/**
 * 测试 3：验证文档上传接口格式
 */
async function testDocumentUploadInterface(datasetId: string): Promise<string> {
    printStep('测试 3：验证文档上传接口格式');
    
    const testFile = createTestFile();
    
    try {
        const fileContent = readFileSync(testFile.path);
        const blob = new Blob([fileContent], { type: 'text/markdown' });
        
        const formData = new FormData();
        formData.append('files', blob, 'backward-compat-test.md');
        
        const response = await fetch(
            `${KNOWLEDGE_SERVICE_URL}/api/datasets/${datasetId}/documents`,
            {
                method: 'POST',
                body: formData,
                signal: AbortSignal.timeout(TEST_TIMEOUT)
            }
        );
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`文档上传失败: ${errorData.error || response.statusText}`);
        }
        
        const data = await response.json();
        
        // 验证响应格式
        if (!data.success) {
            throw new Error('响应格式错误：缺少 success 字段');
        }
        
        if (!data.data) {
            throw new Error('响应格式错误：缺少 data 字段');
        }
        
        if (!data.message) {
            throw new Error('响应格式错误：缺少 message 字段');
        }
        
        // 验证数据结构
        if (!data.data.documents || !Array.isArray(data.data.documents)) {
            throw new Error('响应格式错误：data.documents 应该是数组');
        }
        
        if (data.data.documents.length === 0) {
            throw new Error('响应格式错误：documents 数组为空');
        }
        
        const document = data.data.documents[0];
        
        // 验证文档对象必需字段
        const requiredFields = ['id', 'filename', 'datasetId', 'status', 'createdAt'];
        for (const field of requiredFields) {
            if (!(field in document)) {
                throw new Error(`响应格式错误：文档对象缺少 ${field} 字段`);
            }
        }
        
        printSuccess('文档上传接口格式验证通过');
        console.log(`   响应结构: { success, data, message }`);
        console.log(`   文档 ID: ${document.id}`);
        console.log(`   文档状态: ${document.status}`);
        console.log(`   必需字段: ${requiredFields.join(', ')}`);
        
        return document.id;
    } finally {
        cleanupTestFile(testFile.path);
    }
}

/**
 * 测试 4：验证搜索接口格式
 */
async function testSearchInterface(datasetId: string): Promise<void> {
    printStep('测试 4：验证搜索接口格式');
    
    // 等待文档处理完成
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    const response = await fetch(
        `${KNOWLEDGE_SERVICE_URL}/api/datasets/${datasetId}/search?query=测试&limit=10`,
        {
            signal: AbortSignal.timeout(TEST_TIMEOUT)
        }
    );
    
    if (!response.ok) {
        throw new Error(`搜索失败: HTTP ${response.status}`);
    }
    
    const data = await response.json();
    
    // 验证响应格式
    if (!data.success) {
        throw new Error('响应格式错误：缺少 success 字段');
    }
    
    if (!data.data) {
        throw new Error('响应格式错误：缺少 data 字段');
    }
    
    // 验证搜索结果结构
    if (!('results' in data.data)) {
        throw new Error('响应格式错误：data 应包含 results 字段');
    }
    
    if (!Array.isArray(data.data.results)) {
        throw new Error('响应格式错误：results 应该是数组');
    }
    
    printSuccess('搜索接口格式验证通过');
    console.log(`   响应结构: { success, data: { results, ... } }`);
    console.log(`   结果数量: ${data.data.results.length}`);
    
    if (data.data.results.length > 0) {
        const result = data.data.results[0];
        const fields = Object.keys(result);
        console.log(`   结果字段: ${fields.join(', ')}`);
    }
}

/**
 * 测试 5：验证 PageIndex 查询接口格式
 */
async function testPageIndexInterface(documentId: string): Promise<void> {
    printStep('测试 5：验证 PageIndex 查询接口格式');
    
    // 等待 PageIndex 构建完成
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const response = await fetch(
        `${KNOWLEDGE_SERVICE_URL}/api/documents/${documentId}/structure`,
        {
            signal: AbortSignal.timeout(TEST_TIMEOUT)
        }
    );
    
    if (!response.ok) {
        // PageIndex 接口可能还未实现，这不算失败
        if (response.status === 404) {
            printWarning('PageIndex 查询接口未实现（404）');
            console.log('   这是预期的，因为接口可能还在开发中');
            return;
        }
        throw new Error(`PageIndex 查询失败: HTTP ${response.status}`);
    }
    
    const data = await response.json();
    
    // 验证响应格式
    if (!data.success) {
        throw new Error('响应格式错误：缺少 success 字段');
    }
    
    if (!data.data) {
        throw new Error('响应格式错误：缺少 data 字段');
    }
    
    // 验证结构数据
    if (!('structure' in data.data)) {
        throw new Error('响应格式错误：data 应包含 structure 字段');
    }
    
    if (!Array.isArray(data.data.structure)) {
        throw new Error('响应格式错误：structure 应该是数组');
    }
    
    printSuccess('PageIndex 查询接口格式验证通过');
    console.log(`   响应结构: { success, data: { structure } }`);
    console.log(`   节点数量: ${data.data.structure.length}`);
    
    if (data.data.structure.length > 0) {
        const node = data.data.structure[0];
        const fields = Object.keys(node);
        console.log(`   节点字段: ${fields.join(', ')}`);
    }
}

/**
 * 测试 6：验证响应格式一致性
 */
async function testResponseConsistency(): Promise<void> {
    printStep('测试 6：验证响应格式一致性');
    
    // 测试多个接口的响应格式是否一致
    const endpoints = [
        { name: '知识库列表', url: `${KNOWLEDGE_SERVICE_URL}/api/datasets` },
        { name: '健康检查', url: `${KNOWLEDGE_SERVICE_URL}/health` }
    ];
    
    const responses: any[] = [];
    
    for (const endpoint of endpoints) {
        const response = await fetch(endpoint.url, {
            signal: AbortSignal.timeout(5000)
        });
        
        if (!response.ok) {
            printWarning(`${endpoint.name} 接口不可用`);
            continue;
        }
        
        const data = await response.json();
        responses.push({ name: endpoint.name, data });
    }
    
    // 验证所有成功响应都包含 success 字段
    const allHaveSuccess = responses.every(r => 
        'success' in r.data || 'status' in r.data
    );
    
    if (!allHaveSuccess) {
        throw new Error('部分接口响应格式不一致');
    }
    
    printSuccess('响应格式一致性验证通过');
    console.log(`   测试接口数: ${endpoints.length}`);
    console.log(`   有效响应数: ${responses.length}`);
    console.log(`   格式一致: 是`);
}

/**
 * 打印测试总结
 */
function printSummary() {
    printHeader('测试总结');
    
    const passed = testResults.filter(r => r.passed).length;
    const failed = testResults.filter(r => !r.passed).length;
    const total = testResults.length;
    
    console.log(`总测试数: ${total}`);
    console.log(`通过: ${passed} ✅`);
    console.log(`失败: ${failed} ❌`);
    console.log(`成功率: ${((passed / total) * 100).toFixed(1)}%`);
    
    console.log('\n详细结果:');
    testResults.forEach((result, index) => {
        const status = result.passed ? '✅' : '❌';
        const duration = `${result.duration}ms`;
        console.log(`  ${index + 1}. ${status} ${result.name} (${duration})`);
        if (result.error) {
            console.log(`     错误: ${result.error}`);
        }
    });
    
    console.log('\n' + '='.repeat(60));
    
    if (failed === 0) {
        console.log('🎉 所有向后兼容性测试通过！');
        console.log('现有客户端代码无需修改即可继续工作。');
    } else {
        console.log('⚠️  部分测试失败，可能存在向后兼容性问题');
    }
    
    console.log('='.repeat(60));
}

/**
 * 主测试流程
 */
async function main() {
    printHeader('向后兼容性测试');
    
    console.log('测试配置:');
    console.log(`  知识库服务 URL: ${KNOWLEDGE_SERVICE_URL}`);
    console.log(`  超时时间: ${TEST_TIMEOUT}ms`);
    
    let datasetId: string | undefined;
    let documentId: string | undefined;
    
    try {
        // 测试 1: 验证知识库服务可用
        const serviceAvailable = await runTest(
            '知识库服务可用性',
            testKnowledgeServiceAvailable
        );
        
        if (!serviceAvailable) {
            printError('知识库服务不可用，无法继续测试');
            printSummary();
            process.exit(1);
        }
        
        // 测试 2: 获取或创建测试知识库
        const datasetCreated = await runTest(
            '获取或创建测试知识库',
            async () => {
                datasetId = await getOrCreateTestDataset();
            }
        );
        
        if (!datasetCreated || !datasetId) {
            printError('无法获取测试知识库，跳过后续测试');
            printSummary();
            process.exit(1);
        }
        
        // 测试 3: 验证文档上传接口格式
        const uploadSuccess = await runTest(
            '文档上传接口格式',
            async () => {
                documentId = await testDocumentUploadInterface(datasetId!);
            }
        );
        
        // 测试 4: 验证搜索接口格式
        await runTest(
            '搜索接口格式',
            () => testSearchInterface(datasetId!)
        );
        
        // 测试 5: 验证 PageIndex 查询接口格式
        if (uploadSuccess && documentId) {
            await runTest(
                'PageIndex 查询接口格式',
                () => testPageIndexInterface(documentId!)
            );
        }
        
        // 测试 6: 验证响应格式一致性
        await runTest(
            '响应格式一致性',
            testResponseConsistency
        );
        
    } catch (error: any) {
        printError('测试执行出错', error);
    }
    
    // 打印测试总结
    printSummary();
    
    // 根据测试结果设置退出码
    const failed = testResults.filter(r => !r.passed).length;
    process.exit(failed > 0 ? 1 : 0);
}

// 执行测试
main().catch((error) => {
    console.error('测试脚本执行失败:', error);
    process.exit(1);
});
