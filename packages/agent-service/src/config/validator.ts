/**
 * 配置验证器
 * 在启动时验证所有必需的配置项
 */

import { config, logger } from './index';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * 验证数据库配置
 */
function validateDatabaseConfig(): string[] {
  const errors: string[] = [];

  if (!config.DATABASE_URL) {
    errors.push('DATABASE_URL 未配置');
  } else {
    try {
      const url = new URL(config.DATABASE_URL.replace('postgres://', 'http://'));
      if (!url.hostname) errors.push('DATABASE_URL 缺少主机名');
      if (!url.pathname || url.pathname === '/') errors.push('DATABASE_URL 缺少数据库名');
    } catch (e) {
      errors.push('DATABASE_URL 格式无效');
    }
  }

  if (config.DB_POOL_MIN < 1) {
    errors.push('DB_POOL_MIN 必须大于 0');
  }

  if (config.DB_POOL_MAX < config.DB_POOL_MIN) {
    errors.push('DB_POOL_MAX 必须大于等于 DB_POOL_MIN');
  }

  return errors;
}

/**
 * 验证 LLM 配置
 */
function validateLLMConfig(): string[] {
  const errors: string[] = [];

  if (!config.DASHSCOPE_API_KEY) {
    errors.push('DASHSCOPE_API_KEY 未配置');
  }

  if (config.LLM_TEMPERATURE < 0 || config.LLM_TEMPERATURE > 2) {
    errors.push('LLM_TEMPERATURE 必须在 0-2 之间');
  }

  if (config.REQUEST_TIMEOUT < 1000) {
    errors.push('REQUEST_TIMEOUT 必须大于等于 1000ms');
  }

  return errors;
}

/**
 * 验证向量存储配置
 */
function validateVectorStoreConfig(): string[] {
  const errors: string[] = [];

  if (config.ENABLE_VECTOR_SEARCH) {
    if (config.EMBEDDING_PROVIDER === 'ollama') {
      if (!config.OLLAMA_BASE_URL) {
        errors.push('OLLAMA_BASE_URL 未配置');
      }
    } else if (config.EMBEDDING_PROVIDER === 'openai') {
      if (!config.OPENAI_API_KEY) {
        errors.push('OPENAI_API_KEY 未配置');
      }
    }

    if (!config.EMBEDDING_MODEL) {
      errors.push('EMBEDDING_MODEL 未配置');
    }
  }

  return errors;
}

/**
 * 验证会话管理配置
 */
function validateSessionConfig(): string[] {
  const errors: string[] = [];

  if (config.SESSION_TTL < 60000) {
    errors.push('SESSION_TTL 不应小于 60 秒');
  }

  if (config.SESSION_CLEANUP_INTERVAL < 60000) {
    errors.push('SESSION_CLEANUP_INTERVAL 不应小于 60 秒');
  }

  if (config.SESSION_CLEANUP_BATCH_SIZE < 1) {
    errors.push('SESSION_CLEANUP_BATCH_SIZE 必须大于 0');
  }

  return errors;
}

/**
 * 验证分布式锁配置
 */
function validateLockConfig(): string[] {
  const errors: string[] = [];

  if (config.LOCK_TTL < 1000) {
    errors.push('LOCK_TTL 不应小于 1 秒');
  }

  if (config.LOCK_CLEANUP_INTERVAL < 10000) {
    errors.push('LOCK_CLEANUP_INTERVAL 不应小于 10 秒');
  }

  return errors;
}

/**
 * 生成配置警告
 */
function generateWarnings(): string[] {
  const warnings: string[] = [];

  // 开发环境警告
  if (config.NODE_ENV === 'development') {
    warnings.push('当前运行在开发模式');
  }

  // 会话过期时间警告
  if (config.SESSION_TTL < 300000) {
    warnings.push('SESSION_TTL 小于 5 分钟，可能导致频繁清理');
  }

  // 数据库连接池警告
  if (config.DB_POOL_MAX > 50) {
    warnings.push('DB_POOL_MAX 过大，可能消耗过多数据库连接');
  }

  // 向量搜索警告
  if (!config.ENABLE_VECTOR_SEARCH) {
    warnings.push('向量搜索已禁用');
  }

  // Reranker 警告
  if (!config.ENABLE_RERANKER) {
    warnings.push('Reranker 已禁用，搜索精度可能降低');
  }

  return warnings;
}

/**
 * 验证所有配置
 */
export function validateConfig(): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 执行各项验证
  errors.push(...validateDatabaseConfig());
  errors.push(...validateLLMConfig());
  errors.push(...validateVectorStoreConfig());
  errors.push(...validateSessionConfig());
  errors.push(...validateLockConfig());

  // 生成警告
  warnings.push(...generateWarnings());

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 打印配置摘要
 */
export function printConfigSummary(): void {
  logger.info('========================================');
  logger.info('配置摘要');
  logger.info('========================================');
  logger.info(`环境: ${config.NODE_ENV}`);
  logger.info(`API 端口: ${config.API_PORT}`);
  logger.info(`数据库: ${config.DATABASE_URL.replace(/:[^:@]+@/, ':****@')}`);
  logger.info(`LLM 模型: ${config.DASHSCOPE_MODEL}`);
  logger.info(`Embedding: ${config.EMBEDDING_PROVIDER}/${config.EMBEDDING_MODEL}`);
  logger.info(`向量搜索: ${config.ENABLE_VECTOR_SEARCH ? '启用' : '禁用'}`);
  logger.info(`Reranker: ${config.ENABLE_RERANKER ? '启用' : '禁用'}`);
  logger.info(`会话 TTL: ${config.SESSION_TTL}ms`);
  logger.info(`日志级别: ${config.LOG_LEVEL}`);
  logger.info('========================================');
}

/**
 * 验证并打印结果
 */
export function validateAndPrint(): boolean {
  const result = validateConfig();

  if (result.warnings.length > 0) {
    logger.warn('配置警告:');
    result.warnings.forEach((warning) => {
      logger.warn(`  - ${warning}`);
    });
  }

  if (!result.valid) {
    logger.error('配置验证失败:');
    result.errors.forEach((error) => {
      logger.error(`  - ${error}`);
    });
    return false;
  }

  logger.info('配置验证通过');
  printConfigSummary();
  return true;
}
