/**
 * 验证数据库表结构
 */

import { logger } from '../config';
import { checkpointerPool } from '../config/checkpointer';

async function verifyDatabase() {
    logger.info('🔍 开始验证数据库表结构');

    try {
        const client = await checkpointerPool.connect();

        try {
            // 检查所需的表
            const tables = [
                'distributed_locks',
                'skills_metadata',
                'trace_events',
                'checkpoint_blobs',
                'checkpoint_migrations'
            ];

            logger.info('检查表是否存在...');

            for (const table of tables) {
                const result = await client.query(
                    `SELECT EXISTS (
                        SELECT FROM information_schema.tables 
                        WHERE table_schema = 'public' 
                        AND table_name = $1
                    ) as exists`,
                    [table]
                );

                const exists = result.rows[0].exists;
                if (exists) {
                    logger.info(`✅ 表 ${table} 存在`);

                    // 获取表的行数
                    const countResult = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
                    logger.info(`   记录数: ${countResult.rows[0].count}`);
                } else {
                    logger.warn(`❌ 表 ${table} 不存在`);
                }
            }

            // 检查迁移历史表
            logger.info('\n检查迁移历史...');
            const migrationCheck = await client.query(
                `SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_schema = 'public' 
                    AND table_name = 'sys_migrations'
                ) as exists`
            );

            if (migrationCheck.rows[0].exists) {
                const migrations = await client.query(
                    'SELECT filename, executed_at FROM sys_migrations ORDER BY executed_at DESC'
                );
                logger.info(`已执行的迁移 (${migrations.rows.length} 个):`);
                migrations.rows.forEach(row => {
                    logger.info(`  - ${row.filename} (${row.executed_at})`);
                });
            } else {
                logger.warn('迁移历史表不存在');
            }

            logger.info('\n✅ 数据库验证完成');
        } finally {
            client.release();
        }

        await checkpointerPool.end();
        process.exit(0);
    } catch (error: any) {
        logger.error('数据库验证失败', { error: error.message });
        await checkpointerPool.end();
        process.exit(1);
    }
}

// 运行验证
if (import.meta.main) {
    verifyDatabase();
}
