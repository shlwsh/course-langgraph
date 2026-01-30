/**
 * 知识库管理 API 路由
 */

import { Hono } from 'hono';
import { DatasetService } from '../services/DatasetService.js';
import { CreateDatasetSchema, UpdateDatasetSchema } from '../types/index.js';
import { logger } from '../../config/index.js';

const app = new Hono();
const datasetService = new DatasetService();

// 临时用户 ID（实际应从认证中间件获取）
const TEMP_USER_ID = 'temp-user-001';

/**
 * 获取知识库列表
 * GET /api/datasets
 */
app.get('/', async (c) => {
  try {
    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '20');
    const search = c.req.query('search');
    const accessLevel = c.req.query('accessLevel') as any;

    const result = await datasetService.listDatasets(TEMP_USER_ID, {
      page,
      limit,
      search,
      accessLevel
    });

    return c.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error('获取知识库列表失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '获取知识库列表失败'
    }, 500);
  }
});

/**
 * 获取知识库详情
 * GET /api/datasets/:id
 */
app.get('/:id', async (c) => {
  try {
    const datasetId = c.req.param('id');
    const dataset = await datasetService.getDataset(datasetId, TEMP_USER_ID);

    if (!dataset) {
      return c.json({
        success: false,
        error: '知识库不存在'
      }, 404);
    }

    return c.json({
      success: true,
      data: dataset
    });
  } catch (error) {
    logger.error('获取知识库详情失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '获取知识库详情失败'
    }, 500);
  }
});

/**
 * 创建知识库
 * POST /api/datasets
 */
app.post('/', async (c) => {
  try {
    const body = await c.req.json();
    
    // 验证数据
    const validatedData = CreateDatasetSchema.parse(body);

    const dataset = await datasetService.createDataset(validatedData, TEMP_USER_ID);

    return c.json({
      success: true,
      data: dataset,
      message: '知识库创建成功'
    }, 201);
  } catch (error) {
    logger.error('创建知识库失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '创建知识库失败'
    }, 400);
  }
});

/**
 * 更新知识库
 * PUT /api/datasets/:id
 */
app.put('/:id', async (c) => {
  try {
    const datasetId = c.req.param('id');
    const body = await c.req.json();
    
    // 验证数据
    const validatedData = UpdateDatasetSchema.parse(body);

    const dataset = await datasetService.updateDataset(datasetId, TEMP_USER_ID, validatedData);

    return c.json({
      success: true,
      data: dataset,
      message: '知识库更新成功'
    });
  } catch (error) {
    logger.error('更新知识库失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '更新知识库失败'
    }, 400);
  }
});

/**
 * 删除知识库
 * DELETE /api/datasets/:id
 */
app.delete('/:id', async (c) => {
  try {
    const datasetId = c.req.param('id');
    const deleted = await datasetService.deleteDataset(datasetId, TEMP_USER_ID);

    if (!deleted) {
      return c.json({
        success: false,
        error: '知识库不存在'
      }, 404);
    }

    return c.json({
      success: true,
      message: '知识库删除成功'
    });
  } catch (error) {
    logger.error('删除知识库失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '删除知识库失败'
    }, 500);
  }
});

/**
 * 获取知识库统计信息
 * GET /api/datasets/:id/statistics
 */
app.get('/:id/statistics', async (c) => {
  try {
    const datasetId = c.req.param('id');
    const statistics = await datasetService.getStatistics(datasetId, TEMP_USER_ID);

    if (!statistics) {
      return c.json({
        success: false,
        error: '知识库不存在'
      }, 404);
    }

    return c.json({
      success: true,
      data: statistics
    });
  } catch (error) {
    logger.error('获取知识库统计信息失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '获取知识库统计信息失败'
    }, 500);
  }
});

export default app;
