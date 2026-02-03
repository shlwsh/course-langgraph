/**
 * 会话管理 API 路由
 */

import { Hono } from 'hono';
import { checkpointerPool } from '../config/checkpointer';
import { logger } from '../utils/logger';
const sessions = new Hono();

/**
 * GET /sessions - 获取会话列表（支持分页和过滤）
 */
sessions.get('/', async (c) => {
  try {
    const page = parseInt(c.req.query('page') || '1');
    const pageSize = parseInt(c.req.query('pageSize') || '20');
    const search = c.req.query('search') || '';
    const sortBy = c.req.query('sortBy') || 'updated_at';
    const sortOrder = c.req.query('sortOrder') || 'desc';

    const offset = (page - 1) * pageSize;

    // 构建查询条件
    let whereClause = '';
    const params: any[] = [];

    if (search) {
      whereClause = 'WHERE thread_id ILIKE $1';
      params.push(`%${search}%`);
    }

    // 查询总数
    const countResult = await checkpointerPool.query(
      `SELECT COUNT(*) as total FROM bun_sessions ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].total);

    // 查询会话列表
    const orderClause = `ORDER BY ${sortBy} ${sortOrder.toUpperCase()}`;
    const limitClause = `LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;

    const sessionsResult = await checkpointerPool.query(
      `
      SELECT
        s.id,
        s.thread_id,
        s.created_at,
        s.updated_at,
        COUNT(m.id) as message_count,
        (
          SELECT COUNT(*)
          FROM checkpoint_blobs c
          WHERE c.thread_id = s.thread_id
        ) as checkpoint_count
      FROM bun_sessions s
      LEFT JOIN bun_messages m ON s.id = m.session_id
      ${whereClause}
      GROUP BY s.id, s.thread_id, s.created_at, s.updated_at
      ${orderClause}
      ${limitClause}
      `,
      [...params, pageSize, offset]
    );

    return c.json({
      status: 'success',
      data: {
        sessions: sessionsResult.rows,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      },
    });
  } catch (error: any) {
    logger.error('获取会话列表失败', { error: error.message });
    return c.json(
      {
        status: 'error',
        message: '获取会话列表失败',
        error: error.message,
      },
      500
    );
  }
});

/**
 * GET /sessions/:id - 获取会话详情
 */
sessions.get('/:id', async (c) => {
  try {
    const sessionId = c.req.param('id');

    // 查询会话基本信息
    const sessionResult = await checkpointerPool.query(
      `
      SELECT
        s.id,
        s.thread_id,
        s.created_at,
        s.updated_at,
        COUNT(m.id) as message_count
      FROM bun_sessions s
      LEFT JOIN bun_messages m ON s.id = m.session_id
      WHERE s.id = $1
      GROUP BY s.id, s.thread_id, s.created_at, s.updated_at
      `,
      [sessionId]
    );

    if (sessionResult.rows.length === 0) {
      return c.json(
        {
          status: 'error',
          message: '会话不存在',
        },
        404
      );
    }

    const session = sessionResult.rows[0];

    // 查询会话消息
    const messagesResult = await checkpointerPool.query(
      `
      SELECT
        id,
        role,
        content,
        created_at
      FROM bun_messages
      WHERE session_id = $1
      ORDER BY created_at ASC
      `,
      [sessionId]
    );

    return c.json({
      status: 'success',
      data: {
        session,
        messages: messagesResult.rows,
      },
    });
  } catch (error: any) {
    logger.error('获取会话详情失败', { error: error.message });
    return c.json(
      {
        status: 'error',
        message: '获取会话详情失败',
        error: error.message,
      },
      500
    );
  }
});

/**
 * GET /sessions/:id/checkpoints - 获取会话的所有检查点
 */
sessions.get('/:id/checkpoints', async (c) => {
  try {
    const sessionId = c.req.param('id');

    // 先获取 thread_id
    const sessionResult = await checkpointerPool.query(
      'SELECT thread_id FROM bun_sessions WHERE id = $1',
      [sessionId]
    );

    if (sessionResult.rows.length === 0) {
      return c.json(
        {
          status: 'error',
          message: '会话不存在',
        },
        404
      );
    }

    const threadId = sessionResult.rows[0].thread_id;

    // 查询检查点
    const checkpointsResult = await checkpointerPool.query(
      `
      SELECT
        checkpoint_id,
        thread_id,
        checkpoint_ns,
        parent_checkpoint_id,
        type,
        created_at
      FROM checkpoint_blobs
      WHERE thread_id = $1
      ORDER BY checkpoint_id DESC
      `,
      [threadId]
    );

    return c.json({
      status: 'success',
      data: {
        checkpoints: checkpointsResult.rows,
      },
    });
  } catch (error: any) {
    logger.error('获取会话检查点失败', { error: error.message });
    return c.json(
      {
        status: 'error',
        message: '获取会话检查点失败',
        error: error.message,
      },
      500
    );
  }
});

/**
 * DELETE /sessions/:id - 删除会话
 */
sessions.delete('/:id', async (c) => {
  try {
    const sessionId = c.req.param('id');

    const client = await checkpointerPool.connect();

    try {
      await client.query('BEGIN');

      // 获取 thread_id
      const sessionResult = await client.query(
        'SELECT thread_id FROM bun_sessions WHERE id = $1',
        [sessionId]
      );

      if (sessionResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return c.json(
          {
            status: 'error',
            message: '会话不存在',
          },
          404
        );
      }

      const threadId = sessionResult.rows[0].thread_id;

      // 删除消息
      await client.query('DELETE FROM bun_messages WHERE session_id = $1', [sessionId]);

      // 删除检查点
      await client.query('DELETE FROM checkpoint_blobs WHERE thread_id = $1', [threadId]);

      // 删除会话
      await client.query('DELETE FROM bun_sessions WHERE id = $1', [sessionId]);

      await client.query('COMMIT');

      logger.info('会话已删除', { sessionId, threadId });

      return c.json({
        status: 'success',
        message: '会话已删除',
      });
    } catch (error: any) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    logger.error('删除会话失败', { error: error.message });
    return c.json(
      {
        status: 'error',
        message: '删除会话失败',
        error: error.message,
      },
      500
    );
  }
});

/**
 * POST /sessions/cleanup - 手动触发清理过期会话
 */
sessions.post('/cleanup', async (c) => {
  try {
    const { SessionCleanupService } = await import('../utils/session-cleanup');

    const cleanupService = new SessionCleanupService(checkpointerPool);
    const stats = await cleanupService.cleanup();

    return c.json({
      status: 'success',
      message: '清理完成',
      data: stats,
    });
  } catch (error: any) {
    logger.error('手动清理失败', { error: error.message });
    return c.json(
      {
        status: 'error',
        message: '清理失败',
        error: error.message,
      },
      500
    );
  }
});

/**
 * GET /sessions/stats - 获取会话统计信息
 */
sessions.get('/stats/overview', async (c) => {
  try {
    const { SessionCleanupService } = await import('../utils/session-cleanup');

    const cleanupService = new SessionCleanupService(checkpointerPool);
    const stats = await cleanupService.getSessionStats();

    return c.json({
      status: 'success',
      data: stats,
    });
  } catch (error: any) {
    logger.error('获取会话统计失败', { error: error.message });
    return c.json(
      {
        status: 'error',
        message: '获取会话统计失败',
        error: error.message,
      },
      500
    );
  }
});

export { sessions };
