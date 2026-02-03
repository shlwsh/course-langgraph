import * as dotenv from "dotenv";
import * as path from "path";
import { z } from "zod";
import { AVAILABLE_MODELS, isValidModel } from "../utils/helpers";
import { LogLevel, configureLogger } from "../utils/logger";

// 加载根目录 .env
dotenv.config({ path: path.join(__dirname, "../../../../.env") });

const configSchema = z.object({
    DASHSCOPE_API_KEY: z.string().min(1, "DASHSCOPE_API_KEY 是必需的"),
    DASHSCOPE_BASE_URL: z.string().url().default("https://dashscope.aliyuncs.com/compatible-mode/v1"),
    DASHSCOPE_MODEL: z.string().default("deepseek-v3").refine(
        (model) => isValidModel(model),
        (model) => ({ message: `模型 "${model}" 不在可用列表中。可用模型: ${AVAILABLE_MODELS.join(", ")}` })
    ),
    LLM_TEMPERATURE: z.string().default("0.7").transform((val) => parseFloat(val)),
    REQUEST_TIMEOUT: z.string().default("60000").transform((val) => parseInt(val)),
    LOG_LEVEL: z.enum(["DEBUG", "INFO", "WARN", "ERROR"]).default("INFO"),
    LOG_TO_FILE: z.string().default("true").transform((val) => val === "true"),
    API_PORT: z.string().default("8910").transform((val) => parseInt(val)),
    WEB_PORT: z.string().default("8911").transform((val) => parseInt(val)),
    // 追踪系统配置
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    TRACES_FILE_PATH: z.string().default("./logs/traces.jsonl"),
    // Langfuse 配置
    LANGFUSE_PUBLIC_KEY: z.string().optional(),
    LANGFUSE_SECRET_KEY: z.string().optional(),
    LANGFUSE_HOST: z.string().url().default("https://cloud.langfuse.com"),
    // 工具和 MCP 服务
    DB_TOOL_PATH: z.string().optional(),
    MCP_PERSONNEL_URL: z.string().url().default("http://localhost:8913"),
    MCP_PERSONNEL_PATH: z.string().optional(),
    // Embedding 配置
    EMBEDDING_PROVIDER: z.enum(["openai", "ollama"]).default("ollama"),
    EMBEDDING_MODEL: z.string().default("bge-m3"),
    OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
    OPENAI_API_KEY: z.string().optional(),
    ENABLE_VECTOR_SEARCH: z.string().default("true").transform((val) => val === "true"),
    // Reranker 配置
    ENABLE_RERANKER: z.string().default("true").transform((val) => val === "true"),
    RERANKER_MODEL: z.string().default("qllama/bge-reranker-v2-m3"),
    RERANKER_TOP_K: z.string().default("10").transform((val) => parseInt(val)),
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
