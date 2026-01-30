/**
 * 知识库管理模块路由统一导出
 */

import { Hono } from 'hono';
import datasetRoutes from './dataset-routes.js';
import documentRoutes from './document-routes.js';
import searchRoutes from './search-routes.js';

const app = new Hono();

// 挂载路由
app.route('/datasets', datasetRoutes);
app.route('/datasets', documentRoutes);
app.route('/', searchRoutes);

export default app;
