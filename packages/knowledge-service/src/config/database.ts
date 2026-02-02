/**
 * 数据库连接配置
 */

import pg from 'pg';
import { config } from './index';

const { Pool } = pg;

// 数据库配置
export const dbConfig = config.DATABASE_URL
    ? { connectionString: config.DATABASE_URL }
    : {
        host: config.DB_HOST,
        port: config.DB_PORT,
        user: config.DB_USER,
        password: config.DB_PASSWORD,
        database: config.DB_NAME,
    };

// 创建连接池
const pool = new Pool(dbConfig);

// 测试连接
pool.on('connect', () => {
    console.log('数据库连接成功');
});

pool.on('error', (err) => {
    console.error('数据库连接错误:', err);
});

export default pool;
