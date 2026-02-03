#!/usr/bin/env bun
/**
 * 测试数据库迁移脚本
 * 用于独立测试迁移功能
 */

import { runMigrations } from '../src/config/migration';
import { pool } from '../src/config/database';

async function main() {
    console.log('========================================');
    console.log('  数据库迁移测试工具');
    console.log('========================================\n');

    try {
        // 测试数据库连接
        console.log('🔍 测试数据库连接...');
        const testClient = await pool.connect();
        console.log('✅ 数据库连接成功');
        
        const result = await testClient.query('SELECT version()');
        console.log('📊 PostgreSQL 版本:', result.rows[0].version);
        testClient.release();
        
        console.log('\n========================================\n');
        
        // 运行迁移
        await runMigrations();
        
        console.log('\n========================================');
        console.log('✅ 迁移测试完成');
        console.log('========================================\n');
        
        // 关闭连接池
        await pool.end();
        process.exit(0);
    } catch (error: any) {
        console.error('\n========================================');
        console.error('❌ 迁移测试失败');
        console.error('========================================');
        console.error('错误信息:', error.message);
        console.error('错误堆栈:', error.stack);
        
        // 关闭连接池
        await pool.end();
        process.exit(1);
    }
}

main();
