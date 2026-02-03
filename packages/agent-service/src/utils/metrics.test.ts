/**
 * Prometheus 指标模块测试
 */

import { beforeEach, describe, expect, it } from 'bun:test';
import {
    getMetrics,
    getMetricsJSON,
    recordError,
    recordLLMCall,
    recordLockWait,
    recordRequest,
    recordSkillCache,
    recordVectorStoreOperation,
    register,
    updateActiveSessions
} from './metrics';

describe('Prometheus 指标模块', () => {
    beforeEach(() => {
        // 重置所有指标
        register.resetMetrics();
    });

    it('应该正确记录请求指标', async () => {
        // 记录几个请求
        recordRequest('GET', '/api/chat', 200, 0.5);
        recordRequest('POST', '/api/chat', 200, 1.2);
        recordRequest('GET', '/api/chat', 500, 0.3);

        // 获取指标
        const metrics = await getMetrics();

        // 验证指标包含预期内容
        expect(metrics).toContain('agent_requests_total');
        expect(metrics).toContain('agent_request_duration_seconds');
        expect(metrics).toContain('method="GET"');
        expect(metrics).toContain('path="/api/chat"');
        expect(metrics).toContain('status="200"');
    });

    it('应该正确记录锁等待时间', async () => {
        // 记录锁等待时间
        recordLockWait(0.05);
        recordLockWait(0.1);
        recordLockWait(0.5);

        const metrics = await getMetrics();

        // 验证指标包含预期内容
        expect(metrics).toContain('agent_lock_wait_duration_seconds');
    });

    it('应该正确更新活跃会话数', async () => {
        // 更新活跃会话数
        updateActiveSessions(10);

        const metrics = await getMetrics();

        // 验证指标包含预期内容
        expect(metrics).toContain('agent_active_sessions');
        expect(metrics).toContain('10');
    });

    it('应该正确记录技能缓存结果', async () => {
        // 记录缓存命中和未命中
        recordSkillCache(true);
        recordSkillCache(true);
        recordSkillCache(false);

        const metrics = await getMetrics();

        // 验证指标包含预期内容
        expect(metrics).toContain('agent_skill_cache_hits_total');
        expect(metrics).toContain('result="hit"');
        expect(metrics).toContain('result="miss"');
    });

    it('应该正确记录向量存储操作', async () => {
        // 记录向量存储操作
        recordVectorStoreOperation('search', 'success', 0.2);
        recordVectorStoreOperation('add', 'success', 0.5);
        recordVectorStoreOperation('search', 'error');

        const metrics = await getMetrics();

        // 验证指标包含预期内容
        expect(metrics).toContain('agent_vector_store_operations_total');
        expect(metrics).toContain('agent_vector_store_latency_seconds');
        expect(metrics).toContain('operation="search"');
        expect(metrics).toContain('status="success"');
    });

    it('应该正确记录 LLM 调用', async () => {
        // 记录 LLM 调用
        recordLLMCall('gpt-4', 'success', 2.5, { prompt: 100, completion: 50 });
        recordLLMCall('gpt-3.5-turbo', 'error', 1.0);

        const metrics = await getMetrics();

        // 验证指标包含预期内容
        expect(metrics).toContain('agent_llm_calls_total');
        expect(metrics).toContain('agent_llm_latency_seconds');
        expect(metrics).toContain('agent_token_usage_total');
        expect(metrics).toContain('model="gpt-4"');
        expect(metrics).toContain('type="prompt"');
        expect(metrics).toContain('type="completion"');
    });

    it('应该正确记录错误', async () => {
        // 记录错误
        recordError('database_error', 'checkpointer');
        recordError('network_error', 'vector_store');

        const metrics = await getMetrics();

        // 验证指标包含预期内容
        expect(metrics).toContain('agent_errors_total');
        expect(metrics).toContain('type="database_error"');
        expect(metrics).toContain('component="checkpointer"');
    });

    it('应该能够导出 JSON 格式的指标', async () => {
        // 记录一些指标
        recordRequest('GET', '/api/health', 200, 0.1);
        updateActiveSessions(5);

        // 获取 JSON 格式的指标
        const metricsJSON = await getMetricsJSON();

        // 验证 JSON 格式
        expect(Array.isArray(metricsJSON)).toBe(true);
        expect(metricsJSON.length).toBeGreaterThan(0);

        // 验证包含预期的指标
        const metricNames = metricsJSON.map((m: any) => m.name);
        expect(metricNames).toContain('agent_requests_total');
        expect(metricNames).toContain('agent_active_sessions');
    });

    it('应该正确使用 buckets 配置', async () => {
        // 记录不同范围的延迟
        recordRequest('GET', '/api/chat', 200, 0.05); // 小于 0.1
        recordRequest('GET', '/api/chat', 200, 0.3);  // 在 0.1-0.5 之间
        recordRequest('GET', '/api/chat', 200, 0.8);  // 在 0.5-1 之间
        recordRequest('GET', '/api/chat', 200, 3.0);  // 在 2-5 之间

        const metrics = await getMetrics();

        // 验证 histogram 包含 bucket 信息
        expect(metrics).toContain('agent_request_duration_seconds_bucket');
        expect(metrics).toContain('le="0.1"');
        expect(metrics).toContain('le="0.5"');
        expect(metrics).toContain('le="1"');
        expect(metrics).toContain('le="5"');
    });
});
