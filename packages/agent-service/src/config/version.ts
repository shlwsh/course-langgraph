/**
 * 版本配置管理
 * 负责加载和管理版本相关的配置
 */

import { VersionConfig, DEFAULT_VERSION_CONFIG } from '../version/types';
import { VersionStorage } from '../version/version-storage';
import { logger } from './index';

let versionConfig: VersionConfig | null = null;
let versionStorage: VersionStorage | null = null;

/**
 * 获取版本存储实例
 * @returns 版本存储实例
 */
export function getVersionStorage(): VersionStorage {
  if (!versionStorage) {
    versionStorage = new VersionStorage();
  }
  return versionStorage;
}

/**
 * 加载版本配置
 * @returns 版本配置
 */
export async function loadVersionConfig(): Promise<VersionConfig> {
  if (versionConfig) {
    return versionConfig;
  }

  try {
    const storage = getVersionStorage();
    const result = await storage.readVersionConfig();
    
    if (result.success && result.data) {
      versionConfig = result.data;
      logger.debug('版本配置加载成功', { config: versionConfig });
    } else {
      logger.warn('版本配置加载失败，使用默认配置', { error: result.error });
      versionConfig = DEFAULT_VERSION_CONFIG;
    }
  } catch (error: any) {
    logger.error('版本配置加载异常，使用默认配置', { error: error.message });
    versionConfig = DEFAULT_VERSION_CONFIG;
  }

  return versionConfig;
}

/**
 * 重新加载版本配置
 * @returns 版本配置
 */
export async function reloadVersionConfig(): Promise<VersionConfig> {
  versionConfig = null;
  return await loadVersionConfig();
}

/**
 * 保存版本配置
 * @param config 版本配置
 * @returns 是否保存成功
 */
export async function saveVersionConfig(config: VersionConfig): Promise<boolean> {
  try {
    const storage = getVersionStorage();
    const result = await storage.saveVersionConfig(config);
    
    if (result.success) {
      versionConfig = config;
      logger.info('版本配置保存成功', { config });
      return true;
    } else {
      logger.error('版本配置保存失败', { error: result.error });
      return false;
    }
  } catch (error: any) {
    logger.error('版本配置保存异常', { error: error.message });
    return false;
  }
}

/**
 * 获取当前版本配置
 * @returns 当前版本配置
 */
export function getCurrentVersionConfig(): VersionConfig {
  return versionConfig || DEFAULT_VERSION_CONFIG;
}

/**
 * 初始化版本配置系统
 */
export async function initializeVersionConfig(): Promise<void> {
  try {
    await loadVersionConfig();
    logger.info('版本配置系统初始化完成', { 
      config: getCurrentVersionConfig() 
    });
  } catch (error: any) {
    logger.error('版本配置系统初始化失败', { error: error.message });
    throw error;
  }
}