/**
 * 追踪数据分析器
 * 读取 traces.jsonl 文件，提供各类统计分析功能
 */

import { readFile } from "node:fs/promises";
import type {
    TraceEvent,
    TokenUsage,
    TokenStats,
    LatencyStats,
    ErrorStats,
    TokenStats,
    LatencyStats,
    ErrorStats,
    NodeFlowStats,
    TraceSpan,
} from "../tracing/types";

export class TraceAnalyzer {
    private tracesPath: string;

    constructor(tracesPath = "./logs/traces.jsonl") {
        this.tracesPath = tracesPath;
    }

    /** 读取所有追踪事件 */
    async getAllTraces(): Promise<TraceEvent[]> {
        try {
            const content = await readFile(this.tracesPath, "utf-8");
            return content
                .trim()
                .split("\n")
                .filter(Boolean)
                .map((line: string) => JSON.parse(line) as TraceEvent);
        } catch {
            return [];
        }
    }

    /** 按 runId 分组获取完整调用链 */
    async getTracesByRun(): Promise<Map<string, TraceEvent[]>> {
        const traces = await this.getAllTraces();
        const grouped = new Map<string, TraceEvent[]>();

        for (const trace of traces) {
            const runTraces = grouped.get(trace.runId) || [];
            runTraces.push(trace);
            grouped.set(trace.runId, runTraces);
        }

        // 按时间排序
        for (const [, events] of grouped) {
            events.sort(
                (a, b) =>
                    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
            );
        }

        return grouped;
    }

    /** 构建追踪树 */
    async getTraceTrees(): Promise<TraceSpan[]> {
        const traces = await this.getAllTraces();
        const spanMap = new Map<string, TraceSpan>();
        const parentMap = new Map<string, string>(); // childId -> parentId

        // 1. 初始化所有 Span
        for (const event of traces) {
            if (!spanMap.has(event.runId)) {
                spanMap.set(event.runId, {
                    id: event.runId,
                    name: "unknown",
                    type: "unknown",
                    startTime: event.timestamp, // 默认取第一个事件的时间
                    status: "running",
                    children: [],
                });
            }

            const span = spanMap.get(event.runId)!;

            // 记录父子关系
            if (event.parentRunId && !parentMap.has(event.runId)) {
                parentMap.set(event.runId, event.parentRunId);
            }

            // 处理开始事件
            if (event.type.endsWith("_start")) {
                span.name = event.data.name || span.name;
                span.type = event.type.replace("_start", "");
                span.startTime = event.timestamp;
                span.input = event.data.input;
            }

            // 处理结束事件
            if (event.type.endsWith("_end")) {
                span.status = "success";
                span.endTime = event.timestamp;
                span.duration = event.duration;
                span.output = event.data.output;
                if (event.data.tokenUsage) {
                    span.tokenUsage = event.data.tokenUsage;
                }
            }

            // 处理错误事件
            if (event.type === "error") {
                span.status = "error";
                span.error = event.data.error;
                span.endTime = event.timestamp; // 错误发生时间作为结束时间
            }
        }

        // 2. 构建树结构
        const rootSpans: TraceSpan[] = [];

        for (const [id, span] of spanMap) {
            const parentId = parentMap.get(id);
            if (parentId && spanMap.has(parentId)) {
                const parent = spanMap.get(parentId)!;
                parent.children.push(span);
                // 按开始时间排序子节点
                parent.children.sort((a, b) =>
                    new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
                );
            } else {
                rootSpans.push(span);
            }
        }

        // 3. 结果排序（最新的在前）
        return rootSpans.sort((a, b) =>
            new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
        );
    }

    /** Token 使用统计 */
    async getTokenStats(): Promise<TokenStats> {
        const traces = await this.getAllTraces();
        const llmEndEvents = traces.filter((t) => t.type === "llm_end");

        const total: TokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
        const byModel: Record<string, TokenUsage> = {};
        const dailyMap = new Map<string, number>();

        for (const event of llmEndEvents) {
            const usage = event.data.tokenUsage;
            if (!usage) continue;

            // 累计总量
            total.promptTokens += usage.promptTokens;
            total.completionTokens += usage.completionTokens;
            total.totalTokens += usage.totalTokens;

            // 按模型统计
            const modelName = (event.data.name as string) || "unknown";
            if (!byModel[modelName]) {
                byModel[modelName] = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
            }
            byModel[modelName].promptTokens += usage.promptTokens;
            byModel[modelName].completionTokens += usage.completionTokens;
            byModel[modelName].totalTokens += usage.totalTokens;

            // 按天统计
            const date = event.timestamp.split("T")[0];
            dailyMap.set(date, (dailyMap.get(date) || 0) + usage.totalTokens);
        }

        const dailyTrend = Array.from(dailyMap.entries())
            .map(([date, tokens]) => ({ date, tokens }))
            .sort((a, b) => a.date.localeCompare(b.date));

        return { total, byModel, dailyTrend };
    }

    /** 延迟统计 */
    async getLatencyStats(): Promise<LatencyStats> {
        const traces = await this.getAllTraces();

        const graphDurations = traces
            .filter((t) => t.type === "graph_end" && t.duration)
            .map((t) => t.duration!);
        const llmDurations = traces
            .filter((t) => t.type === "llm_end" && t.duration)
            .map((t) => t.duration!);
        const toolDurations = traces
            .filter((t) => t.type === "tool_end" && t.duration)
            .map((t) => t.duration!);

        const avg = (arr: number[]) =>
            arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

        const percentile = (arr: number[], p: number) => {
            if (!arr.length) return 0;
            const sorted = [...arr].sort((a, b) => a - b);
            const idx = Math.ceil((sorted.length * p) / 100) - 1;
            return sorted[Math.max(0, idx)];
        };

        return {
            avgGraphLatency: Math.round(avg(graphDurations)),
            avgLLMLatency: Math.round(avg(llmDurations)),
            avgToolLatency: Math.round(avg(toolDurations)),
            percentiles: {
                p50: percentile(graphDurations, 50),
                p90: percentile(graphDurations, 90),
                p99: percentile(graphDurations, 99),
            },
        };
    }

    /** 错误统计 */
    async getErrorStats(): Promise<ErrorStats> {
        const traces = await this.getAllTraces();
        const errors = traces.filter((t) => t.type === "error");

        const errorsByType: Record<string, number> = {};
        for (const e of errors) {
            const errorMsg = (e.data.error as string) || "unknown";
            const key = errorMsg.slice(0, 50);
            errorsByType[key] = (errorsByType[key] || 0) + 1;
        }

        return {
            totalErrors: errors.length,
            errorsByType,
            recentErrors: errors.slice(-10).reverse(),
        };
    }

    /** 节点执行流统计 */
    async getNodeFlowStats(): Promise<NodeFlowStats> {
        const tracesByRun = await this.getTracesByRun();

        const nodeVisits: Record<string, number> = {};
        const nodeDurations: Record<string, number[]> = {};
        const flowPatterns = new Map<string, number>();

        for (const [, events] of tracesByRun) {
            const nodeNames: string[] = [];

            for (const event of events) {
                if (event.type === "graph_end" && event.data.name) {
                    const name = event.data.name as string;
                    nodeNames.push(name);
                    nodeVisits[name] = (nodeVisits[name] || 0) + 1;

                    if (event.duration) {
                        if (!nodeDurations[name]) nodeDurations[name] = [];
                        nodeDurations[name].push(event.duration);
                    }
                }
            }

            // 记录执行流模式
            if (nodeNames.length > 0) {
                const pattern = nodeNames.join(" → ");
                flowPatterns.set(pattern, (flowPatterns.get(pattern) || 0) + 1);
            }
        }

        const nodeAvgDuration: Record<string, number> = {};
        for (const [name, durations] of Object.entries(nodeDurations)) {
            nodeAvgDuration[name] = Math.round(
                durations.reduce((a, b) => a + b, 0) / durations.length
            );
        }

        return {
            nodeVisits,
            nodeAvgDuration,
            flowPatterns: Array.from(flowPatterns.entries())
                .map(([pattern, count]) => ({ pattern, count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 10),
        };
    }
}
