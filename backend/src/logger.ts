/**
 * 日志模块
 * 支持控制台和文件输出,可配置日志级别
 */

import { existsSync, mkdirSync, appendFileSync } from "fs";
import { join } from "path";

// 日志级别
export enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3,
}

// 日志级别名称映射
const LOG_LEVEL_NAMES: Record<LogLevel, string> = {
    [LogLevel.DEBUG]: "DEBUG",
    [LogLevel.INFO]: "INFO",
    [LogLevel.WARN]: "WARN",
    [LogLevel.ERROR]: "ERROR",
};

// 控制台颜色
const COLORS = {
    reset: "\x1b[0m",
    debug: "\x1b[36m", // 青色
    info: "\x1b[32m",  // 绿色
    warn: "\x1b[33m",  // 黄色
    error: "\x1b[31m", // 红色
    gray: "\x1b[90m",  // 灰色
};

class Logger {
    private logLevel: LogLevel;
    private logToFile: boolean;
    private logDir: string;
    private logFile: string;

    constructor(level: LogLevel = LogLevel.INFO, toFile: boolean = true) {
        this.logLevel = level;
        this.logToFile = toFile;
        this.logDir = join(process.cwd(), "logs");
        this.logFile = join(this.logDir, "app.log");

        if (this.logToFile) {
            this.ensureLogDir();
        }
    }

    private ensureLogDir() {
        if (!existsSync(this.logDir)) {
            mkdirSync(this.logDir, { recursive: true });
        }
    }

    private formatTimestamp(): string {
        const now = new Date();
        return now.toISOString().replace("T", " ").substring(0, 23);
    }

    private formatMessage(level: LogLevel, message: string, data?: any): string {
        const timestamp = this.formatTimestamp();
        const levelName = LOG_LEVEL_NAMES[level];
        let formatted = `[${timestamp}] [${levelName}] ${message}`;

        if (data !== undefined) {
            formatted += ` ${JSON.stringify(data)}`;
        }

        return formatted;
    }

    private writeToFile(message: string) {
        if (this.logToFile) {
            try {
                appendFileSync(this.logFile, message + "\n", "utf-8");
            } catch (error) {
                console.error("写入日志文件失败:", error);
            }
        }
    }

    private log(level: LogLevel, message: string, data?: any) {
        if (level < this.logLevel) {
            return;
        }

        const formatted = this.formatMessage(level, message, data);

        // 写入文件
        this.writeToFile(formatted);

        // 控制台输出(带颜色)
        const levelName = LOG_LEVEL_NAMES[level];
        const timestamp = this.formatTimestamp();

        let color = COLORS.reset;
        switch (level) {
            case LogLevel.DEBUG:
                color = COLORS.debug;
                break;
            case LogLevel.INFO:
                color = COLORS.info;
                break;
            case LogLevel.WARN:
                color = COLORS.warn;
                break;
            case LogLevel.ERROR:
                color = COLORS.error;
                break;
        }

        const consoleMsg = `${COLORS.gray}[${timestamp}]${COLORS.reset} ${color}[${levelName}]${COLORS.reset} ${message}`;

        if (data !== undefined) {
            console.log(consoleMsg, data);
        } else {
            console.log(consoleMsg);
        }
    }

    debug(message: string, data?: any) {
        this.log(LogLevel.DEBUG, message, data);
    }

    info(message: string, data?: any) {
        this.log(LogLevel.INFO, message, data);
    }

    warn(message: string, data?: any) {
        this.log(LogLevel.WARN, message, data);
    }

    error(message: string, data?: any) {
        this.log(LogLevel.ERROR, message, data);
    }
}

// 导出单例
export const logger = new Logger();

// 导出配置函数
export function configureLogger(level: LogLevel, toFile: boolean = true) {
    return new Logger(level, toFile);
}
