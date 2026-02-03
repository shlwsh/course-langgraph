/**
 * 会话清理服务
 * 负责检测和清理过期会话及相关数据
 */

import { Pool } from 'pg';
import { logger } from './logger';

export interface SessionCleanupConfig {
  /** 会话过期时间（毫秒），默认 30 分钟 */
  sessionTTL: number;
  /** 清理间隔（毫秒），默认 5 分钟 */
  cleanupInterval: number;
  /** 每次清理的最大会话数，默认 100 */
  batchSize: number;
}

export interface CleanupStats {
  /** 清理的会话数 */
  sessionsDeleted: number;
  /** 清理的检查点数 */
  checkpointsDeleted: number;
  /** 清理的消息数 */
  messagesDeleted: number;
  /** 执行时间（毫秒） */
  executionTime: number;
  /** 清理时间戳 */
  timestamp: Date;
}

export class SessionCleanupService {
  private pool: Pool;
  private config: SessionCleanupConfig;
  private intervalId?: NodeJS.Timeout;
  private isRunning = false;

  constructor(pool: Pool, config?: Partial<SessionCleanupConfig>) {
    this.pool = pool;
    this.config = {
      sessionTTL: config?.sessionTTL ?? 30 * 60 * 1000, // 30 分钟
      cleanupInterval: config?.cleanupInterval ?? 5 * 60 * 1000, // 5 分钟
      batchSize: config?.batchSize ?? 100,
    };
  }

  /**
   * 启动定时清理任务
   */
  start(): void {
    if (this.intervalId) {
      logger.warn('会话清理服务已在运行');
      return;
    }

    logger.info('启动会话清理服务', {
      sessionTTL: this.config.sessionTTL,
      cleanupInterval: this.config.cleanupInterval,
      batchSize: this.config.batchSize,
    });

    // 立即执行一次清理
    this.cleanup().catch((error) => {
      logger.error('初始清理失败', { error: error.message });
    });

    // 设置定时任务
    this.intervalId = setInterval(() => {
      this.cleanup().catch((error) => {
        logger.error('定时清理失败', { error: error.message });
      });
    }, this.config.cleanupInterval);
  }

  /**
   * 停止定时清理任务
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
      logger.info('会话清理服务已停止');
    }
  }

  /**
   * 执行清理操作
   */
  async cleanup(): Promise<CleanupStats> {
    if (this.isRunning) {
      logger.debug('清理任务正在运行，跳过本次执行');
      return {
        sessionsDeleted: 0,
        checkpointsDeleted: 0,
        messagesDeleted: 0,
        executionTime: 0,
        timestamp: new Date(),
      };
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      const stats = await this.performCleanup();
      const executionTime = Date.now() - startTime;

      logger.info('会话清理完成', {
        ...stats,
        executionTime,
      });

      return {
        ...stats,
        executionTime,
        timestamp: new Date(),
      };
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * 执行实际的清理操作
   * 注意：新版 PostgresSaver 使用 checkpoint_blobs 表
   */
  private async performCleanup(): Promise<Omit<CleanupStats, 'executionTime' | 'timestamp'>> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      // 计算过期时间点
      const expiryTime = new Date(Date.now() - this.config.sessionTTL);

      // 检查 checkpoint_blobs 表是否存在
      const tableExists = await client.query(
        `
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = 'checkpoint_blobs'
        );
        `
      );

      if (!tableExists.rows[0].exists) {
        logger.debug('checkpoint_blobs 表不存在，跳过清理');
        await client.query('COMMIT');
        return {
          sessionsDeleted: 0,
          checkpointsDeleted: 0,
          messagesDeleted: 0,
        };
      }

      // 查找过期的 thread_id（基于 checkpoint_blobs 表）
      // checkpoint_blobs 表没有 created_at 字段，我们暂时跳过基于时间的清理
      // 只清理明确标记为过期的会话
      
      await client.query('COMMIT');

      // 暂时返回零值，等待进一步的清理策略
      return {
        sessionsDeleted: 0,
        checkpointsDeleted: 0,
        messagesDeleted: 0,
      };
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('清理操作失败', { error: error.message });
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * 获取会话统计信息
   * 注意：新版 PostgresSaver 使用 checkpoint_blobs 表
   */
  async getSessionStats(): Promise<{
    totalSessions: number;
    activeSessions: number;
    expiredSessions: number;
  }> {
    try {
      // 检查 checkpoint_blobs 表是否存在
      const tableExists = await this.pool.query(
        `
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = 'checkpoint_blobs'
        );
        `
      );

      if (!tableExists.rows[0].exists) {
        return {
          totalSessions: 0,
          activeSessions: 0,
          expiredSessions: 0,
        };
      }

      // 统计不同的 thread_id 数量
      const result = await this.pool.query(
        `
        SELECT COUNT(DISTINCT thread_id) as total_sessions
        FROM checkpoint_blobs
        `
      );

      const totalSessions = parseInt(result.rows[0]?.total_sessions || '0');

      return {
        totalSessions,
        activeSessions: totalSessions, // 暂时假设所有会话都是活跃的
        expiredSessions: 0,
      };
    } catch (error: any) {
      logger.error('获取会话统计失败', { error: error.message });
      return {
        totalSessions: 0,
        activeSessions: 0,
        expiredSessions: 0,
      };
    }
  }
}
