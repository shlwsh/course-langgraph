/**
 * 数据库迁移运行器
 * 提供详细的迁移状态跟踪和管理功能
 */

import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { logger } from '../config/index';

export interface MigrationInfo {
    filename: string;
    executedAt: Date | null;
    status: 'pending' | 'completed' | 'failed';
}

export interface MigrationResult {
    success: boolean;
    executed: string[];
    skipped: string[];
    failed: string[];
    error?: string;
}

/**
 * 数据库迁移运行器类
 */
export class MigrationRunner {
    private pool: Pool;
    private migrationsDir: string;

    constructor(pool: Pool, migrationsDir?: string) {
        this.pool = pool;
        this.migrationsDir = migrationsDir || path.resolve(process.cwd(), 'migrations');
    }

    /**
     * 初始化迁移历史表
     */
    private async initializeMigrationTable(): Promise<void> {
        const client = await this.pool.connect();
        try {
            await client.query(`
                CREATE TABLE IF NOT EXISTS sys_migrations (
                    id SERIAL PRIMARY KEY,
                    filename VARCHAR(255) UNIQUE NOT NULL,
                    executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    checksum VARCHAR(64),
                    execution_time_ms INTEGER,
                    status VARCHAR(20) DEFAULT 'completed'
                );
                
                CREATE INDEX IF NOT EXISTS idx_sys_migrations_filename 
                ON sys_migrations(filename);
                
                CREATE INDEX IF NOT EXISTS idx_sys_migrations_executed_at 
                ON sys_migrations(executed_at DESC);
            `);

            logger.debug('迁移历史表初始化完成');
        } finally {
            client.release();
        }
    }

    /**
     * 获取所有迁移文件
     */
    private getMigrationFiles(): string[] {
        if (!fs.existsSync(this.migrationsDir)) {
            logger.warn('迁移脚本目录不存在', { path: this.migrationsDir });
            return [];
        }

        return fs.readdirSync(this.migrationsDir)
            .filter(f => f.endsWith('.sql') && !f.includes('rollback'))
            .sort();
    }

    /**
     * 获取已执行的迁移记录
     */
    private async getExecutedMigrations(): Promise<Set<string>> {
        const client = await this.pool.connect();
        try {
            // 检查 status 列是否存在
            const columnCheck = await client.query(`
                SELECT column_name 
                FROM information_schema.columns 
                WHERE table_name = 'sys_migrations' AND column_name = 'status'
            `);

            if (columnCheck.rows.length > 0) {
                const result = await client.query(
                    'SELECT filename FROM sys_migrations WHERE status = $1',
                    ['completed']
                );
                return new Set(result.rows.map(row => row.filename));
            } else {
                // 旧版本表结构，没有 status 列
                const result = await client.query(
                    'SELECT filename FROM sys_migrations'
                );
                return new Set(result.rows.map(row => row.filename));
            }
        } finally {
            client.release();
        }
    }

    /**
     * 获取迁移状态列表
     */
    async getMigrationStatus(): Promise<MigrationInfo[]> {
        await this.initializeMigrationTable();

        const files = this.getMigrationFiles();
        const executed = await this.getExecutedMigrations();

        const client = await this.pool.connect();
        try {
            const result = await client.query(
                'SELECT filename, executed_at FROM sys_migrations'
            );

            const executionMap = new Map(
                result.rows.map(row => [row.filename, row.executed_at])
            );

            return files.map(filename => ({
                filename,
                executedAt: executionMap.get(filename) || null,
                status: executed.has(filename) ? 'completed' : 'pending'
            }));
        } finally {
            client.release();
        }
    }

    /**
     * 执行所有待执行的迁移
     */
    async runPendingMigrations(): Promise<MigrationResult> {
        logger.info('开始执行数据库迁移');

        await this.initializeMigrationTable();

        const files = this.getMigrationFiles();
        const executed = await this.getExecutedMigrations();

        const result: MigrationResult = {
            success: true,
            executed: [],
            skipped: [],
            failed: []
        };

        if (files.length === 0) {
            logger.info('未发现待执行的迁移脚本');
            return result;
        }

        for (const file of files) {
            if (executed.has(file)) {
                logger.debug(`迁移文件已执行，跳过: ${file}`);
                result.skipped.push(file);
                continue;
            }

            try {
                await this.executeMigration(file);
                result.executed.push(file);
                logger.info(`迁移脚本执行成功: ${file}`);
            } catch (error: any) {
                result.failed.push(file);
                result.success = false;
                result.error = error.message;
                logger.error(`迁移脚本执行失败: ${file}`, { error: error.message });
                break; // 停止执行后续迁移
            }
        }

        logger.info('数据库迁移完成', {
            executed: result.executed.length,
            skipped: result.skipped.length,
            failed: result.failed.length
        });

        return result;
    }

    /**
     * 执行单个迁移脚本
     */
    private async executeMigration(filename: string): Promise<void> {
        const filePath = path.join(this.migrationsDir, filename);
        const sql = fs.readFileSync(filePath, 'utf-8');

        const startTime = Date.now();
        const client = await this.pool.connect();

        try {
            await client.query('BEGIN');

            // 执行 SQL
            await client.query(sql);

            // 记录执行成功
            const executionTime = Date.now() - startTime;
            await client.query(
                `INSERT INTO sys_migrations (filename, execution_time_ms, status) 
                 VALUES ($1, $2, $3)`,
                [filename, executionTime, 'completed']
            );

            await client.query('COMMIT');

            logger.debug(`迁移执行耗时: ${executionTime}ms`, { filename });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * 回滚最后一次迁移（如果存在回滚脚本）
     */
    async rollbackLastMigration(): Promise<boolean> {
        const client = await this.pool.connect();

        try {
            // 获取最后一次执行的迁移
            const result = await client.query(
                `SELECT filename FROM sys_migrations 
                 WHERE status = 'completed' 
                 ORDER BY executed_at DESC 
                 LIMIT 1`
            );

            if (result.rows.length === 0) {
                logger.warn('没有可回滚的迁移');
                return false;
            }

            const lastMigration = result.rows[0].filename;
            const rollbackFile = lastMigration.replace('.sql', '_rollback.sql');
            const rollbackPath = path.join(this.migrationsDir, rollbackFile);

            if (!fs.existsSync(rollbackPath)) {
                logger.warn(`回滚脚本不存在: ${rollbackFile}`);
                return false;
            }

            logger.info(`执行回滚脚本: ${rollbackFile}`);
            const sql = fs.readFileSync(rollbackPath, 'utf-8');

            await client.query('BEGIN');
            await client.query(sql);
            await client.query(
                'DELETE FROM sys_migrations WHERE filename = $1',
                [lastMigration]
            );
            await client.query('COMMIT');

            logger.info(`回滚成功: ${lastMigration}`);
            return true;
        } catch (error: any) {
            await client.query('ROLLBACK');
            logger.error('回滚失败', { error: error.message });
            throw error;
        } finally {
            client.release();
        }
    }
}
