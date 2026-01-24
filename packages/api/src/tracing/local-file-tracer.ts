/**
 * 本地文件追踪器
 * 继承 LangChain BaseCallbackHandler，将追踪事件写入本地 JSONL 文件
 * 适用于开发环境，无需外部依赖
 */

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { getLocalISOTime } from "../utils/helpers";
import type { TraceEvent, TraceEventType, TokenUsage } from "./types";

export class LocalFileTracer extends BaseCallbackHandler {
    name = "local_file_tracer";
    private filePath: string;
    private runStartTimes = new Map<string, number>();

    constructor(filePath = "./logs/traces.jsonl") {
        super();
        this.filePath = filePath;
    }

    // === Chain/Graph 级别事件 ===
    async handleChainStart(
        chain: { id?: string[] },
        inputs: Record<string, unknown>,
        runId: string,
        parentRunId?: string
    ): Promise<void> {
        this.runStartTimes.set(runId, Date.now());
        await this.log("graph_start", runId, {
            name: chain.id?.join("/") || "unknown",
            input: this.truncate(inputs),
            parentRunId,
        });
    }

    async handleChainEnd(
        outputs: Record<string, unknown>,
        runId: string
    ): Promise<void> {
        const duration = this.getDuration(runId);
        await this.log("graph_end", runId, {
            output: this.truncate(outputs),
            duration,
        });
    }

    async handleChainError(error: Error, runId: string): Promise<void> {
        const duration = this.getDuration(runId);
        await this.log("error", runId, {
            error: error.message,
            duration,
        });
    }

    // === LLM 级别事件 ===
    async handleLLMStart(
        llm: { id?: string[] },
        prompts: string[],
        runId: string,
        parentRunId?: string
    ): Promise<void> {
        this.runStartTimes.set(runId, Date.now());
        await this.log("llm_start", runId, {
            name: llm.id?.join("/") || "unknown",
            input: prompts.map((p) => this.truncate(p, 500)),
            parentRunId,
        });
    }

    async handleLLMEnd(
        output: { llmOutput?: { tokenUsage?: TokenUsage; usage?: TokenUsage }; generations?: Array<Array<{ text: string }>> },
        runId: string
    ): Promise<void> {
        const duration = this.getDuration(runId);
        const tokenUsage = this.extractTokenUsage(output);

        await this.log("llm_end", runId, {
            output: this.truncate(output?.generations?.[0]?.[0]?.text || "", 500),
            duration,
            tokenUsage,
        });
    }

    async handleLLMError(error: Error, runId: string): Promise<void> {
        const duration = this.getDuration(runId);
        await this.log("error", runId, {
            error: error.message,
            duration,
        });
    }

    // === Tool 级别事件 ===
    async handleToolStart(
        tool: { id?: string[] },
        input: string,
        runId: string,
        parentRunId?: string
    ): Promise<void> {
        this.runStartTimes.set(runId, Date.now());
        await this.log("tool_start", runId, {
            name: tool.id?.join("/") || "unknown",
            input: this.truncate(input),
            parentRunId,
        });
    }

    async handleToolEnd(output: string, runId: string): Promise<void> {
        const duration = this.getDuration(runId);
        await this.log("tool_end", runId, {
            output: this.truncate(output),
            duration,
        });
    }

    async handleToolError(error: Error, runId: string): Promise<void> {
        const duration = this.getDuration(runId);
        await this.log("error", runId, {
            error: error.message,
            duration,
        });
    }

    // === 内部工具方法 ===
    private async log(
        type: TraceEventType,
        runId: string,
        data: {
            name?: string;
            input?: unknown;
            output?: unknown;
            tokenUsage?: TokenUsage;
            error?: string;
            parentRunId?: string;
            duration?: number;
        }
    ): Promise<void> {
        const event: TraceEvent = {
            id: randomUUID(),
            runId,
            parentRunId: data.parentRunId,
            type,
            timestamp: getLocalISOTime(),
            duration: data.duration,
            data: {
                name: data.name,
                input: data.input,
                output: data.output,
                tokenUsage: data.tokenUsage,
                error: data.error,
            },
        };

        try {
            // 确保目录存在
            await mkdir(dirname(this.filePath), { recursive: true });
            // 追加写入 JSONL
            await appendFile(this.filePath, JSON.stringify(event) + "\n");
        } catch (err) {
            console.error("[LocalFileTracer] 写入追踪日志失败:", err);
        }
    }

    private getDuration(runId: string): number | undefined {
        const startTime = this.runStartTimes.get(runId);
        if (startTime) {
            this.runStartTimes.delete(runId);
            return Date.now() - startTime;
        }
        return undefined;
    }

    private extractTokenUsage(output: {
        llmOutput?: { tokenUsage?: TokenUsage; usage?: TokenUsage };
    }): TokenUsage | undefined {
        const usage = output?.llmOutput?.tokenUsage || output?.llmOutput?.usage;
        if (usage) {
            return {
                promptTokens: (usage as any).prompt_tokens || usage.promptTokens || 0,
                completionTokens: (usage as any).completion_tokens || usage.completionTokens || 0,
                totalTokens: (usage as any).total_tokens || usage.totalTokens || 0,
            };
        }
        return undefined;
    }

    private truncate(data: unknown, maxLength = 1000): unknown {
        if (data === null || data === undefined) return data;
        const str = typeof data === "string" ? data : JSON.stringify(data);
        if (str && str.length > maxLength) {
            return str.slice(0, maxLength) + "...[truncated]";
        }
        return data;
    }
}
