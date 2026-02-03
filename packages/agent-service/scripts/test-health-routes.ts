/**
 * 健康检查路由测试脚本
 * 测试 /health/liveness 和 /health/readiness 接口
 */

import { logger } from '../src/config';

const API_PORT = process.env.API_PORT || '8911';
const BASE_URL = `http://localhost:${API_PORT}`;

async function testHealthRoutes() {
    logger.info('开始测试健康检查路由...');

    const tests = [
        {
            name: '存活探针 (Liveness)',
            url: `${BASE_URL}/health/liveness`,
            expectedStatus: 200,
        },
        {
            name: '就绪探针 (Readiness)',
            url: `${BASE_URL}/health/readiness`,
            expectedStatus: [200, 503], // 可能健康或不健康
        },
        {
            name: '通用健康检查',
            url: `${BASE_URL}/health`,
            expectedStatus: [200, 503],
        },
    ];

    let passed = 0;
    let failed = 0;

    for (const test of tests) {
        try {
            logger.info(`测试: ${test.name}`, { url: test.url });

            const response = await fetch(test.url);
            const data = await response.json();

            const expectedStatuses = Array.isArray(test.expectedStatus)
                ? test.expectedStatus
                : [test.expectedStatus];

            if (expectedStatuses.includes(response.status)) {
                logger.info(`✓ ${test.name} 测试通过`, {
                    status: response.status,
                    data
                });
                passed++;
            } else {
                logger.error(`✗ ${test.name} 测试失败`, {
                    expected: test.expectedStatus,
                    actual: response.status,
                    data
                });
                failed++;
            }

        } catch (error: any) {
            logger.error(`✗ ${test.name} 测试异常`, { error: error.message });
            failed++;
        }
    }

    logger.info('测试完成', { passed, failed, total: tests.length });

    return failed === 0;
}

// 主函数
async function main() {
    try {
        // 等待服务启动
        logger.info('等待服务启动...');
        await new Promise(resolve => setTimeout(resolve, 2000));

        const success = await testHealthRoutes();
        process.exit(success ? 0 : 1);

    } catch (error: any) {
        logger.error('测试失败', { error: error.message });
        process.exit(1);
    }
}

main();
