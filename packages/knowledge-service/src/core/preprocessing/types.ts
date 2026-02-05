/**
 * 查询预处理模块 - 类型定义
 */

// ============================================
// 预处理配置
// ============================================

export interface PreprocessConfig {
  enabled: boolean;
  modules: {
    normalization: boolean;
    expansion: boolean;
    entityRecognition: boolean;
    rewrite: boolean;
    spellCheck: boolean;
  };
  options: {
    maxExpansions: number;          // 最大扩展数量
    entityWeightBoost: number;      // 实体权重提升倍数
    rewriteThreshold: number;       // 改写阈值
    cacheEnabled: boolean;          // 是否启用缓存
    cacheTTL: number;               // 缓存过期时间（秒）
  };
}

// 默认配置（优化后）
export const DEFAULT_PREPROCESS_CONFIG: PreprocessConfig = {
  enabled: true,
  modules: {
    normalization: true,
    expansion: true,
    entityRecognition: true,
    rewrite: false,        // 默认关闭，因为较慢
    spellCheck: true,
  },
  options: {
    maxExpansions: 4,              // 3 → 4 (增加扩展查询数量)
    entityWeightBoost: 2.0,        // 1.5 → 2.0 (提升实体权重提升倍数)
    rewriteThreshold: 0.6,
    cacheEnabled: true,
    cacheTTL: 3600,
  },
};

// ============================================
// 预处理结果
// ============================================

export interface PreprocessedQuery {
  original: string;                 // 原始查询
  normalized: string;               // 规范化后的查询
  expanded: string[];               // 扩展查询列表
  entities: RecognizedEntity[];     // 识别的实体
  rewritten?: string;               // 改写后的查询
  spellCorrected?: string;          // 拼写纠正后的查询
  metadata: PreprocessMetadata;     // 预处理元数据
}

// ============================================
// 实体相关类型
// ============================================

export interface RecognizedEntity {
  text: string;                     // 实体文本
  type: EntityType;                 // 实体类型
  position: [number, number];       // 在原查询中的位置
  weight: number;                   // 权重
  confidence: number;               // 置信度
}

export type EntityType = 
  | 'person'          // 人名
  | 'location'        // 地名
  | 'organization'    // 组织名
  | 'date'            // 日期
  | 'time'            // 时间
  | 'number'          // 数字
  | 'term'            // 专业术语
  | 'other';          // 其他

// ============================================
// 预处理元数据
// ============================================

export interface PreprocessMetadata {
  processingTime: number;           // 处理时间（ms）
  modulesApplied: string[];         // 应用的模块
  confidence: number;               // 整体置信度
  suggestions?: string[];           // 改进建议
  cached: boolean;                  // 是否来自缓存
}

// ============================================
// 规范化结果
// ============================================

export interface NormalizationResult {
  normalized: string;
  removedStopwords: string[];
  stemmedWords: Map<string, string>;
  language: 'zh' | 'en' | 'mixed';
}

// ============================================
// 扩展结果
// ============================================

export interface ExpansionResult {
  expansions: string[];
  synonyms: Map<string, string[]>;
  relatedPhrases: string[];
}

// ============================================
// 改写结果
// ============================================

export interface RewriteResult {
  rewritten: string;
  intent: QueryIntent;
  quality: number;                  // 0-1
  alternatives: string[];
}

export type QueryIntent = 
  | 'factual'         // 事实查询
  | 'definition'      // 定义查询
  | 'howto'           // 操作查询
  | 'comparison'      // 比较查询
  | 'opinion'         // 观点查询
  | 'other';          // 其他

// ============================================
// 拼写检查结果
// ============================================

export interface SpellCheckResult {
  corrected: string;
  corrections: SpellCorrection[];
  hasMistakes: boolean;
}

export interface SpellCorrection {
  original: string;
  suggestion: string;
  confidence: number;
  position: [number, number];
}

// ============================================
// 配置存储
// ============================================

export interface StopwordsConfig {
  chinese: string[];
  english: string[];
  custom: string[];
}

export interface SynonymsConfig {
  general: Map<string, string[]>;
  domain: Map<string, string[]>;
}

export interface EntityWeightsConfig {
  person: number;
  location: number;
  organization: number;
  date: number;
  time: number;
  number: number;
  term: number;
  other: number;
}

// 默认实体权重
// 默认实体权重配置（优化后）
export const DEFAULT_ENTITY_WEIGHTS: EntityWeightsConfig = {
  person: 2.0,        // 1.8 → 2.0 (提升人名权重)
  location: 1.8,      // 1.6 → 1.8 (提升地名权重)
  organization: 2.0,  // 1.7 → 2.0 (提升组织名权重)
  date: 2.0,          // 1.3 → 2.0 (提升日期权重)
  time: 1.5,          // 1.2 → 1.5 (提升时间权重)
  number: 1.3,        // 1.1 → 1.3 (提升数字权重)
  term: 2.5,          // 2.0 → 2.5 (提升专业术语权重)
  other: 1.0,         // 保持不变
};

// ============================================
// 预处理指标
// ============================================

export interface PreprocessMetrics {
  totalQueries: number;
  cachedQueries: number;
  avgProcessingTime: number;
  moduleMetrics: {
    normalization: ModuleMetrics;
    expansion: ModuleMetrics;
    entityRecognition: ModuleMetrics;
    rewrite: ModuleMetrics;
    spellCheck: ModuleMetrics;
  };
}

export interface ModuleMetrics {
  callCount: number;
  avgDuration: number;
  successRate: number;
  errorCount: number;
}
