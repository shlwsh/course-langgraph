/**
 * 分布式锁服务（基于 PostgreSQL）
 * 用于实现 thread_id 级别的并发控制，防止多节点同时处理同一会话
 */

import { Pool } from 'pg';
import { logger } from '../config';

/**
 * 分布式锁类
 * 
 * 使用 PostgreSQL 实现分布式锁机制，支持：
 * - 原子性获取锁（INSERT ... ON CONFLICT）
 * - 锁超时自动释放
 * - 锁延期
 * - 过期锁清理
 */
export class DistributedLock {
    private pool: Pool;
    private lockTimeout: number; // 锁超时时间（毫秒）
    private nodeId: string;

    /**
     * 构造函数
     * @param pool PostgreSQL 连接池
     * @param lockTimeout 锁超时时间（毫秒），默认 30 秒
     */
    constructor(pool: Pool, lockTimeout = 30000) {
        this.pool = pool;
        this.lockTimeout = lockTimeout;
        this.nodeId = `node_${process.pid}_${Date.now()}`;

        logger.info('分布式锁服务初始化', {
            nodeId: this.nodeId,
            lockTimeout: this.lockTimeout,
        });
    }

    /**
     * 尝试获取锁
     * 
     * 使用 INSERT ... ON CONFLICT DO NOTHING 实现原子性获取锁。
     * 如果锁已被占用，会等待并重试，直到获取成功或超时。
     * 
     * @param key 锁的键（通常是 thread_id）
     * @param maxWaitMs 最大等待时间（毫秒），默认 5 秒
     * @returns 锁令牌，获取失败返回 null
     * 
     * **验证需求 7.1**: 计算节点开始处理会话时尝试获取分布式锁
     * **验证需求 7.2**: 锁已被其他节点持有时等待或返回错误
     * **验证需求 12.4**: 记录分布式锁等待时间指标
     */
    async acquire(key: string, maxWaitMs = 5000): Promise<string | null> {
        const lockKey = `lock:${key}`;
        const token = `${Date.now()}_${Math.random()}`;
        const expiresAt = new Date(Date.now() + this.lockTimeout);
        const startTime = Date.now();

        logger.debug('尝试获取分布式锁', {
            key,
            lockKey,
            maxWaitMs,
            nodeId: this.nodeId,
        });

        while (Date.now() - startTime < maxWaitMs) {
            try {
                // 使用 INSERT ... ON CONFLICT DO NOTHING 实现原子获取锁
                const result = await this.pool.query(
                    `INSERT INTO distributed_locks (lock_key, lock_token, expires_at, owner_node)
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT (lock_key) DO NOTHING
                     RETURNING lock_token`,
                    [lockKey, token, expiresAt, this.nodeId]
                );

                if (result.rowCount && result.rowCount > 0) {
                    // 记录锁等待时间指标（秒）
                    const waitTimeSeconds = (Date.now() - startTime) / 1000;
                    const { recordLockWait } = await import('./metrics');
                    recordLockWait(waitTimeSeconds);

                    logger.info('获取分布式锁成功', {
                        key,
                        token,
                        nodeId: this.nodeId,
                        expiresAt,
                        waitTimeSeconds,
                    });
                    return token;
                }

                // 锁已被占用，检查是否过期
                await this.cleanExpiredLock(lockKey);

                // 等待一小段时间后重试
                await new Promise(resolve => setTimeout(resolve, 50));
            } catch (error: any) {
                logger.error('获取分布式锁异常', {
                    key,
                    error: error.message,
                    nodeId: this.nodeId,
                });
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }

        // 即使获取失败，也记录等待时间
        const waitTimeSeconds = (Date.now() - startTime) / 1000;
        const { recordLockWait } = await import('./metrics');
        recordLockWait(waitTimeSeconds);

        logger.warn('获取分布式锁超时', {
            key,
            maxWaitMs,
            elapsed: Date.now() - startTime,
            nodeId: this.nodeId,
        });
        return null;
    }

    /**
     * 释放锁
     * 
     * 只有持有锁的客户端（通过 token 验证）才能释放锁。
     * 
     * @param key 锁的键
     * @param token 锁令牌
     * @returns 是否成功释放
     * 
     * **验证需求 7.3**: 节点处理完成后释放分布式锁
     */
    async release(key: string, token: string): Promise<boolean> {
        const lockKey = `lock:${key}`;

        try {
            // 只有持有锁的客户端才能释放
            const result = await this.pool.query(
                `DELETE FROM distributed_locks
                 WHERE lock_key = $1 AND lock_token = $2`,
                [lockKey, token]
            );

            const released = !!(result.rowCount && result.rowCount > 0);

            if (released) {
                logger.info('释放分布式锁成功', {
                    key,
                    token,
                    nodeId: this.nodeId,
                });
            } else {
                logger.warn('释放分布式锁失败（锁已过期或被其他客户端持有）', {
                    key,
                    token,
                    nodeId: this.nodeId,
                });
            }

            return released;
        } catch (error: any) {
            logger.error('释放分布式锁异常', {
                key,
                token,
                error: error.message,
                nodeId: this.nodeId,
            });
            return false;
        }
    }

    /**
     * 延长锁的过期时间
     * 
     * 用于长时间运行的任务，防止锁在任务完成前过期。
     * 
     * @param key 锁的键
     * @param token 锁令牌
     * @param extendMs 延长的时间（毫秒）
     * @returns 是否成功延长
     */
    async extend(key: string, token: string, extendMs: number): Promise<boolean> {
        const lockKey = `lock:${key}`;
        const newExpiresAt = new Date(Date.now() + extendMs);

        try {
            const result = await this.pool.query(
                `UPDATE distributed_locks
                 SET expires_at = $1
                 WHERE lock_key = $2 AND lock_token = $3`,
                [newExpiresAt, lockKey, token]
            );

            const extended = !!(result.rowCount && result.rowCount > 0);

            if (extended) {
                logger.debug('延长锁过期时间成功', {
                    key,
                    token,
                    newExpiresAt,
                    nodeId: this.nodeId,
                });
            } else {
                logger.warn('延长锁过期时间失败（锁不存在或已被释放）', {
                    key,
                    token,
                    nodeId: this.nodeId,
                });
            }

            return extended;
        } catch (error: any) {
            logger.error('延长锁过期时间异常', {
                key,
                token,
                error: error.message,
                nodeId: this.nodeId,
            });
            return false;
        }
    }

    /**
     * 清理指定的过期锁
     * 
     * 在获取锁失败时调用，尝试清理可能已过期的锁。
     * 
     * @param lockKey 锁的键
     */
    private async cleanExpiredLock(lockKey: string): Promise<void> {
        try {
            const result = await this.pool.query(
                `DELETE FROM distributed_locks
                 WHERE lock_key = $1 AND expires_at < NOW()`,
                [lockKey]
            );

            if (result.rowCount && result.rowCount > 0) {
                logger.debug('清理过期锁', {
                    lockKey,
                    count: result.rowCount,
                });
            }
        } catch (error: any) {
            // 清理失败不影响主流程
            logger.debug('清理过期锁失败', {
                lockKey,
                error: error.message,
            });
        }
    }

    /**
     * 清理所有过期的锁（定时任务）
     * 
     * 应该定期调用此方法（例如每分钟一次）来清理过期的锁。
     * 
     * @returns 清理的锁数量
     * 
     * **验证需求 7.4**: 通过锁超时机制自动释放锁
     */
    async cleanupExpiredLocks(): Promise<number> {
        try {
            const result = await this.pool.query(
                `DELETE FROM distributed_locks WHERE expires_at < NOW()`
            );

            const count = result.rowCount || 0;
            if (count > 0) {
                logger.info('清理过期锁', {
                    count,
                    nodeId: this.nodeId,
                });
            }

            return count;
        } catch (error: any) {
            logger.error('清理过期锁异常', {
                error: error.message,
                nodeId: this.nodeId,
            });
            return 0;
        }
    }

    /**
     * 获取当前节点持有的所有锁
     * 
     * 用于调试和监控。
     * 
     * @returns 锁信息列表
     */
    async getNodeLocks(): Promise<Array<{
        lockKey: string;
        token: string;
        acquiredAt: Date;
        expiresAt: Date;
    }>> {
        try {
            const result = await this.pool.query(
                `SELECT lock_key, lock_token, acquired_at, expires_at
                 FROM distributed_locks
                 WHERE owner_node = $1`,
                [this.nodeId]
            );

            return result.rows.map(row => ({
                lockKey: row.lock_key,
                token: row.lock_token,
                acquiredAt: row.acquired_at,
                expiresAt: row.expires_at,
            }));
        } catch (error: any) {
            logger.error('获取节点锁列表异常', {
                error: error.message,
                nodeId: this.nodeId,
            });
            return [];
        }
    }

    /**
     * 释放当前节点持有的所有锁
     * 
     * 用于优雅停机时清理资源。
     * 
     * @returns 释放的锁数量
     */
    async releaseAllNodeLocks(): Promise<number> {
        try {
            const result = await this.pool.query(
                `DELETE FROM distributed_locks WHERE owner_node = $1`,
                [this.nodeId]
            );

            const count = result.rowCount || 0;
            if (count > 0) {
                logger.info('释放节点所有锁', {
                    count,
                    nodeId: this.nodeId,
                });
            }

            return count;
        } catch (error: any) {
            logger.error('释放节点所有锁异常', {
                error: error.message,
                nodeId: this.nodeId,
            });
            return 0;
        }
    }

    /**
     * 获取锁的统计信息
     * 
     * @returns 统计信息
     */
    async getStats(): Promise<{
        totalLocks: number;
        expiredLocks: number;
        nodeLocks: number;
    }> {
        try {
            const totalResult = await this.pool.query(
                `SELECT COUNT(*) as count FROM distributed_locks`
            );

            const expiredResult = await this.pool.query(
                `SELECT COUNT(*) as count FROM distributed_locks WHERE expires_at < NOW()`
            );

            const nodeResult = await this.pool.query(
                `SELECT COUNT(*) as count FROM distributed_locks WHERE owner_node = $1`,
                [this.nodeId]
            );

            return {
                totalLocks: parseInt(totalResult.rows[0].count),
                expiredLocks: parseInt(expiredResult.rows[0].count),
                nodeLocks: parseInt(nodeResult.rows[0].count),
            };
        } catch (error: any) {
            logger.error('获取锁统计信息异常', {
                error: error.message,
                nodeId: this.nodeId,
            });
            return {
                totalLocks: 0,
                expiredLocks: 0,
                nodeLocks: 0,
            };
        }
    }
}
