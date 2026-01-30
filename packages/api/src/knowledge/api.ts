import { Hono, type Context } from 'hono';
import { logger } from '../config/index';
import { knowledgeService } from './service';
import type { CreateDatasetInput, UpdateDatasetInput } from './types';

export const knowledgeApi = new Hono();

/**
 * 获取所有知识库
 * GET /api/datasets
 */
knowledgeApi.get('/datasets', async (c: Context) => {
    try {
        const datasets = knowledgeService.getAllDatasets();
        logger.debug('获取知识库列表', { count: datasets.length });

        return c.json({
            success: true,
            data: {
                datasets,
                total: datasets.length
            }
        });
    } catch (error: any) {
        logger.error('获取知识库列表失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 获取单个知识库详情
 * GET /api/datasets/:id
 */
knowledgeApi.get('/datasets/:id', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const dataset = knowledgeService.getDatasetById(id);

        if (!dataset) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        logger.debug('获取知识库详情', { id, name: dataset.name });

        return c.json({
            success: true,
            data: dataset
        });
    } catch (error: any) {
        logger.error('获取知识库详情失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 创建知识库
 * POST /api/datasets
 */
knowledgeApi.post('/datasets', async (c: Context) => {
    try {
        const body = await c.req.json() as CreateDatasetInput;

        // 验证必填字段
        if (!body.name || !body.name.trim()) {
            return c.json({
                success: false,
                error: '知识库名称不能为空'
            }, 400);
        }

        // 检查名称是否已存在
        if (knowledgeService.isNameExists(body.name)) {
            return c.json({
                success: false,
                error: '知识库名称已存在'
            }, 400);
        }

        // 设置默认值
        const input: CreateDatasetInput = {
            name: body.name.trim(),
            description: body.description?.trim() || '',
            accessLevel: body.accessLevel || 'private',
            indexingConfig: body.indexingConfig || {
                enableVector: true,
                enablePageIndex: true,
                enableKeyword: true,
                vectorModel: 'text-embedding-ada-002',
                chunkSize: 1000,
                chunkOverlap: 200,
                searchWeights: {
                    vectorWeight: 0.4,
                    keywordWeight: 0.3,
                    pageIndexWeight: 0.3
                }
            }
        };

        const dataset = knowledgeService.createDataset(input);

        logger.info('知识库创建成功', { id: dataset.id, name: dataset.name });

        return c.json({
            success: true,
            data: dataset,
            message: '知识库创建成功'
        }, 201);
    } catch (error: any) {
        logger.error('创建知识库失败', { error: error.message, stack: error.stack });
        return c.json({
            success: false,
            error: error.message || '创建知识库失败'
        }, 500);
    }
});

/**
 * 更新知识库
 * PUT /api/datasets/:id
 */
knowledgeApi.put('/datasets/:id', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const body = await c.req.json() as UpdateDatasetInput;

        // 检查知识库是否存在
        const existing = knowledgeService.getDatasetById(id);
        if (!existing) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        // 如果更新名称，检查是否与其他知识库重名
        if (body.name && body.name !== existing.name) {
            if (knowledgeService.isNameExists(body.name, id)) {
                return c.json({
                    success: false,
                    error: '知识库名称已存在'
                }, 400);
            }
        }

        const updated = knowledgeService.updateDataset(id, body);

        if (!updated) {
            return c.json({
                success: false,
                error: '更新知识库失败'
            }, 500);
        }

        logger.info('知识库更新成功', { id, name: updated.name });

        return c.json({
            success: true,
            data: updated,
            message: '知识库更新成功'
        });
    } catch (error: any) {
        logger.error('更新知识库失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 删除知识库
 * DELETE /api/datasets/:id
 */
knowledgeApi.delete('/datasets/:id', async (c: Context) => {
    try {
        const id = c.req.param('id');

        const success = knowledgeService.deleteDataset(id);

        if (!success) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        logger.info('知识库删除成功', { id });

        return c.json({
            success: true,
            message: '知识库删除成功'
        });
    } catch (error: any) {
        logger.error('删除知识库失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});
