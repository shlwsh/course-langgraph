import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { logger } from "../config/index";
import { documentService, searchService } from "./index";
import { knowledgeService } from "./service";
import type {
  CreateDatasetInput,
  ProcessingStatus,
  UpdateDatasetInput,
} from "./types";

export const knowledgeApi = new Hono();

// ============================================
// 知识库管理 API
// ============================================

/**
 * 获取所有知识库
 * GET /api/datasets
 * 支持查询参数：
 * - page: 页码（从1开始）
 * - pageSize: 每页数量
 * - search: 按名称搜索
 */
knowledgeApi.get("/datasets", async (c: Context) => {
  try {
    const page = parseInt(c.req.query("page") || "1");
    const pageSize = parseInt(c.req.query("pageSize") || "20");
    const search = c.req.query("search") || "";

    // 获取所有知识库
    let datasets = await knowledgeService.getAllDatasetsAsync();

    // 按名称搜索
    if (search.trim()) {
      const searchLower = search.toLowerCase();
      datasets = datasets.filter(
        (d) =>
          d.name.toLowerCase().includes(searchLower) ||
          (d.description && d.description.toLowerCase().includes(searchLower)),
      );
    }

    const total = datasets.length;

    // 分页
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    const paginatedDatasets = datasets.slice(startIndex, endIndex);

    logger.debug("获取知识库列表", {
      total,
      page,
      pageSize,
      search,
      returned: paginatedDatasets.length,
    });

    return c.json({
      success: true,
      data: {
        datasets: paginatedDatasets,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error: any) {
    logger.error("获取知识库列表失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 获取单个知识库详情
 * GET /api/datasets/:id
 */
knowledgeApi.get("/datasets/:id", async (c: Context) => {
  try {
    const id = c.req.param("id");
    const dataset = await knowledgeService.getDatasetByIdAsync(id);

    if (!dataset) {
      return c.json(
        {
          success: false,
          error: "知识库不存在",
        },
        404,
      );
    }

    logger.debug("获取知识库详情", { id, name: dataset.name });

    return c.json({
      success: true,
      data: dataset,
    });
  } catch (error: any) {
    logger.error("获取知识库详情失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 创建知识库
 * POST /api/datasets
 */
knowledgeApi.post("/datasets", async (c: Context) => {
  try {
    const body = (await c.req.json()) as CreateDatasetInput;

    // 验证必填字段
    if (!body.name || !body.name.trim()) {
      return c.json(
        {
          success: false,
          error: "知识库名称不能为空",
        },
        400,
      );
    }

    // 检查名称是否已存在
    const exists = await knowledgeService.isNameExistsAsync(body.name);
    if (exists) {
      return c.json(
        {
          success: false,
          error: "知识库名称已存在",
        },
        400,
      );
    }

    // 设置默认值
    const input: CreateDatasetInput = {
      name: body.name.trim(),
      description: body.description?.trim() || "",
      accessLevel: body.accessLevel || "private",
      indexingConfig: body.indexingConfig || {
        enableVector: true,
        enablePageIndex: true,
        enableKeyword: true,
        vectorModel: "text-embedding-ada-002",
        chunkSize: 1000,
        chunkOverlap: 200,
        searchWeights: {
          vectorWeight: 0.4,
          keywordWeight: 0.3,
          pageIndexWeight: 0.3,
        },
      },
    };

    const dataset = await knowledgeService.createDatasetAsync(input);

    logger.info("知识库创建成功", { id: dataset.id, name: dataset.name });

    return c.json(
      {
        success: true,
        data: dataset,
        message: "知识库创建成功",
      },
      201,
    );
  } catch (error: any) {
    logger.error("创建知识库失败", {
      error: error.message,
      stack: error.stack,
    });
    return c.json(
      {
        success: false,
        error: error.message || "创建知识库失败",
      },
      500,
    );
  }
});

/**
 * 更新知识库
 * PUT /api/datasets/:id
 */
knowledgeApi.put("/datasets/:id", async (c: Context) => {
  try {
    const id = c.req.param("id");
    const body = (await c.req.json()) as UpdateDatasetInput;

    // 检查知识库是否存在
    const existing = await knowledgeService.getDatasetByIdAsync(id);
    if (!existing) {
      return c.json(
        {
          success: false,
          error: "知识库不存在",
        },
        404,
      );
    }

    // 如果更新名称，检查是否与其他知识库重名
    if (body.name && body.name !== existing.name) {
      const exists = await knowledgeService.isNameExistsAsync(body.name, id);
      if (exists) {
        return c.json(
          {
            success: false,
            error: "知识库名称已存在",
          },
          400,
        );
      }
    }

    const updated = await knowledgeService.updateDatasetAsync(id, body);

    if (!updated) {
      return c.json(
        {
          success: false,
          error: "更新知识库失败",
        },
        500,
      );
    }

    logger.info("知识库更新成功", { id, name: updated.name });

    return c.json({
      success: true,
      data: updated,
      message: "知识库更新成功",
    });
  } catch (error: any) {
    logger.error("更新知识库失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 删除知识库
 * DELETE /api/datasets/:id
 */
knowledgeApi.delete("/datasets/:id", async (c: Context) => {
  try {
    const id = c.req.param("id");

    const success = await knowledgeService.deleteDatasetAsync(id);

    if (!success) {
      return c.json(
        {
          success: false,
          error: "知识库不存在",
        },
        404,
      );
    }

    logger.info("知识库删除成功", { id });

    return c.json({
      success: true,
      message: "知识库删除成功",
    });
  } catch (error: any) {
    logger.error("删除知识库失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 批量删除知识库
 * POST /api/datasets/batch-delete
 */
knowledgeApi.post("/datasets/batch-delete", async (c: Context) => {
  try {
    const body = await c.req.json();
    const { ids } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return c.json(
        {
          success: false,
          error: "请提供要删除的知识库ID列表",
        },
        400,
      );
    }

    logger.info("批量删除知识库", { count: ids.length, ids });

    const results = {
      successful: 0,
      failed: 0,
      errors: [] as Array<{ id: string; error: string }>,
    };

    // 并行删除
    await Promise.all(
      ids.map(async (id: string) => {
        try {
          const success = await knowledgeService.deleteDatasetAsync(id);
          if (success) {
            results.successful++;
          } else {
            results.failed++;
            results.errors.push({ id, error: "知识库不存在" });
          }
        } catch (error: any) {
          results.failed++;
          results.errors.push({ id, error: error.message });
          logger.error("删除知识库失败", { id, error: error.message });
        }
      }),
    );

    logger.info("批量删除完成", results);

    return c.json({
      success: true,
      data: results,
      message: `成功删除 ${results.successful} 个知识库${results.failed > 0 ? `，${results.failed} 个失败` : ""}`,
    });
  } catch (error: any) {
    logger.error("批量删除知识库失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

// ============================================
// 文档管理 API
// ============================================

/**
 * 获取知识库的文档列表
 * GET /api/datasets/:datasetId/documents
 */
knowledgeApi.get("/datasets/:datasetId/documents", async (c: Context) => {
  try {
    const datasetId = c.req.param("datasetId");
    const status = c.req.query("status");

    // 验证知识库是否存在
    const dataset = await knowledgeService.getDatasetByIdAsync(datasetId);
    if (!dataset) {
      return c.json(
        {
          success: false,
          error: "知识库不存在",
        },
        404,
      );
    }

    // 从数据库获取文档列表
    const documents = await documentService.listDocuments(
      datasetId,
      status as ProcessingStatus | undefined,
    );

    return c.json({
      success: true,
      data: {
        documents,
        total: documents.length,
      },
    });
  } catch (error: any) {
    logger.error("获取文档列表失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 上传文档
 * POST /api/datasets/:datasetId/documents
 * 
 * 支持的表单字段：
 * - files: 文件列表（必需）
 * - checksums: 文件校验和列表（可选，JSON 数组格式）
 */
knowledgeApi.post("/datasets/:datasetId/documents", async (c: Context) => {
  try {
    const datasetId = c.req.param("datasetId");

    // 验证知识库是否存在
    const dataset = await knowledgeService.getDatasetByIdAsync(datasetId);
    if (!dataset) {
      return c.json(
        {
          success: false,
          error: "知识库不存在",
        },
        404,
      );
    }

    // 获取上传的文件
    const formData = await c.req.formData();
    const files = formData.getAll("files");
    const checksumsStr = formData.get("checksums");

    // 调试：记录接收到的文件信息
    logger.info("接收到的文件信息", {
      fileCount: files.length,
      files: files.map((f: any) => ({
        name: f.name,
        size: f.size,
        type: f.type,
      })),
    });

    if (!files || files.length === 0) {
      return c.json(
        {
          success: false,
          error: "请选择要上传的文件",
        },
        400,
      );
    }

    // 解析客户端提供的校验和
    let checksums: Record<string, string> = {};
    if (checksumsStr && typeof checksumsStr === 'string') {
      try {
        checksums = JSON.parse(checksumsStr);
        logger.info("收到客户端校验和", { count: Object.keys(checksums).length });
      } catch (error) {
        logger.warn("解析校验和失败", { error });
      }
    }

    logger.info("开始上传文档", { datasetId, fileCount: files.length });

    // 批量上传文档
    const fileList = files.map((file: any) => ({
      file: file as Blob,
      filename: file.name || "unknown",
      clientChecksum: checksums[file.name], // 传递客户端校验和
    }));

    const result = await documentService.batchUpload(datasetId, fileList);

    return c.json(
      {
        success: true,
        data: result,
        message: `成功上传 ${result.successful} 个文档${result.failed > 0 ? `, ${result.failed} 个失败` : ""}`,
      },
      201,
    );
  } catch (error: any) {
    logger.error("上传文档失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 获取文档处理进度（SSE）
 * GET /api/documents/:documentId/progress
 */
knowledgeApi.get("/documents/:documentId/progress", async (c: Context) => {
  const documentId = c.req.param("documentId");
  const { progressManager } = await import("./utils/progress-manager");

  logger.info("SSE 连接请求", { documentId });

  return streamSSE(c, async (stream) => {
    try {
      logger.info("SSE 流已建立", { documentId });

      // 发送连接成功事件
      await stream.writeSSE({
        data: JSON.stringify({
          documentId,
          stage: "connected",
          status: "start",
          message: "SSE 连接已建立",
          timestamp: new Date().toISOString(),
        }),
        event: "progress",
        id: String(Date.now()),
      });

      // 发送历史进度
      const history = progressManager.getProgress(documentId);
      logger.info("发送历史进度", { documentId, historyCount: history.length });

      for (const event of history) {
        await stream.writeSSE({
          data: JSON.stringify(event),
          event: "progress",
          id: String(Date.now()),
        });
      }

      // 监听新进度
      const listener = async (event: any) => {
        logger.debug("发送进度事件", {
          documentId,
          stage: event.stage,
          status: event.status,
        });

        await stream.writeSSE({
          data: JSON.stringify(event),
          event: "progress",
          id: String(Date.now()),
        });

        // 完成或错误时关闭连接
        if (event.stage === "complete" || event.stage === "error") {
          logger.info("文档处理完成，准备关闭 SSE", {
            documentId,
            stage: event.stage,
          });
          setTimeout(() => {
            progressManager.off(`progress:${documentId}`, listener);
            stream.close();
          }, 1000);
        }
      };

      progressManager.on(`progress:${documentId}`, listener);

      // 客户端断开连接时清理
      c.req.raw.signal.addEventListener("abort", () => {
        logger.info("客户端断开 SSE 连接", { documentId });
        progressManager.off(`progress:${documentId}`, listener);
      });

      // 保持连接 - 使用循环发送心跳
      let keepAliveCount = 0;
      while (keepAliveCount < 60) {
        // 60次，每次1秒，共60秒
        await stream.sleep(1000);
        keepAliveCount++;

        // 每10秒发送一次心跳
        if (keepAliveCount % 10 === 0) {
          await stream.writeSSE({
            data: JSON.stringify({
              type: "heartbeat",
              timestamp: new Date().toISOString(),
            }),
            event: "heartbeat",
            id: String(Date.now()),
          });
        }
      }

      logger.info("SSE 连接超时关闭", { documentId });
      progressManager.off(`progress:${documentId}`, listener);
    } catch (error: any) {
      logger.error("SSE 连接错误", {
        documentId,
        error: error.message,
        stack: error.stack,
      });
    }
  });
});

/**
 * 获取文档详情
 * GET /api/documents/:id
 */
knowledgeApi.get("/documents/:id", async (c: Context) => {
  try {
    const id = c.req.param("id");

    // 从数据库获取文档详情
    const document = await documentService.getDocument(id);

    if (!document) {
      return c.json(
        {
          success: false,
          error: "文档不存在",
        },
        404,
      );
    }

    return c.json({
      success: true,
      data: document,
    });
  } catch (error: any) {
    logger.error("获取文档详情失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 删除文档
 * DELETE /api/documents/:id
 */
knowledgeApi.delete("/documents/:id", async (c: Context) => {
  try {
    const id = c.req.param("id");

    // 删除文档
    const success = await documentService.deleteDocument(id);

    if (!success) {
      return c.json(
        {
          success: false,
          error: "文档不存在",
        },
        404,
      );
    }

    logger.info("文档删除成功", { id });

    return c.json({
      success: true,
      message: "文档删除成功",
    });
  } catch (error: any) {
    logger.error("删除文档失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 重新处理文档
 * POST /api/documents/:id/reprocess
 */
knowledgeApi.post("/documents/:id/reprocess", async (c: Context) => {
  try {
    const id = c.req.param("id");

    // 重新处理文档
    await documentService.reprocessDocument(id);

    logger.info("文档重新处理已启动", { id });

    return c.json({
      success: true,
      message: "文档重新处理已启动",
    });
  } catch (error: any) {
    logger.error("重新处理文档失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 下载文档
 * GET /api/documents/:id/download
 */
knowledgeApi.get("/documents/:id/download", async (c: Context) => {
  try {
    const id = c.req.param("id");
    const { readFileSync } = await import("fs");
    const { join } = await import("path");
    const { createHash } = await import("crypto");

    // 获取文档信息
    const document = await documentService.getDocument(id);
    if (!document) {
      return c.json(
        {
          success: false,
          error: "文档不存在",
        },
        404,
      );
    }

    // 读取文件
    const uploadDir = "./data/uploads";
    const filePath = join(uploadDir, document.filename);

    try {
      const fileBuffer = readFileSync(filePath);
      
      // 计算文件哈希并与数据库中的哈希对比
      const fileHash = createHash('sha256').update(fileBuffer).digest('hex');
      if (fileHash !== document.contentHash) {
        logger.error("文件哈希不匹配", {
          id,
          dbHash: document.contentHash.substring(0, 16),
          fileHash: fileHash.substring(0, 16),
        });
        return c.json(
          {
            success: false,
            error: "文件完整性校验失败，文件可能已损坏",
          },
          500,
        );
      }

      // 设置响应头
      c.header("Content-Type", "application/octet-stream");
      c.header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(document.originalFilename)}"`,
      );
      c.header("Content-Length", fileBuffer.length.toString());
      c.header("X-Content-Hash", fileHash); // 添加哈希头供客户端验证

      return c.body(fileBuffer);
    } catch (fileError: any) {
      logger.error("读取文件失败", { id, error: fileError.message });
      return c.json(
        {
          success: false,
          error: "文件不存在或无法读取",
        },
        404,
      );
    }
  } catch (error: any) {
    logger.error("下载文档失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 获取文档的所有块
 * GET /api/documents/:id/chunks
 */
knowledgeApi.get("/documents/:id/chunks", async (c: Context) => {
  try {
    const id = c.req.param("id");
    const { repository } = await import("./index");

    // 验证文档是否存在
    const document = await documentService.getDocument(id);
    if (!document) {
      return c.json(
        {
          success: false,
          error: "文档不存在",
        },
        404,
      );
    }

    // 获取文档块
    const chunks = await repository.getDocumentChunks(id);

    return c.json({
      success: true,
      data: {
        chunks,
        total: chunks.length,
      },
    });
  } catch (error: any) {
    logger.error("获取文档块失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 获取文档的 PageIndex（转换为 Markdown）
 * GET /api/documents/:id/pageindex
 */
knowledgeApi.get("/documents/:id/pageindex", async (c: Context) => {
  try {
    const id = c.req.param("id");
    const { pool } = await import("../config/database");

    // 验证文档是否存在
    const document = await documentService.getDocument(id);
    if (!document) {
      return c.json(
        {
          success: false,
          error: "文档不存在",
        },
        404,
      );
    }

    // 获取 PageIndex 条目
    const result = await pool.query(
      `SELECT * FROM page_index_entries 
             WHERE document_id = $1 
             ORDER BY created_at ASC`,
      [id],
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
        const indent = "  ".repeat(level - 1);
        const title = entry.section_path[entry.section_path.length - 1];

        markdown += `${indent}- ${title}\n`;

        if (entry.content && entry.content !== title) {
          markdown += `${indent}  ${entry.content}\n`;
        }

        if (entry.semantic_tags && entry.semantic_tags.length > 0) {
          markdown += `${indent}  *标签: ${entry.semantic_tags.join(", ")}*\n`;
        }

        markdown += "\n";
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
        total: entries.length,
      },
    });
  } catch (error: any) {
    logger.error("获取 PageIndex 失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

// ============================================
// 搜索 API
// ============================================

/**
 * 搜索文档
 * POST /api/search
 */
knowledgeApi.post("/search", async (c: Context) => {
  try {
    const body = await c.req.json();
    const { query, datasetIds, filters, options } = body;

    if (!query || !query.trim()) {
      return c.json(
        {
          success: false,
          error: "搜索关键词不能为空",
        },
        400,
      );
    }

    logger.info("执行搜索", { query, datasetIds });

    // 执行搜索
    const result = await searchService.search({
      query,
      datasetIds,
      filters,
      options,
    });

    return c.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    logger.error("搜索失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 流式搜索 (SSE) - 实时反馈处理进度
 * POST /api/search/stream
 */
knowledgeApi.post("/search/stream", async (c: Context) => {
  try {
    const body = await c.req.json();
    const { query, datasetIds, filters, options, preprocessConfig } = body;

    if (!query || !query.trim()) {
      return c.json(
        {
          success: false,
          error: "搜索关键词不能为空",
        },
        400,
      );
    }

    logger.info("执行流式搜索", { query, datasetIds });

    return streamSSE(c, async (stream) => {
      try {
        // 发送开始事件
        await stream.writeSSE({
          event: "start",
          data: JSON.stringify({
            query,
            searchMode: options?.searchMode || "hybrid",
            timestamp: new Date().toISOString(),
          }),
          id: String(Date.now()),
        });

        // 执行详细的流式搜索
        let finalResults: any[] = [];
        for await (const event of searchService.streamSearchWithProgress({
          query,
          datasetIds,
          filters,
          options,
          preprocessConfig,
        })) {
          await stream.writeSSE({
            event: event.type,
            data: JSON.stringify(event.data),
            id: String(Date.now()),
          });
          
          // 保存最终结果用于 LLM 处理
          if (event.type === "complete" && event.data.results) {
            finalResults = event.data.results;
          }
        }

        // 如果启用 LLM 处理且有结果
        if (options?.enableLLMProcessing && finalResults.length > 0) {
          const { streamProcessSearchResults } = await import("./llm-processor");
          
          for await (const llmEvent of streamProcessSearchResults(query, finalResults)) {
            await stream.writeSSE({
              event: llmEvent.type,
              data: JSON.stringify(llmEvent.data),
              id: String(Date.now()),
            });
          }
        }
      } catch (error: any) {
        logger.error("流式搜索错误", { error: error.message });
        await stream.writeSSE({
          event: "error",
          data: JSON.stringify({
            error: error.message,
            timestamp: new Date().toISOString(),
          }),
          id: String(Date.now()),
        });
      }
    });
  } catch (error: any) {
    logger.error("流式搜索失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});
// ============================================
// 系统验证 API
// ============================================

/**
 * 触发批量上传验证 (SSE)
 * GET /api/validation/batch-uploads
 */
knowledgeApi.get("/validation/batch-uploads", async (c: Context) => {
  logger.info("收到批量验证请求");
  const { streamSSE } = await import("hono/streaming");
  const { validationService } = await import("./validation-service");

  return streamSSE(c, async (stream) => {
    try {
      // 发送连接成功
      await stream.writeSSE({
        event: "connected",
        data: "验证流已连接",
        id: String(Date.now()),
      });

      // 运行验证逻辑
      await validationService.runBatchValidation(async (event) => {
        await stream.writeSSE({
          event: "log",
          data: JSON.stringify(event),
          id: String(Date.now()),
        });
      });

      // 发送完成信号
      await stream.writeSSE({
        event: "done",
        data: "验证流程结束",
        id: String(Date.now()),
      });

      // 给一点时间让前端接收
      await stream.sleep(1000);
      stream.close();
    } catch (error: any) {
      logger.error("验证过程发生错误", { error: error.message });
      await stream.writeSSE({
        event: "error",
        data: JSON.stringify({ message: error.message }),
        id: String(Date.now()),
      });
      stream.close();
    }
  });
});

// ============================================
// 答案生成 API
// ============================================

/**
 * 生成答案（非流式）
 * POST /api/knowledge/answer
 */
knowledgeApi.post("/knowledge/answer", async (c: Context) => {
  try {
    const body = await c.req.json();
    const { query, datasetIds, streaming = false } = body;

    if (!query || !query.trim()) {
      return c.json(
        {
          success: false,
          error: "查询不能为空",
        },
        400,
      );
    }

    if (!datasetIds || !Array.isArray(datasetIds) || datasetIds.length === 0) {
      return c.json(
        {
          success: false,
          error: "必须指定至少一个数据集",
        },
        400,
      );
    }

    logger.info("生成答案请求", { query, datasetIds, streaming });

    // 如果请求流式响应，重定向到流式端点
    if (streaming) {
      return c.json(
        {
          success: false,
          error: "请使用 /api/knowledge/answer/stream 端点进行流式答案生成",
        },
        400,
      );
    }

    // 1. 执行混合检索
    const searchResult = await searchService.search({
      query,
      datasetIds,
      options: {
        searchMode: "hybrid",
        limit: 10,
      },
    });

    logger.info("检索完成", {
      resultCount: searchResult.totalResults,
      searchTime: searchResult.searchTime,
    });

    // 2. 生成答案
    const { AnswerGenerator } = await import("./answer-generator");
    const generator = new AnswerGenerator();

    const answer = await generator.generate(query, searchResult.results);

    logger.info("答案生成完成", {
      answerLength: answer.answer.length,
      referenceCount: answer.references.length,
      confidence: answer.confidence,
      generationTime: answer.generationTime,
    });

    return c.json({
      success: true,
      data: {
        query,
        answer: answer.answer,
        references: answer.references,
        confidence: answer.confidence,
        searchResults: searchResult.results,
        metadata: {
          searchTime: searchResult.searchTime,
          generationTime: answer.generationTime,
          totalTime: searchResult.searchTime + answer.generationTime,
          searchMode: searchResult.searchMode,
        },
      },
    });
  } catch (error: any) {
    logger.error("答案生成失败", {
      error: error.message,
      stack: error.stack,
    });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 生成答案（流式）
 * POST /api/knowledge/answer/stream
 */
knowledgeApi.post("/knowledge/answer/stream", async (c: Context) => {
  try {
    const body = await c.req.json();
    const { query, datasetIds } = body;

    if (!query || !query.trim()) {
      return c.json(
        {
          success: false,
          error: "查询不能为空",
        },
        400,
      );
    }

    if (!datasetIds || !Array.isArray(datasetIds) || datasetIds.length === 0) {
      return c.json(
        {
          success: false,
          error: "必须指定至少一个数据集",
        },
        400,
      );
    }

    logger.info("流式答案生成请求", { query, datasetIds });

    return streamSSE(c, async (stream) => {
      try {
        // 发送开始事件
        await stream.writeSSE({
          event: "start",
          data: JSON.stringify({
            query,
            timestamp: new Date().toISOString(),
          }),
          id: String(Date.now()),
        });

        // 1. 执行混合检索
        await stream.writeSSE({
          event: "stage",
          data: JSON.stringify({
            stage: "search",
            status: "start",
            message: "开始检索相关文档",
          }),
          id: String(Date.now()),
        });

        const searchResult = await searchService.search({
          query,
          datasetIds,
          options: {
            searchMode: "hybrid",
            limit: 10,
          },
        });

        await stream.writeSSE({
          event: "stage",
          data: JSON.stringify({
            stage: "search",
            status: "complete",
            message: "检索完成",
            resultCount: searchResult.totalResults,
            searchTime: searchResult.searchTime,
          }),
          id: String(Date.now()),
        });

        // 2. 流式生成答案
        await stream.writeSSE({
          event: "stage",
          data: JSON.stringify({
            stage: "generate",
            status: "start",
            message: "开始生成答案",
          }),
          id: String(Date.now()),
        });

        const { AnswerGenerator } = await import("./answer-generator");
        const generator = new AnswerGenerator();

        // 流式输出答案内容
        for await (const chunk of generator.generateStream(
          query,
          searchResult.results,
        )) {
          await stream.writeSSE({
            event: chunk.type,
            data: JSON.stringify(chunk),
            id: String(Date.now()),
          });
        }

        // 发送完成事件
        await stream.writeSSE({
          event: "complete",
          data: JSON.stringify({
            message: "答案生成完成",
            timestamp: new Date().toISOString(),
          }),
          id: String(Date.now()),
        });
      } catch (error: any) {
        logger.error("流式答案生成错误", { error: error.message });
        await stream.writeSSE({
          event: "error",
          data: JSON.stringify({
            error: error.message,
            timestamp: new Date().toISOString(),
          }),
          id: String(Date.now()),
        });
      }
    });
  } catch (error: any) {
    logger.error("流式答案生成失败", { error: error.message });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

// ============================================
// 文档验证 API
// ============================================

/**
 * 获取文档验证结果
 * GET /api/knowledge/documents/:id/validation
 */
knowledgeApi.get("/knowledge/documents/:id/validation", async (c: Context) => {
  try {
    const id = c.req.param("id");

    logger.info("获取文档验证结果", { documentId: id });

    // 获取文档信息
    const document = await documentService.getDocument(id);

    if (!document) {
      return c.json(
        {
          success: false,
          error: "文档不存在",
        },
        404,
      );
    }

    // 检查验证状态
    if (!document.verification_status) {
      return c.json({
        success: true,
        data: {
          documentId: id,
          filename: document.original_filename,
          verificationStatus: "pending",
          message: "文档尚未验证",
        },
      });
    }

    // 返回验证结果
    return c.json({
      success: true,
      data: {
        documentId: id,
        filename: document.original_filename,
        verificationStatus: document.verification_status,
        verificationResult: document.verification_result,
        processingStatus: document.processing_status,
        metadata: {
          fileSize: document.file_size,
          fileType: document.file_type,
          chunkCount: document.chunk_count,
          createdAt: document.created_at,
          updatedAt: document.updated_at,
        },
      },
    });
  } catch (error: any) {
    logger.error("获取文档验证结果失败", {
      error: error.message,
      stack: error.stack,
    });
    return c.json(
      {
        success: false,
        error: error.message,
      },
      500,
    );
  }
});

/**
 * 重新处理文档
 * POST /api/knowledge/documents/:id/reprocess
 *
 * 注意：此端点已存在于第565行，这里提供增强版本
 */
// 已存在，无需重复添加
