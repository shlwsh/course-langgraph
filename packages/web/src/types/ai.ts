/**
 * AI 服务相关类型定义
 */

/**
 * Skill 生成请求
 */
export interface GenerateSkillRequest {
  description: string;
  language: 'zh' | 'en';
  examples?: Array<{
    input: any;
    output: any;
    description: string;
  }>;
  preferences?: {
    codeStyle?: 'functional' | 'object-oriented';
    errorHandling?: 'throw' | 'return-error';
    includeLogging?: boolean;
  };
}

/**
 * Skill 生成响应
 */
export interface GenerateSkillResponse {
  metadata: {
    name: string;
    description: string;
    version: string;
    author: string;
    parameters: Array<{
      name: string;
      type: string;
      description: string;
      required: boolean;
      default?: any;
    }>;
    returns: string;
  };
  script: string;
  log: Array<{
    step: string;
    timestamp: string;
    details: string;
  }>;
  confidence: number;
  duration?: number;
}

/**
 * Skill 改进请求
 */
export interface ImproveSkillRequest {
  skillId: string;
  currentCode: {
    metadata: string;
    script: string;
  };
  aspects: Array<'quality' | 'error-handling' | 'performance' | 'security' | 'documentation'>;
  context?: {
    recentErrors?: string[];
    usageStats?: {
      executionCount: number;
      averageDuration: number;
      errorRate: number;
    };
  };
}

/**
 * Skill 改进响应
 */
export interface ImproveSkillResponse {
  suggestions: Array<{
    id: string;
    type: 'refactor' | 'bug-fix' | 'optimization' | 'security' | 'documentation';
    priority: 'high' | 'medium' | 'low';
    title: string;
    description: string;
    changes: Array<{
      file: 'metadata' | 'script';
      oldCode: string;
      newCode: string;
      lineRange: [number, number];
    }>;
    benefits: string[];
    risks?: string[];
  }>;
  overallScore: {
    quality: number;
    maintainability: number;
    performance: number;
    security: number;
  };
  duration?: number;
}

/**
 * AI 服务状态
 */
export interface AIServiceStatus {
  available: boolean;
  config: {
    provider: 'ollama' | 'dashscope';
    baseUrl: string;
    model: string;
    temperature: number;
  };
}
