/**
 * 版本相关常量定义
 */

/**
 * 当前版本号
 * 注意：这个常量会在构建时被自动更新
 */
export const CURRENT_VERSION = '10.20260126.001';

/**
 * 版本系统配置常量
 */
export const VERSION_CONSTANTS = {
  /** 主版本号 */
  MAJOR_VERSION: 10,
  
  /** 版本号格式 */
  VERSION_FORMAT: '主版本.日期.序号',
  
  /** 版本号示例 */
  VERSION_EXAMPLE: '10.20260126.001',
  
  /** 日期格式 */
  DATE_FORMAT: 'YYYYMMDD',
  
  /** 序号范围 */
  SEQUENCE_RANGE: '001-999',
  
  /** 最大历史记录数 */
  MAX_HISTORY_COUNT: 100,
  
  /** 版本文件名 */
  VERSION_FILE: 'version.json',
  
  /** 版本历史文件名 */
  HISTORY_FILE: 'version-history.json',
  
  /** 版本配置文件名 */
  CONFIG_FILE: 'version-config.json'
} as const;

/**
 * 版本API路径常量
 */
export const VERSION_API_PATHS = {
  /** 获取版本信息 */
  GET_VERSION: '/api/version',
  
  /** 升级版本 */
  UPGRADE_VERSION: '/api/version/upgrade',
  
  /** 获取版本历史 */
  GET_HISTORY: '/api/version/history',
  
  /** 获取版本配置 */
  GET_CONFIG: '/api/version/config'
} as const;

/**
 * 版本错误消息常量
 */
export const VERSION_ERROR_MESSAGES = {
  /** 版本号格式错误 */
  INVALID_FORMAT: '版本号格式不正确，应为 主版本.日期.序号 格式',
  
  /** 版本文件不存在 */
  FILE_NOT_FOUND: '版本文件不存在',
  
  /** 版本文件损坏 */
  FILE_CORRUPTED: '版本文件格式不正确',
  
  /** 序号超出范围 */
  SEQUENCE_OUT_OF_RANGE: '同一天内版本序号已达到最大值 999',
  
  /** 日期格式错误 */
  INVALID_DATE: '日期格式不正确，应为 YYYYMMDD 格式',
  
  /** 读取失败 */
  READ_FAILED: '读取版本信息失败',
  
  /** 保存失败 */
  SAVE_FAILED: '保存版本信息失败',
  
  /** 升级失败 */
  UPGRADE_FAILED: '版本升级失败'
} as const;

/**
 * 版本成功消息常量
 */
export const VERSION_SUCCESS_MESSAGES = {
  /** 版本升级成功 */
  UPGRADE_SUCCESS: '版本升级成功',
  
  /** 版本初始化成功 */
  INIT_SUCCESS: '版本系统初始化成功',
  
  /** 配置保存成功 */
  CONFIG_SAVED: '版本配置保存成功',
  
  /** 备份创建成功 */
  BACKUP_CREATED: '版本备份创建成功'
} as const;

/**
 * 获取格式化的版本信息
 * @param version 版本号
 * @returns 格式化的版本信息
 */
export function getFormattedVersion(version: string = CURRENT_VERSION): string {
  return `版本 ${version}`;
}

/**
 * 获取版本显示名称
 * @param version 版本号
 * @returns 版本显示名称
 */
export function getVersionDisplayName(version: string = CURRENT_VERSION): string {
  return `Bun LangGraph Agent System v${version}`;
}

/**
 * 检查是否为开发版本
 * @param version 版本号
 * @returns 是否为开发版本
 */
export function isDevelopmentVersion(version: string = CURRENT_VERSION): boolean {
  // 开发版本通常序号为 001
  return version.endsWith('.001');
}

/**
 * 获取版本的简短描述
 * @param version 版本号
 * @returns 版本简短描述
 */
export function getVersionShortDescription(version: string = CURRENT_VERSION): string {
  const parts = version.split('.');
  if (parts.length !== 3) {
    return version;
  }
  
  const [major, date, sequence] = parts;
  const year = date.substring(0, 4);
  const month = date.substring(4, 6);
  const day = date.substring(6, 8);
  
  return `v${major} (${year}-${month}-${day} #${parseInt(sequence)})`;
}