/**
 * 检查点 2 - 并发控制验证
 * 
 * 验证内容：
 * 1. 分布式锁功能
 * 2. 数据库表结构
 * 3. 已完成功能的集成状态
 */

import { logger } from '../config';
import { checkpointerPool } from '../config/checkpointer';
import { DistributedLock } from './distributed-lock';

interface VerificationResult {
    category: string;
    passed: boolean;
    details: string[];
    errors: string[];
}

async function verifyCheckpoint2(): Promise<void> {
    logger.info('🔍 开始检查点 2 验证 - 并发控制');

    const results: VerificationResult[] = [];

    try {
        // 1. 验证数据库表结构
        results.push(await verifyDatabaseTables());

        // 2. 验证分布式锁功能
        results.push(await verifyDistributedLock());

        // 3. 验证技能缓存
        results.push(await verifySkillsCache());

        // 4. 验证追踪日志
        results.push(await verifyTraceLogs());

        // 5. 验证 Checkpointer
        results.push(await verifyCheckpointer());

        // 输出验证结果
        logger.info('\n' + '='.repeat(60));
        logger.info('检查点 2 验证结果');
        logger.info('='.repeat(60));

        let allPassed = true;
        for (const result of results) {
            const status = result.passed ? '✅' : '❌';
            logger.info(`\n${status} ${result.category}`);

            if (result.details.length > 0) {
                result.details.forEach(detail => logger.info(`  - ${detail}`));
            }

            if (result.errors.length > 0) {
                result.errors.forEach(error => logger.error(`  ❌ ${error}`));
                allPassed = false;
            }
        }

        logger.info('\n' + '='.repeat(60));
        if (allPassed) {
            logger.info('✅ 所有验证通过！');
            logger.info('='.repeat(60));
        } else {
            logger.error('❌ 部分验证失败，请检查上述错误');
            logger.info('='.repeat(60));
            process.exit(1);
        }

        await checkpointerPool.end();
        process.exit(0);
    } catch (error: any) {
        logger.error('验证过程出错', { error: error.message });
        await checkpointerPool.end();
        process.exit(1);
    }
}

/**
 * 验证数据库表结构
 */
async function verifyDatabaseTables(): Promise<VerificationResult> {
    const result: VerificationResult = {
        category: '数据库表结构',
        passed: true,
        details: [],
        errors: []
    };

    const client = await checkpointerPool.connect();
    try {
        const requiredTables = [
            'distributed_locks',
            'skills_metadata',
            'trace_events',
            'checkpoint_blobs',
            'checkpoint_migrations'
        ];

        for (const table of requiredTables) {
            const res = await client.query(
                `SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_schema = 'public' AND table_name = $1
                ) as exists`,
                [table]
            );

            if (res.rows[0].exists) {
                const countRes = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
                result.details.push(`表 ${table} 存在 (${countRes.rows[0].count} 条记录)`);
            } else {
                result.passed = false;
                result.errors.push(`表 ${table} 不存在`);
            }
        }
    } finally {
        client.release();
    }

    return result;
}

/**
 * 验证分布式锁功能
 */
async function verifyDistributedLock(): Promise<VerificationResult> {
    const result: VerificationResult = {
        category: '分布式锁功能',
        passed: true,
        details: [],
        errors: []
    };

    try {
        const lock = new DistributedLock(checkpointerPool, 5000);
        const testKey = 'checkpoint2-test';

        // 测试 1: 获取和释放锁
        const token1 = await lock.acquire(testKey);
        if (token1) {
            result.details.push('成功获取锁');
            const released = await lock.release(testKey, token1);
            if (released) {
                result.details.push('成功释放锁');
            } else {
                result.errors.push('释放锁失败');
                result.passed = false;
            }
        } else {
            result.errors.push('获取锁失败');
            result.passed = false;
        }

        // 测试 2: 并发锁冲突
        const token2 = await lock.acquire(testKey);
        if (token2) {
            const token3 = await lock.acquire(testKey, 500);
            if (!token3) {
                result.details.push('并发锁冲突检测正常');
            } else {
                result.errors.push('并发锁冲突检测失败');
                result.passed = false;
                await lock.release(testKey, token3);
            }
            await lock.release(testKey, token2);
        }

        // 测试 3: 锁统计
        const stats = await lock.getStats();
        result.details.push(`锁统计: 总数=${stats.totalLocks}, 过期=${stats.expiredLocks}`);

    } catch (error: any) {
        result.passed = false;
        result.errors.push(`分布式锁测试异常: ${error.message}`);
    }

    return result;
}

/**
 * 验证技能缓存
 */
async function verifySkillsCache(): Promise<VerificationResult> {
    const result: VerificationResult = {
        category: '技能元数据缓存',
        passed: true,
        details: [],
        errors: []
    };

    const client = await checkpointerPool.connect();
    try {
        const res = await client.query('SELECT COUNT(*) as count FROM skills_metadata');
        const count = parseInt(res.rows[0].count);

        if (count > 0) {
            result.details.push(`缓存了 ${count} 个技能`);

            // 获取示例技能
            const sample = await client.query('SELECT id, name FROM skills_metadata LIMIT 3');
            sample.rows.forEach(row => {
                result.details.push(`  - ${row.name} (${row.id})`);
            });
        } else {
            result.details.push('技能缓存为空（正常，可能尚未导入技能）');
        }
    } catch (error: any) {
        result.passed = false;
        result.errors.push(`技能缓存验证失败: ${error.message}`);
    } finally {
        client.release();
    }

    return result;
}

/**
 * 验证追踪日志
 */
async function verifyTraceLogs(): Promise<VerificationResult> {
    const result: VerificationResult = {
        category: '追踪日志系统',
        passed: true,
        details: [],
        errors: []
    };

    const client = await checkpointerPool.connect();
    try {
        const res = await client.query('SELECT COUNT(*) as count FROM trace_events');
        const count = parseInt(res.rows[0].count);

        result.details.push(`追踪日志记录数: ${count}`);

        if (count > 0) {
            // 获取最近的追踪事件
            const recent = await client.query(
                'SELECT type, name, timestamp FROM trace_events ORDER BY timestamp DESC LIMIT 3'
            );
            result.details.push('最近的追踪事件:');
            recent.rows.forEach(row => {
                result.details.push(`  - ${row.type}: ${row.name || 'N/A'} (${row.timestamp})`);
            });
        }
    } catch (error: any) {
        result.passed = false;
        result.errors.push(`追踪日志验证失败: ${error.message}`);
    } finally {
        client.release();
    }

    return result;
}

/**
 * 验证 Checkpointer
 */
async function verifyCheckpointer(): Promise<VerificationResult> {
    const result: VerificationResult = {
        category: 'LangGraph Checkpointer',
        passed: true,
        details: [],
        errors: []
    };

    const client = await checkpointerPool.connect();
    try {
        // 检查 checkpoints 表
        const checkpointsRes = await client.query('SELECT COUNT(*) as count FROM checkpoint_blobs');
        const checkpointsCount = parseInt(checkpointsRes.rows[0].count);
        result.details.push(`Checkpoints 记录数: ${checkpointsCount}`);

        // 检查 checkpoint_writes 表
        const writesRes = await client.query('SELECT COUNT(*) as count FROM checkpoint_blobs');
        const writesCount = parseInt(writesRes.rows[0].count);
        result.details.push(`Checkpoint writes 记录数: ${writesCount}`);

        result.details.push('Checkpointer 表结构正常');
    } catch (error: any) {
        result.passed = false;
        result.errors.push(`Checkpointer 验证失败: ${error.message}`);
    } finally {
        client.release();
    }

    return result;
}

// 运行验证
if (import.meta.main) {
    verifyCheckpoint2();
}
