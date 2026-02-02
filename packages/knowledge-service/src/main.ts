/**
 * 知识库服务入口
 * 独立的知识库管理和搜索服务
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from './config/index';
import { runMigrations } from './config/migration';
import { knowledgeApi } from './core/api';
import { datasourceApi } from './core/datasource-api';

const app = new Hono();

// 配置跨域
app.use('*', cors());

// 健康检查接口
app.get('/health', (c) => {
    return c.json({
        status: 'healthy',
        service: 'knowledge-service',
        timestamp: new Date().toISOString()
    });
});

// 挂载知识库 API 路由
app.route('/api', knowledgeApi);
app.route('/api', datasourceApi);

// 根路径
app.get('/', (c) => {
    return c.json({
        service: 'Knowledge Service',
        version: '1.0.0',
        status: 'running'
    });
});

// 启动前自动同步数据库结构
await runMigrations().catch(err => {
    logger.error('数据库同步失败，系统将尝试继续启动', { error: err.message });
});

// 启动服务
const port = parseInt(process.env.KNOWLEDGE_PORT || '8912');
logger.info('知识库服务已启动', { port });

export default {
    port,
    fetch: app.fetch
};
