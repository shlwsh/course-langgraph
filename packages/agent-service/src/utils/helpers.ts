/**
 * 工具函数模块
 */

/**
 * 格式化输出消息内容
 */
export function formatMessage(content: string, prefix: string = ""): string {
    const separator = "=".repeat(50);
    return `\n${separator}\n${prefix}${content}\n${separator}\n`;
}

/**
 * 计算执行时间
 */
export class Timer {
    private startTime: number;

    constructor() {
        this.startTime = Date.now();
    }

    elapsed(): number {
        return Date.now() - this.startTime;
    }

    elapsedSeconds(): string {
        return (this.elapsed() / 1000).toFixed(2);
    }
}

/**
 * 可用的模型列表
 */
export const AVAILABLE_MODELS = [
    "deepseek-v3",
    "qwen-vl-plus",
    "deepseek-r1",
    "deepseek-v3.2-exp",
] as const;

export type AvailableModel = typeof AVAILABLE_MODELS[number];

/**
 * 验证模型是否可用
 */
export function isValidModel(model: string): model is AvailableModel {
    return AVAILABLE_MODELS.includes(model as AvailableModel);
}

/**
 * 获取本地时间 (UTC+8) 的格式化字符串
 * 返回格式: YYYY-MM-DD HH:mm:ss.SSS
 */
export function getLocalTime(date: Date = new Date()): string {
    const tzOffset = 8 * 60; // 偏移分钟
    const localDate = new Date(date.getTime() + tzOffset * 60 * 1000);
    return localDate.toISOString().replace("T", " ").replace("Z", "");
}

/**
 * 获取符合 ISO 格式但为本地时间的字符串 (用于文件名)
 */
export function getLocalISOTime(date: Date = new Date()): string {
    const tzOffset = 8 * 60;
    const localDate = new Date(date.getTime() + tzOffset * 60 * 1000);
    return localDate.toISOString();
}
