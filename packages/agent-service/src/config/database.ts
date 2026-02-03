/**
 * 数据库连接池配置
 * 统一管理数据库配置，支持 DATABASE_URL 和单独配置两种方式
 */

import { Pool, PoolConfig } from 'pg';

/**
 * 数据库配置接口
 */
export interface DatabaseConfig {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
}

/**
 * 解析 DATABASE_URL 或使用环境变量配置
 */
function getDatabaseConfig(): DatabaseConfig {
    const databaseUrl = process.env.DATABASE_URL;
    
    if (databaseUrl) {
        // 解析 DATABASE_URL: postgres://user:password@host:port/database
        try {
            const url = new URL(databaseUrl);
            return {
                host: url.hostname,
                port: parseInt(url.port) || 5432,
                database: url.pathname.slice(1), // 移除开头的 /
                user: url.username,
                password: url.password,
            };
        } catch (error) {
            console.error('❌ DATABASE_URL 格式错误，使用默认配置');
        }
    }
    
    // 使用单独的环境变量
    return {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432'),
        database: process.env.DB_NAME || 'personnel_db',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
    };
}

/**
 * 创建连接池配置
 */
function createPoolConfig(config: DatabaseConfig): PoolConfig {
    return {
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        max: parseInt(process.env.DB_POOL_MAX || '20'),
        min: parseInt(process.env.DB_POOL_MIN || '2'),
        idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || '30000'),
        connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT || '5000'),
        // 启用连接保活
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
    };
}

// 导出数据库配置
export const dbConfig = getDatabaseConfig();

// 创建连接池
export const pool = new Pool(createPoolConfig(dbConfig));

// 连接池统计信息
export function getPoolStats() {
    return {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
    };
}

/**
 * 健康检查：测试数据库连接
 */
export async function checkDatabaseHealth(): Promise<boolean> {
    const client = await pool.connect();
    try {
        await client.query('SELECT 1');
        return true;
    } catch (error) {
        console.error('❌ 数据库健康检查失败:', error);
        return false;
    } finally {
        client.release();
    }
}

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
