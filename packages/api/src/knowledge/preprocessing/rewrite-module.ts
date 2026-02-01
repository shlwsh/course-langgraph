/**
 * 查询改写模块
 * 负责评估查询质量并使用 LLM 改写查询
 */

import type { RewriteResult, QueryIntent } from './types';
import { getLLMService } from './llm-service';

/**
 * 查询改写模块类
 */
export class RewriteModule {
  private llmService: ReturnType<typeof getLLMService>;
  private initialized: boolean = false;

  constructor() {
    this.llmService = getLLMService();
  }

  /**
   * 初始化模块
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
  }

  /**
   * 改写查询
   */
  async rewrite(query: string, threshold: number = 0.6): Promise<RewriteResult> {
    await this.initialize();

    // 1. 评估查询质量
    const quality = this.assessQueryQuality(query);

    // 2. 识别查询意图
    const intent = await this.identifyIntent(query);

    // 3. 如果质量足够高，不需要改写
    if (quality > threshold) {
      return {
        rewritten: query,
        intent,
        quality,
        alternatives: [],
      };
    }

    // 4. 使用 LLM 改写
    let rewritten = query;
    try {
      rewritten = await this.llmService.rewriteQuery(query, intent);
    } catch (error) {
      console.error('Failed to rewrite query:', error);
    }

    // 5. 生成备选改写（可选）
    const alternatives: string[] = [];

    return {
      rewritten,
      intent,
      quality: this.assessQueryQuality(rewritten),
      alternatives,
    };
  }

  /**
   * 评估查询质量
   */
  private assessQueryQuality(query: string): number {
    let score = 0.5; // 基础分

    // 1. 长度评分（5-50 字符为佳）
    const length = query.length;
    if (length >= 5 && length <= 50) {
      score += 0.2;
    } else if (length < 5) {
      score -= 0.2;
    } else if (length > 100) {
      score -= 0.1;
    }

    // 2. 词数评分（2-10 个词为佳）
    const words = query.split(/\s+/).filter(w => w.length > 0);
    if (words.length >= 2 && words.length <= 10) {
      score += 0.15;
    } else if (words.length === 1) {
      score -= 0.15;
    }

    // 3. 是否包含疑问词
    const questionWords = ['什么', '如何', '怎么', '为什么', '哪里', '谁', '何时', 
                          'what', 'how', 'why', 'where', 'who', 'when', 'which'];
    const hasQuestionWord = questionWords.some(word => 
      query.toLowerCase().includes(word)
    );
    if (hasQuestionWord) {
      score += 0.1;
    }

    // 4. 是否包含动词
    const actionWords = ['搜索', '查找', '获取', '查询', '检索', '寻找', '了解', '学习',
                        'search', 'find', 'get', 'query', 'retrieve', 'look', 'learn'];
    const hasActionWord = actionWords.some(word => 
      query.toLowerCase().includes(word)
    );
    if (hasActionWord) {
      score += 0.05;
    }

    // 5. 是否过于口语化
    const informalWords = ['啊', '呀', '吧', '呢', '哦', '嗯', '额'];
    const hasInformalWord = informalWords.some(word => query.includes(word));
    if (hasInformalWord) {
      score -= 0.1;
    }

    // 6. 是否包含特殊字符过多
    const specialChars = query.match(/[!@#$%^&*()_+=\[\]{};':"\\|,.<>?]/g);
    if (specialChars && specialChars.length > 3) {
      score -= 0.1;
    }

    // 7. 是否全是数字或符号
    if (/^[\d\s\W]+$/.test(query)) {
      score -= 0.3;
    }

    // 确保分数在 0-1 之间
    return Math.max(0, Math.min(1, score));
  }

  /**
   * 识别查询意图
   */
  private async identifyIntent(query: string): Promise<QueryIntent> {
    // 基于规则的简单意图识别
    const lowerQuery = query.toLowerCase();

    // 定义查询
    if (lowerQuery.includes('什么是') || lowerQuery.includes('是什么') ||
        lowerQuery.includes('what is') || lowerQuery.includes('define') ||
        lowerQuery.includes('定义') || lowerQuery.includes('含义')) {
      return 'definition';
    }

    // 操作查询
    if (lowerQuery.includes('如何') || lowerQuery.includes('怎么') ||
        lowerQuery.includes('how to') || lowerQuery.includes('怎样') ||
        lowerQuery.includes('方法') || lowerQuery.includes('步骤')) {
      return 'howto';
    }

    // 比较查询
    if (lowerQuery.includes('比较') || lowerQuery.includes('对比') ||
        lowerQuery.includes('区别') || lowerQuery.includes('差异') ||
        lowerQuery.includes('compare') || lowerQuery.includes('difference') ||
        lowerQuery.includes('vs') || lowerQuery.includes('versus')) {
      return 'comparison';
    }

    // 观点查询
    if (lowerQuery.includes('认为') || lowerQuery.includes('觉得') ||
        lowerQuery.includes('看法') || lowerQuery.includes('观点') ||
        lowerQuery.includes('opinion') || lowerQuery.includes('think') ||
        lowerQuery.includes('评价') || lowerQuery.includes('怎么样')) {
      return 'opinion';
    }

    // 事实查询（默认）
    if (lowerQuery.includes('什么') || lowerQuery.includes('哪') ||
        lowerQuery.includes('谁') || lowerQuery.includes('何时') ||
        lowerQuery.includes('where') || lowerQuery.includes('when') ||
        lowerQuery.includes('who') || lowerQuery.includes('what')) {
      return 'factual';
    }

    // 如果无法确定，尝试使用 LLM
    try {
      const llmIntent = await this.llmService.identifyIntent(query);
      return llmIntent as QueryIntent;
    } catch (error) {
      return 'other';
    }
  }

  /**
   * 生成备选改写
   */
  private async generateAlternatives(
    query: string,
    intent: QueryIntent,
    count: number = 2
  ): Promise<string[]> {
    // 简单实现：基于意图生成不同风格的改写
    const alternatives: string[] = [];

    try {
      // 可以调用 LLM 生成多个改写版本
      const expansions = await this.llmService.generateExpansions(query, count);
      alternatives.push(...expansions);
    } catch (error) {
      console.error('Failed to generate alternatives:', error);
    }

    return alternatives;
  }

  /**
   * 批量改写
   */
  async rewriteBatch(queries: string[]): Promise<RewriteResult[]> {
    const results: RewriteResult[] = [];

    for (const query of queries) {
      try {
        const result = await this.rewrite(query);
        results.push(result);
      } catch (error) {
        // 如果改写失败，返回原查询
        results.push({
          rewritten: query,
          intent: 'other',
          quality: 0.5,
          alternatives: [],
        });
      }
    }

    return results;
  }
}

// 导出单例
let rewriteModuleInstance: RewriteModule | null = null;

export function getRewriteModule(): RewriteModule {
  if (!rewriteModuleInstance) {
    rewriteModuleInstance = new RewriteModule();
  }
  return rewriteModuleInstance;
}
