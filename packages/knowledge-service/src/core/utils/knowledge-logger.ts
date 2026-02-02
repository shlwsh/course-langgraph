/**
 * 知识库专用日志记录器
 * 扩展基础 Logger，提供知识库特定的日志功能
 */

import { logger } from '../../config/index';
import { getContext, updateContext, type LogContext } from './context';
import { PerformanceTimer, formatMetrics, type PerformanceMetrics } from './performance';

/**
 * 日志级别枚举
 */
export enum LogLevel {
    DEBUG = 'debug',
    INFO = 'info',
    WARN = 'warn',
    ERROR = 'error',
}

/**
 * 知识库日志记录器类
 */
export class KnowledgeLogger {
    private context: LogContext = {};
    private timer: PerformanceTimer = new PerformanceTimer();

    /**
     * 设置日志上下文
     * @param context 上下文信息
     */
    setContext(context: Partial<LogContext>): void {
        this.context = { ...this.context, ...context };
        updateContext(context);
    }

    /**
     * 获取当前上下文
     * @returns 当前上下文
     */
    getContext(): LogContext {
        const asyncContext = getContext();
        return { ...this.context, ...asyncContext };
    }

    /**
     * 格式化日志消息，添加上下文信息
     * @param message 日志消息
     * @param data 附加数据
     * @returns 格式化后的数据
     */
    private formatWithContext(message: string, data?: any): any {
        const ctx = this.getContext();
        const contextData: any = {};

        if (ctx.requestId) contextData.requestId = ctx.requestId;
        if (ctx.userId) contextData.userId = ctx.userId;
        if (ctx.datasetId) contextData.datasetId = ctx.datasetId;
        if (ctx.documentId) contextData.documentId = ctx.documentId;
        if (ctx.operation) contextData.operation = ctx.operation;

        return data ? { ...contextData, ...data } : contextData;
    }

    /**
     * 开始性能计时
     * @param operation 操作名称
     */
    startTimer(operation: string): void {
        this.timer.start(operation);
    }

    /**
     * 结束性能计时
     * @param operation 操作名称
     * @returns 性能指标
     */
    endTimer(operation: string): PerformanceMetrics {
        return this.timer.end(operation);
    }

    /**
     * 记录操作日志
     * @param operation 操作名称
     * @param data 操作数据
     * @param level 日志级别
     */
    logOperation(operation: string, data: any, level: LogLevel = LogLevel.INFO): void {
        const formattedData = this.formatWithContext(operation, data);
        switch (level) {
            case LogLevel.DEBUG:
                logger.debug(operation, formattedData);
                break;
            case LogLevel.INFO:
                logger.info(operation, formattedData);
                break;
            case LogLevel.WARN:
                logger.warn(operation, formattedData);
                break;
            case LogLevel.ERROR:
                logger.error(operation, formattedData);
                break;
        }
    }

    /**
     * 记录进度
     * @param operation 操作名称
     * @param current 当前进度
     * @param total 总数
     */
    logProgress(operation: string, current: number, total: number): void {
        const percentage = ((current / total) * 100).toFixed(1);
        this.debug(`${operation} 进度`, {
            current,
            total,
            percentage: `${percentage}%`,
        });
    }

    /**
     * 记录性能指标
     * @param operation 操作名称
     * @param metrics 性能指标
     */
    logMetrics(operation: string, metrics: PerformanceMetrics | Record<string, any>): void {
        const formattedData = this.formatWithContext(operation, {
            ...metrics,
            formatted: 'duration' in metrics ? formatMetrics(metrics as PerformanceMetrics) : undefined,
        });
        baseLogger.debug(`${operation} 性能指标`, formattedData);
    }

    /**
     * 记录文档上传
     * @param file 文件信息
     * @param status 状态
     * @param details 详细信息
     */
    logUpload(file: { name: string; size: number; type?: string }, status: string, details?: any): void {
        this.info(`文档上传 - ${status}`, {
            filename: file.name,
            size: file.size,
            type: file.type,
            ...details,
        });
    }

    /**
     * 记录文档解析
     * @param parser 解析器名称
     * @param file 文件名
     * @param progress 进度（0-100）
     * @param details 详细信息
     */
    logParsing(parser: string, file: string, progress?: number, details?: any): void {
        const message = progress !== undefined
            ? `文档解析 - ${parser} - ${progress}%`
            : `文档解析 - ${parser}`;

        this.info(message, {
            parser,
            filename: file,
            progress,
            ...details,
        });
    }

    /**
     * 记录嵌入处理
     * @param model 模型名称
     * @param count 处理数量
     * @param duration 耗时（毫秒）
     * @param details 详细信息
     */
    logEmbedding(model: string, count: number, duration: number, details?: any): void {
        this.info('Embedding 处理', {
            model,
            count,
            duration,
            avgDuration: count > 0 ? (duration / count).toFixed(2) : 0,
            ...details,
        });
    }

    /**
     * 记录搜索操作
     * @param query 查询文本
     * @param mode 搜索模式
     * @param results 结果数量
     * @param duration 耗时（毫秒）
     * @param details 详细信息
     */
    logSearch(query: string, mode: string, results: number, duration: number, details?: any): void {
        this.info('搜索完成', {
            query: query.substring(0, 100), // 截断过长的查询
            mode,
            resultCount: results,
            duration,
            ...details,
        });
    }

    /**
     * 记录 PageIndex 处理
     * @param operation 操作类型
     * @param details 详细信息
     */
    logPageIndex(operation: string, details: any): void {
        this.info(`PageIndex - ${operation}`, details);
    }

    /**
     * 记录向量操作
     * @param operation 操作类型
     * @param details 详细信息
     */
    logVector(operation: string, details: any): void {
        this.info(`向量操作 - ${operation}`, details);
    }

    /**
     * 记录 API 调用
     * @param api API 名称
     * @param method HTTP 方法
     * @param status 状态码
     * @param duration 耗时
     * @param details 详细信息
     */
    logApiCall(api: string, method: string, status: number, duration: number, details?: any): void {
        const level = status >= 400 ? LogLevel.ERROR : LogLevel.DEBUG;
        this.logOperation(`API 调用 - ${api}`, {
            method,
            status,
            duration,
            ...details,
        }, level);
    }

    // 基础日志方法
    debug(message: string, data?: any): void {
        const formattedData = this.formatWithContext(message, data);
        logger.debug(message, formattedData);
    }

    info(message: string, data?: any): void {
        const formattedData = this.formatWithContext(message, data);
        logger.info(message, formattedData);
    }

    warn(message: string, data?: any): void {
        const formattedData = this.formatWithContext(message, data);
        logger.warn(message, formattedData);
    }

    error(message: string, data?: any): void {
        const formattedData = this.formatWithContext(message, data);
        logger.error(message, formattedData);
    }
}

// 全局单例
let globalLogger: KnowledgeLogger | null = null;

/**
 * 获取知识库日志记录器实例
 * @returns KnowledgeLogger 实例
 */
export function getKnowledgeLogger(): KnowledgeLogger {
    if (!globalLogger) {
        globalLogger = new KnowledgeLogger();
    }
    return globalLogger;
}

/**
 * 创建新的知识库日志记录器实例
 * @param context 初始上下文
 * @returns 新的 KnowledgeLogger 实例
 */
export function createKnowledgeLogger(context?: LogContext): KnowledgeLogger {
    const logger = new KnowledgeLogger();
    if (context) {
        logger.setContext(context);
    }
    return logger;
}
