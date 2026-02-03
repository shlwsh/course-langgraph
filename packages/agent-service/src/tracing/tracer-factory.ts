/**
 * 追踪器工厂
 * 根据环境变量自动选择追踪后端：
 * - TRACER_TYPE=postgres: 使用 PostgresTracer（推荐用于生产环境）
 * - TRACER_TYPE=langfuse: 使用 LangfuseHandler
 * - TRACER_TYPE=local 或未设置: 使用 LocalFileTracer（默认）
 */

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import { LocalFileTracer } from "./local-file-tracer";
import { PostgresTracer } from "./postgres-tracer";
import { logger, config } from "../config";

let tracerInstance: BaseCallbackHandler | null = null;

/**
 * 获取追踪器实例（单例模式）
 */
export async function getTracer(): Promise<BaseCallbackHandler> {
    if (tracerInstance) return tracerInstance;

    const tracerType = process.env.TRACER_TYPE || "local";
    const tracesPath = config.TRACES_FILE_PATH;

    switch (tracerType) {
        case "postgres":
            // PostgreSQL 追踪器（推荐用于生产环境）
            try {
                tracerInstance = new PostgresTracer({
                    batchSize: parseInt(process.env.TRACER_BATCH_SIZE || "10"),
                    flushInterval: parseInt(process.env.TRACER_FLUSH_INTERVAL || "5000"),
                });
                logger.info("🗄️ PostgreSQL 追踪器已启用", {
                    batchSize: process.env.TRACER_BATCH_SIZE || 10,
                    flushInterval: process.env.TRACER_FLUSH_INTERVAL || 5000,
                });
            } catch (error: unknown) {
                const errMsg = error instanceof Error ? error.message : String(error);
                logger.warn("PostgreSQL 追踪器初始化失败，回退到本地追踪器", { error: errMsg });
                tracerInstance = new LocalFileTracer(tracesPath);
            }
            break;

        case "langfuse":
            // Langfuse 追踪器
            try {
                const { CallbackHandler: LangfuseHandler } = await import("langfuse-langchain");

                const publicKey = config.LANGFUSE_PUBLIC_KEY;
                const secretKey = config.LANGFUSE_SECRET_KEY;
                const baseUrl = config.LANGFUSE_HOST;

                if (!publicKey || !secretKey) {
                    throw new Error("LANGFUSE_PUBLIC_KEY 或 LANGFUSE_SECRET_KEY 未配置");
                }

                tracerInstance = new LangfuseHandler({
                    publicKey,
                    secretKey,
                    baseUrl,
                });

                logger.info("🔌 Langfuse 追踪器已连接", { host: baseUrl });
            } catch (error: unknown) {
                const errMsg = error instanceof Error ? error.message : String(error);
                logger.warn("Langfuse 初始化失败，回退到本地追踪器", { error: errMsg });
                tracerInstance = new LocalFileTracer(tracesPath);
            }
            break;

        case "local":
        default:
            // 本地文件追踪器（默认）
            tracerInstance = new LocalFileTracer(tracesPath);
            logger.info("📂 本地文件追踪器已启用", { path: tracesPath });
            break;
    }

    return tracerInstance!;
}

/**
 * 重置追踪器实例（用于测试）
 */
export function resetTracer(): void {
    tracerInstance = null;
}

/**
 * 获取当前追踪器类型
 */
export function getTracerType(): "local" | "postgres" | "langfuse" | "none" {
    if (!tracerInstance) return "none";
    if (tracerInstance.name === "local_file_tracer") return "local";
    if (tracerInstance.name === "postgres_tracer") return "postgres";
    return "langfuse";
}

/**
 * 关闭追踪器（用于优雅停机）
 */
export async function shutdownTracer(): Promise<void> {
    if (tracerInstance && tracerInstance instanceof PostgresTracer) {
        await tracerInstance.shutdown();
    }
    tracerInstance = null;
}
