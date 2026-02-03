/**
 * 优雅停机管理器
 * 支持滚动更新时的平滑关闭，不中断正在处理的请求
 * 
 * 功能：
 * - 注册和注销活跃请求
 * - 处理 SIGTERM 和 SIGINT 信号
 * - 等待活跃请求完成（带超时）
 * - 集成健康检查管理器
 * - 释放资源和关闭连接
 */

import { logger } from '../config';
import { pool } from '../config/database';
import { getHealthCheckService } from '../config/health-check';
import { releaseAllLocksOnShutdown } from './distributed-lock-example';

/**
 * 优雅停机管理器类
 */
export class GracefulShutdownManager {
    private isShuttingDown = false;
    private activeRequests = new Set<string>();
    private shutdownTimeout: number;
    private signalHandlersRegistered = false;

    /**
     * 构造函数
     * @param shutdownTimeout 停机超时时间（毫秒），默认 30 秒
     */
    constructor(shutdownTimeout = 30000) {
        this.shutdownTimeout = shutdownTimeout;
        logger.info('优雅停机管理器已初始化', { shutdownTimeout: `${shutdownTimeout}ms` });
    }

    /**
     * 注册请求
     * @param requestId 请求唯一标识符
     * @throws 如果服务正在关闭，抛出错误
     */
    registerRequest(requestId: string): void {
        if (this.isShuttingDown) {
            throw new Error('服务正在关闭，不接受新请求');
        }
        this.activeRequests.add(requestId);
        logger.debug('请求已注册', { requestId, activeCount: this.activeRequests.size });
    }

    /**
     * 注销请求
     * @param requestId 请求唯一标识符
     */
    unregisterRequest(requestId: string): void {
        const deleted = this.activeRequests.delete(requestId);
        if (deleted) {
            logger.debug('请求已注销', { requestId, activeCount: this.activeRequests.size });
        }
    }

    /**
     * 检查是否正在关闭
     * @returns 是否正在关闭
     */
    isShutdown(): boolean {
        return this.isShuttingDown;
    }

    /**
     * 获取活跃请求数量
     * @returns 活跃请求数量
     */
    getActiveRequestCount(): number {
        return this.activeRequests.size;
    }

    /**
     * 设置信号处理器
     * 监听 SIGTERM 和 SIGINT 信号
     */
    setupSignalHandlers(): void {
        if (this.signalHandlersRegistered) {
            logger.warn('信号处理器已注册，跳过重复注册');
            return;
        }

        process.on('SIGTERM', () => {
            logger.info('收到 SIGTERM 信号');
            this.shutdown('SIGTERM');
        });

        process.on('SIGINT', () => {
            logger.info('收到 SIGINT 信号');
            this.shutdown('SIGINT');
        });

        this.signalHandlersRegistered = true;
        logger.info('信号处理器已注册', { signals: ['SIGTERM', 'SIGINT'] });
    }

    /**
     * 执行优雅停机
     * @param signal 触发停机的信号名称
     */
    private async shutdown(signal: string): Promise<void> {
        if (this.isShuttingDown) {
            logger.warn('停机流程已在进行中，忽略重复信号', { signal });
            return;
        }

        logger.info('========================================');
        logger.info('开始优雅停机流程', { signal });
        logger.info('========================================');

        this.isShuttingDown = true;

        try {
            // 步骤 1: 标记健康检查为不健康
            logger.info('步骤 1: 标记健康检查为不健康');
            const healthCheckService = getHealthCheckService();
            healthCheckService.setUnhealthy();
            logger.info('健康检查状态已更新为不健康');

            // 步骤 2: 等待活跃请求完成
            logger.info('步骤 2: 等待活跃请求完成', {
                activeRequests: this.activeRequests.size,
                timeout: `${this.shutdownTimeout}ms`
            });

            const startTime = Date.now();
            while (this.activeRequests.size > 0) {
                const elapsed = Date.now() - startTime;

                if (elapsed > this.shutdownTimeout) {
                    logger.warn('等待请求完成超时，强制关闭', {
                        remainingRequests: this.activeRequests.size,
                        requestIds: Array.from(this.activeRequests),
                        elapsed: `${elapsed}ms`
                    });
                    break;
                }

                logger.info('等待请求完成中...', {
                    activeRequests: this.activeRequests.size,
                    elapsed: `${elapsed}ms`,
                    remaining: `${this.shutdownTimeout - elapsed}ms`
                });

                // 每秒检查一次
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            if (this.activeRequests.size === 0) {
                logger.info('所有请求已完成');
            }

            // 步骤 3: 关闭数据库连接池
            logger.info('步骤 3: 关闭数据库连接池');
            await this.closeAllConnections();

            logger.info('========================================');
            logger.info('优雅停机完成');
            logger.info('========================================');

            process.exit(0);
        } catch (error: any) {
            logger.error('优雅停机过程中发生错误', { error: error.message });
            process.exit(1);
        }
    }

    /**
     * 关闭所有数据库连接
     */
    private async closeAllConnections(): Promise<void> {
        try {
            // 释放所有分布式锁
            logger.info('释放所有分布式锁...');
            await releaseAllLocksOnShutdown();
            logger.info('所有分布式锁已释放');

            // 关闭 PostgreSQL 连接池
            logger.info('关闭 PostgreSQL 连接池...');
            await pool.end();
            logger.info('PostgreSQL 连接池已关闭');
        } catch (error: any) {
            logger.error('关闭数据库连接失败', { error: error.message });
            throw error;
        }
    }
}

// 全局单例实例
let shutdownManagerInstance: GracefulShutdownManager | null = null;

/**
 * 获取优雅停机管理器单例
 * @param shutdownTimeout 停机超时时间（毫秒），仅在首次创建时有效
 * @returns 优雅停机管理器实例
 */
export function getShutdownManager(shutdownTimeout?: number): GracefulShutdownManager {
    if (!shutdownManagerInstance) {
        const timeout = shutdownTimeout || parseInt(process.env.SHUTDOWN_TIMEOUT_MS || '30000');
        shutdownManagerInstance = new GracefulShutdownManager(timeout);
    }
    return shutdownManagerInstance;
}

/**
 * 初始化优雅停机管理器
 * 应在应用启动时调用
 * @param shutdownTimeout 停机超时时间（毫秒）
 */
export function initializeShutdownManager(shutdownTimeout?: number): GracefulShutdownManager {
    const manager = getShutdownManager(shutdownTimeout);
    manager.setupSignalHandlers();
    return manager;
}

// 导出默认实例（延迟初始化）
export const shutdownManager = {
    get instance(): GracefulShutdownManager {
        return getShutdownManager();
    }
};
