/**
 * 检查 PostgresSaver.setup() 执行的 SQL
 */

import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { Pool } from 'pg';

async function inspectSetup() {
    // 创建一个临时测试数据库连接
    const pool = new Pool({
        host: 'localhost',
        port: 5432,
        database: 'personnel_db',
        user: 'postgres',
        password: 'postgres',
    });

    try {
        console.log('创建 PostgresSaver 实例并调用 setup()...\n');
        
        const checkpointer = PostgresSaver.fromConnString(
            'postgresql://postgres:postgres@localhost:5432/personnel_db'
        );
        
        // 调用 setup 创建表
        await checkpointer.setup();
        
        console.log('✓ setup() 执行完成\n');
        
        // 查看创建的表
        const tables = await pool.query(`
            SELECT tablename 
            FROM pg_tables 
            WHERE schemaname = 'public' 
            AND tablename LIKE 'checkpoint%'
            ORDER BY tablename;
        `);
        
        console.log('创建的表:');
        console.log(tables.rows.map(r => r.tablename).join(', '));
        console.log();
        
        // 查看每个表的结构
        for (const row of tables.rows) {
            const tableName = row.tablename;
            console.log(`\n表: ${tableName}`);
            console.log('='.repeat(60));
            
            const columns = await pool.query(`
                SELECT 
                    column_name, 
                    data_type, 
                    is_nullable,
                    column_default
                FROM information_schema.columns
                WHERE table_name = $1
                ORDER BY ordinal_position;
            `, [tableName]);
            
            console.table(columns.rows);
        }
        
    } catch (error: any) {
        console.error('错误:', error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

inspectSetup();
