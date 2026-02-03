/**
 * 追踪系统类型定义
 * 定义追踪事件、事件类型和 Token 使用量的数据结构
 */

/** 事件类型枚举 */
export type TraceEventType =
    | "graph_start"   // StateGraph 开始
    | "graph_end"     // StateGraph 结束
    | "node_start"    // 节点开始
    | "node_end"      // 节点结束
    | "llm_start"     // LLM 调用开始
    | "llm_end"       // LLM 调用结束
    | "tool_start"    // 工具调用开始
    | "tool_end"      // 工具调用结束
    | "error";        // 错误事件

/** Token 使用量 */
export interface TokenUsage {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
}

/** 事件数据 */
export interface TraceEventData {
    name?: string;                    // 节点/工具/模型名称
    input?: unknown;                  // 输入数据
    output?: unknown;                 // 输出数据
    tokenUsage?: TokenUsage;          // Token 使用量
    error?: string;                   // 错误信息
    metadata?: Record<string, unknown>; // 额外元数据
}

/** 单条追踪事件 */
export interface TraceEvent {
    id: string;               // 事件唯一ID
    runId: string;            // 本次运行ID (对应一次完整Agent调用)
    parentRunId?: string;     // 父运行ID (用于嵌套调用)
    type: TraceEventType;     // 事件类型
    timestamp: string;        // ISO 时间戳
    duration?: number;        // 执行耗时 (ms)
    data: TraceEventData;     // 事件数据
}

/** 追踪树节点 (Span) */
export interface TraceSpan {
    id: string;              // runId
    name: string;            // 节点/工具名称
    type: string;            // llm, chain, tool
    startTime: string;       // ISO 时间戳
    endTime?: string;        // ISO 时间戳
    duration?: number;       // 毫秒
    status: "running" | "success" | "error";
    input?: unknown;
    output?: unknown;
    error?: string;
    tokenUsage?: TokenUsage;
    children: TraceSpan[];   // 子节点
}

/** 追踪统计概览 */
export interface TraceStats {
    totalRuns: number;
    totalTokens: number;
    totalErrors: number;
    avgLatency: number;
}

/** Token 统计结果 */
export interface TokenStats {
    total: TokenUsage;
    byModel: Record<string, TokenUsage>;
    dailyTrend: Array<{ date: string; tokens: number }>;
}

/** 延迟统计结果 */
export interface LatencyStats {
    avgGraphLatency: number;
    avgLLMLatency: number;
    avgToolLatency: number;
    percentiles: {
        p50: number;
        p90: number;
        p99: number;
    };
}

/** 错误统计结果 */
export interface ErrorStats {
    totalErrors: number;
    errorsByType: Record<string, number>;
    recentErrors: TraceEvent[];
}

/** 节点流统计结果 */
export interface NodeFlowStats {
    nodeVisits: Record<string, number>;
    nodeAvgDuration: Record<string, number>;
    flowPatterns: Array<{ pattern: string; count: number }>;
}
