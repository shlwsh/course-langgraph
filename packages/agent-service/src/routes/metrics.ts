/**
 * 指标暴露路由
 * 
 * 提供 Prometheus 格式和 JSON 格式的指标接口
 * 用于监控系统运行状态和性能指标
 */

import { Hono } from 'hono';
import { logger } from '../config/index';
import { getMetrics, getMetricsJSON } from '../utils/metrics';

const metrics = new Hono();

/**
 * GET /metrics
 * 暴露 Prometheus 格式的指标
 * 
 * 用于 Prometheus 服务器抓取指标数据
 * Content-Type: text/plain
 */
metrics.get('/', async (c) => {
    try {
        const metricsText = await getMetrics();
        return c.text(metricsText, 200, {
            'Content-Type': 'text/plain; version=0.0.4; charset=utf-8'
        });
    } catch (error: any) {
        logger.error('获取 Prometheus 指标失败', { error: error.message });
        return c.text('Internal Server Error', 500);
    }
});

/**
 * GET /metrics/json
 * 暴露 JSON 格式的指标
 * 
 * 用于前端监控页面展示
 * Content-Type: application/json
 */
metrics.get('/json', async (c) => {
    try {
        const metricsJSON = await getMetricsJSON();
        return c.json({
            status: 'success',
            data: metricsJSON
        });
    } catch (error: any) {
        logger.error('获取 JSON 指标失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '获取指标失败'
        }, 500);
    }
});

export default metrics;
