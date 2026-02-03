/**
 * PostgreSQL 追踪器
 * 继承 LangChain BaseCallbackHandler，将追踪事件写入 PostgreSQL
 * 适用于生产环境，支持集群化部署
 */

import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import { randomUUID } from "node:crypto";
import { pool } from "../config/database";
import { getLocalISOTime } from "../utils/helpers";
import { logger } from "../config";
import type { TraceEvent, TraceEventType, TokenUsage } from "./types";

export class PostgresTracer extends BaseCallbackHandler {
    name = "postgres_tracer";
    private runStartTimes = new Map<string, number>();
    private runParentIds = new Map<string, string>(); // 存储 parentRunId
    private batchQueue: TraceEvent[] = [];
    private batchSize = 10;
    private flushInterval = 5000; // 5秒
    private flushTimer: NodeJS.Timeout | null = null;

    constructor(options?: { batchSize?: number; flushInterval?: number }) {
        super();
        if (options?.batchSize) this.batchSize = options.batchSize;
        if (options?.flushInterval) this.flushInterval = options.flushInterval;
        
        // 启动定时刷新
        this.startFlushTimer();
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
        if (parentRunId) {
            this.runParentIds.set(runId, parentRunId);
        }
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
        const parentRunId = this.runParentIds.get(runId);

        await this.log("llm_end", runId, {
            output: this.truncate(output?.generations?.[0]?.[0]?.text || "", 500),
            duration,
            tokenUsage,
            parentRunId,
        });
        
        // 清理 parentRunId
        this.runParentIds.delete(runId);
    }

    async handleLLMError(error: Error, runId: string): Promise<void> {
        const duration = this.getDuration(runId);
        const parentRunId = this.runParentIds.get(runId);
        
        await this.log("error", runId, {
            error: error.message,
            duration,
            parentRunId,
        });
        
        this.runParentIds.delete(runId);
    }

    // === Tool 级别事件 ===
    async handleToolStart(
        tool: { id?: string[] },
        input: string,
        runId: string,
        parentRunId?: string
    ): Promise<void> {
        this.runStartTimes.set(runId, Date.now());
        if (parentRunId) {
            this.runParentIds.set(runId, parentRunId);
        }
        await this.log("tool_start", runId, {
            name: tool.id?.join("/") || "unknown",
            input: this.truncate(input),
            parentRunId,
        });
    }

    async handleToolEnd(output: string, runId: string): Promise<void> {
        const duration = this.getDuration(runId);
        const parentRunId = this.runParentIds.get(runId);
        
        await this.log("tool_end", runId, {
            output: this.truncate(output),
            duration,
            parentRunId,
        });
        
        this.runParentIds.delete(runId);
    }

    async handleToolError(error: Error, runId: string): Promise<void> {
        const duration = this.getDuration(runId);
        const parentRunId = this.runParentIds.get(runId);
        
        await this.log("error", runId, {
            error: error.message,
            duration,
            parentRunId,
        });
        
        this.runParentIds.delete(runId);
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

        // 添加到批处理队列
        this.batchQueue.push(event);

        // 如果队列达到批次大小，立即刷新
        if (this.batchQueue.length >= this.batchSize) {
            await this.flush();
        }
    }

    /**
     * 批量写入追踪事件到数据库
     */
    private async flush(): Promise<void> {
        if (this.batchQueue.length === 0) return;

        const events = [...this.batchQueue];
        this.batchQueue = [];

        try {
            // 构建批量插入 SQL
            const values: any[] = [];
            const placeholders: string[] = [];
            
            events.forEach((event, index) => {
                const offset = index * 11;
                placeholders.push(
                    `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9}, $${offset + 10}, $${offset + 11})`
                );
                values.push(
                    event.id,
                    event.runId,
                    event.parentRunId || null,
                    event.type,
                    event.timestamp,
                    event.duration || null,
                    event.data.name || null,
                    event.data.input ? JSON.stringify(event.data.input) : null,
                    event.data.output ? JSON.stringify(event.data.output) : null,
                    event.data.tokenUsage ? JSON.stringify(event.data.tokenUsage) : null,
                    event.data.error || null
                );
            });

            const sql = `
                INSERT INTO trace_events (
                    id, run_id, parent_run_id, type, timestamp, duration, 
                    name, input, output, token_usage, error
                )
                VALUES ${placeholders.join(', ')}
            `;

            await pool.query(sql, values);
            
            logger.debug(`✅ 批量写入 ${events.length} 条追踪事件到 PostgreSQL`);
        } catch (error: any) {
            logger.error("❌ 写入追踪事件到 PostgreSQL 失败", {
                error: error.message,
                count: events.length,
            });
            
            // 错误容错：将失败的事件放回队列（最多重试一次）
            if (!events[0].data.metadata?.retried) {
                events.forEach(e => {
                    e.data.metadata = { ...e.data.metadata, retried: true };
                });
                this.batchQueue.unshift(...events);
            }
        }
    }

    /**
     * 启动定时刷新
     */
    private startFlushTimer(): void {
        this.flushTimer = setInterval(() => {
            this.flush().catch(err => {
                logger.error("定时刷新追踪事件失败", { error: err.message });
            });
        }, this.flushInterval);
    }

    /**
     * 停止定时刷新并刷新剩余事件
     */
    async shutdown(): Promise<void> {
        if (this.flushTimer) {
            clearInterval(this.flushTimer);
            this.flushTimer = null;
        }
        await this.flush();
        logger.info("PostgresTracer 已关闭");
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
