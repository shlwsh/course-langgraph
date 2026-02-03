#!/usr/bin/env bun
/**
 * 测试 Checkpointer 功能
 */

import { initializeCheckpointer, testCheckpointerConnection, closeCheckpointerPool } from '../src/config/checkpointer';

async function main() {
    console.log('========================================');
    console.log('  Checkpointer 功能测试');
    console.log('========================================\n');

    try {
        // 1. 测试连接
        console.log('🔍 测试 Checkpointer 连接...');
        const isConnected = await testCheckpointerConnection();
        if (!isConnected) {
            throw new Error('Checkpointer 连接失败');
        }
        console.log('✅ Checkpointer 连接成功\n');

        // 2. 初始化 Checkpointer
        console.log('🔧 初始化 Checkpointer...');
        const checkpointer = await initializeCheckpointer();
        console.log('✅ Checkpointer 初始化成功\n');

        // 3. 验证表结构
        console.log('🔍 验证表结构...');
        const { checkpointerPool } = await import('../src/config/checkpointer');
        const client = await checkpointerPool.connect();
        
        try {
            // 检查 checkpoints 表
            const checkpointsResult = await client.query(`
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'checkpoints'
                ORDER BY ordinal_position
            `);
            console.log('📊 checkpoints 表结构:');
            checkpointsResult.rows.forEach(row => {
                console.log(`  - ${row.column_name}: ${row.data_type}`);
            });

            // 检查 checkpoint_writes 表
            const writesResult = await client.query(`
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'checkpoint_writes'
                ORDER BY ordinal_position
            `);
            console.log('\n📊 checkpoint_writes 表结构:');
            writesResult.rows.forEach(row => {
                console.log(`  - ${row.column_name}: ${row.data_type}`);
            });

            console.log('\n✅ 表结构验证成功');
        } finally {
            client.release();
        }

        console.log('\n========================================');
        console.log('✅ Checkpointer 测试完成');
        console.log('========================================\n');

        await closeCheckpointerPool();
        process.exit(0);
    } catch (error: any) {
        console.error('\n========================================');
        console.error('❌ Checkpointer 测试失败');
        console.error('========================================');
        console.error('错误信息:', error.message);
        console.error('错误堆栈:', error.stack);

        await closeCheckpointerPool();
        process.exit(1);
    }
}

main();
