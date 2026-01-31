/**
 * 知识库日志上下文管理
 * 使用 AsyncLocalStorage 实现请求级别的上下文传递
 */

import { AsyncLocalStorage } from 'async_hooks';

/**
 * 日志上下文接口
 */
export interface LogContext {
    requestId?: string;
    userId?: string;
    datasetId?: string;
    documentId?: string;
    operation?: string;
    metadata?: Record<string, any>;
}

/**
 * AsyncLocalStorage 实例
 */
const asyncLocalStorage = new AsyncLocalStorage<LogContext>();

/**
 * 在指定上下文中执行函数
 * @param context 日志上下文
 * @param fn 要执行的函数
 * @returns 函数执行结果
 */
export function withContext<T>(
    context: LogContext,
    fn: () => Promise<T>
): Promise<T> {
    return asyncLocalStorage.run(context, fn);
}

/**
 * 获取当前上下文
 * @returns 当前日志上下文，如果不存在则返回 undefined
 */
export function getContext(): LogContext | undefined {
    return asyncLocalStorage.getStore();
}

/**
 * 更新当前上下文
 * @param updates 要更新的上下文字段
 */
export function updateContext(updates: Partial<LogContext>): void {
    const current = asyncLocalStorage.getStore();
    if (current) {
        Object.assign(current, updates);
    }
}

/**
 * 生成唯一的请求 ID
 * @returns 请求 ID
 */
export function generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}
