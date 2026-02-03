/**
 * 系统状态检查脚本
 * 检查数据库表、向量库、嵌入模型、排序模型等是否正常
 * 
 * 使用方法:
 * bun run packages/agent-service/scripts/check-system-status.ts
 */

import { Pool } from 'pg';
import { config } from 'dotenv';
import { resolve } from 'path';

// 加载环境变量
config({ path: resolve(process.cwd(), '.env') });

// 从 DATABASE_URL 解析数据库配置
const databaseUrl = process.env.DATABASE_URL;
let dbConfig: any;

if (databaseUrl) {
    const url = new URL(databaseUrl);
    dbConfig = {
        host: url.hostname,
        port: parseInt(url.port) || 5432,
        database: url.pathname.slice(1),
        user: url.username,
        password: url.password,
    };
} else {
    dbConfig = {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432'),
        database: process.env.DB_NAME || 'personnel_db',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
    };
}

const pool = new Pool(dbConfig);

interface CheckResult {
    name: string;
    status: 'ok' | 'warning' | 'error';
    message: string;
    details?: any;
}

const results: CheckResult[] = [];

async function checkDatabaseConnection() {
    console.log('\n🔍 检查数据库连接...');
    try {
        const result = await pool.query('SELECT NOW()');
        results.push({
            name: '数据库连接',
            status: 'ok',
            message: '连接成功',
            details: { timestamp: result.rows[0].now }
        });
        console.log('✅ 数据库连接正常');
    } catch (error: any) {
        results.push({
            name: '数据库连接',
            status: 'error',
            message: error.message
        });
        console.error('❌ 数据库连接失败:', error.message);
        throw error;
    }
}

async function checkTables() {
    console.log('\n🔍 检查数据库表...');
    
    const requiredTables = [
        'knowledge_datasets',
        'knowledge_documents',
        'document_chunks',
        'document_embeddings',
        'page_index_entries',
        'sync_jobs',
        'hit_test_records'
    ];

    try {
        const result = await pool.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_type = 'BASE TABLE'
            AND table_name = ANY($1)
        `, [requiredTables]);

        const existingTables = result.rows.map(row => row.table_name);
        const missingTables = requiredTables.filter(t => !existingTables.includes(t));

        if (missingTables.length === 0) {
            results.push({
                name: '数据库表',
                status: 'ok',
                message: '所有必需的表都存在',
                details: { tables: existingTables }
            });
            console.log('✅ 所有必需的表都存在');
            existingTables.forEach(table => console.log(`   - ${table}`));
        } else {
            results.push({
                name: '数据库表',
                status: 'error',
                message: `缺少 ${missingTables.length} 个表`,
                details: { missing: missingTables, existing: existingTables }
            });
            console.error('❌ 缺少以下表:');
            missingTables.forEach(table => console.error(`   - ${table}`));
        }
    } catch (error: any) {
        results.push({
            name: '数据库表',
            status: 'error',
            message: error.message
        });
        console.error('❌ 检查表失败:', error.message);
    }
}

async function checkIndexes() {
    console.log('\n🔍 检查数据库索引...');
    
    try {
        const result = await pool.query(`
            SELECT 
                schemaname,
                tablename,
                indexname,
                indexdef
            FROM pg_indexes
            WHERE schemaname = 'public'
            AND tablename IN (
                'knowledge_datasets',
                'knowledge_documents', 
                'document_chunks',
                'document_embeddings',
                'page_index_entries'
            )
            ORDER BY tablename, indexname
        `);

        const indexCount = result.rows.length;
        
        results.push({
            name: '数据库索引',
            status: 'ok',
            message: `找到 ${indexCount} 个索引`,
            details: { count: indexCount }
        });
        
        console.log(`✅ 找到 ${indexCount} 个索引`);
        
        // 按表分组显示
        const indexesByTable: Record<string, number> = {};
        result.rows.forEach(row => {
            indexesByTable[row.tablename] = (indexesByTable[row.tablename] || 0) + 1;
        });
        
        Object.entries(indexesByTable).forEach(([table, count]) => {
            console.log(`   - ${table}: ${count} 个索引`);
        });
    } catch (error: any) {
        results.push({
            name: '数据库索引',
            status: 'error',
            message: error.message
        });
        console.error('❌ 检查索引失败:', error.message);
    }
}

async function checkExtensions() {
    console.log('\n🔍 检查 PostgreSQL 扩展...');
    
    const requiredExtensions = ['uuid-ossp', 'pg_trgm', 'btree_gin'];
    
    try {
        const result = await pool.query(`
            SELECT extname 
            FROM pg_extension 
            WHERE extname = ANY($1)
        `, [requiredExtensions]);

        const installedExtensions = result.rows.map(row => row.extname);
        const missingExtensions = requiredExtensions.filter(e => !installedExtensions.includes(e));

        if (missingExtensions.length === 0) {
            results.push({
                name: 'PostgreSQL 扩展',
                status: 'ok',
                message: '所有必需的扩展都已安装',
                details: { extensions: installedExtensions }
            });
            console.log('✅ 所有必需的扩展都已安装');
            installedExtensions.forEach(ext => console.log(`   - ${ext}`));
        } else {
            results.push({
                name: 'PostgreSQL 扩展',
                status: 'warning',
                message: `缺少 ${missingExtensions.length} 个扩展`,
                details: { missing: missingExtensions, installed: installedExtensions }
            });
            console.warn('⚠️  缺少以下扩展:');
            missingExtensions.forEach(ext => console.warn(`   - ${ext}`));
        }
    } catch (error: any) {
        results.push({
            name: 'PostgreSQL 扩展',
            status: 'error',
            message: error.message
        });
        console.error('❌ 检查扩展失败:', error.message);
    }
}

async function checkDatasetStats() {
    console.log('\n🔍 检查知识库统计...');
    
    try {
        const result = await pool.query(`
            SELECT 
                COUNT(*) as dataset_count,
                SUM(document_count) as total_documents,
                SUM(total_size) as total_size
            FROM knowledge_datasets
        `);

        const stats = result.rows[0];
        
        results.push({
            name: '知识库统计',
            status: 'ok',
            message: `${stats.dataset_count} 个知识库, ${stats.total_documents} 个文档`,
            details: stats
        });
        
        console.log('✅ 知识库统计:');
        console.log(`   - 知识库数量: ${stats.dataset_count}`);
        console.log(`   - 文档总数: ${stats.total_documents}`);
        console.log(`   - 总大小: ${formatBytes(parseInt(stats.total_size || '0'))}`);
    } catch (error: any) {
        results.push({
            name: '知识库统计',
            status: 'error',
            message: error.message
        });
        console.error('❌ 检查统计失败:', error.message);
    }
}

async function checkDocumentStatus() {
    console.log('\n🔍 检查文档处理状态...');
    
    try {
        const result = await pool.query(`
            SELECT 
                processing_status,
                COUNT(*) as count
            FROM knowledge_documents
            GROUP BY processing_status
            ORDER BY processing_status
        `);

        const statusMap: Record<string, number> = {};
        result.rows.forEach(row => {
            statusMap[row.processing_status] = parseInt(row.count);
        });

        results.push({
            name: '文档处理状态',
            status: 'ok',
            message: '文档状态统计',
            details: statusMap
        });
        
        console.log('✅ 文档处理状态:');
        Object.entries(statusMap).forEach(([status, count]) => {
            const icon = status === 'completed' ? '✅' : 
                        status === 'failed' ? '❌' : 
                        status === 'processing' ? '🔄' : '⏳';
            console.log(`   ${icon} ${status}: ${count}`);
        });
    } catch (error: any) {
        results.push({
            name: '文档处理状态',
            status: 'error',
            message: error.message
        });
        console.error('❌ 检查文档状态失败:', error.message);
    }
}

async function checkChunksAndEmbeddings() {
    console.log('\n🔍 检查文档块和向量...');
    
    try {
        const result = await pool.query(`
            SELECT 
                (SELECT COUNT(*) FROM document_chunks) as chunk_count,
                (SELECT COUNT(*) FROM document_embeddings) as embedding_count,
                (SELECT COUNT(*) FROM page_index_entries) as pageindex_count
        `);

        const stats = result.rows[0];
        
        results.push({
            name: '文档块和向量',
            status: 'ok',
            message: '统计信息',
            details: stats
        });
        
        console.log('✅ 文档块和向量:');
        console.log(`   - 文档块数量: ${stats.chunk_count}`);
        console.log(`   - 向量数量: ${stats.embedding_count}`);
        console.log(`   - PageIndex 条目: ${stats.pageindex_count}`);
    } catch (error: any) {
        results.push({
            name: '文档块和向量',
            status: 'error',
            message: error.message
        });
        console.error('❌ 检查失败:', error.message);
    }
}

async function checkEnvironmentVariables() {
    console.log('\n🔍 检查环境变量配置...');
    
    const requiredVars = [
        'DB_HOST',
        'DB_PORT',
        'DB_NAME',
        'DB_USER',
        'DB_PASSWORD',
        'DASHSCOPE_API_KEY'
    ];

    const optionalVars = [
        'ENABLE_VECTOR_SEARCH',
        'ENABLE_RERANKER',
        'PREPROCESS_ENABLED',
        'EMBEDDING_MODEL',
        'RERANK_MODEL'
    ];

    const missing: string[] = [];
    const configured: string[] = [];
    const optional: Record<string, string> = {};

    requiredVars.forEach(varName => {
        if (process.env[varName]) {
            configured.push(varName);
        } else {
            missing.push(varName);
        }
    });

    optionalVars.forEach(varName => {
        if (process.env[varName]) {
            optional[varName] = process.env[varName]!;
        }
    });

    if (missing.length === 0) {
        results.push({
            name: '环境变量',
            status: 'ok',
            message: '所有必需的环境变量都已配置',
            details: { configured, optional }
        });
        console.log('✅ 所有必需的环境变量都已配置');
        configured.forEach(v => console.log(`   ✓ ${v}`));
        
        if (Object.keys(optional).length > 0) {
            console.log('\n   可选配置:');
            Object.entries(optional).forEach(([k, v]) => {
                console.log(`   - ${k}: ${v}`);
            });
        }
    } else {
        results.push({
            name: '环境变量',
            status: 'error',
            message: `缺少 ${missing.length} 个必需的环境变量`,
            details: { missing, configured }
        });
        console.error('❌ 缺少以下环境变量:');
        missing.forEach(v => console.error(`   ✗ ${v}`));
    }
}

async function checkLanceDB() {
    console.log('\n🔍 检查 LanceDB 向量库...');
    
    try {
        const fs = await import('fs');
        const path = await import('path');
        
        const lancedbPath = path.resolve(process.cwd(), 'packages/agent-service/data/lancedb');
        
        if (fs.existsSync(lancedbPath)) {
            const files = fs.readdirSync(lancedbPath);
            const tables = files.filter(f => f.endsWith('.lance'));
            
            results.push({
                name: 'LanceDB 向量库',
                status: 'ok',
                message: `找到 ${tables.length} 个表`,
                details: { path: lancedbPath, tables }
            });
            
            console.log('✅ LanceDB 向量库存在');
            console.log(`   路径: ${lancedbPath}`);
            console.log(`   表数量: ${tables.length}`);
            tables.forEach(table => console.log(`   - ${table}`));
        } else {
            results.push({
                name: 'LanceDB 向量库',
                status: 'warning',
                message: '向量库目录不存在',
                details: { path: lancedbPath }
            });
            console.warn('⚠️  LanceDB 向量库目录不存在');
            console.warn(`   预期路径: ${lancedbPath}`);
        }
    } catch (error: any) {
        results.push({
            name: 'LanceDB 向量库',
            status: 'error',
            message: error.message
        });
        console.error('❌ 检查 LanceDB 失败:', error.message);
    }
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function printSummary() {
    console.log('\n' + '='.repeat(60));
    console.log('📊 系统状态总结');
    console.log('='.repeat(60));
    
    const okCount = results.filter(r => r.status === 'ok').length;
    const warningCount = results.filter(r => r.status === 'warning').length;
    const errorCount = results.filter(r => r.status === 'error').length;
    
    console.log(`\n✅ 正常: ${okCount}`);
    console.log(`⚠️  警告: ${warningCount}`);
    console.log(`❌ 错误: ${errorCount}`);
    
    if (errorCount > 0) {
        console.log('\n❌ 发现以下错误:');
        results.filter(r => r.status === 'error').forEach(r => {
            console.log(`   - ${r.name}: ${r.message}`);
        });
    }
    
    if (warningCount > 0) {
        console.log('\n⚠️  发现以下警告:');
        results.filter(r => r.status === 'warning').forEach(r => {
            console.log(`   - ${r.name}: ${r.message}`);
        });
    }
    
    console.log('\n' + '='.repeat(60));
    
    if (errorCount === 0 && warningCount === 0) {
        console.log('🎉 系统状态良好！');
    } else if (errorCount === 0) {
        console.log('✅ 系统基本正常，但有一些警告需要注意');
    } else {
        console.log('⚠️  系统存在问题，请检查上述错误');
    }
}

async function main() {
    console.log('🚀 开始系统状态检查...');
    console.log('='.repeat(60));
    
    try {
        await checkDatabaseConnection();
        await checkTables();
        await checkIndexes();
        await checkExtensions();
        await checkDatasetStats();
        await checkDocumentStatus();
        await checkChunksAndEmbeddings();
        await checkEnvironmentVariables();
        await checkLanceDB();
        
        printSummary();
    } catch (error: any) {
        console.error('\n❌ 检查过程中发生错误:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

main().catch(console.error);
