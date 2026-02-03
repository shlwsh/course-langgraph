/**
 * 测试启动时的健康检查（跳过 API 服务自检）
 */

import { runHealthCheck } from '../src/config/health-check';
import { logger } from '../src/config/index';

async function testStartupHealthCheck() {
    logger.info('开始测试启动时健康检查（跳过 API 服务自检）...');

    // 模拟启动时的健康检查
    const results = await runHealthCheck({ skipApiCheck: true });

    logger.info('启动时健康检查完成', {
        summary: {
            total: results.length,
            healthy: results.filter(r => r.status === 'healthy').length,
            unhealthy: results.filter(r => r.status === 'unhealthy').length,
            disabled: results.filter(r => r.status === 'disabled').length,
        }
    });

    console.log('\n=== 启动时健康检查结果 ===\n');

    results.forEach(result => {
        const statusIcon = result.status === 'healthy' ? '✓' :
            result.status === 'unhealthy' ? '✗' : '○';
        const statusText = result.status === 'healthy' ? '健康' :
            result.status === 'unhealthy' ? '异常' : '已禁用';

        console.log(`${statusIcon} ${result.service}: ${statusText}`);
        console.log(`   消息: ${result.message}`);
        if (result.duration) {
            console.log(`   耗时: ${result.duration}ms`);
        }
        if (result.error) {
            console.log(`   错误: ${result.error}`);
        }
        if (result.details) {
            console.log(`   详情: ${JSON.stringify(result.details, null, 2)}`);
        }
        console.log('');
    });

    // 验证 API 服务是否被跳过
    const apiServiceResult = results.find(r => r.service === 'API 服务');
    if (apiServiceResult && apiServiceResult.status === 'disabled') {
        logger.info('✓ 验证通过：启动时 API 服务自检已跳过');
    } else {
        logger.warn('✗ 验证失败：API 服务自检未被跳过');
    }
}

testStartupHealthCheck().catch(err => {
    logger.error('测试失败', { error: err.message });
    process.exit(1);
});
