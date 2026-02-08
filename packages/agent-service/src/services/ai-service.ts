/**
 * AI 服务层
 * 提供 Skill 生成、改进、验证等 AI 功能
 */

import { logger } from '../utils/logger';

const AI_SERVICE_LOGGER_PREFIX = '[AI服务]';

/**
 * AI 服务配置
 */
interface AIServiceConfig {
  provider: 'ollama' | 'dashscope';
  baseUrl: string;
  apiKey?: string;
  model: string;
  temperature: number;
  timeout: number;
  maxRetries: number;
}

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
}

/**
 * Ollama API 响应
 */
interface OllamaResponse {
  model: string;
  created_at: string;
  message: {
    role: string;
    content: string;
  };
  done: boolean;
}

/**
 * AI 服务类
 */
export class AIService {
  private config: AIServiceConfig;

  constructor(config?: Partial<AIServiceConfig>) {
    // 根据环境变量决定使用哪个 AI 服务提供商
    const provider = process.env.DASHSCOPE_API_KEY ? 'dashscope' : 'ollama';
    
    this.config = {
      provider,
      baseUrl: provider === 'dashscope' 
        ? (process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1')
        : (process.env.OLLAMA_BASE_URL || 'http://localhost:11434'),
      apiKey: process.env.DASHSCOPE_API_KEY,
      model: process.env.DASHSCOPE_MODEL || 'qwen2.5-coder:7b',
      temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.7'),
      timeout: 90000, // 90 秒超时
      maxRetries: 3,
      ...config
    };

    logger.info(`${AI_SERVICE_LOGGER_PREFIX} AI 服务初始化完成`, {
      provider: this.config.provider,
      baseUrl: this.config.baseUrl,
      model: this.config.model
    });
  }

  /**
   * 生成 Skill
   */
  async generateSkill(request: GenerateSkillRequest): Promise<GenerateSkillResponse> {
    const startTime = Date.now();
    const log: Array<{ step: string; timestamp: string; details: string }> = [];

    try {
      logger.info(`${AI_SERVICE_LOGGER_PREFIX} 开始生成 Skill`, { description: request.description });

      // 步骤 1：需求分析
      log.push({
        step: 'analyze_requirements',
        timestamp: new Date().toISOString(),
        details: '开始分析需求'
      });

      const requirements = await this.analyzeRequirements(request);

      log.push({
        step: 'analyze_requirements',
        timestamp: new Date().toISOString(),
        details: '需求分析完成'
      });

      // 步骤 2：生成元数据
      log.push({
        step: 'generate_metadata',
        timestamp: new Date().toISOString(),
        details: '开始生成元数据'
      });

      const metadata = await this.generateMetadata(requirements, request);

      log.push({
        step: 'generate_metadata',
        timestamp: new Date().toISOString(),
        details: '元数据生成完成'
      });

      // 步骤 3：生成脚本
      log.push({
        step: 'generate_script',
        timestamp: new Date().toISOString(),
        details: '开始生成脚本'
      });

      const script = await this.generateScript(metadata, requirements, request);

      log.push({
        step: 'generate_script',
        timestamp: new Date().toISOString(),
        details: '脚本生成完成'
      });

      // 计算置信度
      const duration = Date.now() - startTime;
      const confidence = this.calculateConfidence(metadata, script, duration);

      logger.info(`${AI_SERVICE_LOGGER_PREFIX} Skill 生成成功`, {
        duration,
        confidence
      });

      return {
        metadata,
        script,
        log,
        confidence
      };
    } catch (error: any) {
      logger.error(`${AI_SERVICE_LOGGER_PREFIX} Skill 生成失败`, { error: error.message });
      throw new Error(`Skill 生成失败: ${error.message}`);
    }
  }

  /**
   * 改进 Skill
   */
  async improveSkill(request: ImproveSkillRequest): Promise<ImproveSkillResponse> {
    try {
      logger.info(`${AI_SERVICE_LOGGER_PREFIX} 开始分析 Skill`, { skillId: request.skillId });

      // 分析代码质量
      const suggestions = await this.analyzeCode(request);

      // 计算整体评分
      const overallScore = this.calculateOverallScore(suggestions);

      logger.info(`${AI_SERVICE_LOGGER_PREFIX} Skill 分析完成`, {
        skillId: request.skillId,
        suggestionsCount: suggestions.length
      });

      return {
        suggestions,
        overallScore
      };
    } catch (error: any) {
      logger.error(`${AI_SERVICE_LOGGER_PREFIX} Skill 分析失败`, { error: error.message });
      throw new Error(`Skill 分析失败: ${error.message}`);
    }
  }

  /**
   * 调用 LLM API（支持 Ollama 和 DashScope）
   */
  private async callLLM(prompt: string): Promise<string> {
    if (this.config.provider === 'dashscope') {
      return await this.callDashScope(prompt);
    } else {
      return await this.callOllama(prompt);
    }
  }

  /**
   * 调用 Ollama API
   */
  private async callOllama(prompt: string): Promise<string> {
    const response = await fetch(`${this.config.baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ],
        stream: false,
        options: {
          temperature: this.config.temperature
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama API 调用失败: ${response.statusText}`);
    }

    const data = await response.json() as OllamaResponse;
    return data.message.content;
  }

  /**
   * 调用 DashScope API（OpenAI 兼容接口）
   */
  private async callDashScope(prompt: string): Promise<string> {
    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: this.config.temperature
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DashScope API 调用失败: ${response.statusText} - ${errorText}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
  }

  /**
   * 分析需求
   */
  private async analyzeRequirements(request: GenerateSkillRequest): Promise<any> {
    const prompt = `你是一个专业的需求分析师。请分析用户的 Skill 需求描述，提取关键信息。

用户描述：
${request.description}

参考示例：
${JSON.stringify(request.examples || [])}

请以 JSON 格式输出分析结果，包含以下字段：
- inputs: 输入参数列表，每个参数包含 name、type、description、required
- outputs: 输出结果的类型和描述
- steps: 执行步骤列表，描述处理逻辑

要求：
1. 准确识别所有输入参数及其类型
2. 明确输出结果的结构
3. 将处理逻辑分解为清晰的步骤
4. 使用中文描述
5. 只返回 JSON，不要其他内容`;

    const result = await this.executeWithRetry(async () => {
      return await this.callLLM(prompt);
    });

    // 解析 JSON 结果
    try {
      const jsonMatch = result.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      throw new Error('无法解析需求分析结果');
    } catch (error) {
      logger.warn(`${AI_SERVICE_LOGGER_PREFIX} 需求分析结果解析失败，使用默认结构`, { error });
      return {
        inputs: [],
        outputs: { type: 'object', description: '执行结果' },
        steps: ['处理输入', '执行逻辑', '返回结果']
      };
    }
  }

  /**
   * 生成元数据
   */
  private async generateMetadata(requirements: any, request: GenerateSkillRequest): Promise<any> {
    const prompt = `你是一个 Skill 元数据生成专家。请根据需求分析结果生成 SKILL.md 的元数据。

需求分析结果：
${JSON.stringify(requirements)}

用户偏好：
${JSON.stringify(request.preferences || {})}

请生成包含以下字段的 JSON 对象：
- name: skill 名称（kebab-case 格式）
- description: 简短描述（不超过 100 字）
- version: 版本号（默认 1.0.0）
- author: 作者名（默认 AI Generator）
- parameters: 参数数组，每个参数包含 name、type、description、required、default（可选）
- returns: 返回类型

要求：
1. name 使用 kebab-case 格式
2. description 简洁明了
3. parameters 完整定义所有输入参数
4. 使用中文描述
5. 只返回 JSON，不要其他内容`;

    const result = await this.executeWithRetry(async () => {
      return await this.callLLM(prompt);
    });

    // 解析结果
    try {
      const jsonMatch = result.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      throw new Error('无法解析元数据');
    } catch (error) {
      logger.warn(`${AI_SERVICE_LOGGER_PREFIX} 元数据解析失败，使用默认结构`, { error });
      return {
        name: 'generated-skill',
        description: request.description,
        version: '1.0.0',
        author: 'AI Generator',
        parameters: requirements.inputs || [],
        returns: 'object'
      };
    }
  }

  /**
   * 生成脚本
   */
  private async generateScript(metadata: any, requirements: any, request: GenerateSkillRequest): Promise<string> {
    const prompt = `你是一个 TypeScript 代码生成专家。请根据元数据和需求生成 Skill 的执行脚本。

元数据：
${JSON.stringify(metadata)}

需求分析：
${JSON.stringify(requirements)}

参考示例：
${JSON.stringify(request.examples || [])}

用户偏好：
${JSON.stringify(request.preferences || {})}

请生成符合以下结构的 TypeScript 代码：

\`\`\`typescript
/**
 * 参数接口定义
 */
export interface Params {
  // 根据元数据定义参数
}

/**
 * 返回结果接口定义
 */
export interface Result {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * 执行函数
 * @param params 输入参数
 * @returns 执行结果
 */
export async function execute(params: Params): Promise<Result> {
  try {
    // 1. 参数验证
    
    // 2. 执行业务逻辑
    
    // 3. 返回结果
    return {
      success: true,
      data: result
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}
\`\`\`

要求：
1. 使用 TypeScript 严格类型
2. 包含完整的错误处理
3. 添加详细的中文注释
4. 代码风格符合用户偏好
5. 实现所有需求步骤
6. 确保代码可以直接运行`;

    const result = await this.executeWithRetry(async () => {
      return await this.callLLM(prompt);
    });

    // 提取代码块
    const codeMatch = result.match(/```typescript\n([\s\S]*?)\n```/);
    if (codeMatch) {
      return codeMatch[1];
    }

    // 如果没有代码块标记，返回整个内容
    return result;
  }

  /**
   * 分析代码
   */
  private async analyzeCode(request: ImproveSkillRequest): Promise<any[]> {
    const aspectsDesc = request.aspects.map(a => {
      const map: Record<string, string> = {
        'quality': '代码质量（可读性、可维护性、代码规范）',
        'error-handling': '错误处理（异常捕获、错误提示、边界情况）',
        'performance': '性能优化（算法效率、资源使用、缓存策略）',
        'security': '安全性（输入验证、权限检查、敏感信息）',
        'documentation': '文档完整性（注释、类型定义、使用说明）'
      };
      return map[a] || a;
    }).join('、');

    const prompt = `你是一个资深的代码审查专家。请分析以下 Skill 代码，并提供改进建议。

## Skill ID
${request.skillId}

## 元数据 (SKILL.md)
\`\`\`markdown
${request.currentCode.metadata}
\`\`\`

## 脚本代码 (process.ts)
\`\`\`typescript
${request.currentCode.script}
\`\`\`

## 上下文信息
${request.context ? JSON.stringify(request.context, null, 2) : '无'}

## 分析方面
请重点关注以下方面：${aspectsDesc}

## 输出要求
请以 JSON 数组格式输出改进建议，每个建议包含以下字段：
- id: 建议唯一标识（使用 UUID 格式）
- type: 建议类型（refactor/bug-fix/optimization/security/documentation）
- priority: 优先级（high/medium/low）
- title: 建议标题（简短描述）
- description: 详细描述（说明问题和改进方案）
- changes: 代码变更数组，每个变更包含：
  - file: 文件类型（metadata/script）
  - oldCode: 原代码片段
  - newCode: 新代码片段
  - lineRange: 行号范围 [起始行, 结束行]
- benefits: 收益列表（改进后的好处）
- risks: 风险列表（可选，潜在的风险）

要求：
1. 建议要具体、可操作
2. 代码片段要完整、准确
3. 优先级要合理
4. 使用中文描述
5. 只返回 JSON 数组，不要其他内容
6. 至少提供 3-5 条建议`;

    const result = await this.executeWithRetry(async () => {
      return await this.callLLM(prompt);
    });

    // 解析 JSON 结果
    try {
      const jsonMatch = result.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const suggestions = JSON.parse(jsonMatch[0]);
        
        // 确保每个建议都有 ID
        return suggestions.map((s: any, index: number) => ({
          id: s.id || `suggestion-${Date.now()}-${index}`,
          type: s.type || 'refactor',
          priority: s.priority || 'medium',
          title: s.title || '代码改进建议',
          description: s.description || '',
          changes: s.changes || [],
          benefits: s.benefits || [],
          risks: s.risks
        }));
      }
      throw new Error('无法解析分析结果');
    } catch (error) {
      logger.warn(`${AI_SERVICE_LOGGER_PREFIX} 代码分析结果解析失败，返回默认建议`, { error });
      
      // 返回一些通用建议
      return [
        {
          id: `suggestion-${Date.now()}-1`,
          type: 'documentation',
          priority: 'medium',
          title: '添加更详细的注释',
          description: '建议为关键函数和复杂逻辑添加更详细的中文注释，提高代码可读性。',
          changes: [],
          benefits: ['提高代码可读性', '便于团队协作', '降低维护成本'],
          risks: []
        },
        {
          id: `suggestion-${Date.now()}-2`,
          type: 'error-handling',
          priority: 'high',
          title: '增强错误处理',
          description: '建议添加更完善的错误处理机制，包括参数验证和异常捕获。',
          changes: [],
          benefits: ['提高程序健壮性', '更好的错误提示', '避免程序崩溃'],
          risks: []
        }
      ];
    }
  }

  /**
   * 计算置信度
   */
  private calculateConfidence(metadata: any, script: string, duration: number): number {
    let confidence = 1.0;

    // 根据生成时间调整置信度
    if (duration > 60000) {
      confidence -= 0.1;
    }

    // 根据代码长度调整置信度
    if (script.length < 100) {
      confidence -= 0.2;
    }

    // 根据参数数量调整置信度
    if (!metadata.parameters || metadata.parameters.length === 0) {
      confidence -= 0.1;
    }

    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * 计算整体评分
   */
  private calculateOverallScore(suggestions: any[]): any {
    // 基础分数
    let quality = 85;
    let maintainability = 80;
    let performance = 85;
    let security = 90;

    // 根据建议类型和优先级调整分数
    suggestions.forEach(s => {
      const deduction = s.priority === 'high' ? 10 : s.priority === 'medium' ? 5 : 2;
      
      switch (s.type) {
        case 'refactor':
          quality -= deduction;
          maintainability -= deduction;
          break;
        case 'bug-fix':
          quality -= deduction * 1.5;
          break;
        case 'optimization':
          performance -= deduction;
          break;
        case 'security':
          security -= deduction * 2;
          break;
        case 'documentation':
          maintainability -= deduction * 0.5;
          break;
      }
    });

    // 确保分数在 0-100 范围内
    return {
      quality: Math.max(0, Math.min(100, quality)),
      maintainability: Math.max(0, Math.min(100, maintainability)),
      performance: Math.max(0, Math.min(100, performance)),
      security: Math.max(0, Math.min(100, security))
    };
  }

  /**
   * 带重试的执行
   */
  private async executeWithRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error | null = null;

    for (let i = 0; i < this.config.maxRetries; i++) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('请求超时')), this.config.timeout);
        });

        const result = await Promise.race([fn(), timeoutPromise]);
        return result;
      } catch (error: any) {
        lastError = error;
        logger.warn(`${AI_SERVICE_LOGGER_PREFIX} 执行失败，重试 ${i + 1}/${this.config.maxRetries}`, {
          error: error.message
        });

        // 指数退避
        if (i < this.config.maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000));
        }
      }
    }

    throw lastError || new Error('执行失败');
  }

  /**
   * 检查服务可用性
   */
  async checkAvailability(): Promise<boolean> {
    try {
      if (this.config.provider === 'dashscope') {
        // 检查 DashScope API
        const response = await fetch(`${this.config.baseUrl}/models`, {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`
          }
        });
        return response.ok;
      } else {
        // 检查 Ollama API
        const response = await fetch(`${this.config.baseUrl}/api/tags`);
        return response.ok;
      }
    } catch (error) {
      logger.error(`${AI_SERVICE_LOGGER_PREFIX} AI 服务不可用`, { error });
      return false;
    }
  }
}

/**
 * 创建 AI 服务实例
 */
export function createAIService(config?: Partial<AIServiceConfig>): AIService {
  return new AIService(config);
}
