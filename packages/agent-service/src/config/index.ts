import * as dotenv from "dotenv";
import * as path from "path";
import { z } from "zod";
import { AVAILABLE_MODELS, isValidModel } from "../utils/helpers";
import { LogLevel, configureLogger } from "../utils/logger";

// 加载根目录 .env
dotenv.config({ path: path.join(__dirname, "../../../../.env") });

const configSchema = z.object({
    // ============================================
    // DashScope API 配置
    // ============================================
    DASHSCOPE_API_KEY: z.string().min(1, "DASHSCOPE_API_KEY 是必需的"),
    DASHSCOPE_BASE_URL: z.string().url().default("https://dashscope.aliyuncs.com/compatible-mode/v1"),
    DASHSCOPE_MODEL: z.string().default("deepseek-v3").refine(
        (model) => isValidModel(model),
        (model) => ({ message: `模型 "${model}" 不在可用列表中。可用模型: ${AVAILABLE_MODELS.join(", ")}` })
    ),
    LLM_TEMPERATURE: z.string().default("0.7").transform((val) => parseFloat(val)),
    REQUEST_TIMEOUT: z.string().default("60000").transform((val) => parseInt(val)),
    
    // ============================================
    // 日志配置
    // ============================================
    LOG_LEVEL: z.enum(["DEBUG", "INFO", "WARN", "ERROR"]).default("INFO"),
    LOG_TO_FILE: z.string().default("true").transform((val) => val === "true"),
    
    // ============================================
    // 端口配置
    // ============================================
    API_PORT: z.string().default("8910").transform((val) => parseInt(val)),
    WEB_PORT: z.string().default("8911").transform((val) => parseInt(val)),
    
    // ============================================
    // 数据库配置
    // ============================================
    DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/personnel_db"),
    
    // PostgreSQL 连接池配置
    DB_POOL_MIN: z.string().default("2").transform((val) => parseInt(val)),
    DB_POOL_MAX: z.string().default("10").transform((val) => parseInt(val)),
    DB_IDLE_TIMEOUT: z.string().default("30000").transform((val) => parseInt(val)),
    DB_CONNECTION_TIMEOUT: z.string().default("5000").transform((val) => parseInt(val)),
    
    // ============================================
    // 会话管理配置
    // ============================================
    SESSION_TTL: z.string().default("1800000").transform((val) => parseInt(val)), // 30 分钟
    SESSION_CLEANUP_INTERVAL: z.string().default("300000").transform((val) => parseInt(val)), // 5 分钟
    SESSION_CLEANUP_BATCH_SIZE: z.string().default("100").transform((val) => parseInt(val)),
    
    // ============================================
    // 分布式锁配置
    // ============================================
    LOCK_TTL: z.string().default("30000").transform((val) => parseInt(val)), // 30 秒
    LOCK_CLEANUP_INTERVAL: z.string().default("60000").transform((val) => parseInt(val)), // 1 分钟
    
    // ============================================
    // 追踪系统配置
    // ============================================
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    TRACES_FILE_PATH: z.string().default("./logs/traces.jsonl"),
    TRACER_TYPE: z.enum(["local", "postgres", "langfuse"]).default("postgres"),
    
    // Langfuse 配置
    LANGFUSE_PUBLIC_KEY: z.string().optional(),
    LANGFUSE_SECRET_KEY: z.string().optional(),
    LANGFUSE_HOST: z.string().url().default("https://cloud.langfuse.com"),
    
    // ============================================
    // 工具和 MCP 服务配置
    // ============================================
    DB_TOOL_PATH: z.string().optional(),
    MCP_PERSONNEL_URL: z.string().url().default("http://localhost:8913"),
    MCP_PERSONNEL_PATH: z.string().optional(),
    
    // ============================================
    // 向量存储配置
    // ============================================
    LANCEDB_PATH: z.string().default("./data/lancedb"),
    LANCEDB_TABLE_NAME: z.string().default("knowledge_embeddings"),
    ENABLE_VECTOR_SEARCH: z.string().default("true").transform((val) => val === "true"),
    
    // 向量存储服务配置（用于集群部署）
    VECTOR_STORE_SERVICE_URL: z.string().url().optional(),
    
    // ============================================
    // Embedding 配置
    // ============================================
    EMBEDDING_PROVIDER: z.enum(["openai", "ollama"]).default("ollama"),
    EMBEDDING_MODEL: z.string().default("bge-m3"),
    OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
    OPENAI_API_KEY: z.string().optional(),
    
    // ============================================
    // Reranker 配置
    // ============================================
    ENABLE_RERANKER: z.string().default("true").transform((val) => val === "true"),
    RERANKER_MODEL: z.string().default("qllama/bge-reranker-v2-m3"),
    RERANKER_TOP_K: z.string().default("10").transform((val) => parseInt(val)),
    
    // ============================================
    // 技能系统配置
    // ============================================
    SKILLS_ENABLED: z.string().default("true").transform((val) => val === "true"),
    SKILLS_DIR: z.string().default("../../skills"),
    SKILLS_CACHE_TTL: z.string().default("3600").transform((val) => parseInt(val)), // 1 小时
    
    // ============================================
    // 知识库服务配置
    // ============================================
    KNOWLEDGE_SERVICE_URL: z.string().url().default("http://localhost:8912"),
    UPLOAD_DIR: z.string().default("./data/uploads"),
    MAX_FILE_SIZE: z.string().default("52428800").transform((val) => parseInt(val)), // 50MB
    
    // ============================================
    // 查询预处理配置
    // ============================================
    PREPROCESS_ENABLED: z.string().default("true").transform((val) => val === "true"),
    PREPROCESS_NORMALIZATION: z.string().default("true").transform((val) => val === "true"),
    PREPROCESS_EXPANSION: z.string().default("true").transform((val) => val === "true"),
    PREPROCESS_ENTITY_RECOGNITION: z.string().default("true").transform((val) => val === "true"),
    PREPROCESS_REWRITE: z.string().default("false").transform((val) => val === "true"),
    PREPROCESS_SPELL_CHECK: z.string().default("true").transform((val) => val === "true"),
    PREPROCESS_MAX_EXPANSIONS: z.string().default("3").transform((val) => parseInt(val)),
    PREPROCESS_ENTITY_WEIGHT_BOOST: z.string().default("1.5").transform((val) => parseFloat(val)),
    PREPROCESS_REWRITE_THRESHOLD: z.string().default("0.6").transform((val) => parseFloat(val)),
    PREPROCESS_CACHE_ENABLED: z.string().default("true").transform((val) => val === "true"),
    PREPROCESS_CACHE_TTL: z.string().default("3600").transform((val) => parseInt(val)),
    
    // ============================================
    // 优雅停机配置
    // ============================================
    SHUTDOWN_TIMEOUT: z.string().default("30000").transform((val) => parseInt(val)), // 30 秒
    SHUTDOWN_FORCE_TIMEOUT: z.string().default("5000").transform((val) => parseInt(val)), // 5 秒
});

const rawEnv = process.env;
export const config = configSchema.parse(rawEnv);

// 配置日志系统
const logLevelMap: Record<string, LogLevel> = {
    DEBUG: LogLevel.DEBUG,
    INFO: LogLevel.INFO,
    WARN: LogLevel.WARN,
    ERROR: LogLevel.ERROR,
};

export const logger = configureLogger(
    logLevelMap[config.LOG_LEVEL],
    config.LOG_TO_FILE
);
