/**
 * 日志工具
 * 支持独立的日志文件和日志级别配置
 */

import * as fs from 'fs';
import * as path from 'path';

export interface Logger {
  debug(message: string, meta?: any): void;
  info(message: string, meta?: any): void;
  warn(message: string, meta?: any): void;
  error(message: string, meta?: any): void;
}

// 日志级别枚举
enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

// 日志级别映射
const LOG_LEVEL_MAP: Record<string, LogLevel> = {
  'DEBUG': LogLevel.DEBUG,
  'INFO': LogLevel.INFO,
  'WARN': LogLevel.WARN,
  'ERROR': LogLevel.ERROR,
};

/**
 * 创建文件服务日志记录器
 * @param serviceName 服务名称
 * @returns Logger 实例
 */
export function createLogger(serviceName: string): Logger {
  // 读取配置
  const logDir = process.env.FILE_SERVICE_LOG_DIR || process.env.LOG_DIR || './logs';
  const logFile = process.env.FILE_SERVICE_LOG_FILE || 'file-service.log';
  const logLevelStr = (process.env.FILE_SERVICE_LOG_LEVEL || process.env.LOG_LEVEL || 'INFO').toUpperCase();
  const enableConsole = process.env.FILE_SERVICE_LOG_CONSOLE !== 'false';
  const enableFile = process.env.FILE_SERVICE_LOG_FILE_ENABLED !== 'false';

  const currentLogLevel = LOG_LEVEL_MAP[logLevelStr] || LogLevel.INFO;

  // 确保日志目录存在
  if (enableFile && !fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  const logFilePath = path.join(logDir, logFile);
  
  // 初始化时创建日志文件（如果不存在）
  if (enableFile && !fs.existsSync(logFilePath)) {
    try {
      fs.writeFileSync(logFilePath, '');
    } catch (error) {
      console.error('创建日志文件失败:', error);
    }
  }

  function shouldLog(level: LogLevel): boolean {
    return level >= currentLogLevel;
  }

  function writeLog(level: string, message: string, meta?: any) {
    const levelEnum = LOG_LEVEL_MAP[level.toUpperCase()] || LogLevel.INFO;

    // 检查是否应该记录此级别的日志
    if (!shouldLog(levelEnum)) {
      return;
    }

    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      service: serviceName,
      message,
      ...(meta && { meta })
    };

    const logLine = JSON.stringify(logEntry) + '\n';

    // 写入文件
    if (enableFile) {
      try {
        fs.appendFileSync(logFilePath, logLine);
      } catch (error) {
        console.error('写入日志文件失败:', error);
      }
    }

    // 控制台输出
    if (enableConsole) {
      const consoleMessage = `[${timestamp}] [${level.toUpperCase()}] [${serviceName}] ${message}`;
      if (level === 'error') {
        console.error(consoleMessage, meta || '');
      } else if (level === 'warn') {
        console.warn(consoleMessage, meta || '');
      } else {
        console.log(consoleMessage, meta || '');
      }
    }
  }

  return {
    debug: (message: string, meta?: any) => writeLog('debug', message, meta),
    info: (message: string, meta?: any) => writeLog('info', message, meta),
    warn: (message: string, meta?: any) => writeLog('warn', message, meta),
    error: (message: string, meta?: any) => writeLog('error', message, meta),
  };
}

// 导出默认日志实例
export const logger = createLogger('file-service');
