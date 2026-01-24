/**
 * 追踪器工厂
 * 根据环境变量自动选择追踪后端：
 * - 开发环境 (NODE_ENV=development): 使用 LocalFileTracer
 * - 生产环境 (NODE_ENV=production): 使用 LangfuseHandler
 */

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import { LocalFileTracer } from "./local-file-tracer";
import { logger } from "../config";

let tracerInstance: BaseCallbackHandler | null = null;

/**
 * 获取追踪器实例（单例模式）
 */
export async function getTracer(): Promise<BaseCallbackHandler> {
    if (tracerInstance) return tracerInstance;

    const env = process.env.NODE_ENV || "development";
    const tracesPath = process.env.TRACES_FILE_PATH || "./logs/traces.jsonl";

    if (env === "production") {
        // 生产环境：尝试使用 Langfuse
        try {
            const { CallbackHandler: LangfuseHandler } = await import("langfuse-langchain");

            const publicKey = process.env.LANGFUSE_PUBLIC_KEY;
            const secretKey = process.env.LANGFUSE_SECRET_KEY;
            const baseUrl = process.env.LANGFUSE_HOST || "https://cloud.langfuse.com";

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
    } else {
        // 开发环境：使用本地文件追踪器
        tracerInstance = new LocalFileTracer(tracesPath);
        logger.info("📂 本地文件追踪器已启用", { path: tracesPath });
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
export function getTracerType(): "local" | "langfuse" | "none" {
    if (!tracerInstance) return "none";
    if (tracerInstance.name === "local_file_tracer") return "local";
    return "langfuse";
}
