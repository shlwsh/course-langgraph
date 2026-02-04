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

// 日志中间件
app.use('*', async (c, next) => {
  const start = Date.now();
  await next();
  const duration = Date.now() - start;
  logger.info(`${c.req.method} ${c.req.path} ${c.res.status} ${duration}ms`);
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
  const dbOk = await testConnection();
  
  return c.json({
    status: dbOk ? 'healthy' : 'unhealthy',
    database: dbOk,
    timestamp: new Date().toISOString()
  });
});

// 上传文件
app.post('/files', async (c) => {
  try {
    const formData = await c.req.formData();
    const files = formData.getAll('files') as File[];
    const userId = formData.get('userId') as string | undefined;
    const topicId = formData.get('topicId') as string | undefined;
    
    if (files.length === 0) {
      return c.json({ error: '没有上传文件' }, 400);
    }
    
    const results = await fileManager.uploadFiles(
      files.map(file => ({ file, userId, topicId }))
    );
    
    return c.json({ success: true, files: results });
    
  } catch (error: any) {
    logger.error('文件上传失败', { error: error.message });
    return c.json({ error: error.message }, 500);
  }
});

// 下载文件
app.get('/files/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const { stream, metadata } = await fileManager.downloadFile(id);
    
    return new Response(stream, {
      headers: {
        'Content-Type': metadata.mimeType,
        'Content-Disposition': `attachment; filename="${metadata.filename}"`,
        'Content-Length': metadata.size.toString()
      }
    });
    
  } catch (error: any) {
    logger.error('文件下载失败', { error: error.message });
    
    if (error.message === '文件不存在') {
      return c.json({ error: error.message }, 404);
    }
    
    if (error.message === '文件已被删除') {
      return c.json({ error: error.message }, 410);
    }
    
    return c.json({ error: error.message }, 500);
  }
});

// 获取文件元数据
app.get('/files/:id/metadata', async (c) => {
  try {
    const id = c.req.param('id');
    const metadata = await metadataService.findById(id);
    
    if (!metadata) {
      return c.json({ error: '文件不存在' }, 404);
    }
    
    return c.json(metadata);
    
  } catch (error: any) {
    logger.error('获取元数据失败', { error: error.message });
    return c.json({ error: error.message }, 500);
  }
});

// 删除文件
app.delete('/files/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const hard = c.req.query('hard') === 'true';
    
    if (hard) {
      await fileManager.hardDelete(id);
    } else {
      await fileManager.softDelete(id);
    }
    
    return c.json({ success: true });
    
  } catch (error: any) {
    logger.error('文件删除失败', { error: error.message });
    return c.json({ error: error.message }, 500);
  }
});

// 搜索文件
app.get('/files/search', async (c) => {
  try {
    const options = {
      filename: c.req.query('filename'),
      mimeType: c.req.query('mimeType'),
      userId: c.req.query('userId'),
      topicId: c.req.query('topicId'),
      minSize: c.req.query('minSize') ? parseInt(c.req.query('minSize')!) : undefined,
      maxSize: c.req.query('maxSize') ? parseInt(c.req.query('maxSize')!) : undefined,
      limit: c.req.query('limit') ? parseInt(c.req.query('limit')!) : 20,
      offset: c.req.query('offset') ? parseInt(c.req.query('offset')!) : 0
    };
    
    const result = await searchEngine.search(options);
    
    return c.json(result);
    
  } catch (error: any) {
    logger.error('搜索失败', { error: error.message });
    return c.json({ error: error.message }, 500);
  }
});

// 读取文件内容
app.get('/files/:id/content', async (c) => {
  try {
    const id = c.req.param('id');
    const content = await contentReader.readText(id);
    
    return c.json({ content });
    
  } catch (error: any) {
    logger.error('读取内容失败', { error: error.message });
    return c.json({ error: error.message }, 500);
  }
});

// 获取文件结构
app.get('/files/:id/structure', async (c) => {
  try {
    const id = c.req.param('id');
    const structure = await pageIndexService.getStructure(id);
    
    return c.json({ structure });
    
  } catch (error: any) {
    logger.error('获取结构失败', { error: error.message });
    return c.json({ error: error.message }, 500);
  }
});

// 构建 PageIndex
app.post('/files/:id/index', async (c) => {
  try {
    const id = c.req.param('id');
    const metadata = await metadataService.findById(id);
    
    if (!metadata) {
      return c.json({ error: '文件不存在' }, 404);
    }
    
    const content = await contentReader.readText(id);
    await pageIndexService.buildIndex(id, content, metadata.mimeType);
    
    return c.json({ success: true });
    
  } catch (error: any) {
    logger.error('构建索引失败', { error: error.message });
    return c.json({ error: error.message }, 500);
  }
});

// 错误处理
app.onError((err, c) => {
  logger.error('未处理的错误', { error: err.message });
  return c.json({ error: '服务器内部错误' }, 500);
});

// 启动服务
const port = parseInt(process.env.FILE_SERVICE_PORT || '8914');

export default {
  port,
  fetch: app.fetch,
};

logger.info(`文件服务启动在端口 ${port}`);
