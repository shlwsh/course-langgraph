/**
 * 查询预处理器
 * 协调各个预处理模块，执行完整的查询预处理流程
 */

import type { PreprocessConfig, PreprocessedQuery, PreprocessMetadata } from './types';
import { DEFAULT_PREPROCESS_CONFIG } from './types';
import { getNormalizationModule } from './normalization-module';
import { getSpellCheckModule } from './spell-check-module';
import { getEntityRecognitionModule } from './entity-recognition-module';
import { getExpansionModule } from './expansion-module';
import { getRewriteModule } from './rewrite-module';
import { getKnowledgeLogger } from '../utils/knowledge-logger';

/**
 * 查询预处理器类
 */
export class QueryPreprocessor {
  private cache: Map<string, { result: PreprocessedQuery; timestamp: number }>;
  private config: PreprocessConfig;
  private normalizationModule: ReturnType<typeof getNormalizationModule>;
  private spellCheckModule: ReturnType<typeof getSpellCheckModule>;
  private entityRecognitionModule: ReturnType<typeof getEntityRecognitionModule>;
  private expansionModule: ReturnType<typeof getExpansionModule>;
  private rewriteModule: ReturnType<typeof getRewriteModule>;

  constructor(config?: Partial<PreprocessConfig>) {
    this.config = { ...DEFAULT_PREPROCESS_CONFIG, ...config };
    this.cache = new Map();
    
    // 初始化各个模块
    this.normalizationModule = getNormalizationModule();
    this.spellCheckModule = getSpellCheckModule();
    this.entityRecognitionModule = getEntityRecognitionModule();
    this.expansionModule = getExpansionModule();
    this.rewriteModule = getRewriteModule();
  }

  /**
   * 预处理查询
   */
  async preprocess(
    query: string,
    config?: Partial<PreprocessConfig>
  ): Promise<PreprocessedQuery> {
    const logger = getKnowledgeLogger();
    
    // 合并配置
    const effectiveConfig = config 
      ? { ...this.config, ...config, modules: { ...this.config.modules, ...config.modules } }
      : this.config;

    // 如果预处理被禁用，直接返回原查询
    if (!effectiveConfig.enabled) {
      return this.createEmptyResult(query);
    }

    // 检查缓存
    if (effectiveConfig.options.cacheEnabled) {
      const cached = this.getFromCache(query, effectiveConfig);
      if (cached) {
        logger.debug('使用缓存的预处理结果', { query });
        return { ...cached, metadata: { ...cached.metadata, cached: true } };
      }
    }

    // 执行预处理
    logger.startTimer('preprocess_total');
    const result = await this.doPreprocess(query, effectiveConfig);
    const metrics = logger.endTimer('preprocess_total');

    result.metadata.processingTime = metrics.duration || 0;

    // 存入缓存
    if (effectiveConfig.options.cacheEnabled) {
      this.addToCache(query, result, effectiveConfig);
    }

    logger.info('查询预处理完成', {
      original: query,
      normalized: result.normalized,
      expansionCount: result.expanded.length,
      entityCount: result.entities.length,
      processingTime: result.metadata.processingTime,
    });

    return result;
  }

  /**
   * 执行预处理
   */
  private async doPreprocess(
    query: string,
    config: PreprocessConfig
  ): Promise<PreprocessedQuery> {
    const logger = getKnowledgeLogger();
    const startTime = Date.now();
    const modulesApplied: string[] = [];

    // 并行执行独立的模块
    const parallelTasks: Promise<any>[] = [];

    // 1. 规范化（必须先执行）
    let normalizedQuery = query;
    if (config.modules.normalization) {
      logger.startTimer('normalization');
      const normalizationResult = await this.normalizationModule.normalize(query);
      normalizedQuery = normalizationResult.normalized;
      logger.endTimer('normalization');
      modulesApplied.push('normalization');
    }

    // 2. 拼写检查（可以并行）
    let spellCorrected: string | undefined;
    if (config.modules.spellCheck) {
      parallelTasks.push(
        (async () => {
          logger.startTimer('spell_check');
          const spellCheckResult = await this.spellCheckModule.check(query);
          logger.endTimer('spell_check');
          if (spellCheckResult.hasMistakes) {
            spellCorrected = spellCheckResult.corrected;
            modulesApplied.push('spellCheck');
          }
        })()
      );
    }

    // 3. 实体识别（可以并行）
    let entities: any[] = [];
    if (config.modules.entityRecognition) {
      parallelTasks.push(
        (async () => {
          logger.startTimer('entity_recognition');
          entities = await this.entityRecognitionModule.recognize(query);
          logger.endTimer('entity_recognition');
          if (entities.length > 0) {
            modulesApplied.push('entityRecognition');
          }
        })()
      );
    }

    // 等待并行任务完成
    await Promise.all(parallelTasks);

    // 4. 查询扩展（依赖规范化结果）
    let expanded: string[] = [];
    if (config.modules.expansion) {
      logger.startTimer('expansion');
      try {
        const expansionResult = await this.expansionModule.expand(
          normalizedQuery,
          config.options.maxExpansions
        );
        expanded = expansionResult.expansions;
        logger.endTimer('expansion');
        if (expanded.length > 0) {
          modulesApplied.push('expansion');
        }
      } catch (error) {
        logger.endTimer('expansion');
        logger.error('查询扩展失败', { error });
      }
    }

    // 5. 查询改写（依赖规范化结果，可选）
    let rewritten: string | undefined;
    if (config.modules.rewrite) {
      logger.startTimer('rewrite');
      try {
        const rewriteResult = await this.rewriteModule.rewrite(
          normalizedQuery,
          config.options.rewriteThreshold
        );
        if (rewriteResult.rewritten !== normalizedQuery) {
          rewritten = rewriteResult.rewritten;
          modulesApplied.push('rewrite');
        }
        logger.endTimer('rewrite');
      } catch (error) {
        logger.endTimer('rewrite');
        logger.error('查询改写失败', { error });
      }
    }

    // 构建元数据
    const metadata: PreprocessMetadata = {
      processingTime: Date.now() - startTime,
      modulesApplied,
      confidence: this.calculateConfidence(modulesApplied, entities.length, expanded.length),
      cached: false,
    };

    return {
      original: query,
      normalized: normalizedQuery,
      expanded,
      entities,
      rewritten,
      spellCorrected,
      metadata,
    };
  }

  /**
   * 创建空结果（当预处理被禁用时）
   */
  private createEmptyResult(query: string): PreprocessedQuery {
    return {
      original: query,
      normalized: query,
      expanded: [],
      entities: [],
      metadata: {
        processingTime: 0,
        modulesApplied: [],
        confidence: 1.0,
        cached: false,
      },
    };
  }

  /**
   * 计算整体置信度
   */
  private calculateConfidence(
    modulesApplied: string[],
    entityCount: number,
    expansionCount: number
  ): number {
    let confidence = 0.5; // 基础置信度

    // 应用的模块越多，置信度越高
    confidence += modulesApplied.length * 0.1;

    // 识别到实体，提升置信度
    if (entityCount > 0) {
      confidence += Math.min(entityCount * 0.05, 0.2);
    }

    // 生成了扩展查询，提升置信度
    if (expansionCount > 0) {
      confidence += Math.min(expansionCount * 0.05, 0.15);
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * 生成缓存键
   */
  private generateCacheKey(query: string, config: PreprocessConfig): string {
    const configHash = JSON.stringify({
      modules: config.modules,
      maxExpansions: config.options.maxExpansions,
    });
    return `${query}:${configHash}`;
  }

  /**
   * 从缓存获取
   */
  private getFromCache(
    query: string,
    config: PreprocessConfig
  ): PreprocessedQuery | null {
    const key = this.generateCacheKey(query, config);
    const cached = this.cache.get(key);

    if (!cached) return null;

    // 检查是否过期
    const now = Date.now();
    const ttl = config.options.cacheTTL * 1000; // 转换为毫秒
    if (now - cached.timestamp > ttl) {
      this.cache.delete(key);
      return null;
    }

    return cached.result;
  }

  /**
   * 添加到缓存
   */
  private addToCache(
    query: string,
    result: PreprocessedQuery,
    config: PreprocessConfig
  ): void {
    const key = this.generateCacheKey(query, config);
    this.cache.set(key, {
      result,
      timestamp: Date.now(),
    });

    // 限制缓存大小
    if (this.cache.size > 1000) {
      // 删除最旧的条目
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
  }

  /**
   * 清空缓存
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * 获取缓存统计
   */
  getCacheStats(): { size: number; hitRate: number } {
    return {
      size: this.cache.size,
      hitRate: 0, // TODO: 实现命中率统计
    };
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<PreprocessConfig>): void {
    this.config = { 
      ...this.config, 
      ...config,
      modules: { ...this.config.modules, ...config.modules },
      options: { ...this.config.options, ...config.options },
    };
  }

  /**
   * 获取当前配置
   */
  getConfig(): PreprocessConfig {
    return { ...this.config };
  }
}

// 导出单例
let queryPreprocessorInstance: QueryPreprocessor | null = null;

export function getQueryPreprocessor(config?: Partial<PreprocessConfig>): QueryPreprocessor {
  if (!queryPreprocessorInstance) {
    queryPreprocessorInstance = new QueryPreprocessor(config);
  }
  return queryPreprocessorInstance;
}
