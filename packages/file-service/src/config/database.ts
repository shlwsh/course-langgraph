/**
 * 数据库配置和连接池管理
 */

import pg from 'pg';
import { logger } from '../utils/logger.js';
import { retry } from '../utils/retry.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  logger.error('数据库连接池错误', { error: err.message });
});

/**
 * 测试数据库连接
 */
export async function testConnection(): Promise<boolean> {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    logger.info('数据库连接成功');
    return true;
  } catch (error: any) {
    logger.error('数据库连接失败', { error: error.message });
    return false;
  }
}

/**
 * 带重试的数据库查询
 */
export async function queryWithRetry<T = any>(
  text: string,
  params?: any[]
): Promise<pg.QueryResult<T>> {
  return retry(
    () => pool.query<T>(text, params),
    {
      maxAttempts: 3,
      delayMs: 1000,
      backoff: true
    }
  );
}

/**
 * 关闭数据库连接池
 */
export async function closePool(): Promise<void> {
  await pool.end();
  logger.info('数据库连接池已关闭');
}
