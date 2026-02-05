/**
 * 文件服务主入口
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from './utils/logger.js';
import { testConnection } from './config/database.js';
import { LocalStorage } from './core/local-storage.js';
import { MetadataService } from './core/metadata-service.js';
import { FileManager } from './core/file-manager.js';
import { SearchEngine } from './core/search-engine.js';
import { PageIndexService } from './core/pageindex-service.js';
import { ContentReader } from './core/content-reader.js';

const app = new Hono();

// CORS 中间件
app.use('*', cors());

// 日志中间件 - 记录所有 API 请求
app.use('*', async (c, next) => {
  const start = Date.now();
  const method = c.req.method;
  const path = c.req.path;
  
  await next();
  
  const duration = Date.now() - start;
  const status = c.res.status;
  
  // 记录 API 请求日志
  logger.info('API 请求', {
    method,
    path,
    status,
    duration: `${duration}ms`
  });
});

// 初始化服务
const storage = new LocalStorage(process.env.STORAGE_ROOT_PATH || './data/uploads');
const metadataService = new MetadataService();
const fileManager = new FileManager(storage, metadataService);
const searchEngine = new SearchEngine();
const pageIndexService = new PageIndexService();
const contentReader = new ContentReader(storage, metadataService);

// 健康检查
app.get('/health', async (c) => {
  try {
    const dbOk = await testConnection();
    
    const health = {
      status: dbOk ? 'healthy' : 'unhealthy',
      database: dbOk,
      timestamp: new Date().toISOString()
    };
    
    if (!dbOk) {
      logger.error('健康检查失败：数据库连接异常');
    }
    
    return c.json(health);
  } catch (error: any) {
    logger.error('健康检查失败', { 
      error: error.message,
      stack: error.stack 
    });
    return c.json({
      status: 'unhealthy',
      database: false,
      error: '健康检查失败',
      timestamp: new Date().toISOString()
    }, 503);
  }
});

// 上传文件
app.post('/files', async (c) => {
  try {
    const formData = await c.req.formData();
    const files = formData.getAll('files') as File[];
    const userId = formData.get('userId') as string | undefined;
    const topicId = formData.get('topicId') as string | undefined;
    
    if (files.length === 0) {
      logger.warn('文件上传失败：没有上传文件');
      return c.json({ error: '没有上传文件' }, 400);
    }
    
    logger.info('开始上传文件', { 
      count: files.length, 
      userId, 
      topicId 
    });
    
    const results = await fileManager.uploadFiles(
      files.map(file => ({ file, userId, topicId }))
    );
    
    logger.info('文件上传成功', { 
      count: results.length,
      fileIds: results.map(r => r.id)
    });
    
    return c.json({ success: true, files: results });
    
  } catch (error: any) {
    logger.error('文件上传失败', { 
      error: error.message,
      stack: error.stack 
    });
    return c.json({ 
      error: '文件上传失败，请稍后重试',
      details: error.message 
    }, 500);
  }
});

// 搜索文件 - 必须在动态路由 /files/:id 之前定义
app.get('/files/search', async (c) => {
  try {
    // 参数映射：前端驼峰命名 -> 数据库下划线命名
    const sortByMap: Record<string, string> = {
      'createdAt': 'created_at',
      'created_at': 'created_at',
      'size': 'size',
      'filename': 'filename'
    };

    const sortBy = c.req.query('sortBy') || 'createdAt';
    const mappedSortBy = sortByMap[sortBy] || 'created_at';

    const options = {
      filename: c.req.query('filename'),
      mimeType: c.req.query('mimeType'),
      userId: c.req.query('userId'),
      topicId: c.req.query('topicId'),
      minSize: c.req.query('minSize') ? parseInt(c.req.query('minSize')!) : undefined,
      maxSize: c.req.query('maxSize') ? parseInt(c.req.query('maxSize')!) : undefined,
      limit: c.req.query('pageSize') ? parseInt(c.req.query('pageSize')!) : 20,
      offset: c.req.query('page') ? (parseInt(c.req.query('page')!) - 1) * (parseInt(c.req.query('pageSize')!) || 20) : 0,
      sortBy: mappedSortBy as 'created_at' | 'size' | 'filename',
      sortOrder: (c.req.query('sortOrder') || 'desc') as 'asc' | 'desc'
    };

    logger.debug('开始搜索文件', options);

    const result = await searchEngine.search(options);

    logger.info('文件搜索完成', {
      total: result.total,
      returned: result.files.length
    });

    // 返回格式适配前端
    return c.json({
      items: result.files,
      total: result.total,
      page: c.req.query('page') ? parseInt(c.req.query('page')!) : 1,
      pageSize: result.limit
    });

  } catch (error: any) {
    logger.error('搜索失败', { error: error.message });
    return c.json({
      error: '搜索失败，请稍后重试',
      details: error.message
    }, 500);
  }
});

// 下载文件 - 动态路由，必须在静态路由之后定义
app.get('/files/:id', async (c) => {
  try {
    const id = c.req.param('id');
    logger.debug('开始下载文件', { fileId: id });
    
    const { stream, metadata } = await fileManager.downloadFile(id);
    
    logger.info('文件下载成功', { 
      fileId: id,
      filename: metadata.filename,
      size: metadata.size
    });
    
    // 对文件名进行 URL 编码以支持中文和特殊字符
    const encodedFilename = encodeURIComponent(metadata.originalFilename || metadata.filename);

    return new Response(stream, {
      headers: {
        'Content-Type': metadata.mimeType,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodedFilename}`,
        'Content-Length': metadata.size.toString()
      }
    });
    
  } catch (error: any) {
    logger.error('文件下载失败', { 
      fileId: c.req.param('id'),
      error: error.message 
    });
    
    if (error.message === '文件不存在') {
      return c.json({ error: '文件不存在' }, 404);
    }
    
    if (error.message === '文件已被删除') {
      return c.json({ error: '文件已被删除' }, 410);
    }
    
    return c.json({ 
      error: '文件下载失败，请稍后重试',
      details: error.message 
    }, 500);
  }
});

// 获取文件元数据
app.get('/files/:id/metadata', async (c) => {
  try {
    const id = c.req.param('id');
    const metadata = await metadataService.findById(id);
    
    if (!metadata) {
      logger.warn('获取元数据失败：文件不存在', { fileId: id });
      return c.json({ error: '文件不存在' }, 404);
    }
    
    return c.json(metadata);
    
  } catch (error: any) {
    logger.error('获取元数据失败', { 
      fileId: c.req.param('id'),
      error: error.message 
    });
    return c.json({ 
      error: '获取文件信息失败，请稍后重试',
      details: error.message 
    }, 500);
  }
});

// 删除文件
app.delete('/files/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const hard = c.req.query('hard') === 'true';
    
    logger.info('开始删除文件', { fileId: id, hard });
    
    if (hard) {
      await fileManager.hardDelete(id);
    } else {
      await fileManager.softDelete(id);
    }
    
    logger.info('文件删除成功', { fileId: id, hard });
    
    return c.json({ success: true });
    
  } catch (error: any) {
    logger.error('文件删除失败', { 
      fileId: c.req.param('id'),
      error: error.message 
    });
    return c.json({ 
      error: '文件删除失败，请稍后重试',
      details: error.message 
    }, 500);
  }
});

// 读取文件内容
app.get('/files/:id/content', async (c) => {
  try {
    const id = c.req.param('id');
    logger.debug('开始读取文件内容', { fileId: id });
    
    const content = await contentReader.readText(id);
    
    logger.info('文件内容读取成功', { 
      fileId: id,
      contentLength: content.length 
    });
    
    return c.json({ content });
    
  } catch (error: any) {
    logger.error('读取内容失败', { 
      fileId: c.req.param('id'),
      error: error.message 
    });
    return c.json({ 
      error: '读取文件内容失败，请稍后重试',
      details: error.message 
    }, 500);
  }
});

// 获取文件结构
app.get('/files/:id/structure', async (c) => {
  try {
    const id = c.req.param('id');
    logger.debug('开始获取文件结构', { fileId: id });
    
    const structure = await pageIndexService.getStructure(id);
    
    logger.info('文件结构获取成功', { 
      fileId: id,
      nodeCount: structure?.nodes?.length || 0 
    });
    
    return c.json({ structure });
    
  } catch (error: any) {
    logger.error('获取结构失败', { 
      fileId: c.req.param('id'),
      error: error.message 
    });
    return c.json({ 
      error: '获取文件结构失败，请稍后重试',
      details: error.message 
    }, 500);
  }
});

// 构建 PageIndex
app.post('/files/:id/index', async (c) => {
  try {
    const id = c.req.param('id');
    logger.info('开始构建 PageIndex', { fileId: id });
    
    const metadata = await metadataService.findById(id);
    
    if (!metadata) {
      logger.warn('构建索引失败：文件不存在', { fileId: id });
      return c.json({ error: '文件不存在' }, 404);
    }
    
    const content = await contentReader.readText(id);
    await pageIndexService.buildIndex(id, content, metadata.mimeType);
    
    logger.info('PageIndex 构建成功', { fileId: id });
    
    return c.json({ success: true });
    
  } catch (error: any) {
    logger.error('构建索引失败', { 
      fileId: c.req.param('id'),
      error: error.message,
      stack: error.stack 
    });
    return c.json({ 
      error: '构建索引失败，请稍后重试',
      details: error.message 
    }, 500);
  }
});

// 错误处理
app.onError((err, c) => {
  logger.error('未处理的错误', { 
    error: err.message,
    stack: err.stack,
    path: c.req.path,
    method: c.req.method
  });
  return c.json({ 
    error: '服务器内部错误，请稍后重试',
    details: err.message 
  }, 500);
});

// 启动服务
const port = parseInt(process.env.FILE_SERVICE_PORT || '8914');

// 测试数据库连接
testConnection()
  .then((connected) => {
    if (connected) {
      logger.info('数据库连接成功');
    } else {
      logger.error('数据库连接失败，服务将以降级模式运行');
    }
  })
  .catch((error) => {
    logger.error('数据库连接测试失败', { 
      error: error.message,
      stack: error.stack 
    });
  });

logger.info('文件服务启动', { 
  port,
  env: process.env.NODE_ENV || 'development',
  logDir: process.env.FILE_SERVICE_LOG_DIR || process.env.LOG_DIR || './logs',
  storageRoot: process.env.STORAGE_ROOT_PATH || './data/uploads'
});

export default {
  port,
  fetch: app.fetch,
};
