/**
 * 文档管理 API 路由
 */

import { Hono } from 'hono';
import { DocumentService } from '../services/DocumentService.js';
import { logger } from '../../config/index.js';

const app = new Hono();
const documentService = new DocumentService();

/**
 * 获取文档列表
 * GET /api/datasets/:datasetId/documents
 */
app.get('/:datasetId/documents', async (c) => {
  try {
    const datasetId = c.req.param('datasetId');
    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '20');
    const search = c.req.query('search');
    const status = c.req.query('status') as any;
    const fileType = c.req.query('fileType');

    const result = await documentService.listDocuments(datasetId, {
      page,
      limit,
      search,
      status,
      fileType
    });

    return c.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error('获取文档列表失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '获取文档列表失败'
    }, 500);
  }
});

/**
 * 获取文档详情
 * GET /api/documents/:id
 */
app.get('/documents/:id', async (c) => {
  try {
    const documentId = c.req.param('id');
    const document = await documentService.getDocument(documentId);

    if (!document) {
      return c.json({
        success: false,
        error: '文档不存在'
      }, 404);
    }

    return c.json({
      success: true,
      data: document
    });
  } catch (error) {
    logger.error('获取文档详情失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '获取文档详情失败'
    }, 500);
  }
});

/**
 * 上传文档
 * POST /api/datasets/:datasetId/documents
 */
app.post('/:datasetId/documents', async (c) => {
  try {
    const datasetId = c.req.param('datasetId');
    
    // 注意：这是简化版本，实际需要处理 multipart/form-data
    const body = await c.req.json();
    
    // 模拟文件上传数据
    const fileData = {
      filename: body.filename || 'test.txt',
      buffer: Buffer.from(body.content || ''),
      mimeType: body.mimeType || 'text/plain',
      size: body.content?.length || 0
    };

    const document = await documentService.uploadDocument(
      datasetId,
      fileData,
      body.metadata
    );

    return c.json({
      success: true,
      data: document,
      message: '文档上传成功'
    }, 201);
  } catch (error) {
    logger.error('上传文档失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '上传文档失败'
    }, 400);
  }
});

/**
 * 删除文档
 * DELETE /api/documents/:id
 */
app.delete('/documents/:id', async (c) => {
  try {
    const documentId = c.req.param('id');
    const deleted = await documentService.deleteDocument(documentId);

    if (!deleted) {
      return c.json({
        success: false,
        error: '文档不存在'
      }, 404);
    }

    return c.json({
      success: true,
      message: '文档删除成功'
    });
  } catch (error) {
    logger.error('删除文档失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '删除文档失败'
    }, 500);
  }
});

/**
 * 重新处理文档
 * POST /api/documents/:id/reprocess
 */
app.post('/documents/:id/reprocess', async (c) => {
  try {
    const documentId = c.req.param('id');
    await documentService.reprocessDocument(documentId);

    return c.json({
      success: true,
      message: '文档重新处理已启动'
    });
  } catch (error) {
    logger.error('重新处理文档失败', { error });
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : '重新处理文档失败'
    }, 500);
  }
});

export default app;
