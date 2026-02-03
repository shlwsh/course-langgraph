/**
 * 健康检查服务测试
 * 验证增强的健康检查功能
 */

import { beforeEach, describe, expect, test } from 'bun:test';
import { HealthCheckService } from './health-check';

describe('HealthCheckService - 增强功能', () => {
    let healthCheckService: HealthCheckService;

    beforeEach(() => {
        healthCheckService = new HealthCheckService();
    });

    test('应该默认为健康状态', () => {
        expect(healthCheckService.isHealthy()).toBe(true);
    });

    test('setUnhealthy() 应该将状态设置为不健康', () => {
        healthCheckService.setUnhealthy();
        expect(healthCheckService.isHealthy()).toBe(false);
    });

    test('check() 在优雅停机时应该返回不健康状态', async () => {
        healthCheckService.setUnhealthy();

        const result = await healthCheckService.check();

        expect(result.status).toBe('unhealthy');
        expect(result.reason).toBe('服务正在关闭');
        expect(result.checks.postgres.status).toBe('rejected');
        expect(result.checks.vectorStore.status).toBe('rejected');
        expect(result.checks.shutdownStatus.status).toBe('rejected');
    });

    test('check() 应该返回时间戳', async () => {
        healthCheckService.setUnhealthy();

        const result = await healthCheckService.check();

        expect(result.timestamp).toBeDefined();
        expect(new Date(result.timestamp).getTime()).toBeGreaterThan(0);
    });

    test('check() 应该包含所有依赖项的检查结果', async () => {
        const result = await healthCheckService.check();

        expect(result.checks).toHaveProperty('postgres');
        expect(result.checks).toHaveProperty('vectorStore');
        expect(result.checks).toHaveProperty('shutdownStatus');
    });
});
