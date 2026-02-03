/**
 * 检查 PostgresSaver 期望的表结构
 */

import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { Pool } from 'pg';

async function checkSchema() {
    const pool = new Pool({
        host: 'localhost',
        port: 5432,
        database: 'personnel_db',
        user: 'postgres',
        password: 'postgres',
    });

    try {
        console.log('正在检查 PostgresSaver 的表结构...\n');

        // 查询当前的 checkpoint_writes 表结构
        const result = await pool.query(`
            SELECT column_name, data_type, is_nullable
            FROM information_schema.columns
            WHERE table_name = 'checkpoint_writes'
            ORDER BY ordinal_position;
        `);

        console.log('当前 checkpoint_writes 表结构:');
        console.table(result.rows);

        // 尝试查看 PostgresSaver 的 setup 方法
        const checkpointer = PostgresSaver.fromConnString(
            'postgresql://postgres:postgres@localhost:5432/personnel_db'
        );

        console.log('\nPostgresSaver 实例已创建');
        console.log('类型:', typeof checkpointer);
        console.log('方法:', Object.getOwnPropertyNames(Object.getPrototypeOf(checkpointer)));

    } catch (error: any) {
        console.error('错误:', error.message);
    } finally {
        await pool.end();
    }
}

checkSchema();
