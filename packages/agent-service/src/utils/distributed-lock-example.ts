/**
 * 分布式锁使用示例
 * 
 * 本文件展示如何在实际应用中使用分布式锁
 */

import { logger } from '../config';
import { checkpointerPool } from '../config/checkpointer';
import { DistributedLock } from './distributed-lock';

// 创建分布式锁实例
export const distributedLock = new DistributedLock(
    checkpointerPool,
    30000 // 锁超时时间 30 秒
);

/**
 * 示例 1: 在聊天请求处理中使用分布式锁
 * 
 * 防止多个计算节点同时处理同一个会话
 */
export async function handleChatWithLock(
    threadId: string,
    message: string
): Promise<any> {
    // 1. 尝试获取锁
    const lockToken = await distributedLock.acquire(threadId, 5000);

    if (!lockToken) {
        // 获取锁失败，说明其他节点正在处理这个会话
        throw new Error('会话正在被其他节点处理，请稍后重试');
    }

    try {
        // 2. 处理请求
        logger.info('开始处理聊天请求', { threadId, message });

        // 这里是实际的业务逻辑
        // const result = await processChat(threadId, message);
        const result = { response: '处理完成' };

        logger.info('聊天请求处理完成', { threadId });
        return result;
    } finally {
        // 3. 释放锁（无论成功还是失败都要释放）
        await distributedLock.release(threadId, lockToken);
    }
}

/**
 * 示例 2: 处理长时间运行的任务
 * 
 * 对于可能超过锁超时时间的任务，需要定期延长锁
 */
export async function handleLongRunningTask(
    taskId: string
): Promise<void> {
    const lockToken = await distributedLock.acquire(taskId);

    if (!lockToken) {
        throw new Error('无法获取任务锁');
    }

    try {
        // 启动一个定时器，定期延长锁
        const extendInterval = setInterval(async () => {
            const extended = await distributedLock.extend(taskId, lockToken, 30000);
            if (!extended) {
                logger.warn('延长锁失败，任务可能被中断', { taskId });
            }
        }, 20000); // 每 20 秒延长一次

        try {
            // 执行长时间运行的任务
            logger.info('开始执行长时间任务', { taskId });

            // 模拟长时间任务
            await new Promise(resolve => setTimeout(resolve, 60000));

            logger.info('长时间任务完成', { taskId });
        } finally {
            // 停止延长锁的定时器
            clearInterval(extendInterval);
        }
    } finally {
        await distributedLock.release(taskId, lockToken);
    }
}

/**
 * 示例 3: 使用辅助函数简化锁的使用
 * 
 * 封装一个高阶函数，自动处理锁的获取和释放
 */
export async function withLock<T>(
    key: string,
    fn: () => Promise<T>,
    options: {
        maxWaitMs?: number;
        onLockFailed?: () => void;
    } = {}
): Promise<T> {
    const { maxWaitMs = 5000, onLockFailed } = options;

    const lockToken = await distributedLock.acquire(key, maxWaitMs);

    if (!lockToken) {
        if (onLockFailed) {
            onLockFailed();
        }
        throw new Error(`无法获取锁: ${key}`);
    }

    try {
        return await fn();
    } finally {
        await distributedLock.release(key, lockToken);
    }
}

/**
 * 使用 withLock 辅助函数的示例
 */
export async function processWithLock(threadId: string, data: any): Promise<any> {
    return withLock(
        threadId,
        async () => {
            // 业务逻辑
            logger.info('处理数据', { threadId, data });
            return { success: true };
        },
        {
            maxWaitMs: 5000,
            onLockFailed: () => {
                logger.warn('获取锁失败', { threadId });
            }
        }
    );
}

/**
 * 启动定时清理任务
 * 
 * 应该在应用启动时调用此函数
 */
export function startLockCleanupTask(): NodeJS.Timeout {
    logger.info('启动分布式锁清理定时任务');

    // 每分钟清理一次过期的锁
    return setInterval(async () => {
        try {
            const count = await distributedLock.cleanupExpiredLocks();
            if (count > 0) {
                logger.info('定时清理过期锁完成', { count });
            }
        } catch (error: any) {
            logger.error('定时清理过期锁失败', { error: error.message });
        }
    }, 60000); // 60 秒
}

/**
 * 优雅停机时释放所有锁
 * 
 * 应该在应用关闭时调用此函数
 */
export async function releaseAllLocksOnShutdown(): Promise<void> {
    logger.info('优雅停机：释放所有分布式锁');

    try {
        const count = await distributedLock.releaseAllNodeLocks();
        logger.info('已释放所有锁', { count });
    } catch (error: any) {
        logger.error('释放锁失败', { error: error.message });
    }
}

/**
 * 获取锁的监控信息
 * 
 * 可以用于健康检查或监控仪表板
 */
export async function getLockMonitoringInfo(): Promise<{
    stats: {
        totalLocks: number;
        expiredLocks: number;
        nodeLocks: number;
    };
    nodeLocks: Array<{
        lockKey: string;
        token: string;
        acquiredAt: Date;
        expiresAt: Date;
    }>;
}> {
    const stats = await distributedLock.getStats();
    const nodeLocks = await distributedLock.getNodeLocks();

    return {
        stats,
        nodeLocks,
    };
}
