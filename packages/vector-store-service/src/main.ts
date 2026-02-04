/**
 * 向量存储服务主入口
 * 提供统一的 HTTP API 接口，支持 LanceDB 和 Weaviate 后端
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { LanceDBBackend } from "./backends/lancedb";
import { WeaviateBackend } from "./backends/weaviate";
import type { IVectorStore } from "./types";

// 环境变量配置
const PORT = parseInt(process.env.VECTOR_STORE_PORT || "8914", 10);
const BACKEND = process.env.VECTOR_BACKEND || "lancedb";

// LanceDB 配置
const LANCEDB_PATH = process.env.LANCEDB_PATH || "./data/lancedb";
const LANCEDB_TABLE = process.env.LANCEDB_TABLE_NAME || "knowledge_embeddings";
const VECTOR_DIMENSION = parseInt(process.env.VECTOR_DIMENSION || "1024", 10);

// Weaviate 配置
const WEAVIATE_URL = process.env.WEAVIATE_URL || "http://localhost:8080";
const WEAVIATE_CLASS = process.env.WEAVIATE_CLASS || "KnowledgeVector";

// 创建后端实例
function createBackend(): IVectorStore {
  console.log(`[向量存储服务] 初始化后端: ${BACKEND}`);

  if (BACKEND === "weaviate") {
    return new WeaviateBackend(WEAVIATE_URL, WEAVIATE_CLASS);
  } else {
    return new LanceDBBackend(LANCEDB_PATH, LANCEDB_TABLE, VECTOR_DIMENSION);
  }
}

// 创建应用
const app = new Hono();
let vectorStore: IVectorStore;

// 中间件
app.use("*", logger());
app.use("*", cors());

// 健康检查
app.get("/health", async (c) => {
  try {
    const health = await vectorStore.healthCheck();
    return c.json(health);
  } catch (error: any) {
    return c.json(
      {
        status: "unhealthy",
        backend: BACKEND,
        message: error.message,
      },
      500,
    );
  }
});

// 添加向量
app.post("/vectors", async (c) => {
  try {
    const body = await c.req.json();
    const result = await vectorStore.addVectors(body);
    return c.json(result);
  } catch (error: any) {
    console.error("[向量存储服务] 添加向量失败:", error);
    return c.json({ error: error.message }, 500);
  }
});

// 搜索向量
app.post("/search", async (c) => {
  try {
    const body = await c.req.json();
    const result = await vectorStore.search(body);
    return c.json(result);
  } catch (error: any) {
    console.error("[向量存储服务] 搜索失败:", error);
    return c.json({ error: error.message }, 500);
  }
});

// 删除文档向量
app.delete("/vectors/document/:id", async (c) => {
  try {
    const documentId = c.req.param("id");
    await vectorStore.deleteByDocument(documentId);
    return c.json({ success: true });
  } catch (error: any) {
    console.error("[向量存储服务] 删除文档向量失败:", error);
    return c.json({ error: error.message }, 500);
  }
});

// 删除数据集向量
app.delete("/vectors/dataset/:id", async (c) => {
  try {
    const datasetId = c.req.param("id");
    await vectorStore.deleteByDataset(datasetId);
    return c.json({ success: true });
  } catch (error: any) {
    console.error("[向量存储服务] 删除数据集向量失败:", error);
    return c.json({ error: error.message }, 500);
  }
});

// 获取统计信息
app.get("/stats", async (c) => {
  try {
    const datasetId = c.req.query("dataset_id");
    const result = await vectorStore.getStats(datasetId);
    return c.json(result);
  } catch (error: any) {
    console.error("[向量存储服务] 获取统计信息失败:", error);
    return c.json({ error: error.message }, 500);
  }
});

// ==========================================
// 文件存储服务接口
// ==========================================

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./data/files";

// 确保上传目录存在
import { existsSync, mkdirSync } from "node:fs";
if (!existsSync(UPLOAD_DIR)) {
  mkdirSync(UPLOAD_DIR, { recursive: true });
}

// 上传文件
app.post("/files", async (c) => {
  try {
    const body = await c.req.parseBody();
    const file = body["files"];

    if (!file || !(file instanceof File)) {
      return c.json({ error: "No file uploaded" }, 400);
    }

    const fileId = crypto.randomUUID();
    const extension = file.name.split(".").pop();
    const filename = `${fileId}.${extension}`;
    const filePath = `${UPLOAD_DIR}/${filename}`;

    await Bun.write(filePath, file);

    return c.json({
      files: [
        {
          id: fileId,
          filename: file.name,
          path: filePath,
          size: file.size,
          type: file.type,
          createdAt: new Date().toISOString(),
        },
      ],
    });
  } catch (error: any) {
    console.error("[文件存储] 上传失败:", error);
    return c.json({ error: error.message }, 500);
  }
});

// 下载文件
app.get("/files/:id", async (c) => {
  const fileId = c.req.param("id");
  // 简单实现：查找匹配该ID的文件（因为我们要匹配扩展名）
  // 这里简化处理，假设存储时记录了映射，或者遍历查找
  // 为了更简单，我们假设上传时返回的 URL 包含扩展名或者在此处遍历

  // 实际生产应使用数据库记录文件元数据。这里做简单遍历
  const glob = new Bun.Glob(`${fileId}.*`);
  const files = Array.from(glob.scanSync(UPLOAD_DIR));

  if (files.length === 0) {
    return c.json({ error: "File not found" }, 404);
  }

  const filePath = `${UPLOAD_DIR}/${files[0]}`;
  return new Response(Bun.file(filePath));
});

// PageIndex 构建 (Mock)
app.post("/files/:id/index", async (c) => {
  return c.json({ success: true, message: "PageIndex build started (Mock)" });
});

// 获取文档结构 (Mock)
app.get("/files/:id/structure", async (c) => {
  return c.json({
    structure: [
      {
        id: crypto.randomUUID(),
        fileId: c.req.param("id"),
        nodeType: "document",
        title: "Mock Document Structure",
        position: 0,
        createdAt: new Date().toISOString(),
      },
    ],
  });
});

// 启动服务
async function start() {
  try {
    console.log("=".repeat(60));
    console.log("向量存储服务启动中...");
    console.log("=".repeat(60));
    console.log(`后端类型: ${BACKEND}`);
    console.log(`监听端口: ${PORT}`);

    if (BACKEND === "lancedb") {
      console.log(`LanceDB 路径: ${LANCEDB_PATH}`);
      console.log(`表名: ${LANCEDB_TABLE}`);
      console.log(`向量维度: ${VECTOR_DIMENSION}`);
    } else {
      console.log(`Weaviate URL: ${WEAVIATE_URL}`);
      console.log(`Class 名称: ${WEAVIATE_CLASS}`);
    }

    console.log("=".repeat(60));

    // 创建并初始化后端
    vectorStore = createBackend();
    await vectorStore.initialize();

    console.log("✓ 后端初始化成功");

    // 启动 HTTP 服务
    console.log(`✓ HTTP 服务启动成功: http://localhost:${PORT}`);
    console.log("=".repeat(60));

    // 使用 Bun 的 serve
    Bun.serve({
      port: PORT,
      fetch: app.fetch,
    });
  } catch (error: any) {
    console.error("✗ 服务启动失败:", error);
    process.exit(1);
  }
}

// 优雅关闭
process.on("SIGINT", async () => {
  console.log("\n正在关闭服务...");
  process.exit(0);
});

process.on("SIGTERM", async () => {
  console.log("\n正在关闭服务...");
  process.exit(0);
});

// 启动
start();
