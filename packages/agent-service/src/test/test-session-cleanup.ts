/**
 * 会话清理服务测试
 */

import { SessionCleanupService } from '../utils/session-cleanup';
import { checkpointerPool } from '../config/checkpointer';
import { logger } from '../utils/logger';

async function testSessionCleanup() {
  logger.info('开始测试会话清理服务...');

  try {
    // 1. 创建清理服务实例
    const cleanupService = new SessionCleanupService(checkpointerPool, {
      sessionTTL: 30 * 60 * 1000, // 30 分钟
      cleanupInterval: 5 * 60 * 1000, // 5 分钟
      batchSize: 100,
    });

    // 2. 获取会话统计信息
    logger.info('获取会话统计信息...');
    const stats = await cleanupService.getSessionStats();
    logger.info('会话统计', stats);

    // 3. 执行一次清理
    logger.info('执行清理操作...');
    const cleanupStats = await cleanupService.cleanup();
    logger.info('清理完成', cleanupStats);

    // 4. 再次获取统计信息
    logger.info('获取清理后的统计信息...');
    const statsAfter = await cleanupService.getSessionStats();
    logger.info('清理后统计', statsAfter);

    logger.info('测试完成！');
  } catch (error: any) {
    logger.error('测试失败', { error: error.message, stack: error.stack });
    throw error;
  } finally {
    await checkpointerPool.end();
  }
}

// 运行测试
testSessionCleanup().catch((error) => {
  logger.error('测试异常退出', { error: error.message });
  process.exit(1);
});
