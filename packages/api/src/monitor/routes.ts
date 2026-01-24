/**
 * 监控 API 路由
 * 提供追踪数据查询和统计分析接口
 */

import { Hono, Context } from "hono";
import { TraceAnalyzer } from "./analyzer";

const monitor = new Hono();
const analyzer = new TraceAnalyzer();

// 获取所有追踪（分页）
monitor.get("/traces", async (c: Context) => {
    const limit = parseInt(c.req.query("limit") || "50");
    const offset = parseInt(c.req.query("offset") || "0");

    const tracesByRun = await analyzer.getTracesByRun();
    const runIds = Array.from(tracesByRun.keys()).reverse();
    const paginatedIds = runIds.slice(offset, offset + limit);

    const traces = paginatedIds.map((runId) => ({
        runId,
        events: tracesByRun.get(runId),
    }));

    return c.json({
        status: "success",
        data: {
            traces,
            total: runIds.length,
            limit,
            offset,
        },
    });
});

// Token 统计
monitor.get("/stats/tokens", async (c: Context) => {
    const stats = await analyzer.getTokenStats();
    return c.json({ status: "success", data: stats });
});

// 延迟统计
monitor.get("/stats/latency", async (c: Context) => {
    const stats = await analyzer.getLatencyStats();
    return c.json({ status: "success", data: stats });
});

// 错误统计
monitor.get("/stats/errors", async (c: Context) => {
    const stats = await analyzer.getErrorStats();
    return c.json({ status: "success", data: stats });
});

// 节点流统计
monitor.get("/stats/nodes", async (c: Context) => {
    const stats = await analyzer.getNodeFlowStats();
    return c.json({ status: "success", data: stats });
});

// 综合概览
monitor.get("/overview", async (c: Context) => {
    const [tokens, latency, errors, nodes] = await Promise.all([
        analyzer.getTokenStats(),
        analyzer.getLatencyStats(),
        analyzer.getErrorStats(),
        analyzer.getNodeFlowStats(),
    ]);

    const tracesByRun = await analyzer.getTracesByRun();

    return c.json({
        status: "success",
        data: {
            summary: {
                totalRuns: tracesByRun.size,
                totalTokens: tokens.total.totalTokens,
                totalErrors: errors.totalErrors,
                avgLatency: latency.avgGraphLatency,
            },
            tokens,
            latency,
            errors,
            nodes,
        },
    });
});

export { monitor };
