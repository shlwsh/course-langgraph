/**
 * 数据库迁移工具
 */

import * as fs from 'fs';
import * as path from 'path';
import pool from './database';
import { logger } from './index';

/**
 * 执行数据库迁移
 */
export async function runMigrations(): Promise<void> {
    const migrationsDir = path.join(process.cwd(), 'migrations');

    // 检查迁移目录是否存在
    if (!fs.existsSync(migrationsDir)) {
        logger.warn('迁移目录不存在，跳过数据库迁移', { dir: migrationsDir });
        return;
    }

    // 读取所有迁移文件
    const files = fs.readdirSync(migrationsDir)
        .filter(f => f.endsWith('.sql') && !f.includes('rollback'))
        .sort();

    if (files.length === 0) {
        logger.info('没有找到迁移文件');
        return;
    }

    logger.info('开始执行数据库迁移', { count: files.length });

    for (const file of files) {
        const filePath = path.join(migrationsDir, file);
        const sql = fs.readFileSync(filePath, 'utf-8');

        try {
            await pool.query(sql);
            logger.info('迁移执行成功', { file });
        } catch (error: any) {
            // 忽略以下错误：
            // 42P07: 表已存在
            // 42710: 对象已存在（函数、类型等）
            // 2BP01: 依赖对象仍然存在
            const ignorableErrors = ['42P07', '42710', '2BP01'];

            if (ignorableErrors.includes(error.code)) {
                logger.debug('对象已存在，跳过', { file, code: error.code });
            } else {
                logger.error('迁移执行失败', { file, error: error.message });
                // 不抛出错误，允许系统继续启动
                logger.warn('迁移失败但系统将继续启动', { file });
            }
        }
    }

    logger.info('数据库迁移完成');
}
