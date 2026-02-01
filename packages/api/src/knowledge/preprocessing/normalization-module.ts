/**
 * 规范化模块
 * 负责查询的规范化处理：停用词过滤、词干化、大小写规范化
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { NormalizationResult } from './types';

// 获取当前文件目录
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * 规范化模块类
 */
export class NormalizationModule {
  private stopwordsZh: Set<string>;
  private stopwordsEn: Set<string>;
  private initialized: boolean = false;

  constructor() {
    this.stopwordsZh = new Set();
    this.stopwordsEn = new Set();
  }

  /**
   * 初始化模块（加载停用词）
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      // 加载中文停用词
      const zhPath = join(__dirname, 'data', 'stopwords-zh.txt');
      const zhContent = readFileSync(zhPath, 'utf-8');
      zhContent.split('\n').forEach(word => {
        const trimmed = word.trim();
        if (trimmed) this.stopwordsZh.add(trimmed);
      });

      // 加载英文停用词
      const enPath = join(__dirname, 'data', 'stopwords-en.txt');
      const enContent = readFileSync(enPath, 'utf-8');
      enContent.split('\n').forEach(word => {
        const trimmed = word.trim();
        if (trimmed) this.stopwordsEn.add(trimmed);
      });

      this.initialized = true;
    } catch (error) {
      console.error('Failed to load stopwords:', error);
      // 即使加载失败也标记为已初始化，使用空集合
      this.initialized = true;
    }
  }

  /**
   * 规范化查询
   */
  async normalize(query: string): Promise<NormalizationResult> {
    await this.initialize();

    // 1. 检测语言
    const language = this.detectLanguage(query);

    // 2. 分词
    const tokens = this.tokenize(query, language);

    // 3. 过滤停用词
    const { filtered, removed } = this.filterStopwords(tokens, language);

    // 4. 词干化（仅英文）
    const stemmedMap = new Map<string, string>();
    const stemmed = filtered.map(token => {
      if (language === 'en' || language === 'mixed') {
        const stemmedToken = this.stem(token);
        if (stemmedToken !== token) {
          stemmedMap.set(token, stemmedToken);
        }
        return stemmedToken;
      }
      return token;
    });

    // 5. 大小写规范化
    const normalized = stemmed.map(token => this.normalizeCase(token));

    // 6. 重组查询
    const normalizedQuery = normalized.join(' ');

    return {
      normalized: normalizedQuery,
      removedStopwords: removed,
      stemmedWords: stemmedMap,
      language,
    };
  }

  /**
   * 检测语言
   */
  private detectLanguage(text: string): 'zh' | 'en' | 'mixed' {
    const chineseChars = text.match(/[\u4e00-\u9fa5]/g);
    const englishChars = text.match(/[a-zA-Z]/g);

    const chineseCount = chineseChars ? chineseChars.length : 0;
    const englishCount = englishChars ? englishChars.length : 0;

    if (chineseCount > 0 && englishCount > 0) {
      return 'mixed';
    } else if (chineseCount > englishCount) {
      return 'zh';
    } else {
      return 'en';
    }
  }

  /**
   * 分词
   */
  private tokenize(text: string, language: 'zh' | 'en' | 'mixed'): string[] {
    if (language === 'zh' || language === 'mixed') {
      // 简单的中文分词：按字符和空格分割
      // 保留英文单词的完整性
      const tokens: string[] = [];
      let currentToken = '';
      let inEnglish = false;

      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        const isEnglishChar = /[a-zA-Z0-9]/.test(char);

        if (isEnglishChar) {
          if (!inEnglish && currentToken) {
            tokens.push(currentToken);
            currentToken = '';
          }
          inEnglish = true;
          currentToken += char;
        } else if (/\s/.test(char)) {
          if (currentToken) {
            tokens.push(currentToken);
            currentToken = '';
          }
          inEnglish = false;
        } else {
          if (inEnglish && currentToken) {
            tokens.push(currentToken);
            currentToken = '';
          }
          inEnglish = false;
          if (!/[，。！？、；：""''（）《》【】]/.test(char)) {
            tokens.push(char);
          }
        }
      }

      if (currentToken) {
        tokens.push(currentToken);
      }

      return tokens.filter(t => t.trim().length > 0);
    } else {
      // 英文分词：按空格和标点分割
      return text
        .toLowerCase()
        .split(/[\s,\.!?;:'"()\[\]{}]+/)
        .filter(t => t.length > 0);
    }
  }

  /**
   * 过滤停用词
   */
  private filterStopwords(
    tokens: string[],
    language: 'zh' | 'en' | 'mixed'
  ): { filtered: string[]; removed: string[] } {
    const filtered: string[] = [];
    const removed: string[] = [];

    // 保留的否定词
    const negationWords = new Set(['不', '没', '无', '非', 'not', 'no', 'never', 'none']);

    for (const token of tokens) {
      const lowerToken = token.toLowerCase();
      
      // 保留否定词
      if (negationWords.has(token) || negationWords.has(lowerToken)) {
        filtered.push(token);
        continue;
      }

      // 检查是否为停用词
      const isStopword = 
        this.stopwordsZh.has(token) || 
        this.stopwordsEn.has(lowerToken);

      if (isStopword) {
        removed.push(token);
      } else {
        filtered.push(token);
      }
    }

    return { filtered, removed };
  }

  /**
   * 词干化（简单的 Porter Stemmer 实现）
   */
  private stem(word: string): string {
    // 简化版词干化，移除常见后缀
    const suffixes = [
      'ing', 'ed', 'es', 's', 'ly', 'er', 'est', 'tion', 'ness', 'ment'
    ];

    const lowerWord = word.toLowerCase();
    
    for (const suffix of suffixes) {
      if (lowerWord.endsWith(suffix) && lowerWord.length > suffix.length + 2) {
        return lowerWord.slice(0, -suffix.length);
      }
    }

    return lowerWord;
  }

  /**
   * 大小写规范化
   */
  private normalizeCase(token: string): string {
    // 检查是否为全大写（可能是缩写）
    if (token === token.toUpperCase() && token.length <= 5) {
      return token; // 保留缩写的大写
    }

    // 检查是否为首字母大写（可能是专有名词）
    if (token.length > 1 && token[0] === token[0].toUpperCase() && token.slice(1) === token.slice(1).toLowerCase()) {
      // 如果是句首或常见专有名词，保留
      const properNouns = new Set(['China', 'America', 'Google', 'Microsoft', 'Apple']);
      if (properNouns.has(token)) {
        return token;
      }
    }

    // 默认转为小写
    return token.toLowerCase();
  }

  /**
   * 添加自定义停用词
   */
  addStopwords(words: string[], language: 'zh' | 'en'): void {
    const targetSet = language === 'zh' ? this.stopwordsZh : this.stopwordsEn;
    words.forEach(word => targetSet.add(word.trim()));
  }

  /**
   * 获取停用词列表
   */
  getStopwords(language: 'zh' | 'en'): string[] {
    const targetSet = language === 'zh' ? this.stopwordsZh : this.stopwordsEn;
    return Array.from(targetSet);
  }
}

// 导出单例
let normalizationModuleInstance: NormalizationModule | null = null;

export function getNormalizationModule(): NormalizationModule {
  if (!normalizationModuleInstance) {
    normalizationModuleInstance = new NormalizationModule();
  }
  return normalizationModuleInstance;
}
