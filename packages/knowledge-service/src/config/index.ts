/**
 * 知识库服务配置
 * 从项目根目录的 .env 文件读取配置
 */

import { createLogger } from "./logger";

// 创建日志实例
export const logger = createLogger("knowledge-service");

// 导出知识库专用日志记录器
export {
    createKnowledgeLogger,
    getKnowledgeLogger,
    KnowledgeLogger
} from "../core/utils/knowledge-logger";

// 配置对象
export const config = {
  // 服务端口
  KNOWLEDGE_PORT: parseInt(process.env.KNOWLEDGE_PORT || "8912"),

  // 数据库配置
  DATABASE_URL: process.env.DATABASE_URL || "",
  DB_HOST: process.env.DB_HOST || "localhost",
  DB_PORT: parseInt(process.env.DB_PORT || "5432"),
  DB_USER: process.env.DB_USER || "postgres",
  DB_PASSWORD: process.env.DB_PASSWORD || "postgres",
  DB_NAME: process.env.DB_NAME || "personnel_db",

  // Embedding 配置
  EMBEDDING_PROVIDER: process.env.EMBEDDING_PROVIDER || "ollama",
  EMBEDDING_MODEL: process.env.EMBEDDING_MODEL || "qllama/bge-m3:f16",

  // Ollama 配置
  OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  OLLAMA_EMBEDDING_MODEL: process.env.EMBEDDING_MODEL || "qllama/bge-m3:f16",
  OLLAMA_RERANKER_MODEL:
    process.env.RERANKER_MODEL || "qllama/bge-reranker-v2-m3:latest",
  OLLAMA_LLM_MODEL: process.env.DASHSCOPE_MODEL || "qwen2.5:14b",

  // OpenAI 配置 (可选)
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",

  // DashScope API 配置（用于查询预处理的 LLM 功能）
  DASHSCOPE_API_KEY: process.env.DASHSCOPE_API_KEY || "",
  DASHSCOPE_BASE_URL:
    process.env.DASHSCOPE_BASE_URL ||
    "https://dashscope.aliyuncs.com/compatible-mode/v1",
  DASHSCOPE_MODEL: process.env.DASHSCOPE_MODEL || "deepseek-v3",

  // 文件存储配置
  // 上传文件存储目录（原始文件和生成的 Markdown 文件）
  // 支持绝对路径或相对于当前工作目录的路径
  UPLOAD_DIR: process.env.UPLOAD_DIR || "./data/uploads",
  MAX_FILE_SIZE: parseInt(process.env.MAX_FILE_SIZE || "52428800"), // 50MB

  // LanceDB 向量存储配置
  // 向量数据库存储目录
  LANCEDB_PATH: process.env.LANCEDB_PATH || "./data/lancedb",

  // 搜索配置
  ENABLE_VECTOR_SEARCH: process.env.ENABLE_VECTOR_SEARCH !== "false",
  ENABLE_RERANKER: process.env.ENABLE_RERANKER !== "false",
  RERANKER_MODEL:
    process.env.RERANKER_MODEL || "qllama/bge-reranker-v2-m3:latest",
  RERANKER_TOP_K: parseInt(process.env.RERANKER_TOP_K || "10"),

  // 日志配置
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  LOG_DIR: process.env.LOG_DIR || "./logs",
};

export default config;
