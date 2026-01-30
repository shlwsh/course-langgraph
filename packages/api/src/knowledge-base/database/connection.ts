/**
 * 知识库管理模块数据库连接管理
 * 提供数据库连接池和基础查询功能
 */

import { Pool, PoolClient, QueryResult } from 'pg';
import { logger } from '../../config/index.js';

export class DatabaseConnection {
  private static instance: DatabaseConnection;
  private pool: Pool;

  private constructor() {
    const databaseUrl = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/personnel_db';
    
    this.pool = new Pool({
      connectionString: databaseUrl,
      max: 20,                    // 最大连接数
      idleTimeoutMillis: 30000,   // 空闲超时
      connectionTimeoutMillis: 2000,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
    });

    // 监听连接事件
    this.pool.on('connect', (client) => {
      logger.info('新的数据库连接已建立');
    });

    this.pool.on('error', (err) => {
      logger.error('数据库连接池错误:', err);
    });

    // 优雅关闭
    process.on('SIGINT', () => this.close());
    process.on('SIGTERM', () => this.close());
  }

  /**
   * 获取数据库连接实例（单例模式）
   */
  public static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  /**
   * 获取连接池
   */
  public getPool(): Pool {
    return this.pool;
  }

  /**
   * 执行查询
   */
  public async query<T = any>(text: string, params?: any[]): Promise<QueryResult<T>> {
    const start = Date.now();
    try {
      const result = await this.pool.query<T>(text, params);
      const duration = Date.now() - start;
      
      logger.debug('数据库查询执行', {
        query: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
        duration: `${duration}ms`,
        rows: result.rowCount
      });
      
      return result;
    } catch (error) {
      const duration = Date.now() - start;
      logger.error('数据库查询失败', {
        query: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
        duration: `${duration}ms`,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * 获取客户端连接（用于事务）
   */
  public async getClient(): Promise<PoolClient> {
    return await this.pool.connect();
  }

  /**
   * 执行事务
   */
  public async transaction<T>(
    callback: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.getClient();
    
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('事务回滚', { error: error instanceof Error ? error.message : String(error) });
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * 检查数据库连接
   */
  public async healthCheck(): Promise<boolean> {
    try {
      const result = await this.query('SELECT 1 as health');
      return result.rows.length > 0 && result.rows[0].health === 1;
    } catch (error) {
      logger.error('数据库健康检查失败:', error);
      return false;
    }
  }

  /**
   * 获取连接池状态
   */
  public getPoolStatus() {
    return {
      totalCount: this.pool.totalCount,
      idleCount: this.pool.idleCount,
      waitingCount: this.pool.waitingCount
    };
  }

  /**
   * 关闭连接池
   */
  public async close(): Promise<void> {
    logger.info('正在关闭数据库连接池...');
    await this.pool.end();
    logger.info('数据库连接池已关闭');
  }
}

// 导出单例实例
export const db = DatabaseConnection.getInstance();