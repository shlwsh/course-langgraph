
import { z } from "zod";
import { AVAILABLE_MODELS, isValidModel } from "../utils/helpers";
import { LogLevel, configureLogger } from "../utils/logger";

const configSchema = z.object({
    DASHSCOPE_API_KEY: z.string().min(1, "DASHSCOPE_API_KEY 是必需的"),
    DASHSCOPE_BASE_URL: z.string().url().default("https://dashscope.aliyuncs.com/compatible-mode/v1"),
    DASHSCOPE_MODEL: z.string().default("deepseek-v3").refine(
        (model) => isValidModel(model),
        (model) => ({ message: `模型 "${model}" 不在可用列表中。可用模型: ${AVAILABLE_MODELS.join(", ")}` })
    ),
    LLM_TEMPERATURE: z.string().transform((val) => parseFloat(val)).default("0.7"),
    REQUEST_TIMEOUT: z.string().transform((val) => parseInt(val)).default("60000"),
    LOG_LEVEL: z.enum(["DEBUG", "INFO", "WARN", "ERROR"]).default("INFO"),
    LOG_TO_FILE: z.string().transform((val) => val === "true").default("true"),
    API_PORT: z.string().transform((val) => parseInt(val)).default("3000"),
    WEB_PORT: z.string().transform((val) => parseInt(val)).default("5173"),
});

export const config = configSchema.parse(process.env);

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
