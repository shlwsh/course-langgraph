/**
 * 健康检查路由
 * 提供 Kubernetes 兼容的存活探针和就绪探针接口
 */

import { Hono } from 'hono';
import { logger } from '../config';
import { getHealthCheckService } from '../config/health-check';

const health = new Hono();

/**
 * 存活探针 (Liveness Probe)
 * GET /health/liveness
 * 
 * 简单检查进程是否存活，不检查依赖项
 * 用于 Kubernetes 判断是否需要重启容器
 * 
 * 验证需求: 9.1
 */
health.get('/liveness', (c) => {
    logger.debug('存活探针检查');

    return c.json({
        status: 'alive',
        timestamp: new Date().toISOString()
    }, 200);
});

/**
 * 就绪探针 (Readiness Probe)
 * GET /health/readiness
 * 
 * 检查所有依赖项是否就绪（PostgreSQL、向量存储、优雅停机状态）
 * 用于 Kubernetes 判断是否可以接收流量
 * 
 * 验证需求: 9.1, 9.2, 9.3, 9.4, 9.5
 */
health.get('/readiness', async (c) => {
    try {
        logger.debug('就绪探针检查');

        const healthCheckService = getHealthCheckService();
        const result = await healthCheckService.check();

        // 根据健康状态返回相应的 HTTP 状态码
        const statusCode = result.status === 'healthy' ? 200 : 503;

        // 构建详细的响应信息
        const response = {
            status: result.status,
            timestamp: result.timestamp,
            checks: {
                postgres: {
                    healthy: result.checks.postgres.status === 'fulfilled',
                    error: result.checks.postgres.status === 'rejected'
                        ? result.checks.postgres.reason?.message || '连接失败'
                        : undefined
                },
                vectorStore: {
                    healthy: result.checks.vectorStore.status === 'fulfilled',
                    error: result.checks.vectorStore.status === 'rejected'
                        ? result.checks.vectorStore.reason?.message || '连接失败'
                        : undefined
                },
                shutdownStatus: {
                    healthy: result.checks.shutdownStatus.status === 'fulfilled',
                    error: result.checks.shutdownStatus.status === 'rejected'
                        ? result.checks.shutdownStatus.reason?.message || '服务正在关闭'
                        : undefined
                }
            },
            reason: result.reason
        };

        if (statusCode === 503) {
            logger.warn('就绪探针检查失败', {
                status: result.status,
                reason: result.reason,
                checks: response.checks
            });
        } else {
            logger.debug('就绪探针检查通过');
        }

        return c.json(response, statusCode);
    } catch (error: any) {
        logger.error('就绪探针检查异常', { error: error.message });

        return c.json({
            status: 'unhealthy',
            timestamp: new Date().toISOString(),
            error: error.message,
            reason: '健康检查执行失败'
        }, 503);
    }
});

/**
 * 兼容性接口 - 通用健康检查
 * GET /health
 * 
 * 提供向后兼容的健康检查接口
 * 返回详细的健康检查结果，用于前端展示
 */
health.get('/', async (c) => {
    try {
        logger.debug('通用健康检查');

        const healthCheckService = getHealthCheckService();
        
        // 使用 Promise.race 添加总超时控制（15秒）
        const checkPromise = healthCheckService.checkAll({
            skipApiCheck: true,  // 跳过 API 自检
            skipKnowledgeCheck: false,
            skipMcpCheck: false
        });

        const timeoutPromise = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('健康检查超时')), 15000);
        });

        const results = await Promise.race([checkPromise, timeoutPromise]);

        // 统计各状态数量
        let healthyCount = 0;
        let unhealthyCount = 0;
        let disabledCount = 0;

        results.forEach(result => {
            if (result.status === 'healthy') healthyCount++;
            else if (result.status === 'unhealthy') unhealthyCount++;
            else if (result.status === 'disabled') disabledCount++;
        });

        const responseData = {
            summary: {
                total: results.length,
                healthy: healthyCount,
                unhealthy: unhealthyCount,
                disabled: disabledCount
            },
            results,
            timestamp: new Date().toISOString()
        };

        return c.json({
            status: 'success',
            data: responseData
        }, 200);
    } catch (error: any) {
        logger.error('健康检查异常', { error: error.message });

        return c.json({
            status: 'error',
            message: '健康检查执行失败: ' + error.message
        }, 500);
    }
});

/**
 * 执行健康检查
 * POST /health/check
 * 
 * 手动触发健康检查，返回详细结果
 */
health.post('/check', async (c) => {
    try {
        logger.info('手动触发健康检查');

        const healthCheckService = getHealthCheckService();
        
        // 执行完整的健康检查
        const results = await healthCheckService.checkAll({
            skipApiCheck: true,  // 跳过 API 自检
            skipKnowledgeCheck: false,
            skipMcpCheck: false
        });

        // 统计各状态数量
        let healthyCount = 0;
        let unhealthyCount = 0;
        let disabledCount = 0;

        results.forEach(result => {
            if (result.status === 'healthy') healthyCount++;
            else if (result.status === 'unhealthy') unhealthyCount++;
            else if (result.status === 'disabled') disabledCount++;
        });

        const responseData = {
            summary: {
                total: results.length,
                healthy: healthyCount,
                unhealthy: unhealthyCount,
                disabled: disabledCount
            },
            results,
            timestamp: new Date().toISOString()
        };

        return c.json({
            status: 'success',
            data: responseData
        }, 200);
    } catch (error: any) {
        logger.error('健康检查异常', { error: error.message });

        return c.json({
            status: 'error',
            message: '健康检查执行失败: ' + error.message
        }, 500);
    }
});

export default health;
