/**
 * 搜索 API 路由
 */

import { Hono } from 'hono';
import { SearchService } from '../services/SearchService.js';
import { SearchQuerySchema } from '../types/index.js';
import { logger } from '../../config/index.js';
import { stream } from 'hono/streaming';

const app = new Hono();
const searchService = new SearchService();

/**
 * 同步搜索
 * POST /api/search
 */
app.post('/search', async (c) => {
  try {
    const body = await c.req.json();
    
    // 验证搜索查询
    const validatedQuery = SearchQuerySchema.parse(body);

    const result = await searchService.search(validatedQuery);

    return c.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error('搜索失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '搜索失败'
    }, 400);
  }
});

/**
 * 流式搜索（SSE）
 * POST /api/search/stream
 */
app.post('/search/stream', async (c) => {
  try {
    const body = await c.req.json();
    const validatedQuery = SearchQuerySchema.parse(body);

    return stream(c, async (stream) => {
      try {
        // 发送开始事件
        await stream.write(`data: ${JSON.stringify({ type: 'start', data: { query: validatedQuery.query } })}\n\n`);

        // 发送进度事件
        await stream.write(`data: ${JSON.stringify({ type: 'progress', data: { message: '正在搜索...', progress: 0.3 } })}\n\n`);

        // 执行搜索
        const result = await searchService.search(validatedQuery);

        // 发送进度事件
        await stream.write(`data: ${JSON.stringify({ type: 'progress', data: { message: '搜索完成', progress: 0.9 } })}\n\n`);

        // 逐个发送结果
        for (const item of result.results) {
          await stream.write(`data: ${JSON.stringify({ type: 'result', data: item })}\n\n`);
        }

        // 发送完成事件
        await stream.write(`data: ${JSON.stringify({ 
          type: 'complete', 
          data: { 
            totalResults: result.totalResults,
            searchTime: result.searchTime,
            searchId: result.searchId
          } 
        })}\n\n`);

      } catch (error) {
        logger.error('流式搜索失败', { error });
        await stream.write(`data: ${JSON.stringify({ 
          type: 'error', 
          data: { error: error instanceof Error ? error.message : '搜索失败' } 
        })}\n\n`);
      }
    });
  } catch (error) {
    logger.error('流式搜索初始化失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '搜索失败'
    }, 400);
  }
});

/**
 * 搜索反馈收集
 * POST /api/search/:searchId/feedback
 */
app.post('/search/:searchId/feedback', async (c) => {
  try {
    const searchId = c.req.param('searchId');
    const body = await c.req.json();

    // TODO: 保存反馈到数据库
    logger.info('收到搜索反馈', { searchId, feedback: body });

    return c.json({
      success: true,
      message: '反馈已收到'
    });
  } catch (error) {
    logger.error('保存搜索反馈失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '保存反馈失败'
    }, 500);
  }
});

export default app;
