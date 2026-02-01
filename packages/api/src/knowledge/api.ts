import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { logger } from '../config/index';
import { knowledgeService } from './service';
import { documentService, searchService } from './index';
import type { CreateDatasetInput, UpdateDatasetInput, ProcessingStatus } from './types';

export const knowledgeApi = new Hono();

// ============================================
// 知识库管理 API
// ============================================

/**
 * 获取所有知识库
 * GET /api/datasets
 */
knowledgeApi.get('/datasets', async (c: Context) => {
    try {
        const datasets = await knowledgeService.getAllDatasetsAsync();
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
        const dataset = await knowledgeService.getDatasetByIdAsync(id);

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
        const exists = await knowledgeService.isNameExistsAsync(body.name);
        if (exists) {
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

        const dataset = await knowledgeService.createDatasetAsync(input);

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
        const existing = await knowledgeService.getDatasetByIdAsync(id);
        if (!existing) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        // 如果更新名称，检查是否与其他知识库重名
        if (body.name && body.name !== existing.name) {
            const exists = await knowledgeService.isNameExistsAsync(body.name, id);
            if (exists) {
                return c.json({
                    success: false,
                    error: '知识库名称已存在'
                }, 400);
            }
        }

        const updated = await knowledgeService.updateDatasetAsync(id, body);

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

        const success = await knowledgeService.deleteDatasetAsync(id);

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

// ============================================
// 文档管理 API
// ============================================

/**
 * 获取知识库的文档列表
 * GET /api/datasets/:datasetId/documents
 */
knowledgeApi.get('/datasets/:datasetId/documents', async (c: Context) => {
    try {
        const datasetId = c.req.param('datasetId');
        const status = c.req.query('status');

        // 验证知识库是否存在
        const dataset = await knowledgeService.getDatasetByIdAsync(datasetId);
        if (!dataset) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        // 从数据库获取文档列表
        const documents = await documentService.listDocuments(
            datasetId,
            status as ProcessingStatus | undefined
        );

        return c.json({
            success: true,
            data: {
                documents,
                total: documents.length
            }
        });
    } catch (error: any) {
        logger.error('获取文档列表失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 上传文档
 * POST /api/datasets/:datasetId/documents
 */
knowledgeApi.post('/datasets/:datasetId/documents', async (c: Context) => {
    try {
        const datasetId = c.req.param('datasetId');

        // 验证知识库是否存在
        const dataset = await knowledgeService.getDatasetByIdAsync(datasetId);
        if (!dataset) {
            return c.json({
                success: false,
                error: '知识库不存在'
            }, 404);
        }

        // 获取上传的文件
        const formData = await c.req.formData();
        const files = formData.getAll('files');

        if (!files || files.length === 0) {
            return c.json({
                success: false,
                error: '请选择要上传的文件'
            }, 400);
        }

        logger.info('开始上传文档', { datasetId, fileCount: files.length });

        // 批量上传文档
        const fileList = files.map((file: any) => ({
            file: file as Blob,
            filename: file.name || 'unknown'
        }));

        const result = await documentService.batchUpload(datasetId, fileList);

        return c.json({
            success: true,
            data: result,
            message: `成功上传 ${result.successful} 个文档${result.failed > 0 ? `, ${result.failed} 个失败` : ''}`
        }, 201);
    } catch (error: any) {
        logger.error('上传文档失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 获取文档处理进度（SSE）
 * GET /api/documents/:documentId/progress
 */
knowledgeApi.get('/documents/:documentId/progress', async (c: Context) => {
    const documentId = c.req.param('documentId');
    const { progressManager } = await import('./utils/progress-manager');

    logger.info('SSE 连接请求', { documentId });

    return streamSSE(c, async (stream) => {
        try {
            logger.info('SSE 流已建立', { documentId });

            // 发送连接成功事件
            await stream.writeSSE({
                data: JSON.stringify({
                    documentId,
                    stage: 'connected',
                    status: 'start',
                    message: 'SSE 连接已建立',
                    timestamp: new Date().toISOString()
                }),
                event: 'progress',
                id: String(Date.now()),
            });

            // 发送历史进度
            const history = progressManager.getProgress(documentId);
            logger.info('发送历史进度', { documentId, historyCount: history.length });
            
            for (const event of history) {
                await stream.writeSSE({
                    data: JSON.stringify(event),
                    event: 'progress',
                    id: String(Date.now()),
                });
            }

            // 监听新进度
            const listener = async (event: any) => {
                logger.debug('发送进度事件', { documentId, stage: event.stage, status: event.status });
                
                await stream.writeSSE({
                    data: JSON.stringify(event),
                    event: 'progress',
                    id: String(Date.now()),
                });

                // 完成或错误时关闭连接
                if (event.stage === 'complete' || event.stage === 'error') {
                    logger.info('文档处理完成，准备关闭 SSE', { documentId, stage: event.stage });
                    setTimeout(() => {
                        progressManager.off(`progress:${documentId}`, listener);
                        stream.close();
                    }, 1000);
                }
            };

            progressManager.on(`progress:${documentId}`, listener);

            // 客户端断开连接时清理
            c.req.raw.signal.addEventListener('abort', () => {
                logger.info('客户端断开 SSE 连接', { documentId });
                progressManager.off(`progress:${documentId}`, listener);
            });

            // 保持连接 - 使用循环发送心跳
            let keepAliveCount = 0;
            while (keepAliveCount < 60) { // 60次，每次1秒，共60秒
                await stream.sleep(1000);
                keepAliveCount++;
                
                // 每10秒发送一次心跳
                if (keepAliveCount % 10 === 0) {
                    await stream.writeSSE({
                        data: JSON.stringify({
                            type: 'heartbeat',
                            timestamp: new Date().toISOString()
                        }),
                        event: 'heartbeat',
                        id: String(Date.now()),
                    });
                }
            }

            logger.info('SSE 连接超时关闭', { documentId });
            progressManager.off(`progress:${documentId}`, listener);
        } catch (error: any) {
            logger.error('SSE 连接错误', { documentId, error: error.message, stack: error.stack });
        }
    });
});

/**
 * 获取文档详情
 * GET /api/documents/:id
 */
knowledgeApi.get('/documents/:id', async (c: Context) => {
    try {
        const id = c.req.param('id');

        // 从数据库获取文档详情
        const document = await documentService.getDocument(id);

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
    } catch (error: any) {
        logger.error('获取文档详情失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 删除文档
 * DELETE /api/documents/:id
 */
knowledgeApi.delete('/documents/:id', async (c: Context) => {
    try {
        const id = c.req.param('id');

        // 删除文档
        const success = await documentService.deleteDocument(id);

        if (!success) {
            return c.json({
                success: false,
                error: '文档不存在'
            }, 404);
        }

        logger.info('文档删除成功', { id });

        return c.json({
            success: true,
            message: '文档删除成功'
        });
    } catch (error: any) {
        logger.error('删除文档失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 重新处理文档
 * POST /api/documents/:id/reprocess
 */
knowledgeApi.post('/documents/:id/reprocess', async (c: Context) => {
    try {
        const id = c.req.param('id');

        // 重新处理文档
        await documentService.reprocessDocument(id);

        logger.info('文档重新处理已启动', { id });

        return c.json({
            success: true,
            message: '文档重新处理已启动'
        });
    } catch (error: any) {
        logger.error('重新处理文档失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 下载文档
 * GET /api/documents/:id/download
 */
knowledgeApi.get('/documents/:id/download', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const { readFileSync } = await import('fs');
        const { join } = await import('path');

        // 获取文档信息
        const document = await documentService.getDocument(id);
        if (!document) {
            return c.json({
                success: false,
                error: '文档不存在'
            }, 404);
        }

        // 读取文件
        const uploadDir = './data/uploads';
        const filePath = join(uploadDir, document.filename);
        
        try {
            const fileBuffer = readFileSync(filePath);
            
            // 设置响应头
            c.header('Content-Type', 'application/octet-stream');
            c.header('Content-Disposition', `attachment; filename="${encodeURIComponent(document.originalFilename)}"`);
            c.header('Content-Length', fileBuffer.length.toString());
            
            return c.body(fileBuffer);
        } catch (fileError: any) {
            logger.error('读取文件失败', { id, error: fileError.message });
            return c.json({
                success: false,
                error: '文件不存在或无法读取'
            }, 404);
        }
    } catch (error: any) {
        logger.error('下载文档失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 获取文档的所有块
 * GET /api/documents/:id/chunks
 */
knowledgeApi.get('/documents/:id/chunks', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const { repository } = await import('./index');

        // 验证文档是否存在
        const document = await documentService.getDocument(id);
        if (!document) {
            return c.json({
                success: false,
                error: '文档不存在'
            }, 404);
        }

        // 获取文档块
        const chunks = await repository.getDocumentChunks(id);

        return c.json({
            success: true,
            data: {
                chunks,
                total: chunks.length
            }
        });
    } catch (error: any) {
        logger.error('获取文档块失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 获取文档的 PageIndex（转换为 Markdown）
 * GET /api/documents/:id/pageindex
 */
knowledgeApi.get('/documents/:id/pageindex', async (c: Context) => {
    try {
        const id = c.req.param('id');
        const { pool } = await import('../config/database');

        // 验证文档是否存在
        const document = await documentService.getDocument(id);
        if (!document) {
            return c.json({
                success: false,
                error: '文档不存在'
            }, 404);
        }

        // 获取 PageIndex 条目
        const result = await pool.query(
            `SELECT * FROM page_index_entries 
             WHERE document_id = $1 
             ORDER BY created_at ASC`,
            [id]
        );

        const entries = result.rows;

        // 转换为 Markdown
        let markdown = `# ${document.originalFilename}\n\n`;
        markdown += `> 文档类型: ${document.fileType}\n`;
        markdown += `> 文件大小: ${(document.fileSize / 1024).toFixed(2)} KB\n`;
        markdown += `> 处理状态: ${document.processingStatus}\n`;
        
        if (document.extractedMetadata?.pageCount) {
            markdown += `> 页数: ${document.extractedMetadata.pageCount}\n`;
        }
        if (document.extractedMetadata?.wordCount) {
            markdown += `> 字数: ${document.extractedMetadata.wordCount}\n`;
        }
        
        markdown += `\n---\n\n`;

        // 按章节路径组织内容
        if (entries.length > 0) {
            markdown += `## 文档结构\n\n`;
            
            for (const entry of entries) {
                const level = entry.section_path.length;
                const indent = '  '.repeat(level - 1);
                const title = entry.section_path[entry.section_path.length - 1];
                
                markdown += `${indent}- ${title}\n`;
                
                if (entry.content && entry.content !== title) {
                    markdown += `${indent}  ${entry.content}\n`;
                }
                
                if (entry.semantic_tags && entry.semantic_tags.length > 0) {
                    markdown += `${indent}  *标签: ${entry.semantic_tags.join(', ')}*\n`;
                }
                
                markdown += '\n';
            }
        } else {
            markdown += `*该文档暂无 PageIndex 数据*\n\n`;
            markdown += `提示: PageIndex 需要在知识库配置中启用，并且文档需要有明确的结构（如标题、章节等）。\n`;
        }

        return c.json({
            success: true,
            data: {
                markdown,
                entries,
                total: entries.length
            }
        });
    } catch (error: any) {
        logger.error('获取 PageIndex 失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

// ============================================
// 搜索 API
// ============================================

/**
 * 搜索文档
 * POST /api/search
 */
knowledgeApi.post('/search', async (c: Context) => {
    try {
        const body = await c.req.json();
        const { query, datasetIds, filters, options } = body;

        if (!query || !query.trim()) {
            return c.json({
                success: false,
                error: '搜索关键词不能为空'
            }, 400);
        }

        logger.info('执行搜索', { query, datasetIds });

        // 执行搜索
        const result = await searchService.search({
            query,
            datasetIds,
            filters,
            options
        });

        return c.json({
            success: true,
            data: result
        });
    } catch (error: any) {
        logger.error('搜索失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

/**
 * 流式搜索 (SSE) - 实时反馈处理进度
 * POST /api/search/stream
 */
knowledgeApi.post('/search/stream', async (c: Context) => {
    try {
        const body = await c.req.json();
        const { query, datasetIds, filters, options, preprocessConfig } = body;

        if (!query || !query.trim()) {
            return c.json({
                success: false,
                error: '搜索关键词不能为空'
            }, 400);
        }

        logger.info('执行流式搜索', { query, datasetIds });

        return streamSSE(c, async (stream) => {
            try {
                // 发送开始事件
                await stream.writeSSE({
                    event: 'start',
                    data: JSON.stringify({
                        query,
                        searchMode: options?.searchMode || 'hybrid',
                        timestamp: new Date().toISOString()
                    }),
                    id: String(Date.now())
                });

                // 执行详细的流式搜索
                for await (const event of searchService.streamSearchWithProgress({ 
                    query, 
                    datasetIds, 
                    filters, 
                    options,
                    preprocessConfig 
                })) {
                    await stream.writeSSE({
                        event: event.type,
                        data: JSON.stringify(event.data),
                        id: String(Date.now())
                    });
                }

            } catch (error: any) {
                logger.error('流式搜索错误', { error: error.message });
                await stream.writeSSE({
                    event: 'error',
                    data: JSON.stringify({
                        error: error.message,
                        timestamp: new Date().toISOString()
                    }),
                    id: String(Date.now())
                });
            }
        });
    } catch (error: any) {
        logger.error('流式搜索失败', { error: error.message });
        return c.json({
            success: false,
            error: error.message
        }, 500);
    }
});

