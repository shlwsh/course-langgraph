/**
 * 数据库自动同步与迁移服务
 * 确保系统启动时数据库结构的一致性与幂等性
 */

import fs from 'fs';
import path from 'path';
import { pool } from './database';
import { logger } from './index';

/**
 * 运行所有未执行的数据库迁移脚本
 */
export async function runMigrations() {
    logger.info('🚀 开始数据库结构自动同步...');

    // 迁移脚本目录：相对于当前文件的路径
    const migrationsDir = path.resolve(import.meta.dir, '../../migrations');

    if (!fs.existsSync(migrationsDir)) {
        logger.warn('⚠️  迁移脚本目录不存在，跳过同步', { path: migrationsDir });
        return;
    }

    // 获取所有 .sql 脚本并排序
    const files = fs.readdirSync(migrationsDir)
        .filter(f => f.endsWith('.sql') && !f.includes('rollback'))
        .sort();

    if (files.length === 0) {
        logger.info('✅ 未发现待执行的逻辑迁移脚本');
        return;
    }

    const client = await pool.connect();
    try {
        // 1. 创建迁移历史记录表（幂等性保证的核心）
        await client.query(`
            CREATE TABLE IF NOT EXISTS sys_migrations (
                id SERIAL PRIMARY KEY,
                filename VARCHAR(255) UNIQUE NOT NULL,
                executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `);

        // 2. 逐一执行迁移脚本
        for (const file of files) {
            // 检查该脚本是否已成功执行过
            const check = await client.query('SELECT 1 FROM sys_migrations WHERE filename = $1', [file]);
            if (check.rows.length > 0) {
                logger.debug(`⏩ 迁移文件 ${file} 已在历史记录中，跳过执行`);
                continue;
            }

            logger.info(`📝 正在执行迁移脚本: ${file}`);
            const filePath = path.join(migrationsDir, file);
            const sql = fs.readFileSync(filePath, 'utf-8');

            // 使用事务确保单个脚本执行的原子性
            await client.query('BEGIN');
            try {
                // 执行 SQL 内容
                await client.query(sql);
                // 记录执行成功
                await client.query('INSERT INTO sys_migrations (filename) VALUES ($1)', [file]);
                await client.query('COMMIT');
                logger.info(`✨ 迁移脚本执行成功: ${file}`);
            } catch (err: any) {
                await client.query('ROLLBACK');
                logger.error(`❌ 迁移脚本执行失败: ${file}`, {
                    error: err.message,
                    hint: '请检查 SQL 语法或数据库连接状态'
                });
                // 如果迁移失败，阻止系统启动，确保数据安全
                throw err;
            }
        }

        logger.info('🎉 数据库结构同步已完成');
    } catch (error: any) {
        logger.error('💥 数据库同步过程中发生严重错误', { error: error.message });
        throw error;
    } finally {
        client.release();
    }
}
