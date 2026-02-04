/**
 * 数据源配置 API 扩展
 * 为知识库添加数据源配置管理功能
 */

import { Hono, type Context } from 'hono';
import { logger } from '../config/index';
import { knowledgeService } from './service';
import type { DataSourceConfig } from './types';

export const datasourceApi = new Hono();

/**
 * 获取知识库的数据源配置
 * GET /api/datasets/:id/datasource
 */
datasourceApi.get('/datasets/:id/datasource', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const dataset = knowledgeService.getDatasetById(id);

        if (!dataset) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        return c.json({
            success: true,
            data: {
                dataSourceConfig: dataset.dataSourceConfig || {
                    type: 'file_upload',
                    enabled: true
                }
            }
        });
    } catch (error: any) {
        logger.error('获取数据源配置失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 更新知识库的数据源配置
 * PUT /api/datasets/:id/datasource
 */
datasourceApi.put('/datasets/:id/datasource', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const dataSourceConfig = await c.req.json() as DataSourceConfig;

        // 验证数据源配置
        if (!dataSourceConfig.type) {
            return c.json({
                success: false,
                error: '数据源类型不能为空'
            }, 400);
        }

        // 根据类型验证必填字段
        if (dataSourceConfig.type === 'notion') {
            if (!dataSourceConfig.apiKey) {
                return c.json({
                    success: false,
                    error: 'Notion API 密钥不能为空'
                }, 400);
            }
        } else if (dataSourceConfig.type === 'web_crawl') {
            if (!dataSourceConfig.urls || dataSourceConfig.urls.length === 0) {
                return c.json({
                    success: false,
                    error: '网站 URL 列表不能为空'
                }, 400);
            }
        } else if (dataSourceConfig.type === 'api') {
            if (!dataSourceConfig.endpoint) {
                return c.json({
                    success: false,
                    error: 'API 端点不能为空'
                }, 400);
            }
        }

        // 更新知识库
        const updated = knowledgeService.updateDataset(id, { dataSourceConfig });

        if (!updated) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        logger.info('数据源配置已更新', { datasetId: id, type: dataSourceConfig.type });

        return c.json({
            success: true,
            data: updated,
            message: '数据源配置更新成功'
        });
    } catch (error: any) {
        logger.error('更新数据源配置失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 测试数据源连接
 * POST /api/datasets/:id/datasource/test
 */
datasourceApi.post('/datasets/:id/datasource/test', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const dataset = knowledgeService.getDatasetById(id);

        if (!dataset) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        const config = dataset.dataSourceConfig;
        if (!config) {
            return c.json({
                success: false,
                error: '未配置数据源'
            }, 400);
        }

        // 根据数据源类型进行测试
        let testResult = { success: true, message: '连接测试成功' };

        switch (config.type) {
            case 'notion':
                // TODO: 实现 Notion API 连接测试
                testResult.message = 'Notion 连接测试功能待实现';
                break;
            case 'web_crawl':
                // TODO: 实现网站可访问性测试
                testResult.message = '网站抓取测试功能待实现';
                break;
            case 'api':
                // TODO: 实现 API 端点测试
                testResult.message = 'API 连接测试功能待实现';
                break;
            case 'file_upload':
                testResult.message = '文件上传模式无需测试';
                break;
        }

        return c.json({
            success: true,
            data: testResult
        });
    } catch (error: any) {
        logger.error('数据源测试失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 触发数据源同步
 * POST /api/datasets/:id/datasource/sync
 */
datasourceApi.post('/datasets/:id/datasource/sync', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const dataset = knowledgeService.getDatasetById(id);

        if (!dataset) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        const config = dataset.dataSourceConfig;
        if (!config || !config.enabled) {
            return c.json({
                success: false,
                error: '数据源未启用'
            }, 400);
        }

        // 动态导入同步服务
        const { NotionSyncService } = await import('./sync/notion-service');
        const { WebCrawlerService } = await import('./sync/web-crawler');
        const { DocumentService } = await import('./document-service');
        const { config: serviceConfig } = await import('../config');
        const pool = (await import('../config/database')).default;

        const documentService = new DocumentService(pool, serviceConfig.UPLOAD_DIR);
        let syncResult: any;

        // 根据数据源类型执行同步
        switch (config.type) {
            case 'notion':
                const notionService = new NotionSyncService(documentService);
                syncResult = await notionService.sync(id, config);
                break;

            case 'web_crawl':
                const crawlerService = new WebCrawlerService(documentService);
                syncResult = await crawlerService.crawl(id, config);
                break;

            case 'file_upload':
            case 'api':
                return c.json({
                    success: false,
                    error: '此数据源类型不支持主动同步'
                }, 400);

            default:
                return c.json({
                    success: false,
                    error: '未知的数据源类型'
                }, 400);
        }

        logger.info('数据源同步完成', {
            datasetId: id,
            type: config.type,
            result: syncResult
        });

        return c.json({
            success: true,
            data: {
                syncJobId: `sync-${Date.now()}`,
                status: 'completed',
                result: syncResult,
                message: `同步完成: 成功 ${syncResult.successful}，失败 ${syncResult.failed}`
            }
        });
    } catch (error: any) {
        logger.error('触发同步失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 获取数据源同步历史
 * GET /api/datasets/:id/datasource/sync-history
 */
datasourceApi.get('/datasets/:id/datasource/sync-history', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const dataset = knowledgeService.getDatasetById(id);

        if (!dataset) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        // TODO: 从数据库获取同步历史
        const syncHistory: any[] = [];

        return c.json({
            success: true,
            data: {
                history: syncHistory,
                total: syncHistory.length
            }
        });
    } catch (error: any) {
        logger.error('获取同步历史失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});
