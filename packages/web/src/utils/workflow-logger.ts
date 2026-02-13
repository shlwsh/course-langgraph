/**
 * 工作流日志系统
 * 提供统一的日志接口和格式化功能
 */

/**
 * 日志级别
 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

/**
 * 日志配置
 */
interface LoggerConfig {
  /** 最小日志级别 */
  minLevel: LogLevel;
  /** 是否启用时间戳 */
  enableTimestamp: boolean;
  /** 是否启用模块名 */
  enableModuleName: boolean;
  /** 是否启用颜色 */
  enableColor: boolean;
}

/**
 * 日志条目
 */
interface LogEntry {
  level: LogLevel;
  module: string;
  message: string;
  data?: any;
  timestamp: Date;
}

/**
 * 工作流日志器
 */
export class WorkflowLogger {
  private config: LoggerConfig;
  private moduleName: string;
  private history: LogEntry[] = [];
  private maxHistorySize = 1000;

  /**
   * 默认配置
   */
  private static defaultConfig: LoggerConfig = {
    minLevel: import.meta.env.DEV ? LogLevel.DEBUG : LogLevel.INFO,
    enableTimestamp: true,
    enableModuleName: true,
    enableColor: true,
  };

  /**
   * 日志级别名称映射
   */
  private static levelNames: Record<LogLevel, string> = {
    [LogLevel.DEBUG]: "DEBUG",
    [LogLevel.INFO]: "INFO",
    [LogLevel.WARN]: "WARN",
    [LogLevel.ERROR]: "ERROR",
  };

  /**
   * 日志级别颜色映射
   */
  private static levelColors: Record<LogLevel, string> = {
    [LogLevel.DEBUG]: "color: #909399",
    [LogLevel.INFO]: "color: #409EFF",
    [LogLevel.WARN]: "color: #E6A23C",
    [LogLevel.ERROR]: "color: #F56C6C",
  };

  constructor(moduleName: string, config?: Partial<LoggerConfig>) {
    this.moduleName = moduleName;
    this.config = { ...WorkflowLogger.defaultConfig, ...config };
  }

  /**
   * 记录调试日志
   */
  debug(message: string, data?: any): void {
    this.log(LogLevel.DEBUG, message, data);
  }

  /**
   * 记录信息日志
   */
  info(message: string, data?: any): void {
    this.log(LogLevel.INFO, message, data);
  }

  /**
   * 记录警告日志
   */
  warn(message: string, data?: any): void {
    this.log(LogLevel.WARN, message, data);
  }

  /**
   * 记录错误日志
   */
  error(message: string, error?: any): void {
    this.log(LogLevel.ERROR, message, error);
  }

  /**
   * 记录日志
   */
  private log(level: LogLevel, message: string, data?: any): void {
    // 检查日志级别
    if (level < this.config.minLevel) {
      return;
    }

    // 创建日志条目
    const entry: LogEntry = {
      level,
      module: this.moduleName,
      message,
      data,
      timestamp: new Date(),
    };

    // 添加到历史记录
    this.addToHistory(entry);

    // 格式化并输出日志
    this.output(entry);
  }

  /**
   * 添加到历史记录
   */
  private addToHistory(entry: LogEntry): void {
    this.history.push(entry);

    // 限制历史记录大小
    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
    }
  }

  /**
   * 输出日志
   */
  private output(entry: LogEntry): void {
    const parts: string[] = [];
    const styles: string[] = [];

    // 添加时间戳
    if (this.config.enableTimestamp) {
      const timestamp = this.formatTimestamp(entry.timestamp);
      parts.push(`[${timestamp}]`);
      styles.push("color: #909399");
    }

    // 添加日志级别
    const levelName = WorkflowLogger.levelNames[entry.level];
    parts.push(`[${levelName}]`);
    if (this.config.enableColor) {
      styles.push(WorkflowLogger.levelColors[entry.level]);
    } else {
      styles.push("");
    }

    // 添加模块名
    if (this.config.enableModuleName) {
      parts.push(`[${entry.module}]`);
      styles.push("color: #67C23A; font-weight: bold");
    }

    // 添加消息
    parts.push(entry.message);
    styles.push("");

    // 构建格式化字符串
    const format = parts.map(() => "%c%s").join(" ");
    const args: any[] = [];
    for (let i = 0; i < parts.length; i++) {
      args.push(styles[i] || "");
      args.push(parts[i]);
    }

    // 根据日志级别选择输出方法
    switch (entry.level) {
      case LogLevel.DEBUG:
        console.debug(format, ...args, entry.data || "");
        break;
      case LogLevel.INFO:
        console.info(format, ...args, entry.data || "");
        break;
      case LogLevel.WARN:
        console.warn(format, ...args, entry.data || "");
        break;
      case LogLevel.ERROR:
        console.error(format, ...args, entry.data || "");
        break;
    }
  }

  /**
   * 格式化时间戳
   */
  private formatTimestamp(date: Date): string {
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const milliseconds = String(date.getMilliseconds()).padStart(3, "0");
    return `${hours}:${minutes}:${seconds}.${milliseconds}`;
  }

  /**
   * 获取历史记录
   */
  getHistory(level?: LogLevel): LogEntry[] {
    if (level !== undefined) {
      return this.history.filter((entry) => entry.level === level);
    }
    return [...this.history];
  }

  /**
   * 清空历史记录
   */
  clearHistory(): void {
    this.history = [];
  }

  /**
   * 导出历史记录为 JSON
   */
  exportHistory(): string {
    return JSON.stringify(this.history, null, 2);
  }

  /**
   * 设置日志级别
   */
  setLevel(level: LogLevel): void {
    this.config.minLevel = level;
  }

  /**
   * 获取当前日志级别
   */
  getLevel(): LogLevel {
    return this.config.minLevel;
  }

  /**
   * 创建子日志器
   */
  createChild(childName: string): WorkflowLogger {
    return new WorkflowLogger(`${this.moduleName}:${childName}`, this.config);
  }
}

/**
 * 日志器工厂
 */
class LoggerFactory {
  private loggers = new Map<string, WorkflowLogger>();
  private globalConfig: Partial<LoggerConfig> = {};

  /**
   * 获取或创建日志器
   */
  getLogger(moduleName: string): WorkflowLogger {
    if (!this.loggers.has(moduleName)) {
      const logger = new WorkflowLogger(moduleName, this.globalConfig);
      this.loggers.set(moduleName, logger);
    }
    return this.loggers.get(moduleName)!;
  }

  /**
   * 设置全局配置
   */
  setGlobalConfig(config: Partial<LoggerConfig>): void {
    this.globalConfig = { ...this.globalConfig, ...config };

    // 更新所有现有日志器的配置
    for (const logger of this.loggers.values()) {
      Object.assign((logger as any).config, config);
    }
  }

  /**
   * 设置全局日志级别
   */
  setGlobalLevel(level: LogLevel): void {
    this.setGlobalConfig({ minLevel: level });
  }

  /**
   * 获取所有日志器
   */
  getAllLoggers(): WorkflowLogger[] {
    return Array.from(this.loggers.values());
  }

  /**
   * 清空所有日志器的历史记录
   */
  clearAllHistory(): void {
    for (const logger of this.loggers.values()) {
      logger.clearHistory();
    }
  }

  /**
   * 导出所有日志器的历史记录
   */
  exportAllHistory(): Record<string, any[]> {
    const result: Record<string, any[]> = {};
    for (const [name, logger] of this.loggers.entries()) {
      result[name] = logger.getHistory();
    }
    return result;
  }
}

/**
 * 全局日志器工厂实例
 */
const loggerFactory = new LoggerFactory();

/**
 * 获取日志器
 */
export function getLogger(moduleName: string): WorkflowLogger {
  return loggerFactory.getLogger(moduleName);
}

/**
 * 设置全局日志级别
 */
export function setGlobalLogLevel(level: LogLevel): void {
  loggerFactory.setGlobalLevel(level);
}

/**
 * 设置全局日志配置
 */
export function setGlobalLogConfig(config: Partial<LoggerConfig>): void {
  loggerFactory.setGlobalConfig(config);
}

/**
 * 导出所有日志历史
 */
export function exportAllLogs(): Record<string, any[]> {
  return loggerFactory.exportAllHistory();
}

/**
 * 清空所有日志历史
 */
export function clearAllLogs(): void {
  loggerFactory.clearAllHistory();
}

/**
 * 预定义的模块日志器
 */
export const WorkflowDesignerLogger = getLogger("WorkflowDesigner");
export const DSLParserLogger = getLogger("DSLParser");
export const DSLSerializerLogger = getLogger("DSLSerializer");
export const ValidatorLogger = getLogger("Validator");
export const CycleDetectorLogger = getLogger("CycleDetector");
export const ConnectionValidatorLogger = getLogger("ConnectionValidator");
export const VariableParserLogger = getLogger("VariableParser");
export const DraftManagerLogger = getLogger("DraftManager");
export const ErrorHandlerLogger = getLogger("ErrorHandler");
export const HelpLineManagerLogger = getLogger("HelpLineManager");
