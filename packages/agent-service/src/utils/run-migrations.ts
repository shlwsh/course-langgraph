/**
 * 运行数据库迁移脚本
 */

import path from 'path';
import { logger } from '../config';
import { checkpointerPool } from '../config/checkpointer';
import { MigrationRunner } from './migration-runner';

async function runMigrations() {
    logger.info('🚀 开始执行数据库迁移');

    try {
        // 创建迁移运行器
        const migrationsDir = path.resolve(process.cwd(), 'packages/agent-service/migrations');
        const runner = new MigrationRunner(checkpointerPool, migrationsDir);

        // 获取迁移状态
        logger.info('检查迁移状态...');
        const status = await runner.getMigrationStatus();

        logger.info('迁移状态:', {
            total: status.length,
            pending: status.filter(s => s.status === 'pending').length,
            completed: status.filter(s => s.status === 'completed').length,
        });

        // 执行待执行的迁移
        const result = await runner.runPendingMigrations();

        if (result.success) {
            logger.info('✅ 数据库迁移完成', {
                executed: result.executed,
                skipped: result.skipped,
            });
        } else {
            logger.error('❌ 数据库迁移失败', {
                executed: result.executed,
                failed: result.failed,
                error: result.error,
            });
            process.exit(1);
        }

        // 关闭连接池
        await checkpointerPool.end();
        process.exit(0);
    } catch (error: any) {
        logger.error('迁移执行出错', { error: error.message });
        await checkpointerPool.end();
        process.exit(1);
    }
}

// 运行迁移
if (import.meta.main) {
    runMigrations();
}
