/**
 * 版本管理系统类型定义
 */

/**
 * 版本信息接口
 */
export interface VersionInfo {
  /** 完整版本号，格式: "10.20260126.001" */
  version: string;
  /** 主版本号，固定为 10 */
  majorVersion: number;
  /** 日期，格式: "20260126" */
  date: string;
  /** 序号，范围: 1-999 */
  sequence: number;
  /** 创建时间戳 */
  timestamp: string;
  /** 版本描述信息 */
  description?: string;
}

/**
 * 版本历史记录接口
 */
export interface VersionHistory {
  /** 版本列表 */
  versions: VersionInfo[];
  /** 当前版本号 */
  currentVersion: string;
  /** 最后更新时间 */
  lastUpdated: string;
  /** 总版本数 */
  totalCount: number;
}

/**
 * 版本配置接口
 */
export interface VersionConfig {
  /** 主版本号，默认为 10 */
  majorVersion: number;
  /** 日期格式，默认为 "YYYYMMDD" */
  dateFormat: string;
  /** 序号长度，默认为 3 */
  sequenceLength: number;
  /** 最大历史记录数，默认为 100 */
  maxHistoryCount: number;
  /** 是否启用自动备份 */
  enableBackup: boolean;
}

/**
 * 版本升级结果接口
 */
export interface VersionUpgradeResult {
  /** 是否升级成功 */
  success: boolean;
  /** 旧版本号 */
  oldVersion: string;
  /** 新版本号 */
  newVersion: string;
  /** 是否实际进行了升级 */
  upgraded: boolean;
  /** 升级时间戳 */
  timestamp: string;
  /** 错误信息（如果失败） */
  error?: string;
}

/**
 * 版本解析结果接口
 */
export interface ParsedVersion {
  /** 是否解析成功 */
  valid: boolean;
  /** 主版本号 */
  majorVersion?: number;
  /** 日期 */
  date?: string;
  /** 序号 */
  sequence?: number;
  /** 错误信息（如果解析失败） */
  error?: string;
}

/**
 * 版本存储操作结果接口
 */
export interface StorageResult<T = any> {
  /** 操作是否成功 */
  success: boolean;
  /** 返回数据 */
  data?: T;
  /** 错误信息 */
  error?: string;
}

/**
 * 版本API响应接口
 */
export interface VersionApiResponse<T = any> {
  /** 响应状态 */
  status: 'success' | 'error';
  /** 响应数据 */
  data?: T;
  /** 错误消息 */
  message?: string;
  /** 时间戳 */
  timestamp: string;
}

/**
 * 版本升级请求接口
 */
export interface VersionUpgradeRequest {
  /** 版本描述 */
  description?: string;
  /** 是否强制升级 */
  force?: boolean;
}

/**
 * 版本查询选项接口
 */
export interface VersionQueryOptions {
  /** 是否包含历史记录 */
  includeHistory?: boolean;
  /** 历史记录限制数量 */
  historyLimit?: number;
  /** 是否包含详细信息 */
  includeDetails?: boolean;
}

/**
 * 版本文件路径常量
 */
export const VERSION_FILES = {
  /** 当前版本文件 */
  VERSION: 'version.json',
  /** 版本历史文件 */
  HISTORY: 'version-history.json',
  /** 版本配置文件 */
  CONFIG: 'version-config.json',
  /** 版本备份目录 */
  BACKUP_DIR: 'version-backups'
} as const;

/**
 * 默认版本配置
 */
export const DEFAULT_VERSION_CONFIG: VersionConfig = {
  majorVersion: 10,
  dateFormat: 'YYYYMMDD',
  sequenceLength: 3,
  maxHistoryCount: 100,
  enableBackup: true
};

/**
 * 版本号正则表达式
 */
export const VERSION_REGEX = /^(\d+)\.(\d{8})\.(\d{3})$/;

/**
 * 日期格式正则表达式
 */
export const DATE_REGEX = /^\d{8}$/;