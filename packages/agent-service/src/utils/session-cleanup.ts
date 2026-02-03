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
   */
  private async performCleanup(): Promise<Omit<CleanupStats, 'executionTime' | 'timestamp'>> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      // 计算过期时间点
      const expiryTime = new Date(Date.now() - this.config.sessionTTL);

      // 1. 查找过期会话
      const expiredSessionsResult = await client.query(
        `
        SELECT id, thread_id
        FROM bun_sessions
        WHERE updated_at < $1
        ORDER BY updated_at ASC
        LIMIT $2
        `,
        [expiryTime, this.config.batchSize]
      );

      const expiredSessions = expiredSessionsResult.rows;

      if (expiredSessions.length === 0) {
        await client.query('COMMIT');
        return {
          sessionsDeleted: 0,
          checkpointsDeleted: 0,
          messagesDeleted: 0,
        };
      }

      const sessionIds = expiredSessions.map((s) => s.id);
      const threadIds = expiredSessions.map((s) => s.thread_id);

      logger.debug('找到过期会话', {
        count: expiredSessions.length,
        oldestSession: expiredSessions[0]?.updated_at,
      });

      // 2. 删除相关消息
      const messagesResult = await client.query(
        `
        DELETE FROM bun_messages
        WHERE session_id = ANY($1)
        `,
        [sessionIds]
      );

      // 3. 删除相关检查点（LangGraph checkpoints）
      const checkpointsResult = await client.query(
        `
        DELETE FROM checkpoints
        WHERE thread_id = ANY($1)
        `,
        [threadIds]
      );

      // 4. 删除会话
      const sessionsResult = await client.query(
        `
        DELETE FROM bun_sessions
        WHERE id = ANY($1)
        `,
        [sessionIds]
      );

      await client.query('COMMIT');

      return {
        sessionsDeleted: sessionsResult.rowCount ?? 0,
        checkpointsDeleted: checkpointsResult.rowCount ?? 0,
        messagesDeleted: messagesResult.rowCount ?? 0,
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
   */
  async getSessionStats(): Promise<{
    totalSessions: number;
    activeSessions: number;
    expiredSessions: number;
  }> {
    const expiryTime = new Date(Date.now() - this.config.sessionTTL);

    const result = await this.pool.query(
      `
      SELECT
        COUNT(*) as total_sessions,
        COUNT(*) FILTER (WHERE updated_at >= $1) as active_sessions,
        COUNT(*) FILTER (WHERE updated_at < $1) as expired_sessions
      FROM bun_sessions
      `,
      [expiryTime]
    );

    const row = result.rows[0];

    return {
      totalSessions: parseInt(row.total_sessions, 10),
      activeSessions: parseInt(row.active_sessions, 10),
      expiredSessions: parseInt(row.expired_sessions, 10),
    };
  }
}
