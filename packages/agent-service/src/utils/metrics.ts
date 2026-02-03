/**
 * Prometheus 指标模块
 * 
 * 提供系统运行时的关键指标，用于监控和可观测性
 */

import { Counter, Gauge, Histogram, Registry } from 'prom-client';

/**
 * Prometheus 注册表
 * 用于收集和暴露所有指标
 */
export const register = new Registry();

/**
 * 请求计数器
 * 记录系统接收的总请求数，按方法、路径和状态码分类
 */
export const requestCounter = new Counter({
    name: 'agent_requests_total',
    help: '总请求数',
    labelNames: ['method', 'path', 'status'],
    registers: [register],
});

/**
 * 请求延迟直方图
 * 记录请求处理时长的分布情况
 * buckets: [0.1, 0.5, 1, 2, 5, 10] 秒
 */
export const requestDuration = new Histogram({
    name: 'agent_request_duration_seconds',
    help: '请求处理时长（秒）',
    labelNames: ['method', 'path'],
    buckets: [0.1, 0.5, 1, 2, 5, 10],
    registers: [register],
});

/**
 * 活跃会话数量
 * 记录当前系统中活跃的会话数量
 */
export const activeSessions = new Gauge({
    name: 'agent_active_sessions',
    help: '当前活跃会话数',
    registers: [register],
});

/**
 * 分布式锁等待时间直方图
 * 记录获取分布式锁的等待时长分布
 * buckets: [0.01, 0.05, 0.1, 0.5, 1, 5] 秒
 */
export const lockWaitDuration = new Histogram({
    name: 'agent_lock_wait_duration_seconds',
    help: '分布式锁等待时长（秒）',
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
    registers: [register],
});

/**
 * 数据库连接池状态
 * 记录数据库连接池的使用情况
 */
export const dbPoolSize = new Gauge({
    name: 'agent_db_pool_size',
    help: '数据库连接池大小',
    labelNames: ['pool_type', 'state'],
    registers: [register],
});

/**
 * 技能缓存命中率
 * 记录技能缓存的命中和未命中次数
 */
export const skillCacheHits = new Counter({
    name: 'agent_skill_cache_hits_total',
    help: '技能缓存命中次数',
    labelNames: ['result'],
    registers: [register],
});

/**
 * 向量存储操作计数
 * 记录向量存储的操作次数和结果
 */
export const vectorStoreOperations = new Counter({
    name: 'agent_vector_store_operations_total',
    help: '向量存储操作次数',
    labelNames: ['operation', 'status'],
    registers: [register],
});

/**
 * 向量存储操作延迟
 * 记录向量存储操作的延迟分布
 */
export const vectorStoreLatency = new Histogram({
    name: 'agent_vector_store_latency_seconds',
    help: '向量存储操作延迟（秒）',
    labelNames: ['operation'],
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
    registers: [register],
});

/**
 * LLM 调用计数
 * 记录 LLM 调用次数和结果
 */
export const llmCalls = new Counter({
    name: 'agent_llm_calls_total',
    help: 'LLM 调用次数',
    labelNames: ['model', 'status'],
    registers: [register],
});

/**
 * LLM 调用延迟
 * 记录 LLM 调用的延迟分布
 */
export const llmLatency = new Histogram({
    name: 'agent_llm_latency_seconds',
    help: 'LLM 调用延迟（秒）',
    labelNames: ['model'],
    buckets: [0.5, 1, 2, 5, 10, 30, 60],
    registers: [register],
});

/**
 * Token 使用量
 * 记录 LLM 的 token 使用情况
 */
export const tokenUsage = new Counter({
    name: 'agent_token_usage_total',
    help: 'Token 使用总量',
    labelNames: ['model', 'type'],
    registers: [register],
});

/**
 * 错误计数
 * 记录系统中发生的错误次数
 */
export const errorCounter = new Counter({
    name: 'agent_errors_total',
    help: '错误总数',
    labelNames: ['type', 'component'],
    registers: [register],
});

/**
 * 优雅停机状态
 * 记录系统是否处于优雅停机状态
 */
export const shutdownStatus = new Gauge({
    name: 'agent_shutdown_status',
    help: '优雅停机状态（0=正常运行，1=正在关闭）',
    registers: [register],
});

/**
 * 工具函数：记录请求指标
 * 
 * @param method HTTP 方法
 * @param path 请求路径
 * @param statusCode HTTP 状态码
 * @param durationSeconds 请求处理时长（秒）
 */
export function recordRequest(
    method: string,
    path: string,
    statusCode: number,
    durationSeconds: number
): void {
    requestCounter.inc({ method, path, status: statusCode.toString() });
    requestDuration.observe({ method, path }, durationSeconds);
}

/**
 * 工具函数：记录锁等待时间
 * 
 * @param durationSeconds 等待时长（秒）
 */
export function recordLockWait(durationSeconds: number): void {
    lockWaitDuration.observe(durationSeconds);
}

/**
 * 工具函数：更新活跃会话数
 * 
 * @param count 当前活跃会话数
 */
export function updateActiveSessions(count: number): void {
    activeSessions.set(count);
}

/**
 * 工具函数：记录技能缓存结果
 * 
 * @param hit 是否命中缓存
 */
export function recordSkillCache(hit: boolean): void {
    skillCacheHits.inc({ result: hit ? 'hit' : 'miss' });
}

/**
 * 工具函数：记录向量存储操作
 * 
 * @param operation 操作类型（search, add, delete）
 * @param status 操作状态（success, error）
 * @param durationSeconds 操作时长（秒）
 */
export function recordVectorStoreOperation(
    operation: string,
    status: 'success' | 'error',
    durationSeconds?: number
): void {
    vectorStoreOperations.inc({ operation, status });
    if (durationSeconds !== undefined) {
        vectorStoreLatency.observe({ operation }, durationSeconds);
    }
}

/**
 * 工具函数：记录 LLM 调用
 * 
 * @param model 模型名称
 * @param status 调用状态（success, error）
 * @param durationSeconds 调用时长（秒）
 * @param tokens Token 使用情况
 */
export function recordLLMCall(
    model: string,
    status: 'success' | 'error',
    durationSeconds?: number,
    tokens?: { prompt: number; completion: number }
): void {
    llmCalls.inc({ model, status });

    if (durationSeconds !== undefined) {
        llmLatency.observe({ model }, durationSeconds);
    }

    if (tokens) {
        tokenUsage.inc({ model, type: 'prompt' }, tokens.prompt);
        tokenUsage.inc({ model, type: 'completion' }, tokens.completion);
    }
}

/**
 * 工具函数：记录错误
 * 
 * @param type 错误类型
 * @param component 发生错误的组件
 */
export function recordError(type: string, component: string): void {
    errorCounter.inc({ type, component });
}

/**
 * 工具函数：更新数据库连接池状态
 * 
 * @param poolType 连接池类型（postgres, redis）
 * @param total 总连接数
 * @param idle 空闲连接数
 * @param active 活跃连接数
 */
export function updateDbPoolStatus(
    poolType: string,
    total: number,
    idle: number,
    active: number
): void {
    dbPoolSize.set({ pool_type: poolType, state: 'total' }, total);
    dbPoolSize.set({ pool_type: poolType, state: 'idle' }, idle);
    dbPoolSize.set({ pool_type: poolType, state: 'active' }, active);
}

/**
 * 工具函数：设置优雅停机状态
 * 
 * @param isShuttingDown 是否正在关闭
 */
export function setShutdownStatus(isShuttingDown: boolean): void {
    shutdownStatus.set(isShuttingDown ? 1 : 0);
}

/**
 * 获取所有指标的 Prometheus 格式输出
 * 
 * @returns Prometheus 格式的指标文本
 */
export async function getMetrics(): Promise<string> {
    return register.metrics();
}

/**
 * 获取所有指标的 JSON 格式输出
 * 
 * @returns JSON 格式的指标数据
 */
export async function getMetricsJSON(): Promise<any> {
    const metrics = await register.getMetricsAsJSON();
    return metrics;
}
