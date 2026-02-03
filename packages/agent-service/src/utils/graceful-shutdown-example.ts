/**
 * 优雅停机管理器使用示例
 * 演示如何在实际应用中集成优雅停机功能
 */

import { logger } from '../config';
import { getShutdownManager, initializeShutdownManager } from './graceful-shutdown';

/**
 * 模拟一个长时间运行的请求处理函数
 */
async function handleLongRunningRequest(requestId: string, duration: number): Promise<string> {
    const manager = getShutdownManager();

    try {
        // 注册请求
        manager.registerRequest(requestId);
        logger.info('开始处理请求', { requestId, duration: `${duration}ms` });

        // 模拟长时间处理
        await new Promise(resolve => setTimeout(resolve, duration));

        logger.info('请求处理完成', { requestId });
        return `请求 ${requestId} 处理成功`;
    } catch (error: any) {
        logger.error('请求处理失败', { requestId, error: error.message });
        throw error;
    } finally {
        // 确保请求被注销
        manager.unregisterRequest(requestId);
    }
}

/**
 * 模拟 Express/Koa 中间件
 */
function createShutdownMiddleware() {
    const manager = getShutdownManager();

    return async (req: any, res: any, next: any) => {
        // 检查是否正在关闭
        if (manager.isShutdown()) {
            res.status(503).json({
                error: '服务正在关闭，不接受新请求',
                code: 'SERVICE_SHUTTING_DOWN'
            });
            return;
        }

        // 生成请求ID
        const requestId = `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        req.requestId = requestId;

        try {
            // 注册请求
            manager.registerRequest(requestId);
            logger.debug('请求已进入处理', { requestId, path: req.path });

            // 继续处理请求
            await next();
        } finally {
            // 请求完成后注销
            manager.unregisterRequest(requestId);
            logger.debug('请求已完成处理', { requestId });
        }
    };
}

/**
 * 示例：在应用启动时初始化
 */
async function startApplication() {
    logger.info('========================================');
    logger.info('启动应用程序');
    logger.info('========================================');

    // 1. 初始化优雅停机管理器
    const shutdownTimeout = parseInt(process.env.SHUTDOWN_TIMEOUT_MS || '30000');
    const manager = initializeShutdownManager(shutdownTimeout);
    logger.info('优雅停机管理器已启动', { timeout: `${shutdownTimeout}ms` });

    // 2. 启动其他服务...
    logger.info('启动 HTTP 服务器...');

    // 3. 模拟一些请求
    logger.info('模拟处理请求...');

    // 并发处理多个请求
    const requests = [
        handleLongRunningRequest('req-1', 2000),
        handleLongRunningRequest('req-2', 3000),
        handleLongRunningRequest('req-3', 1500),
    ];

    try {
        const results = await Promise.all(requests);
        logger.info('所有请求处理完成', { count: results.length });
    } catch (error: any) {
        logger.error('请求处理出错', { error: error.message });
    }

    logger.info('========================================');
    logger.info('应用程序运行中');
    logger.info('按 Ctrl+C 触发优雅停机');
    logger.info('========================================');
}

/**
 * 示例：监控活跃请求
 */
function startMonitoring() {
    const manager = getShutdownManager();

    setInterval(() => {
        const activeCount = manager.getActiveRequestCount();
        const isShuttingDown = manager.isShutdown();

        logger.info('系统状态', {
            activeRequests: activeCount,
            shuttingDown: isShuttingDown,
            timestamp: new Date().toISOString()
        });
    }, 5000); // 每5秒输出一次
}

/**
 * 示例：在路由处理器中使用
 */
async function exampleRouteHandler(req: any, res: any) {
    const manager = getShutdownManager();
    const requestId = `chat-${Date.now()}`;

    // 检查服务状态
    if (manager.isShutdown()) {
        return res.status(503).json({
            error: '服务正在关闭，请稍后重试'
        });
    }

    try {
        // 注册请求
        manager.registerRequest(requestId);

        // 处理业务逻辑
        const result = await processBusinessLogic(req.body);

        res.json({ success: true, data: result });
    } catch (error: any) {
        logger.error('路由处理失败', { requestId, error: error.message });
        res.status(500).json({ error: error.message });
    } finally {
        // 确保请求被注销
        manager.unregisterRequest(requestId);
    }
}

async function processBusinessLogic(data: any): Promise<any> {
    // 模拟业务处理
    await new Promise(resolve => setTimeout(resolve, 1000));
    return { processed: true, data };
}

// 如果直接运行此文件，执行示例
if (import.meta.main) {
    startApplication().catch(error => {
        logger.error('应用启动失败', { error: error.message });
        process.exit(1);
    });

    // 启动监控
    startMonitoring();
}

export {
    createShutdownMiddleware, exampleRouteHandler, handleLongRunningRequest, startApplication,
    startMonitoring
};

