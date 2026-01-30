/**
 * 知识库管理模块应用集成
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger as honoLogger } from 'hono/logger';
import knowledgeBaseRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { logger } from '../config/index.js';

/**
 * 创建知识库管理应用
 */
export function createKnowledgeBaseApp() {
  const app = new Hono();

  // 中间件
  app.use('*', cors());
  app.use('*', honoLogger());

  // 健康检查
  app.get('/health', (c) => {
    return c.json({
      success: true,
      service: 'knowledge-base',
      timestamp: new Date().toISOString()
    });
  });

  // 挂载知识库路由
  app.route('/api', knowledgeBaseRoutes);

  // 404 处理
  app.notFound(notFoundHandler);

  // 错误处理
  app.onError(errorHandler);

  logger.info('知识库管理模块已初始化');

  return app;
}

/**
 * 启动知识库管理服务器
 */
export async function startKnowledgeBaseServer(port: number = 3000) {
  const app = createKnowledgeBaseApp();

  logger.info(`知识库管理服务器启动中，端口: ${port}`);

  return Bun.serve({
    port,
    fetch: app.fetch
  });
}
