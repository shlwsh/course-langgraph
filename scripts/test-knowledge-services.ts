/**
 * 验证知识库服务的所有依赖配置
 */

console.log('🔍 验证知识库服务配置\n');
console.log('='.repeat(60));

// 1. 测试 Ollama 服务
console.log('\n🤖 测试 Ollama 服务...\n');

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'qllama/bge-m3:f16';
const RERANKER_MODEL = process.env.RERANKER_MODEL || 'qllama/bge-reranker-v2-m3:latest';

async function testOllama() {
    try {
        const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
            signal: AbortSignal.timeout(5000)
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        const models = data.models || [];

        console.log('✅ Ollama 服务连接成功');
        console.log(`📦 已安装模型数量: ${models.length}\n`);

        if (models.length > 0) {
            console.log('已安装的模型:');
            models.forEach((model: any) => {
                console.log(`  - ${model.name} (${(model.size / 1024 / 1024 / 1024).toFixed(2)} GB)`);
            });
        }

        // 检查所需模型
        console.log('\n检查所需模型:');
        const hasEmbedding = models.some((m: any) => m.name === EMBEDDING_MODEL);
        const hasReranker = models.some((m: any) => m.name === RERANKER_MODEL);

        console.log(`  ${hasEmbedding ? '✅' : '❌'} Embedding: ${EMBEDDING_MODEL}`);
        console.log(`  ${hasReranker ? '✅' : '❌'} Reranker: ${RERANKER_MODEL}`);

        if (!hasEmbedding) {
            console.log(`\n⚠️  请运行: ollama pull ${EMBEDDING_MODEL}`);
        }
        if (!hasReranker) {
            console.log(`⚠️  请运行: ollama pull ${RERANKER_MODEL}`);
        }

        return hasEmbedding && hasReranker;
    } catch (error: any) {
        console.error('❌ Ollama 服务连接失败:', error.message);
        console.log('\n请确保 Ollama 正在运行');
        return false;
    }
}

// 2. 测试 PostgreSQL
console.log('\n' + '='.repeat(60));
console.log('🗄️  测试 PostgreSQL 数据库...\n');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '5432');
const DB_NAME = process.env.DB_NAME || 'personnel_db';
const DB_USER = process.env.DB_USER || 'postgres';
const DB_PASSWORD = process.env.DB_PASSWORD || 'postgres';

async function testPostgreSQL() {
    try {
        const { Pool } = await import('pg');
        const pool = new Pool({
            host: DB_HOST,
            port: DB_PORT,
            database: DB_NAME,
            user: DB_USER,
            password: DB_PASSWORD,
        });

        const client = await pool.connect();
        const result = await client.query('SELECT version()');
        const version = result.rows[0]?.version?.split(' ').slice(0, 2).join(' ');

        console.log('✅ PostgreSQL 连接成功');
        console.log(`  数据库: ${DB_HOST}:${DB_PORT}/${DB_NAME}`);
        console.log(`  版本: ${version}`);

        // 检查表
        console.log('\n检查数据表:');
        const tables = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name IN ('datasets', 'documents', 'document_chunks', 'page_index_entries')
            ORDER BY table_name
        `);

        const requiredTables = ['datasets', 'documents', 'document_chunks', 'page_index_entries'];
        requiredTables.forEach(tableName => {
            const exists = tables.rows.some(row => row.table_name === tableName);
            console.log(`  ${exists ? '✅' : '❌'} ${tableName}`);
        });

        client.release();
        await pool.end();
        return true;
    } catch (error: any) {
        console.error('❌ PostgreSQL 连接失败:', error.message);
        return false;
    }
}

// 3. 测试 LanceDB
console.log('\n' + '='.repeat(60));
console.log('💾 测试 LanceDB 向量数据库...\n');

async function testLanceDB() {
    try {
        const lancedb = await import('@lancedb/lancedb');
        const path = process.env.LANCEDB_PATH || './packages/knowledge-service/data/lancedb';

        console.log(`📝 连接 LanceDB: ${path}`);
        const db = await lancedb.connect(path);
        const tableNames = await db.tableNames();

        console.log('✅ LanceDB 连接成功');
        console.log(`  数据库路径: ${path}`);
        console.log(`  表数量: ${tableNames.length}`);

        if (tableNames.length > 0) {
            console.log('\n数据表:');
            for (const tableName of tableNames) {
                const table = await db.openTable(tableName);
                const count = await table.countRows();
                console.log(`  - ${tableName}: ${count} 行`);
            }
        }

        return true;
    } catch (error: any) {
        console.error('❌ LanceDB 连接失败:', error.message);
        return false;
    }
}

// 执行所有测试
async function runTests() {
    const results = {
        ollama: await testOllama(),
        postgresql: await testPostgreSQL(),
        lancedb: await testLanceDB(),
    };

    console.log('\n' + '='.repeat(60));
    console.log('📊 测试总结\n');

    console.log('服务状态:');
    console.log(`  ${results.ollama ? '✅' : '❌'} Ollama 服务`);
    console.log(`  ${results.postgresql ? '✅' : '❌'} PostgreSQL 数据库`);
    console.log(`  ${results.lancedb ? '✅' : '❌'} LanceDB 向量数据库`);

    console.log('\n' + '='.repeat(60));

    const allPassed = Object.values(results).every(r => r);
    if (allPassed) {
        console.log('🎉 所有服务配置正确!');
    } else {
        console.log('⚠️  部分服务配置有问题');
    }

    console.log('='.repeat(60));
}

runTests().catch(console.error);
