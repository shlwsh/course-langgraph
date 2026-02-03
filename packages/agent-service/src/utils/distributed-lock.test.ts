/**
 * 分布式锁测试
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Pool } from 'pg';
import { DistributedLock } from './distributed-lock';

describe('DistributedLock', () => {
    let pool: Pool;
    let lock: DistributedLock;

    beforeAll(async () => {
        // 创建测试用连接池
        pool = new Pool({
            host: process.env.DB_HOST || 'localhost',
            port: parseInt(process.env.DB_PORT || '5432'),
            database: process.env.DB_NAME || 'personnel_db',
            user: process.env.DB_USER || 'postgres',
            password: process.env.DB_PASSWORD || 'postgres',
        });

        lock = new DistributedLock(pool, 5000); // 5秒超时用于测试

        // 清理测试数据
        await pool.query('DELETE FROM distributed_locks WHERE lock_key LIKE $1', ['lock:test_%']);
    });

    afterAll(async () => {
        // 清理测试数据
        await pool.query('DELETE FROM distributed_locks WHERE lock_key LIKE $1', ['lock:test_%']);
        await pool.end();
    });

    test('应该能够成功获取锁', async () => {
        const key = 'test_acquire';
        const token = await lock.acquire(key);

        expect(token).not.toBeNull();
        expect(typeof token).toBe('string');

        // 清理
        if (token) {
            await lock.release(key, token);
        }
    });

    test('应该能够成功释放锁', async () => {
        const key = 'test_release';
        const token = await lock.acquire(key);
        expect(token).not.toBeNull();

        if (token) {
            const released = await lock.release(key, token);
            expect(released).toBe(true);
        }
    });

    test('同一个锁不能被重复获取', async () => {
        const key = 'test_duplicate';
        const token1 = await lock.acquire(key);
        expect(token1).not.toBeNull();

        // 尝试再次获取同一个锁（应该失败）
        const token2 = await lock.acquire(key, 1000); // 1秒超时
        expect(token2).toBeNull();

        // 清理
        if (token1) {
            await lock.release(key, token1);
        }
    });

    test('应该能够延长锁的过期时间', async () => {
        const key = 'test_extend';
        const token = await lock.acquire(key);
        expect(token).not.toBeNull();

        if (token) {
            const extended = await lock.extend(key, token, 10000);
            expect(extended).toBe(true);

            // 清理
            await lock.release(key, token);
        }
    });

    test('应该能够清理过期的锁', async () => {
        const key = 'test_cleanup';

        // 手动插入一个已过期的锁
        await pool.query(
            `INSERT INTO distributed_locks (lock_key, lock_token, expires_at, owner_node)
             VALUES ($1, $2, NOW() - INTERVAL '1 minute', $3)`,
            [`lock:${key}`, 'expired_token', 'test_node']
        );

        // 清理过期锁
        const count = await lock.cleanupExpiredLocks();
        expect(count).toBeGreaterThanOrEqual(1);
    });

    test('应该能够获取锁的统计信息', async () => {
        const stats = await lock.getStats();

        expect(stats).toHaveProperty('totalLocks');
        expect(stats).toHaveProperty('expiredLocks');
        expect(stats).toHaveProperty('nodeLocks');
        expect(typeof stats.totalLocks).toBe('number');
    });

    test('释放锁后应该能够重新获取', async () => {
        const key = 'test_reacquire';

        // 第一次获取
        const token1 = await lock.acquire(key);
        expect(token1).not.toBeNull();

        if (token1) {
            // 释放
            await lock.release(key, token1);

            // 第二次获取
            const token2 = await lock.acquire(key);
            expect(token2).not.toBeNull();

            if (token2) {
                await lock.release(key, token2);
            }
        }
    });
});
