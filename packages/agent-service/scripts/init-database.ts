/**
 * 数据库初始化脚本
 * 创建数据库并运行迁移
 * 
 * 使用方法:
 * bun run packages/agent-service/scripts/init-database.ts
 */

import { config } from 'dotenv';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { Client } from 'pg';

// 加载环境变量
config({ path: resolve(process.cwd(), '.env') });

async function main() {
    console.log('🚀 开始初始化知识库数据库...');
    console.log('='.repeat(60));

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        console.error('❌ 错误: DATABASE_URL 环境变量未设置');
        console.error('请在 .env 文件中设置 DATABASE_URL');
        process.exit(1);
    }

    // 解析 DATABASE_URL
    const url = new URL(databaseUrl);
    const dbConfig = {
        user: url.username,
        password: url.password,
        host: url.hostname,
        port: parseInt(url.port) || 5432,
        database: url.pathname.slice(1), // 移除开头的 /
    };

    console.log('\n📋 数据库信息:');
    console.log(`   主机: ${dbConfig.host}`);
    console.log(`   端口: ${dbConfig.port}`);
    console.log(`   用户: ${dbConfig.user}`);
    console.log(`   数据库: ${dbConfig.database}`);

    // 连接到 postgres 数据库（用于创建目标数据库）
    const adminClient = new Client({
        ...dbConfig,
        database: 'postgres', // 连接到默认数据库
    });

    try {
        console.log('\n🔍 连接到 PostgreSQL...');
        await adminClient.connect();
        console.log('✅ 连接成功');

        // 检查目标数据库是否存在
        console.log(`\n🔍 检查数据库 "${dbConfig.database}" 是否存在...`);
        const checkResult = await adminClient.query(
            `SELECT 1 FROM pg_database WHERE datname = $1`,
            [dbConfig.database]
        );

        if (checkResult.rows.length === 0) {
            console.log('📦 数据库不存在，正在创建...');
            await adminClient.query(`CREATE DATABASE ${dbConfig.database}`);
            console.log('✅ 数据库创建成功');
        } else {
            console.log('✅ 数据库已存在');
        }

        await adminClient.end();

        // 连接到目标数据库并运行迁移
        const targetClient = new Client(dbConfig);
        await targetClient.connect();

        console.log('\n🔄 运行数据库迁移...');
        const migrationFile = resolve(
            process.cwd(),
            'packages/agent-service/migrations/001_create_knowledge_base_schema.sql'
        );

        const migrationSQL = readFileSync(migrationFile, 'utf-8');
        await targetClient.query(migrationSQL);
        console.log('✅ 数据库迁移完成');

        // 验证表是否创建成功
        console.log('\n🔍 验证表结构...');
        const tablesResult = await targetClient.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_type = 'BASE TABLE'
            ORDER BY table_name
        `);

        console.log(`✅ 找到 ${tablesResult.rows.length} 个表:`);
        tablesResult.rows.forEach(row => {
            console.log(`   - ${row.table_name}`);
        });

        // 检查扩展
        console.log('\n🔍 检查 PostgreSQL 扩展...');
        const extensionsResult = await targetClient.query(`
            SELECT extname 
            FROM pg_extension 
            WHERE extname IN ('uuid-ossp', 'pg_trgm', 'btree_gin')
            ORDER BY extname
        `);

        console.log(`✅ 找到 ${extensionsResult.rows.length} 个扩展:`);
        extensionsResult.rows.forEach(row => {
            console.log(`   - ${row.extname}`);
        });

        await targetClient.end();

        console.log('\n' + '='.repeat(60));
        console.log('🎉 数据库初始化完成！');
        console.log('\n📊 下一步:');
        console.log('   1. 运行系统状态检查: bun run packages/agent-service/scripts/check-system-status.ts');
        console.log('   2. 启动 Agent 服务: bun run dev');
        console.log('');

    } catch (error: any) {
        console.error('\n❌ 初始化失败:', error.message);
        if (error.code) {
            console.error(`   错误代码: ${error.code}`);
        }
        if (error.detail) {
            console.error(`   详细信息: ${error.detail}`);
        }
        process.exit(1);
    }
}

main().catch(console.error);
