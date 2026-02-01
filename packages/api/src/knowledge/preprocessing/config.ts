/**
 * 预处理模块配置
 * 从环境变量加载配置
 */

import type { PreprocessConfig } from './types';
import { DEFAULT_PREPROCESS_CONFIG } from './types';

/**
 * 从环境变量加载预处理配置
 */
export function loadPreprocessConfigFromEnv(): PreprocessConfig {
  return {
    enabled: process.env.PREPROCESS_ENABLED !== 'false',
    modules: {
      normalization: process.env.PREPROCESS_NORMALIZATION !== 'false',
      expansion: process.env.PREPROCESS_EXPANSION !== 'false',
      entityRecognition: process.env.PREPROCESS_ENTITY_RECOGNITION !== 'false',
      rewrite: process.env.PREPROCESS_REWRITE === 'true', // 默认关闭
      spellCheck: process.env.PREPROCESS_SPELL_CHECK !== 'false',
    },
    options: {
      maxExpansions: parseInt(process.env.PREPROCESS_MAX_EXPANSIONS || '3'),
      entityWeightBoost: parseFloat(process.env.PREPROCESS_ENTITY_WEIGHT_BOOST || '1.5'),
      rewriteThreshold: parseFloat(process.env.PREPROCESS_REWRITE_THRESHOLD || '0.6'),
      cacheEnabled: process.env.PREPROCESS_CACHE_ENABLED !== 'false',
      cacheTTL: parseInt(process.env.PREPROCESS_CACHE_TTL || '3600'),
    },
  };
}

/**
 * 获取预处理配置
 * 优先使用环境变量，否则使用默认配置
 */
export function getPreprocessConfig(): PreprocessConfig {
  try {
    return loadPreprocessConfigFromEnv();
  } catch (error) {
    console.warn('Failed to load preprocess config from env, using defaults:', error);
    return DEFAULT_PREPROCESS_CONFIG;
  }
}

/**
 * 验证配置
 */
export function validatePreprocessConfig(config: PreprocessConfig): boolean {
  // 检查必需字段
  if (typeof config.enabled !== 'boolean') {
    console.error('Invalid config: enabled must be boolean');
    return false;
  }

  // 检查模块配置
  const modules = config.modules;
  if (!modules || typeof modules !== 'object') {
    console.error('Invalid config: modules must be object');
    return false;
  }

  // 检查选项
  const options = config.options;
  if (!options || typeof options !== 'object') {
    console.error('Invalid config: options must be object');
    return false;
  }

  // 检查数值范围
  if (options.maxExpansions < 0 || options.maxExpansions > 10) {
    console.error('Invalid config: maxExpansions must be between 0 and 10');
    return false;
  }

  if (options.entityWeightBoost < 1.0 || options.entityWeightBoost > 5.0) {
    console.error('Invalid config: entityWeightBoost must be between 1.0 and 5.0');
    return false;
  }

  if (options.rewriteThreshold < 0 || options.rewriteThreshold > 1.0) {
    console.error('Invalid config: rewriteThreshold must be between 0 and 1.0');
    return false;
  }

  if (options.cacheTTL < 0) {
    console.error('Invalid config: cacheTTL must be non-negative');
    return false;
  }

  return true;
}

/**
 * 打印配置信息
 */
export function printPreprocessConfig(config: PreprocessConfig): void {
  console.log('预处理配置:');
  console.log('  启用:', config.enabled);
  console.log('  模块:');
  console.log('    规范化:', config.modules.normalization);
  console.log('    扩展:', config.modules.expansion);
  console.log('    实体识别:', config.modules.entityRecognition);
  console.log('    改写:', config.modules.rewrite);
  console.log('    拼写检查:', config.modules.spellCheck);
  console.log('  选项:');
  console.log('    最大扩展数:', config.options.maxExpansions);
  console.log('    实体权重提升:', config.options.entityWeightBoost);
  console.log('    改写阈值:', config.options.rewriteThreshold);
  console.log('    缓存启用:', config.options.cacheEnabled);
  console.log('    缓存TTL:', config.options.cacheTTL, '秒');
}

/**
 * 导出配置常量
 */
export const PREPROCESS_CONFIG = getPreprocessConfig();
