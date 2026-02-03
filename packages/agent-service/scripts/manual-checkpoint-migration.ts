/**
 * 手动执行 PostgresSaver 的完整迁移
 * 创建所有必需的表
 */

import { Pool } from 'pg';

async function manualMigration() {
    const pool = new Pool({
        host: 'localhost',
        port: 5432,
        database: 'personnel_db',
        user: 'postgres',
        password: 'postgres',
    });

    try {
        console.log('开始手动迁移...\n');

        // 迁移 v1: 创建 checkpoints 表
        console.log('执行迁移 v1: 创建 checkpoints 表...');
        await pool.query(`
            CREATE TABLE IF NOT EXISTS public.checkpoints (
                thread_id TEXT NOT NULL,
                checkpoint_ns TEXT NOT NULL DEFAULT '',
                checkpoint_id TEXT NOT NULL,
                parent_checkpoint_id TEXT,
                type TEXT,
                checkpoint JSONB NOT NULL,
                metadata JSONB NOT NULL DEFAULT '{}',
                PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
            );
        `);
        console.log('✓ checkpoints 表已创建\n');

        // 迁移 v3: 创建 checkpoint_writes 表
        console.log('执行迁移 v3: 创建 checkpoint_writes 表...');
        await pool.query(`
            CREATE TABLE IF NOT EXISTS public.checkpoint_writes (
                thread_id TEXT NOT NULL,
                checkpoint_ns TEXT NOT NULL DEFAULT '',
                checkpoint_id TEXT NOT NULL,
                task_id TEXT NOT NULL,
                idx INTEGER NOT NULL,
                channel TEXT NOT NULL,
                type TEXT,
                blob BYTEA NOT NULL,
                PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
            );
        `);
        console.log('✓ checkpoint_writes 表已创建\n');

        // 验证所有表
        console.log('验证所有表...');
        const tables = await pool.query(`
            SELECT tablename 
            FROM pg_tables 
            WHERE schemaname = 'public' 
            AND tablename LIKE 'checkpoint%'
            ORDER BY tablename;
        `);

        console.log('\n所有 checkpoint 表:');
        tables.rows.forEach(row => console.log('  ✓', row.tablename));

        console.log('\n✅ 迁移完成！');

    } catch (error: any) {
        console.error('❌ 迁移失败:', error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

manualMigration();
