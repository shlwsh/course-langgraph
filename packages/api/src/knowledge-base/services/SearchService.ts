/**
 * 搜索服务
 * 实现混合搜索引擎（向量、关键词、PageIndex）
 */

import { 
  ChunkRepository, 
  EmbeddingRepository,
  PageIndexRepository 
} from '../database/repositories/index.js';
import type { 
  SearchQuery,
  SearchResult,
  SearchResultItem,
  SearchMode,
  RelevanceFactors
} from '../types/index.js';
import { logger } from '../../config/index.js';
import * as crypto from 'crypto';

export class SearchService {
  private chunkRepo: ChunkRepository;
  private embeddingRepo: EmbeddingRepository;
  private pageIndexRepo: PageIndexRepository;

  constructor() {
    this.chunkRepo = new ChunkRepository();
    this.embeddingRepo = new EmbeddingRepository();
    this.pageIndexRepo = new PageIndexRepository();
  }

  /**
   * 执行搜索
   */
  async search(query: SearchQuery): Promise<SearchResult> {
    const startTime = Date.now();
    const searchId = this.generateSearchId(query);

    try {
      const mode = query.options?.searchMode || 'hybrid';
      let results: SearchResultItem[] = [];

      switch (mode) {
        case 'vector':
          results = await this.vectorSearch(query);
          break;
        case 'keyword':
          results = await this.keywordSearch(query);
          break;
        case 'pageindex':
          results = await this.pageIndexSearch(query);
          break;
        case 'hybrid':
        default:
          results = await this.hybridSearch(query);
          break;
      }

      // 应用过滤器
      if (query.filters) {
        results = this.applyFilters(results, query.filters);
      }

      // 应用分数阈值
      const scoreThreshold = query.options?.scoreThreshold || 0.0;
      results = results.filter(r => r.score >= scoreThreshold);

      // 分页
      const limit = query.options?.limit || 10;
      const offset = query.options?.offset || 0;
      const paginatedResults = results.slice(offset, offset + limit);

      // 高亮显示
      if (query.options?.highlightQuery) {
        paginatedResults.forEach(result => {
          result.highlightedContent = this.highlightText(result.content, query.query);
        });
      }

      // 增加命中次数
      const chunkIds = paginatedResults.map(r => r.chunkId);
      if (chunkIds.length > 0) {
        await this.chunkRepo.incrementHitCountBatch(chunkIds);
      }

      const searchTime = Date.now() - startTime;

      logger.info('搜索完成', {
        searchId,
        query: query.query,
        mode,
        totalResults: results.length,
        returnedResults: paginatedResults.length,
        searchTime: `${searchTime}ms`
      });

      return {
        query: query.query,
        totalResults: results.length,
        results: paginatedResults,
        searchTime,
        searchId
      };
    } catch (error) {
      logger.error('搜索失败', {
        searchId,
        query: query.query,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * 向量搜索
   */
  private async vectorSearch(query: SearchQuery): Promise<SearchResultItem[]> {
    // TODO: 实现真实的向量搜索
    // 当 pgvector 可用时，生成查询向量并搜索
    logger.warn('向量搜索暂未完全实现，返回空结果');
    return [];
  }

  /**
   * 关键词搜索
   */
  private async keywordSearch(query: SearchQuery): Promise<SearchResultItem[]> {
    const results: SearchResultItem[] = [];
    const datasetIds = query.datasetIds || [];

    if (datasetIds.length === 0) {
      return results;
    }

    for (const datasetId of datasetIds) {
      const { chunks } = await this.chunkRepo.findByDatasetId(datasetId, {
        search: query.query,
        enabled: true,
        limit: 100
      });

      for (const chunk of chunks) {
        const score = this.calculateKeywordScore(chunk.content, query.query);
        
        if (score > 0) {
          results.push({
            documentId: chunk.documentId,
            chunkId: chunk.id,
            score,
            content: chunk.content,
            metadata: {
              filename: '',
              fileType: '',
              chunkIndex: chunk.chunkIndex,
              documentMetadata: {},
              relevanceFactors: {
                keywordScore: score,
                combinedScore: score
              }
            }
          });
        }
      }
    }

    // 按分数排序
    results.sort((a, b) => b.score - a.score);

    return results;
  }

  /**
   * PageIndex 搜索
   */
  private async pageIndexSearch(query: SearchQuery): Promise<SearchResultItem[]> {
    const results: SearchResultItem[] = [];
    const datasetIds = query.datasetIds || [];

    if (datasetIds.length === 0) {
      return results;
    }

    for (const datasetId of datasetIds) {
      const entries = await this.pageIndexRepo.search(datasetId, query.query, {
        limit: 50
      });

      for (const entry of entries) {
        const score = this.calculatePageIndexScore(entry.content, query.query, entry.level);
        
        results.push({
          documentId: entry.documentId,
          chunkId: entry.chunkId || '',
          score,
          content: entry.content,
          metadata: {
            filename: '',
            fileType: '',
            chunkIndex: 0,
            documentMetadata: {},
            relevanceFactors: {
              pageIndexScore: score,
              combinedScore: score
            },
            pageindexPath: entry.sectionPath
          }
        });
      }
    }

    // 按分数排序
    results.sort((a, b) => b.score - a.score);

    return results;
  }

  /**
   * 混合搜索
   */
  private async hybridSearch(query: SearchQuery): Promise<SearchResultItem[]> {
    // 执行多种搜索
    const [keywordResults, pageIndexResults] = await Promise.all([
      this.keywordSearch(query),
      this.pageIndexSearch(query)
    ]);

    // 合并结果
    const mergedResults = this.mergeResults(
      keywordResults,
      pageIndexResults,
      {
        keywordWeight: 0.5,
        pageIndexWeight: 0.5,
        vectorWeight: 0.0,
        recencyWeight: 0.0
      }
    );

    return mergedResults;
  }

  /**
   * 合并搜索结果
   */
  private mergeResults(
    keywordResults: SearchResultItem[],
    pageIndexResults: SearchResultItem[],
    weights: { keywordWeight: number; pageIndexWeight: number; vectorWeight: number; recencyWeight: number }
  ): SearchResultItem[] {
    const resultMap = new Map<string, SearchResultItem>();

    // 添加关键词结果
    for (const result of keywordResults) {
      const key = result.chunkId;
      resultMap.set(key, {
        ...result,
        score: result.score * weights.keywordWeight,
        metadata: {
          ...result.metadata,
          relevanceFactors: {
            keywordScore: result.score,
            combinedScore: result.score * weights.keywordWeight
          }
        }
      });
    }

    // 合并 PageIndex 结果
    for (const result of pageIndexResults) {
      const key = result.chunkId;
      const existing = resultMap.get(key);

      if (existing) {
        // 合并分数
        const newScore = existing.score + (result.score * weights.pageIndexWeight);
        existing.score = newScore;
        existing.metadata.relevanceFactors.pageIndexScore = result.score;
        existing.metadata.relevanceFactors.combinedScore = newScore;
        if (result.metadata.pageindexPath) {
          existing.metadata.pageindexPath = result.metadata.pageindexPath;
        }
      } else {
        resultMap.set(key, {
          ...result,
          score: result.score * weights.pageIndexWeight,
          metadata: {
            ...result.metadata,
            relevanceFactors: {
              pageIndexScore: result.score,
              combinedScore: result.score * weights.pageIndexWeight
            }
          }
        });
      }
    }

    // 转换为数组并排序
    const results = Array.from(resultMap.values());
    results.sort((a, b) => b.score - a.score);

    return results;
  }

  /**
   * 计算关键词分数
   */
  private calculateKeywordScore(content: string, query: string): number {
    const contentLower = content.toLowerCase();
    const queryLower = query.toLowerCase();
    const queryTerms = queryLower.split(/\s+/);

    let score = 0;
    let matchCount = 0;

    for (const term of queryTerms) {
      if (contentLower.includes(term)) {
        matchCount++;
        // 计算词频
        const regex = new RegExp(term, 'gi');
        const matches = content.match(regex);
        score += (matches?.length || 0) * 0.1;
      }
    }

    // 匹配率加成
    const matchRatio = matchCount / queryTerms.length;
    score += matchRatio * 0.5;

    return Math.min(score, 1.0);
  }

  /**
   * 计算 PageIndex 分数
   */
  private calculatePageIndexScore(content: string, query: string, level: number): number {
    const baseScore = this.calculateKeywordScore(content, query);
    
    // 层级越高（数字越小），分数越高
    const levelBonus = (5 - Math.min(level, 5)) * 0.1;
    
    return Math.min(baseScore + levelBonus, 1.0);
  }

  /**
   * 应用过滤器
   */
  private applyFilters(results: SearchResultItem[], filters: any): SearchResultItem[] {
    let filtered = results;

    // 文件类型过滤
    if (filters.fileTypes && filters.fileTypes.length > 0) {
      filtered = filtered.filter(r => 
        filters.fileTypes.includes(r.metadata.fileType)
      );
    }

    // 标签过滤
    if (filters.tags && filters.tags.length > 0) {
      filtered = filtered.filter(r => {
        const docTags = r.metadata.documentMetadata.tags || [];
        return filters.tags.some((tag: string) => docTags.includes(tag));
      });
    }

    // 块类型过滤
    if (filters.chunkTypes && filters.chunkTypes.length > 0) {
      // TODO: 需要从数据库获取块类型信息
    }

    return filtered;
  }

  /**
   * 高亮文本
   */
  private highlightText(content: string, query: string): string {
    const queryTerms = query.split(/\s+/);
    let highlighted = content;

    for (const term of queryTerms) {
      const regex = new RegExp(`(${term})`, 'gi');
      highlighted = highlighted.replace(regex, '<mark>$1</mark>');
    }

    return highlighted;
  }

  /**
   * 生成搜索 ID
   */
  private generateSearchId(query: SearchQuery): string {
    const queryString = JSON.stringify({
      query: query.query,
      datasetIds: query.datasetIds?.sort(),
      filters: query.filters,
      options: query.options
    });
    return crypto.createHash('sha256').update(queryString).digest('hex').substring(0, 16);
  }
}
