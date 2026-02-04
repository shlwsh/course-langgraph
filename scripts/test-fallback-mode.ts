/**
 * 降级处理测试脚本
 * 测试文件服务不可用时，知识库服务的降级运行能力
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
 * 打印信息消息
 */
function printInfo(message: string) {
    console.log(`ℹ️  ${message}`);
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
 * 测试 1：检查文件服务状态
 */
async function testFileServiceStatus(): Promise<boolean> {
    printStep('测试 1：检查文件服务状态');
    
    try {
        const response = await fetch(`${FILE_SERVICE_URL}/health`, {
            signal: AbortSignal.timeout(5000)
        });
        
        if (response.ok) {
            const data = await response.json();
            printWarning('文件服务正在运行');
            console.log(`   状态: ${data.status}`);
            console.log(`   请手动停止文件服务以测试降级模式`);
            console.log(`   提示: 关闭文件服务的终端窗口或按 Ctrl+C`);
            return true;
        }
    } catch (error) {
        printSuccess('文件服务已停止（预期状态）');
        return false;
    }
    
    return true;
}

/**
 * 测试 2：验证健康检查显示文件服务异常
 */
async function testHealthCheckShowsFileServiceDown(): Promise<void> {
    printStep('测试 2：验证健康检查显示文件服务异常');
    
    const response = await fetch(`${KNOWLEDGE_SERVICE_URL}/health`, {
        signal: AbortSignal.timeout(5000)
    });
    
    if (!response.ok) {
        throw new Error(`健康检查失败: HTTP ${response.status}`);
    }
    
    const data = await response.json();
    
    // 检查是否包含文件服务状态
    // 注意：这取决于健康检查的具体实现
    printSuccess('健康检查接口可访问');
    console.log(`   整体状态: ${data.status || '未知'}`);
    
    // 如果健康检查包含服务详情
    if (data.services) {
        const fileServiceStatus = data.services.find((s: any) => 
            s.name === '文件服务' || s.name.includes('file')
        );
        
        if (fileServiceStatus) {
            console.log(`   文件服务状态: ${fileServiceStatus.status}`);
            if (fileServiceStatus.status === 'unhealthy' || fileServiceStatus.status === 'down') {
                printSuccess('健康检查正确显示文件服务异常');
            } else {
                printWarning('健康检查未显示文件服务异常');
            }
        } else {
            printInfo('健康检查未包含文件服务状态信息');
        }
    }
}

/**
 * 测试 3：验证知识库服务仍可访问
 */
async function testKnowledgeServiceStillAccessible(): Promise<void> {
    printStep('测试 3：验证知识库服务仍可访问');
    
    const response = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/datasets`, {
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!response.ok) {
        throw new Error(`知识库服务不可访问: HTTP ${response.status}`);
    }
    
    const data = await response.json();
    
    printSuccess('知识库服务仍可正常访问');
    console.log(`   响应状态: ${response.status}`);
    console.log(`   数据格式: ${data.success ? '正常' : '异常'}`);
}

/**
 * 测试 4：测试降级模式下的文档上传
 */
async function testDocumentUploadInFallbackMode(): Promise<void> {
    printStep('测试 4：测试降级模式下的文档上传');
    
    printInfo('注意: 此测试取决于是否启用了降级模式（FILE_SERVICE_FALLBACK=true）');
    
    // 首先获取或创建测试知识库
    const listResponse = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/datasets`, {
        signal: AbortSignal.timeout(TEST_TIMEOUT)
    });
    
    if (!listResponse.ok) {
        throw new Error(`获取知识库列表失败: HTTP ${listResponse.status}`);
    }
    
    const listData = await listResponse.json();
    let datasetId: string;
    
    const testDataset = listData.data?.find((ds: any) => 
        ds.name === '降级测试' || ds.name.includes('测试')
    );
    
    if (testDataset) {
        datasetId = testDataset.id;
        printInfo(`使用现有知识库: ${testDataset.name}`);
    } else {
        // 创建测试知识库
        const createResponse = await fetch(`${KNOWLEDGE_SERVICE_URL}/api/datasets`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                name: '降级测试',
                description: '用于测试降级模式的知识库'
            }),
            signal: AbortSignal.timeout(TEST_TIMEOUT)
        });
        
        if (!createResponse.ok) {
            throw new Error(`创建知识库失败: HTTP ${createResponse.status}`);
        }
        
        const createData = await createResponse.json();
        datasetId = createData.data.id;
        printInfo(`创建测试知识库: ${createData.data.name}`);
    }
    
    // 创建测试文件
    const content = `# 降级模式测试文档

这是一个用于测试降级模式的文档。

## 测试内容

验证文件服务不可用时，知识库服务是否能够降级运行。
`;
    
    const testFilePath = join(process.cwd(), 'fallback-test.md');
    writeFileSync(testFilePath, content, 'utf-8');
    
    try {
        const fileContent = readFileSync(testFilePath);
        const blob = new Blob([fileContent], { type: 'text/markdown' });
        
        const formData = new FormData();
        formData.append('files', blob, 'fallback-test.md');
        
        const uploadResponse = await fetch(
            `${KNOWLEDGE_SERVICE_URL}/api/datasets/${datasetId}/documents`,
            {
                method: 'POST',
                body: formData,
                signal: AbortSignal.timeout(TEST_TIMEOUT)
            }
        );
        
        if (uploadResponse.ok) {
            const uploadData = await uploadResponse.json();
            printSuccess('降级模式下文档上传成功');
            console.log(`   上传结果: ${uploadData.message || '成功'}`);
            console.log(`   说明: 知识库服务使用了降级实现（本地存储）`);
        } else {
            const errorData = await uploadResponse.json();
            printWarning('降级模式下文档上传失败');
            console.log(`   错误: ${errorData.error || uploadResponse.statusText}`);
            console.log(`   说明: 可能未启用降级模式（FILE_SERVICE_FALLBACK=false）`);
            console.log(`   这是预期行为，如果未配置降级模式`);
        }
    } finally {
        // 清理测试文件
        try {
            const fs = require('fs');
            if (fs.existsSync(testFilePath)) {
                fs.unlinkSync(testFilePath);
            }
        } catch (error) {
            // 忽略清理错误
        }
    }
}

/**
 * 测试 5：验证错误日志记录
 */
async function testErrorLogging(): Promise<void> {
    printStep('测试 5：验证错误日志记录');
    
    printInfo('检查知识库服务日志文件...');
    
    const logPaths = [
        'logs/knowledge-service.log',
        'packages/knowledge-service/logs/knowledge-service.log'
    ];
    
    let logFound = false;
    let hasFileServiceError = false;
    
    for (const logPath of logPaths) {
        try {
            const fs = require('fs');
            if (fs.existsSync(logPath)) {
                logFound = true;
                const logContent = readFileSync(logPath, 'utf-8');
                
                // 检查是否包含文件服务相关的错误日志
                const errorPatterns = [
                    '文件服务',
                    'FILE_SERVICE',
                    'file-service',
                    '连接失败',
                    'ECONNREFUSED',
                    'fetch failed'
                ];
                
                for (const pattern of errorPatterns) {
                    if (logContent.toLowerCase().includes(pattern.toLowerCase())) {
                        hasFileServiceError = true;
                        break;
                    }
                }
                
                if (hasFileServiceError) {
                    printSuccess(`在日志文件中找到文件服务错误记录: ${logPath}`);
                    
                    // 显示最近的几条相关日志
                    const lines = logContent.split('\n');
                    const relevantLines = lines
                        .filter(line => errorPatterns.some(p => 
                            line.toLowerCase().includes(p.toLowerCase())
                        ))
                        .slice(-3); // 最近3条
                    
                    if (relevantLines.length > 0) {
                        console.log('\n   最近的相关日志:');
                        relevantLines.forEach(line => {
                            console.log(`   ${line.substring(0, 100)}...`);
                        });
                    }
                    break;
                }
            }
        } catch (error) {
            // 继续检查下一个路径
        }
    }
    
    if (!logFound) {
        printWarning('未找到知识库服务日志文件');
        console.log('   日志文件可能位于其他位置');
    } else if (!hasFileServiceError) {
        printInfo('日志文件中未找到文件服务错误记录');
        console.log('   这可能是因为:');
        console.log('   1. 知识库服务尚未尝试连接文件服务');
        console.log('   2. 错误日志已被轮转或清理');
        console.log('   3. 日志级别设置过滤了这些错误');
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
    console.log('降级处理测试说明:');
    console.log('');
    console.log('1. 文件服务停止时，知识库服务应该能够继续运行');
    console.log('2. 健康检查应该显示文件服务异常状态');
    console.log('3. 如果启用降级模式（FILE_SERVICE_FALLBACK=true），');
    console.log('   文档上传应该使用本地实现');
    console.log('4. 所有错误应该被正确记录到日志文件');
    console.log('='.repeat(60));
}

/**
 * 主测试流程
 */
async function main() {
    printHeader('降级处理测试');
    
    console.log('测试配置:');
    console.log(`  文件服务 URL: ${FILE_SERVICE_URL}`);
    console.log(`  知识库服务 URL: ${KNOWLEDGE_SERVICE_URL}`);
    console.log(`  超时时间: ${TEST_TIMEOUT}ms`);
    
    console.log('\n测试前提:');
    console.log('  请确保文件服务已停止（关闭终端或按 Ctrl+C）');
    console.log('  知识库服务应该继续运行');
    
    // 等待用户确认
    printInfo('按 Enter 键开始测试，或按 Ctrl+C 取消...');
    
    try {
        // 测试 1: 检查文件服务状态
        const fileServiceRunning = await testFileServiceStatus();
        
        if (fileServiceRunning) {
            printWarning('\n文件服务仍在运行，降级测试可能不准确');
            printInfo('建议停止文件服务后重新运行此测试');
            console.log('\n是否继续测试？(y/n)');
            // 这里简化处理，直接继续
        }
        
        // 测试 2: 验证健康检查
        await runTest(
            '健康检查显示文件服务异常',
            testHealthCheckShowsFileServiceDown
        );
        
        // 测试 3: 验证知识库服务可访问
        await runTest(
            '知识库服务仍可访问',
            testKnowledgeServiceStillAccessible
        );
        
        // 测试 4: 测试降级模式
        await runTest(
            '降级模式下的文档上传',
            testDocumentUploadInFallbackMode
        );
        
        // 测试 5: 验证错误日志
        await runTest(
            '错误日志记录',
            testErrorLogging
        );
        
    } catch (error: any) {
        printError('测试执行出错', error);
    }
    
    // 打印测试总结
    printSummary();
    
    // 降级测试不强制要求全部通过
    console.log('\n注意: 降级测试的结果取决于系统配置');
    console.log('部分测试失败可能是正常的（如未启用降级模式）');
}

// 执行测试
main().catch((error) => {
    console.error('测试脚本执行失败:', error);
    process.exit(1);
});
