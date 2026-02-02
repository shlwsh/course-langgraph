/**
 * 健康检查测试脚本
 * 用于测试健康检查服务的各项功能
 */

import { runHealthCheck } from '../src/config/health-check';
import { logger } from '../src/config';

async function main() {
    logger.info('开始测试健康检查功能...');
    
    try {
        // 执行健康检查
        const results = await runHealthCheck();
        
        // 统计结果
        const summary = {
            total: results.length,
            healthy: results.filter(r => r.status === 'healthy').length,
            unhealthy: results.filter(r => r.status === 'unhealthy').length,
            disabled: results.filter(r => r.status === 'disabled').length,
        };
        
        logger.info('健康检查测试完成', { summary });
        
        // 输出详细结果
        console.log('\n=== 健康检查结果 ===\n');
        results.forEach(result => {
            const statusIcon = result.status === 'healthy' ? '✓' : 
                              result.status === 'unhealthy' ? '✗' : '○';
            const statusText = result.status === 'healthy' ? '健康' :
                              result.status === 'unhealthy' ? '异常' : '禁用';
            
            console.log(`${statusIcon} ${result.service}: ${statusText}`);
            console.log(`   消息: ${result.message}`);
            if (result.duration) {
                console.log(`   耗时: ${result.duration}ms`);
            }
            if (result.error) {
                console.log(`   错误: ${result.error}`);
            }
            if (result.details) {
                console.log(`   详情:`, result.details);
            }
            console.log('');
        });
        
        // 返回退出码
        const exitCode = summary.unhealthy > 0 ? 1 : 0;
        process.exit(exitCode);
        
    } catch (error: any) {
        logger.error('健康检查测试失败', { error: error.message });
        process.exit(1);
    }
}

main();
