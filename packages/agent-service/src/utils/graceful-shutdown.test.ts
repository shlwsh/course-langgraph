/**
 * 优雅停机管理器单元测试
 */

import { beforeEach, describe, expect, test } from 'bun:test';
import { GracefulShutdownManager } from './graceful-shutdown';

describe('GracefulShutdownManager', () => {
    let manager: GracefulShutdownManager;

    beforeEach(() => {
        // 每个测试前创建新的管理器实例
        manager = new GracefulShutdownManager(5000); // 5秒超时用于测试
    });

    describe('请求注册和注销', () => {
        test('应该能够注册请求', () => {
            const requestId = 'test-request-1';
            manager.registerRequest(requestId);
            expect(manager.getActiveRequestCount()).toBe(1);
        });

        test('应该能够注销请求', () => {
            const requestId = 'test-request-1';
            manager.registerRequest(requestId);
            manager.unregisterRequest(requestId);
            expect(manager.getActiveRequestCount()).toBe(0);
        });

        test('应该能够注册多个请求', () => {
            manager.registerRequest('request-1');
            manager.registerRequest('request-2');
            manager.registerRequest('request-3');
            expect(manager.getActiveRequestCount()).toBe(3);
        });

        test('注销不存在的请求不应该报错', () => {
            expect(() => {
                manager.unregisterRequest('non-existent');
            }).not.toThrow();
            expect(manager.getActiveRequestCount()).toBe(0);
        });

        test('重复注册同一个请求ID应该只计数一次', () => {
            const requestId = 'test-request-1';
            manager.registerRequest(requestId);
            manager.registerRequest(requestId);
            expect(manager.getActiveRequestCount()).toBe(1);
        });
    });

    describe('停机状态检查', () => {
        test('初始状态应该不是停机状态', () => {
            expect(manager.isShutdown()).toBe(false);
        });

        test('停机状态下不应该接受新请求', () => {
            // 手动设置停机状态（通过私有属性访问）
            (manager as any).isShuttingDown = true;

            expect(() => {
                manager.registerRequest('test-request');
            }).toThrow('服务正在关闭，不接受新请求');
        });
    });

    describe('信号处理器', () => {
        test('应该能够设置信号处理器', () => {
            expect(() => {
                manager.setupSignalHandlers();
            }).not.toThrow();
        });

        test('重复设置信号处理器应该被忽略', () => {
            manager.setupSignalHandlers();
            manager.setupSignalHandlers();
            // 不应该抛出错误
            expect(true).toBe(true);
        });
    });

    describe('活跃请求计数', () => {
        test('应该正确返回活跃请求数量', () => {
            expect(manager.getActiveRequestCount()).toBe(0);

            manager.registerRequest('req-1');
            expect(manager.getActiveRequestCount()).toBe(1);

            manager.registerRequest('req-2');
            expect(manager.getActiveRequestCount()).toBe(2);

            manager.unregisterRequest('req-1');
            expect(manager.getActiveRequestCount()).toBe(1);

            manager.unregisterRequest('req-2');
            expect(manager.getActiveRequestCount()).toBe(0);
        });
    });

    describe('边界情况', () => {
        test('应该处理空字符串请求ID', () => {
            manager.registerRequest('');
            expect(manager.getActiveRequestCount()).toBe(1);
            manager.unregisterRequest('');
            expect(manager.getActiveRequestCount()).toBe(0);
        });

        test('应该处理特殊字符请求ID', () => {
            const specialId = 'req-!@#$%^&*()_+-=[]{}|;:,.<>?';
            manager.registerRequest(specialId);
            expect(manager.getActiveRequestCount()).toBe(1);
            manager.unregisterRequest(specialId);
            expect(manager.getActiveRequestCount()).toBe(0);
        });

        test('应该处理长请求ID', () => {
            const longId = 'a'.repeat(1000);
            manager.registerRequest(longId);
            expect(manager.getActiveRequestCount()).toBe(1);
            manager.unregisterRequest(longId);
            expect(manager.getActiveRequestCount()).toBe(0);
        });
    });
});
