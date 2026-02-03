/**
 * 重新创建 Checkpointer 表结构
 * 使用 PostgresSaver 的 setup 方法创建正确的表结构
 */

import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { Pool } from 'pg';

async function recreateTables() {
    const pool = new Pool({
        host: 'localhost',
        port: 5432,
        database: 'personnel_db',
        user: 'postgres',
        password: 'postgres',
    });

    try {
        console.log('步骤 1: 删除现有的 checkpointer 表...\n');
        
        await pool.query('DROP TABLE IF EXISTS checkpoint_writes CASCADE;');
        await pool.query('DROP TABLE IF EXISTS checkpoints CASCADE;');
        
        console.log('✓ 旧表已删除\n');

        console.log('步骤 2: 使用 PostgresSaver.setup() 创建正确的表结构...\n');
        
        const checkpointer = PostgresSaver.fromConnString(
            'postgresql://postgres:postgres@localhost:5432/personnel_db'
        );
        
        await checkpointer.setup();
        
        console.log('✓ 表结构已创建\n');

        console.log('步骤 3: 检查新创建的表结构...\n');
        
        // 检查 checkpoints 表
        const checkpointsSchema = await pool.query(`
            SELECT column_name, data_type, is_nullable
            FROM information_schema.columns
            WHERE table_name = 'checkpoints'
            ORDER BY ordinal_position;
        `);
        
        console.log('checkpoints 表结构:');
        console.table(checkpointsSchema.rows);
        
        // 检查 checkpoint_writes 表
        const writesSchema = await pool.query(`
            SELECT column_name, data_type, is_nullable
            FROM information_schema.columns
            WHERE table_name = 'checkpoint_writes'
            ORDER BY ordinal_position;
        `);
        
        console.log('\ncheckpoint_writes 表结构:');
        console.table(writesSchema.rows);

        console.log('\n✓ 表结构重建完成！');

    } catch (error: any) {
        console.error('错误:', error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

recreateTables();
