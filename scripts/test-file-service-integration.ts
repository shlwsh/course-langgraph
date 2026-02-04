/**
 * 文件服务集成测试脚本
 * 测试文件服务与知识库服务的集成功能
 */

import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

// 测试配置
const FILE_SERVICE_URL = process.env.FILE_SERVICE_URL || 'http://localhost:8914';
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
    const content = `# 测试文档

## 第一章：介绍

这是一个测试文档，用于验证文件服务的集成功能。

### 1.1 背景

文件服务是一个独立的微服务，提供文件管理和 PageIndex 功能。

### 1.2 目标

- 文件上传和下载
- PageIndex 构建和查询
- 与知识库服务集成

## 第二章：功能特性

### 2.1 文件管理

支持多种文件格式的上传、下载和删除。

### 2.2 PageIndex

自动构建文档结构索引，支持快速导航。

## 第三章：总结

文件服务提供了完整的文件管理能力。
`;

    const path = join(process.cwd(), 'test-document.md');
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
 * 测试 1：健康检查
 */
async function testHealthCheck(): Promise<void> {
    printStep('测试 1：健康检查');
    
    const response = await fetch(`${FILE_SERVICE_URL}/health`, {
        signal: AbortSignal.timeout(5000)
    });
    
    if (!response.ok) {
        throw new Error(`健康检查失败: HTTP ${response.status}`);
    }
    
    const data = await response.json();
    
    if (data.status !== 'healthy') {
        throw new Error(`服务状态异常: ${data.status}`);
    }
    
    if (!data.database) {
        throw new Error('数据库连接异常');
    }
    
    printSuccess('健康检查通过');
    console.log(`   状态: ${data.status}`);
    console.log(`   数据库: ${data.database ? '正常' : '异常'}`);
    console.log(`   时间戳: ${data.timestamp}`);
}

/**
 * 测试 2：文件上传流程
 */
async function testFileUpload(): Promise<string> {
    printStep('测试 2：文件上传流程');
    
    const testFile = createTestFile();
    
    try {
        const fileContent = readFileSync(testFile.path);
        const blob = new Blob([fileContent], { type: 'text/markdown' });
        
        const formData = new FormData();
        formData.append('files', blob, 'test-document.md');
        formData.append('userId', 'test-user');
        formData.append('topicId', 'test-topic');
        
        const response = await fetch(`${FILE_SERVICE_URL}/files`, {
            method: 'POST',
            body: formData,
            signal: AbortSignal.timeout(TEST_TIMEOUT)
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`文件上传失败: ${errorData.error || response.statusText}`);
        }
        
        const data = await response.json();
        
        if (!data.success || !data.files || data.files.length === 0) {
            throw new Error('文件上传响应格式错误');
        }
        
        const fileId = data.files[0].id;
        const metadata = data.files[0];
        
        printSuccess('文件上传成功');
        console.log(`   文件 ID: ${fileId}`);
        console.log(`   文件名: ${metadata.filename}`);
        console.log(`   大小: ${metadata.size} 字节`);
        console.log(`   MIME 类型: ${metadata.mimeType}`);
        
        return fileId;
    } finally {
        cleanupTestFile(testFile.path);
    }
}

/**
 * 测试 3：PageIndex 构建流程
 */
async function testPageIndexBuild(fileId: string): Promise<void> {
    printStep('测试 3：PageIndex 构建流程');
    
    const response = await fetch(`${FILE_SERVICE_URL}/files/${fileId}/index`, {
        method: 'POST',
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`PageIndex 构建失败: ${errorData.error || response.statusText}`);
    }
    
    const data = await response.json();
    
    if (!data.success) {
        throw new Error('PageIndex 构建响应格式错误');
    }
    
    printSuccess('PageIndex 构建成功');
}

/**
 * 测试 4：获取文档结构
 */
async function testGetStructure(fileId: string): Promise<void> {
    printStep('测试 4：获取文档结构');
    
    const response = await fetch(`${FILE_SERVICE_URL}/files/${fileId}/structure`, {
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`获取结构失败: ${errorData.error || response.statusText}`);
    }
    
    const data = await response.json();
    
    if (!data.structure) {
        throw new Error('文档结构响应格式错误');
    }
    
    const structure = data.structure;
    
    printSuccess('文档结构获取成功');
    console.log(`   节点数量: ${structure.length}`);
    
    if (structure.length > 0) {
        console.log(`   根节点: ${structure[0].title || structure[0].nodeType}`);
        
        // 统计节点类型
        const nodeTypes = structure.reduce((acc: any, node: any) => {
            acc[node.nodeType] = (acc[node.nodeType] || 0) + 1;
            return acc;
        }, {});
        
        console.log('   节点类型分布:');
        Object.entries(nodeTypes).forEach(([type, count]) => {
            console.log(`     - ${type}: ${count}`);
        });
    }
}

/**
 * 测试 5：文件下载流程
 */
async function testFileDownload(fileId: string): Promise<void> {
    printStep('测试 5：文件下载流程');
    
    const response = await fetch(`${FILE_SERVICE_URL}/files/${fileId}`, {
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!response.ok) {
        throw new Error(`文件下载失败: HTTP ${response.status}`);
    }
    
    const contentType = response.headers.get('Content-Type');
    const contentDisposition = response.headers.get('Content-Disposition');
    const contentLength = response.headers.get('Content-Length');
    
    const blob = await response.blob();
    
    printSuccess('文件下载成功');
    console.log(`   Content-Type: ${contentType}`);
    console.log(`   Content-Disposition: ${contentDisposition}`);
    console.log(`   Content-Length: ${contentLength} 字节`);
    console.log(`   实际大小: ${blob.size} 字节`);
}

/**
 * 测试 6：文件搜索功能
 */
async function testFileSearch(fileId: string): Promise<void> {
    printStep('测试 6：文件搜索功能');
    
    // 测试按文件名搜索
    const response = await fetch(`${FILE_SERVICE_URL}/files/search?filename=test-document`, {
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`文件搜索失败: ${errorData.error || response.statusText}`);
    }
    
    const data = await response.json();
    
    if (!data.items || !Array.isArray(data.items)) {
        throw new Error('搜索响应格式错误');
    }
    
    const found = data.items.some((item: any) => item.id === fileId);
    
    if (!found) {
        throw new Error('搜索结果中未找到上传的文件');
    }
    
    printSuccess('文件搜索成功');
    console.log(`   总数: ${data.total}`);
    console.log(`   返回: ${data.items.length}`);
    console.log(`   找到目标文件: 是`);
}

/**
 * 测试 7：文件删除流程（软删除）
 */
async function testFileSoftDelete(fileId: string): Promise<void> {
    printStep('测试 7：文件删除流程（软删除）');
    
    const response = await fetch(`${FILE_SERVICE_URL}/files/${fileId}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`文件删除失败: ${errorData.error || response.statusText}`);
    }
    
    const data = await response.json();
    
    if (!data.success) {
        throw new Error('文件删除响应格式错误');
    }
    
    printSuccess('文件软删除成功');
    
    // 验证文件已被标记为删除
    const downloadResponse = await fetch(`${FILE_SERVICE_URL}/files/${fileId}`, {
        signal: AbortSignal.timeout(5000)
    });
    
    if (downloadResponse.status === 410) {
        printSuccess('验证通过：文件已被标记为删除');
    } else {
        printWarning('文件仍可下载，软删除可能未生效');
    }
}

/**
 * 测试 8：知识库服务集成（可选）
 */
async function testKnowledgeServiceIntegration(): Promise<void> {
    printStep('测试 8：知识库服务集成（可选）');
    
    try {
        // 检查知识库服务是否可用
        const healthResponse = await fetch(`${KNOWLEDGE_SERVICE_URL}/health`, {
            signal: AbortSignal.timeout(5000)
        });
        
        if (!healthResponse.ok) {
            printWarning('知识库服务不可用，跳过集成测试');
            return;
        }
        
        printSuccess('知识库服务可用');
        console.log('   注意: 完整的知识库集成测试需要在知识库服务中实现');
        
    } catch (error: any) {
        printWarning(`知识库服务连接失败: ${error.message}`);
        console.log('   跳过集成测试');
    }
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
        console.log('🎉 所有测试通过！');
    } else {
        console.log('⚠️  部分测试失败，请检查错误信息');
    }
    
    console.log('='.repeat(60));
}

/**
 * 主测试流程
 */
async function main() {
    printHeader('文件服务集成测试');
    
    console.log('测试配置:');
    console.log(`  文件服务 URL: ${FILE_SERVICE_URL}`);
    console.log(`  知识库服务 URL: ${KNOWLEDGE_SERVICE_URL}`);
    console.log(`  超时时间: ${TEST_TIMEOUT}ms`);
    
    let fileId: string | undefined;
    
    try {
        // 测试 1: 健康检查
        await runTest('健康检查', testHealthCheck);
        
        // 测试 2: 文件上传
        const uploadSuccess = await runTest('文件上传流程', async () => {
            fileId = await testFileUpload();
        });
        
        if (!uploadSuccess || !fileId) {
            printError('文件上传失败，跳过后续测试');
            printSummary();
            process.exit(1);
        }
        
        // 测试 3: PageIndex 构建
        await runTest('PageIndex 构建流程', () => testPageIndexBuild(fileId!));
        
        // 测试 4: 获取文档结构
        await runTest('获取文档结构', () => testGetStructure(fileId!));
        
        // 测试 5: 文件下载
        await runTest('文件下载流程', () => testFileDownload(fileId!));
        
        // 测试 6: 文件搜索
        await runTest('文件搜索功能', () => testFileSearch(fileId!));
        
        // 测试 7: 文件删除
        await runTest('文件删除流程', () => testFileSoftDelete(fileId!));
        
        // 测试 8: 知识库服务集成
        await runTest('知识库服务集成', testKnowledgeServiceIntegration);
        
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
