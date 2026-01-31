/**
 * 数据库连接池配置
 */

import { Pool } from 'pg';

// 数据库配置
const databaseUrl = process.env.DATABASE_URL;

// 创建连接池
export const pool = databaseUrl
    ? new Pool({
        connectionString: databaseUrl,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000, // 增加到 5s
    })
    : new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432'),
        database: process.env.DB_NAME || 'postgres',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
    });

// 连接池事件监听
pool.on('connect', (client) => {
    console.log('✅ 数据库连接池: 新连接已建立');
});

pool.on('acquire', (client) => {
    console.log('📥 数据库连接池: 连接已获取');
});

pool.on('remove', (client) => {
    console.log('📤 数据库连接池: 连接已移除');
});

pool.on('error', (err, client) => {
    console.error('❌ 数据库连接池错误:', err);
    process.exit(-1);
});

// 测试连接
pool.query('SELECT NOW()', (err, res) => {
    if (err) {
        console.error('❌ 数据库连接测试失败:', err);
    } else {
        console.log('✅ 数据库连接成功:', res.rows[0].now);
    }
});

// 优雅关闭
const gracefulShutdown = async () => {
    console.log('🛑 正在关闭数据库连接池...');
    try {
        await pool.end();
        console.log('✅ 数据库连接池已关闭');
        process.exit(0);
    } catch (err) {
        console.error('❌ 关闭数据库连接池失败:', err);
        process.exit(1);
    }
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

export default pool;
