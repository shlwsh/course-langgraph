/**
 * 数据库迁移工具
 * 用于执行知识库模块的数据库迁移脚本
 */

import pg from 'pg';
import fs from 'fs';
import path from 'path';
import url from 'url';

const { Client } = pg;
const { readFileSync } = fs;
const { join, dirname } = path;
const { fileURLToPath } = url;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * 获取数据库配置
 */
function getDatabaseConfig() {
    const databaseUrl = process.env.DATABASE_URL;
    
    if (databaseUrl) {
        try {
            const urlObj = new URL(databaseUrl);
            return {
                host: urlObj.hostname,
                port: parseInt(urlObj.port) || 5432,
                database: urlObj.pathname.slice(1),
                user: urlObj.username,
                password: urlObj.password,
            };
        } catch (error) {
            console.error('❌ DATABASE_URL 格式错误，使用默认配置');
        }
    }
    
    return {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432'),
        database: process.env.DB_NAME || 'personnel_db',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
    };
}

const dbConfig = getDatabaseConfig();

/**
 * 执行 SQL 文件
 */
async function executeSqlFile(client: Client, filePath: string): Promise<void> {
    const sql = readFileSync(filePath, 'utf-8');

    console.log(`\n📄 执行 SQL 文件: ${filePath}`);

    try {
        await client.query(sql);
        console.log('✅ 执行成功');
    } catch (error) {
        console.error('❌ 执行失败:', error);
        throw error;
    }
}

/**
 * 检查 pgvector 扩展是否已安装
 */
async function checkPgvectorExtension(client: Client): Promise<boolean> {
    const result = await client.query(
        "SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector') as exists"
    );
    return result.rows[0].exists;
}

/**
 * 执行迁移
 */
async function migrate(action: 'up' | 'down' = 'up'): Promise<void> {
    const client = new Client(dbConfig);

    try {
        console.log('🔌 连接数据库...');
        console.log(`   主机: ${dbConfig.host}:${dbConfig.port}`);
        console.log(`   数据库: ${dbConfig.database}`);
        console.log(`   用户: ${dbConfig.user}`);

        await client.connect();
        console.log('✅ 数据库连接成功\n');

        // 检查 pgvector 扩展
        const hasVectorExtension = await checkPgvectorExtension(client);
        if (!hasVectorExtension && action === 'up') {
            console.log('⚠️  警告: pgvector 扩展未安装');
            console.log('   请先安装 pgvector 扩展:');
            console.log('   1. 安装: https://github.com/pgvector/pgvector');
            console.log('   2. 或在数据库中执行: CREATE EXTENSION vector;\n');
        } else if (hasVectorExtension) {
            console.log('✅ pgvector 扩展已安装\n');
        }

        // 执行迁移脚本
        const migrationsDir = join(__dirname, '../migrations');

        if (action === 'up') {
            console.log('⬆️  执行数据库迁移 (UP)...\n');
            await executeSqlFile(client, join(migrationsDir, '001_create_knowledge_base_schema.sql'));
            console.log('\n🎉 数据库迁移完成!');
            console.log('\n📊 已创建的表:');
            console.log('   - knowledge_datasets (知识库表)');
            console.log('   - knowledge_documents (文档表)');
            console.log('   - document_chunks (文档段落表)');
            console.log('   - document_embeddings (向量嵌入表)');
            console.log('   - page_index_entries (PageIndex索引表)');
            console.log('   - sync_jobs (同步作业表)');
            console.log('   - hit_test_records (命中测试表)');
        } else {
            console.log('⬇️  执行数据库回滚 (DOWN)...\n');
            await executeSqlFile(client, join(migrationsDir, '001_rollback_knowledge_base_schema.sql'));
            console.log('\n🎉 数据库回滚完成!');
        }

    } catch (error) {
        console.error('\n❌ 迁移失败:', error);
        process.exit(1);
    } finally {
        await client.end();
        console.log('\n🔌 数据库连接已关闭');
    }
}

/**
 * 主函数
 */
async function main() {
    const args = process.argv.slice(2);
    const action = args[0] as 'up' | 'down' | undefined;

    if (!action || !['up', 'down'].includes(action)) {
        console.log('用法:');
        console.log('  bun run migrate.ts up   - 执行迁移');
        console.log('  bun run migrate.ts down - 回滚迁移');
        process.exit(1);
    }

    await migrate(action);
}

main();
