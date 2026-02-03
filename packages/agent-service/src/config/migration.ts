/**
 * 数据库自动同步与迁移服务
 * 确保系统启动时数据库结构的一致性与幂等性
 */

import fs from 'fs';
import path from 'path';
import { pool } from './database';
import { logger } from './index';

/**
 * 带超时的查询执行
 */
async function queryWithTimeout(client: any, sql: string, params?: any[], timeoutMs = 30000) {
    return Promise.race([
        client.query(sql, params),
        new Promise((_, reject) => 
            setTimeout(() => reject(new Error(`查询超时 (${timeoutMs}ms)`)), timeoutMs)
        )
    ]);
}

/**
 * 运行所有未执行的数据库迁移脚本
 */
export async function runMigrations() {
    const startTime = Date.now();
    logger.info('🚀 开始数据库结构自动同步...');

    // 迁移脚本目录：相对于当前文件的路径
    const migrationsDir = path.resolve(import.meta.dir, '../../migrations');
    logger.info(`📂 迁移脚本目录: ${migrationsDir}`);

    if (!fs.existsSync(migrationsDir)) {
        logger.warn('⚠️  迁移脚本目录不存在，跳过同步', { path: migrationsDir });
        return;
    }

    // 获取所有 .sql 脚本并排序
    const files = fs.readdirSync(migrationsDir)
        .filter(f => f.endsWith('.sql') && !f.includes('rollback'))
        .sort();

    logger.info(`📋 发现 ${files.length} 个迁移脚本文件`);
    files.forEach((file, index) => {
        logger.info(`  ${index + 1}. ${file}`);
    });

    if (files.length === 0) {
        logger.info('✅ 未发现待执行的逻辑迁移脚本');
        return;
    }

    logger.info('🔌 正在连接数据库...');
    let client;
    try {
        client = await pool.connect();
        logger.info('✅ 数据库连接成功');
    } catch (error: any) {
        logger.error('❌ 数据库连接失败', { error: error.message });
        throw error;
    }

    try {
        // 1. 创建迁移历史记录表（幂等性保证的核心）
        logger.info('📊 创建迁移历史记录表...');
        await queryWithTimeout(client, `
            CREATE TABLE IF NOT EXISTS sys_migrations (
                id SERIAL PRIMARY KEY,
                filename VARCHAR(255) UNIQUE NOT NULL,
                executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `);
        logger.info('✅ 迁移历史记录表已就绪');

        // 2. 逐一执行迁移脚本
        let executedCount = 0;
        let skippedCount = 0;

        for (const file of files) {
            logger.info(`\n🔍 检查迁移脚本: ${file}`);
            
            // 检查该脚本是否已成功执行过
            const check = await queryWithTimeout(
                client, 
                'SELECT 1 FROM sys_migrations WHERE filename = $1', 
                [file]
            );
            
            if (check.rows.length > 0) {
                logger.info(`⏩ 迁移文件 ${file} 已在历史记录中，跳过执行`);
                skippedCount++;
                continue;
            }

            logger.info(`📝 正在执行迁移脚本: ${file}`);
            const filePath = path.join(migrationsDir, file);
            const sql = fs.readFileSync(filePath, 'utf-8');
            
            // 显示 SQL 内容的前 200 个字符
            const sqlPreview = sql.substring(0, 200).replace(/\n/g, ' ');
            logger.debug(`SQL 预览: ${sqlPreview}...`);

            // 使用事务确保单个脚本执行的原子性
            logger.debug('开始事务...');
            await client.query('BEGIN');
            
            try {
                const execStart = Date.now();
                logger.info('⚙️  执行 SQL 语句...');
                
                // 执行 SQL 内容
                await queryWithTimeout(client, sql, [], 60000); // 60秒超时
                
                const execDuration = Date.now() - execStart;
                logger.info(`✅ SQL 执行完成 (耗时: ${execDuration}ms)`);
                
                // 记录执行成功
                logger.debug('记录迁移历史...');
                await client.query('INSERT INTO sys_migrations (filename) VALUES ($1)', [file]);
                
                logger.debug('提交事务...');
                await client.query('COMMIT');
                
                executedCount++;
                logger.info(`✨ 迁移脚本执行成功: ${file} (总耗时: ${Date.now() - execStart}ms)`);
            } catch (err: any) {
                logger.error('❌ 执行失败，回滚事务...');
                await client.query('ROLLBACK');
                logger.error(`❌ 迁移脚本执行失败: ${file}`, {
                    error: err.message,
                    stack: err.stack,
                    hint: '请检查 SQL 语法或数据库连接状态'
                });
                // 如果迁移失败，阻止系统启动，确保数据安全
                throw err;
            }
        }

        const totalDuration = Date.now() - startTime;
        logger.info('\n🎉 数据库结构同步已完成', {
            总耗时: `${totalDuration}ms`,
            执行数量: executedCount,
            跳过数量: skippedCount,
            总数量: files.length
        });
    } catch (error: any) {
        logger.error('💥 数据库同步过程中发生严重错误', { 
            error: error.message,
            stack: error.stack 
        });
        throw error;
    } finally {
        logger.info('🔌 释放数据库连接...');
        client.release();
        logger.info('✅ 数据库连接已释放');
    }
}
