/**
 * 进度管理器
 * 管理文档处理进度事件的发送和订阅
 */

import { EventEmitter } from 'events';
import type { ProgressEvent, ProgressStage } from '../types';

/**
 * 进度管理器类
 * 使用 EventEmitter 实现事件发布订阅
 */
export class ProgressManager extends EventEmitter {
    private progressMap = new Map<string, ProgressEvent[]>();
    private readonly MAX_HISTORY = 100; // 每个文档最多保留100条历史记录
    private readonly CLEANUP_DELAY = 5 * 60 * 1000; // 5分钟后清理

    /**
     * 发送进度事件
     * @param event 进度事件
     */
    emitProgress(event: ProgressEvent): void {
        const events = this.progressMap.get(event.documentId) || [];
        events.push(event);

        // 限制历史记录数量
        if (events.length > this.MAX_HISTORY) {
            events.shift();
        }

        this.progressMap.set(event.documentId, events);
        this.emit(`progress:${event.documentId}`, event);

        // 如果是完成或错误，安排清理
        if (event.stage === 'complete' || event.stage === 'error') {
            setTimeout(() => {
                this.clearProgress(event.documentId);
            }, this.CLEANUP_DELAY);
        }
    }

    /**
     * 创建并发送进度事件的便捷方法
     */
    sendProgress(
        documentId: string,
        stage: ProgressStage,
        status: 'start' | 'progress' | 'complete' | 'error',
        message: string,
        options?: {
            progress?: number;
            duration?: number;
            metadata?: Record<string, any>;
        }
    ): void {
        const event: ProgressEvent = {
            documentId,
            stage,
            status,
            message,
            timestamp: new Date().toISOString(),
            ...options,
        };
        this.emitProgress(event);
    }

    /**
     * 获取文档的历史进度
     * @param documentId 文档ID
     * @returns 进度事件数组
     */
    getProgress(documentId: string): ProgressEvent[] {
        return this.progressMap.get(documentId) || [];
    }

    /**
     * 清理文档的进度数据
     * @param documentId 文档ID
     */
    clearProgress(documentId: string): void {
        this.progressMap.delete(documentId);
        this.removeAllListeners(`progress:${documentId}`);
    }

    /**
     * 获取当前活跃的文档数量
     */
    getActiveCount(): number {
        return this.progressMap.size;
    }
}

// 全局单例
export const progressManager = new ProgressManager();
