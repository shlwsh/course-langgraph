/**
 * 分布式锁集成测试
 * 
 * 测试在路由中集成分布式锁的功能
 */

import { logger } from '../config';
import { checkpointerPool } from '../config/checkpointer';
import { DistributedLock } from './distributed-lock';

/**
 * 测试分布式锁基本功能
 */
async function testBasicLock() {
    logger.info('=== 测试 1: 基本锁功能 ===');

    const lock = new DistributedLock(checkpointerPool);
    const threadId = 'test-thread-001';

    // 获取锁
    const token = await lock.acquire(threadId);
    if (!token) {
        logger.error('获取锁失败');
        return false;
    }

    logger.info('✅ 成功获取锁', { threadId, token });

    // 释放锁
    const released = await lock.release(threadId, token);
    if (!released) {
        logger.error('释放锁失败');
        return false;
    }

    logger.info('✅ 成功释放锁', { threadId });
    return true;
}

/**
 * 测试并发锁冲突
 */
async function testConcurrentLock() {
    logger.info('=== 测试 2: 并发锁冲突 ===');

    const lock = new DistributedLock(checkpointerPool);
    const threadId = 'test-thread-002';

    // 第一个客户端获取锁
    const token1 = await lock.acquire(threadId);
    if (!token1) {
        logger.error('第一个客户端获取锁失败');
        return false;
    }

    logger.info('✅ 第一个客户端成功获取锁', { threadId, token: token1 });

    // 第二个客户端尝试获取同一个锁（应该失败）
    const token2 = await lock.acquire(threadId, 1000); // 只等待 1 秒
    if (token2) {
        logger.error('❌ 第二个客户端不应该获取到锁');
        await lock.release(threadId, token2);
        return false;
    }

    logger.info('✅ 第二个客户端正确地获取锁失败（锁被占用）');

    // 第一个客户端释放锁
    await lock.release(threadId, token1);

    // 第二个客户端现在应该能获取锁
    const token3 = await lock.acquire(threadId);
    if (!token3) {
        logger.error('❌ 锁释放后，第二个客户端应该能获取锁');
        return false;
    }

    logger.info('✅ 锁释放后，第二个客户端成功获取锁', { token: token3 });
    await lock.release(threadId, token3);

    return true;
}

/**
 * 测试锁超时自动释放
 */
async function testLockTimeout() {
    logger.info('=== 测试 3: 锁超时自动释放 ===');

    // 创建一个超时时间很短的锁（2 秒）
    const lock = new DistributedLock(checkpointerPool, 2000);
    const threadId = 'test-thread-003';

    // 获取锁
    const token1 = await lock.acquire(threadId);
    if (!token1) {
        logger.error('获取锁失败');
        return false;
    }

    logger.info('✅ 成功获取锁', { threadId, token: token1 });

    // 等待锁过期（3 秒）
    logger.info('等待锁过期（3 秒）...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // 尝试获取锁（应该成功，因为之前的锁已过期）
    const token2 = await lock.acquire(threadId);
    if (!token2) {
        logger.error('❌ 锁过期后应该能获取新锁');
        return false;
    }

    logger.info('✅ 锁过期后成功获取新锁', { token: token2 });
    await lock.release(threadId, token2);

    return true;
}

/**
 * 测试锁统计信息
 */
async function testLockStats() {
    logger.info('=== 测试 4: 锁统计信息 ===');

    const lock = new DistributedLock(checkpointerPool);

    // 获取几个锁
    const token1 = await lock.acquire('test-thread-004');
    const token2 = await lock.acquire('test-thread-005');
    const token3 = await lock.acquire('test-thread-006');

    // 获取统计信息
    const stats = await lock.getStats();
    logger.info('锁统计信息', stats);

    if (stats.nodeLocks < 3) {
        logger.error('❌ 当前节点应该持有至少 3 个锁');
        return false;
    }

    logger.info('✅ 统计信息正确', { nodeLocks: stats.nodeLocks });

    // 清理
    if (token1) await lock.release('test-thread-004', token1);
    if (token2) await lock.release('test-thread-005', token2);
    if (token3) await lock.release('test-thread-006', token3);

    return true;
}

/**
 * 运行所有测试
 */
async function runAllTests() {
    logger.info('🚀 开始分布式锁集成测试');

    try {
        const results = [
            await testBasicLock(),
            await testConcurrentLock(),
            await testLockTimeout(),
            await testLockStats(),
        ];

        const passed = results.filter(r => r).length;
        const total = results.length;

        logger.info('');
        logger.info('='.repeat(50));
        logger.info(`测试完成: ${passed}/${total} 通过`);
        logger.info('='.repeat(50));

        if (passed === total) {
            logger.info('✅ 所有测试通过！');
        } else {
            logger.error(`❌ ${total - passed} 个测试失败`);
        }

        // 关闭连接池
        await checkpointerPool.end();

        process.exit(passed === total ? 0 : 1);
    } catch (error: any) {
        logger.error('测试执行出错', { error: error.message });
        await checkpointerPool.end();
        process.exit(1);
    }
}

// 如果直接运行此文件，执行测试
if (import.meta.main) {
    runAllTests();
}
