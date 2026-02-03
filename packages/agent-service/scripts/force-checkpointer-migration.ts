/**
 * 强制运行 PostgresSaver 的完整迁移
 */

import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { Pool } from 'pg';

async function forceMigration() {
    const pool = new Pool({
        host: 'localhost',
        port: 5432,
        database: 'personnel_db',
        user: 'postgres',
        password: 'postgres',
    });

    try {
        console.log('步骤 1: 检查当前迁移版本...\n');
        
        const versionResult = await pool.query('SELECT MAX(v) as version FROM checkpoint_migrations;');
        console.log('当前迁移版本:', versionResult.rows[0].version);
        console.log();

        console.log('步骤 2: 创建 PostgresSaver 并运行 setup()...\n');
        
        const checkpointer = PostgresSaver.fromConnString(
            'postgresql://postgres:postgres@localhost:5432/personnel_db'
        );
        
        // 运行 setup，这会执行所有必要的迁移
        await checkpointer.setup();
        
        console.log('✓ setup() 完成\n');

        console.log('步骤 3: 检查新的迁移版本...\n');
        
        const newVersionResult = await pool.query('SELECT MAX(v) as version FROM checkpoint_migrations;');
        console.log('新迁移版本:', newVersionResult.rows[0].version);
        console.log();

        console.log('步骤 4: 列出所有表...\n');
        
        const tables = await pool.query(`
            SELECT tablename 
            FROM pg_tables 
            WHERE schemaname = 'public' 
            AND tablename LIKE 'checkpoint%'
            ORDER BY tablename;
        `);
        
        console.log('Checkpoint 相关表:');
        tables.rows.forEach(row => console.log('  -', row.tablename));
        console.log();

        console.log('步骤 5: 检查每个表的结构...\n');
        
        for (const row of tables.rows) {
            const tableName = row.tablename;
            const columns = await pool.query(`
                SELECT column_name, data_type
                FROM information_schema.columns
                WHERE table_name = $1
                ORDER BY ordinal_position;
            `, [tableName]);
            
            console.log(`表 ${tableName}:`);
            columns.rows.forEach(col => {
                console.log(`  - ${col.column_name}: ${col.data_type}`);
            });
            console.log();
        }

        console.log('✓ 迁移检查完成！');

    } catch (error: any) {
        console.error('错误:', error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

forceMigration();
