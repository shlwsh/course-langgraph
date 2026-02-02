/**
 * 拼写检查模块
 * 负责检测和纠正拼写错误
 */

import type { SpellCheckResult, SpellCorrection } from './types';

/**
 * 拼写检查模块类
 */
export class SpellCheckModule {
  private dictionary: Set<string>;
  private wordFrequency: Map<string, number>;
  private initialized: boolean = false;

  constructor() {
    this.dictionary = new Set();
    this.wordFrequency = new Map();
  }

  /**
   * 初始化模块
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    // 加载基础英文词典
    this.loadBasicDictionary();
    
    this.initialized = true;
  }

  /**
   * 加载基础词典
   */
  private loadBasicDictionary(): void {
    // 常用英文单词
    const commonWords = [
      'search', 'find', 'query', 'document', 'file', 'data', 'information',
      'knowledge', 'base', 'system', 'accuracy', 'precision', 'optimize',
      'improve', 'enhance', 'feature', 'function', 'method', 'approach',
      'problem', 'issue', 'solution', 'result', 'performance', 'quality',
      'user', 'interface', 'design', 'implementation', 'algorithm', 'process',
      'retrieve', 'index', 'vector', 'embedding', 'semantic', 'relevance',
      'ranking', 'score', 'weight', 'filter', 'sort', 'match', 'similar',
      'content', 'text', 'word', 'phrase', 'sentence', 'paragraph', 'page',
      'database', 'table', 'record', 'field', 'value', 'key', 'query',
      'select', 'insert', 'update', 'delete', 'create', 'modify', 'remove',
    ];

    commonWords.forEach((word, index) => {
      this.dictionary.add(word.toLowerCase());
      this.wordFrequency.set(word.toLowerCase(), commonWords.length - index);
    });

    // 常用中文词汇（拼音）
    const chineseWords = [
      '搜索', '检索', '查询', '文档', '知识库', '优化', '精度', '准确',
      '系统', '功能', '方法', '问题', '解决', '结果', '性能', '质量',
    ];

    chineseWords.forEach(word => {
      this.dictionary.add(word);
      this.wordFrequency.set(word, 100);
    });
  }

  /**
   * 检查拼写
   */
  async check(query: string): Promise<SpellCheckResult> {
    await this.initialize();

    const tokens = this.tokenize(query);
    const corrections: SpellCorrection[] = [];

    let corrected = query;
    let offset = 0;

    for (const token of tokens) {
      if (!this.isWord(token.text)) continue;

      const position = query.indexOf(token.text, offset);
      offset = position + token.text.length;

      // 检查是否在词典中
      if (!this.isInDictionary(token.text)) {
        const suggestions = this.generateSuggestions(token.text);

        if (suggestions.length > 0) {
          const bestSuggestion = suggestions[0];
          const confidence = this.calculateConfidence(token.text, bestSuggestion);

          // 只在置信度足够高时才纠正
          if (confidence > 0.7) {
            corrections.push({
              original: token.text,
              suggestion: bestSuggestion,
              confidence,
              position: [position, position + token.text.length],
            });

            // 应用纠正
            corrected = corrected.replace(token.text, bestSuggestion);
          }
        }
      }
    }

    return {
      corrected,
      corrections,
      hasMistakes: corrections.length > 0,
    };
  }

  /**
   * 分词
   */
  private tokenize(text: string): Array<{ text: string; position: number }> {
    const tokens: Array<{ text: string; position: number }> = [];
    const regex = /[\w\u4e00-\u9fa5]+/g;
    let match;

    while ((match = regex.exec(text)) !== null) {
      tokens.push({
        text: match[0],
        position: match.index,
      });
    }

    return tokens;
  }

  /**
   * 判断是否为单词
   */
  private isWord(text: string): boolean {
    // 至少2个字符
    if (text.length < 2) return false;
    
    // 不是纯数字
    if (/^\d+$/.test(text)) return false;
    
    return true;
  }

  /**
   * 检查是否在词典中
   */
  private isInDictionary(word: string): boolean {
    const lowerWord = word.toLowerCase();
    return this.dictionary.has(lowerWord) || this.dictionary.has(word);
  }

  /**
   * 生成拼写建议
   */
  private generateSuggestions(word: string): string[] {
    const candidates: Array<{ word: string; distance: number; frequency: number }> = [];
    const lowerWord = word.toLowerCase();

    // 遍历词典，找到编辑距离小的词
    for (const dictWord of this.dictionary) {
      const distance = this.levenshteinDistance(lowerWord, dictWord);
      
      // 只考虑编辑距离 <= 2 的词
      if (distance <= 2) {
        const frequency = this.wordFrequency.get(dictWord) || 1;
        candidates.push({ word: dictWord, distance, frequency });
      }
    }

    // 按编辑距离和词频排序
    candidates.sort((a, b) => {
      if (a.distance !== b.distance) {
        return a.distance - b.distance;
      }
      return b.frequency - a.frequency;
    });

    return candidates.slice(0, 3).map(c => c.word);
  }

  /**
   * 计算编辑距离（Levenshtein Distance）
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const len1 = str1.length;
    const len2 = str2.length;
    const matrix: number[][] = [];

    // 初始化矩阵
    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    // 计算编辑距离
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,      // 删除
          matrix[i][j - 1] + 1,      // 插入
          matrix[i - 1][j - 1] + cost // 替换
        );
      }
    }

    return matrix[len1][len2];
  }

  /**
   * 计算纠错置信度
   */
  private calculateConfidence(original: string, suggestion: string): number {
    const distance = this.levenshteinDistance(original.toLowerCase(), suggestion.toLowerCase());
    const maxLen = Math.max(original.length, suggestion.length);
    
    // 基于编辑距离计算置信度
    const distanceScore = 1 - (distance / maxLen);
    
    // 基于词频计算置信度
    const frequency = this.wordFrequency.get(suggestion) || 1;
    const frequencyScore = Math.min(frequency / 100, 1);
    
    // 综合置信度
    return distanceScore * 0.7 + frequencyScore * 0.3;
  }

  /**
   * 添加自定义词典
   */
  addToDictionary(words: string[], frequency: number = 50): void {
    words.forEach(word => {
      const lowerWord = word.toLowerCase();
      this.dictionary.add(lowerWord);
      this.wordFrequency.set(lowerWord, frequency);
    });
  }

  /**
   * 获取词典大小
   */
  getDictionarySize(): number {
    return this.dictionary.size;
  }
}

// 导出单例
let spellCheckModuleInstance: SpellCheckModule | null = null;

export function getSpellCheckModule(): SpellCheckModule {
  if (!spellCheckModuleInstance) {
    spellCheckModuleInstance = new SpellCheckModule();
  }
  return spellCheckModuleInstance;
}
