import { logger as baseLogger } from '../../utils/logger';

/**
 * 性能监控工具
 * 提供性能指标收集和监控装饰器
 */


/**
 * 性能指标接口
 */
export interface PerformanceMetrics {
    startTime: number;
    endTime?: number;
    duration?: number;
    memoryUsage?: NodeJS.MemoryUsage;
}

/**
 * 性能计时器类
 */
export class PerformanceTimer {
    private timers: Map<string, PerformanceMetrics> = new Map();

    /**
     * 开始计时
     * @param operation 操作名称
     */
    start(operation: string): void {
        this.timers.set(operation, {
            startTime: Date.now(),
            memoryUsage: process.memoryUsage(),
        });
    }

    /**
     * 结束计时
     * @param operation 操作名称
     * @returns 性能指标
     */
    end(operation: string): PerformanceMetrics {
        const metrics = this.timers.get(operation);
        if (!metrics) {
            return {
                startTime: Date.now(),
                endTime: Date.now(),
                duration: 0,
            };
        }

        const endTime = Date.now();
        const duration = endTime - metrics.startTime;
        const endMemory = process.memoryUsage();

        const result: PerformanceMetrics = {
            ...metrics,
            endTime,
            duration,
            memoryUsage: {
                rss: endMemory.rss - (metrics.memoryUsage?.rss || 0),
                heapTotal: endMemory.heapTotal - (metrics.memoryUsage?.heapTotal || 0),
                heapUsed: endMemory.heapUsed - (metrics.memoryUsage?.heapUsed || 0),
                external: endMemory.external - (metrics.memoryUsage?.external || 0),
                arrayBuffers: endMemory.arrayBuffers - (metrics.memoryUsage?.arrayBuffers || 0),
            },
        };

        this.timers.delete(operation);
        return result;
    }

    /**
     * 获取所有计时器
     * @returns 所有性能指标
     */
    getAll(): Map<string, PerformanceMetrics> {
        return new Map(this.timers);
    }

    /**
     * 清除所有计时器
     */
    clear(): void {
        this.timers.clear();
    }
}

/**
 * 性能监控装饰器
 * 自动记录方法执行时间和性能指标
 * @param operation 操作名称
 */
export function Monitor(operation?: string) {
    return function (
        target: any,
        propertyKey: string,
        descriptor: PropertyDescriptor
    ) {
        const originalMethod = descriptor.value;
        const opName = operation || `${target.constructor.name}.${propertyKey}`;

        descriptor.value = async function (...args: any[]) {
            const logger = baseLogger;
            logger.startTimer(opName);

            try {
                const result = await originalMethod.apply(this, args);
                const metrics = logger.endTimer(opName);
                logger.logMetrics(opName, metrics);
                return result;
            } catch (error) {
                logger.endTimer(opName);
                throw error;
            }
        };

        return descriptor;
    };
}

/**
 * 格式化性能指标为可读字符串
 * @param metrics 性能指标
 * @returns 格式化后的字符串
 */
export function formatMetrics(metrics: PerformanceMetrics): string {
    const parts: string[] = [];

    if (metrics.duration !== undefined) {
        parts.push(`${metrics.duration}ms`);
    }

    if (metrics.memoryUsage) {
        const heapMB = (metrics.memoryUsage.heapUsed / 1024 / 1024).toFixed(2);
        parts.push(`heap: ${heapMB}MB`);
    }

    return parts.join(', ');
}
