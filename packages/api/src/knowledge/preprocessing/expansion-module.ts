/**
 * 查询扩展模块
 * 负责生成查询的同义词和变体
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { ExpansionResult } from './types';
import { getLLMService } from './llm-service';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * 查询扩展模块类
 */
export class ExpansionModule {
  private synonymsMap: Map<string, string[]>;
  private llmService: ReturnType<typeof getLLMService>;
  private initialized: boolean = false;

  constructor() {
    this.synonymsMap = new Map();
    this.llmService = getLLMService();
  }

  /**
   * 初始化模块
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      // 加载同义词库
      const synonymsPath = join(__dirname, 'data', 'synonyms.json');
      const synonymsContent = readFileSync(synonymsPath, 'utf-8');
      const synonymsData = JSON.parse(synonymsContent);

      // 转换为 Map
      for (const [key, values] of Object.entries(synonymsData)) {
        this.synonymsMap.set(key.toLowerCase(), values as string[]);
      }

      this.initialized = true;
    } catch (error) {
      console.error('Failed to load synonyms:', error);
      this.initialized = true;
    }
  }

  /**
   * 扩展查询
   */
  async expand(query: string, maxExpansions: number = 3): Promise<ExpansionResult> {
    await this.initialize();

    // 1. 提取关键词
    const keywords = this.extractKeywords(query);

    // 2. 从同义词库获取同义词
    const synonyms = this.getSynonyms(keywords);

    // 3. 使用 LLM 生成查询变体
    let llmExpansions: string[] = [];
    try {
      llmExpansions = await this.llmService.generateExpansions(query, maxExpansions);
    } catch (error) {
      console.error('LLM expansion failed:', error);
    }

    // 4. 基于同义词生成变体
    const synonymBasedExpansions = this.generateSynonymBasedExpansions(query, synonyms);

    // 5. 合并和去重
    const allExpansions = [
      ...llmExpansions,
      ...synonymBasedExpansions,
    ];
    const uniqueExpansions = this.deduplicateExpansions(allExpansions, query);

    // 6. 计算相关性并排序
    const rankedExpansions = this.rankExpansions(query, uniqueExpansions);

    // 7. 返回 top-N
    return {
      expansions: rankedExpansions.slice(0, maxExpansions),
      synonyms,
      relatedPhrases: [],
    };
  }

  /**
   * 提取关键词
   */
  private extractKeywords(query: string): string[] {
    // 简单分词
    const tokens = query
      .toLowerCase()
      .split(/[\s,，。！？；：、]+/)
      .filter(t => t.length > 1);

    return tokens;
  }

  /**
   * 获取同义词
   */
  private getSynonyms(keywords: string[]): Map<string, string[]> {
    const result = new Map<string, string[]>();

    for (const keyword of keywords) {
      const lowerKeyword = keyword.toLowerCase();
      
      // 精确匹配
      if (this.synonymsMap.has(lowerKeyword)) {
        result.set(keyword, this.synonymsMap.get(lowerKeyword)!);
        continue;
      }

      // 模糊匹配（包含关系）
      for (const [key, values] of this.synonymsMap.entries()) {
        if (key.includes(lowerKeyword) || lowerKeyword.includes(key)) {
          result.set(keyword, values);
          break;
        }
      }
    }

    return result;
  }

  /**
   * 基于同义词生成扩展查询
   */
  private generateSynonymBasedExpansions(
    query: string,
    synonyms: Map<string, string[]>
  ): string[] {
    const expansions: string[] = [];

    // 为每个有同义词的关键词生成一个变体
    for (const [keyword, synonymList] of synonyms.entries()) {
      if (synonymList.length === 0) continue;

      // 使用第一个同义词替换
      const synonym = synonymList[0];
      const expansion = query.replace(
        new RegExp(keyword, 'gi'),
        synonym
      );

      if (expansion !== query) {
        expansions.push(expansion);
      }

      // 如果有多个同义词，再生成一个变体
      if (synonymList.length > 1) {
        const synonym2 = synonymList[1];
        const expansion2 = query.replace(
          new RegExp(keyword, 'gi'),
          synonym2
        );

        if (expansion2 !== query && expansion2 !== expansion) {
          expansions.push(expansion2);
        }
      }
    }

    return expansions;
  }

  /**
   * 去重扩展查询
   */
  private deduplicateExpansions(expansions: string[], originalQuery: string): string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    // 添加原始查询到已见集合
    seen.add(originalQuery.toLowerCase().trim());

    for (const expansion of expansions) {
      const normalized = expansion.toLowerCase().trim();
      
      // 跳过空字符串和原始查询
      if (!normalized || normalized === originalQuery.toLowerCase().trim()) {
        continue;
      }

      // 跳过已见过的
      if (seen.has(normalized)) {
        continue;
      }

      seen.add(normalized);
      result.push(expansion.trim());
    }

    return result;
  }

  /**
   * 计算查询相似度（简单的 Jaccard 相似度）
   */
  private calculateSimilarity(query1: string, query2: string): number {
    const tokens1 = new Set(query1.toLowerCase().split(/\s+/));
    const tokens2 = new Set(query2.toLowerCase().split(/\s+/));

    const intersection = new Set([...tokens1].filter(x => tokens2.has(x)));
    const union = new Set([...tokens1, ...tokens2]);

    return intersection.size / union.size;
  }

  /**
   * 排序扩展查询
   */
  private rankExpansions(originalQuery: string, expansions: string[]): string[] {
    // 计算每个扩展与原查询的相似度
    const scored = expansions.map(expansion => ({
      expansion,
      similarity: this.calculateSimilarity(originalQuery, expansion),
    }));

    // 按相似度排序（相似度适中的排在前面）
    // 太相似的可能没有扩展效果，太不相似的可能偏离主题
    scored.sort((a, b) => {
      const scoreA = Math.abs(a.similarity - 0.6); // 目标相似度 0.6
      const scoreB = Math.abs(b.similarity - 0.6);
      return scoreA - scoreB;
    });

    return scored.map(s => s.expansion);
  }

  /**
   * 添加自定义同义词
   */
  addSynonyms(word: string, synonyms: string[]): void {
    const lowerWord = word.toLowerCase();
    const existing = this.synonymsMap.get(lowerWord) || [];
    this.synonymsMap.set(lowerWord, [...existing, ...synonyms]);
  }

  /**
   * 获取同义词库大小
   */
  getSynonymsCount(): number {
    return this.synonymsMap.size;
  }
}

// 导出单例
let expansionModuleInstance: ExpansionModule | null = null;

export function getExpansionModule(): ExpansionModule {
  if (!expansionModuleInstance) {
    expansionModuleInstance = new ExpansionModule();
  }
  return expansionModuleInstance;
}
