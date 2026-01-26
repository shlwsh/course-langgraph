/**
 * 前端版本相关常量定义
 */

/**
 * 当前版本号
 * 注意：这个常量会在构建时被自动更新
 */
export const CURRENT_VERSION = '10.20260126.001';

/**
 * 版本显示配置
 */
export const VERSION_DISPLAY_CONFIG = {
  /** 是否显示版本信息 */
  SHOW_VERSION: true,
  
  /** 版本显示位置 */
  DISPLAY_POSITION: 'footer' as 'header' | 'footer' | 'sidebar',
  
  /** 版本显示格式 */
  DISPLAY_FORMAT: 'full' as 'full' | 'short' | 'minimal',
  
  /** 是否显示版本详情链接 */
  SHOW_DETAILS_LINK: true,
  
  /** 版本信息刷新间隔（毫秒） */
  REFRESH_INTERVAL: 60000
} as const;

/**
 * 版本API端点
 */
export const VERSION_API_ENDPOINTS = {
  /** 获取版本信息 */
  GET_VERSION: '/api/version',
  
  /** 升级版本 */
  UPGRADE_VERSION: '/api/version/upgrade',
  
  /** 获取版本历史 */
  GET_HISTORY: '/api/version/history'
} as const;

/**
 * 版本相关的CSS类名
 */
export const VERSION_CSS_CLASSES = {
  /** 版本容器 */
  CONTAINER: 'version-display',
  
  /** 版本号 */
  VERSION_NUMBER: 'version-number',
  
  /** 版本标签 */
  VERSION_LABEL: 'version-label',
  
  /** 版本详情 */
  VERSION_DETAILS: 'version-details',
  
  /** 版本链接 */
  VERSION_LINK: 'version-link'
} as const;

/**
 * 版本状态枚举
 */
export enum VersionStatus {
  /** 加载中 */
  LOADING = 'loading',
  
  /** 加载成功 */
  SUCCESS = 'success',
  
  /** 加载失败 */
  ERROR = 'error',
  
  /** 升级中 */
  UPGRADING = 'upgrading'
}

/**
 * 版本信息接口（前端）
 */
export interface FrontendVersionInfo {
  /** 版本号 */
  version: string;
  
  /** 主版本号 */
  majorVersion: number;
  
  /** 日期 */
  date: string;
  
  /** 序号 */
  sequence: number;
  
  /** 时间戳 */
  timestamp: string;
  
  /** 描述 */
  description?: string;
  
  /** 格式化的版本号 */
  formatted: string;
  
  /** 简短描述 */
  shortDescription: string;
}

/**
 * 获取格式化的版本号
 * @param version 版本号
 * @returns 格式化的版本号
 */
export function formatVersion(version: string = CURRENT_VERSION): string {
  return `v${version}`;
}

/**
 * 获取版本的简短格式
 * @param version 版本号
 * @returns 简短格式的版本号
 */
export function getShortVersion(version: string = CURRENT_VERSION): string {
  const parts = version.split('.');
  if (parts.length !== 3) {
    return version;
  }
  
  const [major, date, sequence] = parts;
  return `v${major}.${date.substring(2)}.${parseInt(sequence)}`;
}

/**
 * 获取版本的最小格式
 * @param version 版本号
 * @returns 最小格式的版本号
 */
export function getMinimalVersion(version: string = CURRENT_VERSION): string {
  const parts = version.split('.');
  if (parts.length !== 3) {
    return version;
  }
  
  const [major] = parts;
  return `v${major}`;
}

/**
 * 解析版本号为友好的日期格式
 * @param version 版本号
 * @returns 友好的日期格式
 */
export function parseVersionDate(version: string = CURRENT_VERSION): string {
  const parts = version.split('.');
  if (parts.length !== 3) {
    return '';
  }
  
  const date = parts[1];
  if (date.length !== 8) {
    return '';
  }
  
  const year = date.substring(0, 4);
  const month = date.substring(4, 6);
  const day = date.substring(6, 8);
  
  return `${year}-${month}-${day}`;
}

/**
 * 获取版本的完整显示信息
 * @param versionInfo 版本信息
 * @returns 完整显示信息
 */
export function getVersionDisplayInfo(versionInfo: FrontendVersionInfo): {
  primary: string;
  secondary: string;
  tooltip: string;
} {
  const date = parseVersionDate(versionInfo.version);
  const sequence = versionInfo.sequence;
  
  return {
    primary: formatVersion(versionInfo.version),
    secondary: `${date} #${sequence}`,
    tooltip: versionInfo.description || `版本 ${versionInfo.version}，发布于 ${date}`
  };
}

/**
 * 检查版本是否需要更新提示
 * @param currentVersion 当前版本
 * @param latestVersion 最新版本
 * @returns 是否需要更新提示
 */
export function shouldShowUpdateNotification(
  currentVersion: string,
  latestVersion: string
): boolean {
  if (!currentVersion || !latestVersion) {
    return false;
  }
  
  return currentVersion !== latestVersion;
}

/**
 * 版本比较函数
 * @param version1 版本1
 * @param version2 版本2
 * @returns 比较结果：-1(version1 < version2), 0(相等), 1(version1 > version2)
 */
export function compareVersions(version1: string, version2: string): number {
  const parts1 = version1.split('.').map(Number);
  const parts2 = version2.split('.').map(Number);
  
  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const part1 = parts1[i] || 0;
    const part2 = parts2[i] || 0;
    
    if (part1 < part2) return -1;
    if (part1 > part2) return 1;
  }
  
  return 0;
}