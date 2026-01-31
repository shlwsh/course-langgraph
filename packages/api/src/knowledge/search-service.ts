/**
 * 搜索服务
 * 实现混合搜索引擎 (关键词 + PageIndex + 向量)
 */

import { Pool } from 'pg';
import type { PoolClient } from 'pg';
import crypto from 'crypto';
import type {
    SearchQuery,
    SearchResult,
    SearchResultItem,
    SearchMode,
    SearchWeights,
} from './types';
import { getKnowledgeLogger } from './utils/knowledge-logger';
import { generateRequestId } from './utils/context';

/**
 * 搜索服务类
 */
export class SearchService {
    constructor(private pool: Pool) { }

    /**
     * 执行搜索
     */
    async search(query: SearchQuery): Promise<SearchResult> {
        const logger = getKnowledgeLogger();
        const searchId = crypto.randomUUID();
        const requestId = generateRequestId();

        // 设置上下文
        logger.setContext({
            requestId,
            operation: 'search',
            metadata: { datasetIds: query.datasetIds?.join(',') },
        });

        // 记录搜索请求开始
        const mode = query.options?.searchMode || 'hybrid';
        logger.info('搜索请求开始', {
            searchId,
            query: query.query.substring(0, 100),
            mode,
            datasetIds: query.datasetIds,
            limit: query.options?.limit || 10,
            offset: query.options?.offset || 0,
        });

        logger.startTimer('search_total');
        let results: SearchResultItem[] = [];

        try {
            // 根据搜索模式选择搜索方法
            logger.startTimer(`search_${mode}`);
            logger.debug(`开始${mode}搜索`, { mode });

            switch (mode) {
                case 'keyword':
                    results = await this.keywordSearch(query);
                    break;
                case 'pageindex':
                    results = await this.pageIndexSearch(query);
                    break;
                case 'hybrid':
                    results = await this.hybridSearch(query);
                    break;
                default:
                    results = await this.hybridSearch(query);
            }

            const searchMetrics = logger.endTimer(`search_${mode}`);
            logger.info(`${mode}搜索完成`, {
                resultCount: results.length,
                ...searchMetrics,
            });

            // 应用过滤器
            logger.startTimer('apply_filters');
            results = this.applyFilters(results, query);
            const filterMetrics = logger.endTimer('apply_filters');
            logger.debug('过滤器应用完成', {
                filteredCount: results.length,
                ...filterMetrics,
            });

            // 分页
            const limit = query.options?.limit || 10;
            const offset = query.options?.offset || 0;
            const paginatedResults = results.slice(offset, offset + limit);
            logger.debug('分页处理完成', {
                total: results.length,
                limit,
                offset,
                returned: paginatedResults.length,
            });

            // 高亮查询词
            if (query.options?.highlightQuery) {
                logger.startTimer('highlight');
                paginatedResults.forEach(result => {
                    result.highlightedContent = this.highlightText(result.content, query.query);
                });
                const highlightMetrics = logger.endTimer('highlight');
                logger.debug('查询词高亮完成', highlightMetrics);
            }

            // 记录搜索完成
            const totalMetrics = logger.endTimer('search_total');
            logger.logSearch(
                query.query,
                mode,
                paginatedResults.length,
                totalMetrics.duration!,
                {
                    searchId,
                    totalResults: results.length,
                    datasetIds: query.datasetIds,
                }
            );

            return {
                query: query.query,
                totalResults: results.length,
                results: paginatedResults,
                searchTime: totalMetrics.duration!,
                searchId,
                searchMode: mode,
            };
        } catch (error: any) {
            const totalMetrics = logger.endTimer('search_total');
            logger.error('搜索失败', {
                searchId,
                query: query.query,
                mode,
                error: error.message,
                stack: error.stack,
                ...totalMetrics,
            });
            throw error;
        }
    }

    /**
     * 关键词搜索 (基于 PostgreSQL 全文搜索)
     */
    private async keywordSearch(query: SearchQuery): Promise<SearchResultItem[]> {
        const client = await this.pool.connect();
        try {
            const datasetFilter = query.datasetIds && query.datasetIds.length > 0
                ? `AND d.dataset_id = ANY($2)`
                : '';

            const params: any[] = [query.query];
            if (query.datasetIds && query.datasetIds.length > 0) {
                params.push(query.datasetIds);
            }

            const sql = `
        SELECT 
          c.id as chunk_id,
          c.document_id,
          c.content,
          c.chunk_index,
          c.chunk_type,
          c.metadata as chunk_metadata,
          d.filename,
          d.original_filename,
          d.file_type,
          d.extracted_metadata,
          ts_rank(to_tsvector('english', c.content), plainto_tsquery('english', $1)) as rank_score
        FROM document_chunks c
        JOIN knowledge_documents d ON c.document_id = d.id
        WHERE to_tsvector('english', c.content) @@ plainto_tsquery('english', $1)
          ${datasetFilter}
          AND d.processing_status = 'completed'
        ORDER BY ts_rank(to_tsvector('english', c.content), plainto_tsquery('english', $1)) DESC
        LIMIT 100
      `;

            const result = await client.query(sql, params);

            return result.rows.map(row => ({
                documentId: row.document_id,
                chunkId: row.chunk_id,
                score: parseFloat(row.rank_score),
                content: row.content,
                metadata: {
                    filename: row.original_filename,
                    fileType: row.file_type,
                    chunkIndex: row.chunk_index,
                    documentMetadata: row.extracted_metadata,
                    relevanceFactors: {
                        keywordScore: parseFloat(row.rank_score),
                        combinedScore: parseFloat(row.rank_score),
                    },
                },
            }));
        } finally {
            client.release();
        }
    }

    /**
     * PageIndex 推理搜索
     */
    private async pageIndexSearch(query: SearchQuery): Promise<SearchResultItem[]> {
        const client = await this.pool.connect();
        try {
            const datasetFilter = query.datasetIds && query.datasetIds.length > 0
                ? `AND d.dataset_id = ANY($2)`
                : '';

            const params: any[] = [query.query];
            if (query.datasetIds && query.datasetIds.length > 0) {
                params.push(query.datasetIds);
            }

            // 搜索 PageIndex 条目
            const sql = `
        SELECT 
          p.id,
          p.document_id,
          p.chunk_id,
          p.content,
          p.section_path,
          p.structure_type,
          p.semantic_tags,
          p.metadata as page_metadata,
          d.filename,
          d.original_filename,
          d.file_type,
          d.extracted_metadata,
          ts_rank(to_tsvector('english', p.content), plainto_tsquery('english', $1)) as rank_score,
          CASE 
            WHEN $1 = ANY(p.semantic_tags) THEN 2.0
            ELSE 1.0
          END as tag_boost
        FROM page_index_entries p
        JOIN knowledge_documents d ON p.document_id = d.id
        WHERE (
          to_tsvector('english', p.content) @@ plainto_tsquery('english', $1)
          OR $1 = ANY(p.semantic_tags)
        )
          ${datasetFilter}
          AND d.processing_status = 'completed'
        ORDER BY (ts_rank(to_tsvector('english', p.content), plainto_tsquery('english', $1)) * CASE WHEN $1 = ANY(p.semantic_tags) THEN 2.0 ELSE 1.0 END) DESC
        LIMIT 100
      `;

            const result = await client.query(sql, params);

            return result.rows.map(row => {
                const score = parseFloat(row.rank_score) * parseFloat(row.tag_boost);

                return {
                    documentId: row.document_id,
                    chunkId: row.chunk_id || row.document_id,
                    score,
                    content: row.content,
                    metadata: {
                        filename: row.original_filename,
                        fileType: row.file_type,
                        chunkIndex: 0,
                        documentMetadata: {
                            ...row.extracted_metadata,
                            sectionPath: row.section_path,
                            structureType: row.structure_type,
                            semanticTags: row.semantic_tags,
                        },
                        relevanceFactors: {
                            pageIndexScore: score,
                            combinedScore: score,
                        },
                    },
                };
            });
        } finally {
            client.release();
        }
    }

    /**
     * 混合搜索 (向量 + 关键词 + PageIndex + Reranker)
     */
    private async hybridSearch(query: SearchQuery): Promise<SearchResultItem[]> {
        const logger = getKnowledgeLogger();
        logger.debug('开始混合搜索');

        // 并行执行多种搜索
        const searchPromises: Promise<SearchResultItem[]>[] = [
            this.keywordSearch(query),
            this.pageIndexSearch(query),
        ];

        // 添加向量搜索（如果启用）
        const enableVectorSearch = process.env.ENABLE_VECTOR_SEARCH !== 'false';
        if (enableVectorSearch && query.datasetIds && query.datasetIds.length > 0) {
            searchPromises.push(this.vectorSearch(query));
            logger.debug('向量搜索已启用');
        } else {
            logger.debug('向量搜索已禁用或无数据集');
        }

        // 并行执行三路召回
        logger.startTimer('parallel_recall');
        logger.debug('开始三路并行召回');
        const results = await Promise.all(searchPromises);
        const [keywordResults, pageIndexResults, vectorResults = []] = results;
        const recallMetrics = logger.endTimer('parallel_recall');

        logger.info('三路召回完成', {
            keywordCount: keywordResults.length,
            pageIndexCount: pageIndexResults.length,
            vectorCount: vectorResults.length,
            ...recallMetrics,
        });

        // 获取搜索权重
        const weights: SearchWeights = enableVectorSearch && vectorResults.length > 0
            ? {
                vectorWeight: 0.4,
                keywordWeight: 0.3,
                pageIndexWeight: 0.3,
            }
            : {
                vectorWeight: 0.0,
                keywordWeight: 0.5,
                pageIndexWeight: 0.5,
            };

        logger.debug('搜索权重配置', weights);

        // 合并结果
        logger.startTimer('merge_results');
        logger.debug('开始结果合并');
        const mergedResults = this.mergeSearchResults(
            keywordResults,
            pageIndexResults,
            vectorResults,
            weights
        );
        const mergeMetrics = logger.endTimer('merge_results');

        logger.debug('结果合并完成', {
            mergedCount: mergedResults.length,
            ...mergeMetrics,
        });

        // 按综合得分排序
        mergedResults.sort((a, b) => b.score - a.score);
        logger.debug('结果排序完成', {
            topScore: mergedResults[0]?.score,
            bottomScore: mergedResults[mergedResults.length - 1]?.score,
        });

        // 应用 Reranker 进行精排（如果启用）
        const { getRerankService } = await import('./rerank-service');
        const rerankService = getRerankService();

        if (rerankService.getInfo().enabled && mergedResults.length > 0) {
            // 对 top-N 候选进行 rerank（通常取前 50-100 个）
            const candidateCount = Math.min(mergedResults.length, 50);
            const candidates = mergedResults.slice(0, candidateCount);

            logger.startTimer('rerank');
            logger.debug('开始 Reranker 精排', {
                candidateCount,
                targetCount: query.options?.limit || 10,
            });

            // 执行 rerank
            const rerankedResults = await rerankService.rerank(
                query.query,
                candidates,
                query.options?.limit || 10
            );

            const rerankMetrics = logger.endTimer('rerank');
            logger.info('Reranker 完成', {
                candidateCount,
                finalCount: rerankedResults.length,
                ...rerankMetrics,
            });

            return rerankedResults;
        } else {
            logger.debug('Reranker 已禁用或无结果');
        }

        return mergedResults;
    }

    /**
     * 向量相似度搜索
     */
    private async vectorSearch(query: SearchQuery): Promise<SearchResultItem[]> {
        try {
            const { vectorSearchService } = await import('./vector-search-service');

            // 对每个 dataset 执行搜索
            const allResults: SearchResultItem[] = [];

            for (const datasetId of query.datasetIds || []) {
                const results = await vectorSearchService.search(
                    query.query,
                    datasetId,
                    100 // 获取更多结果用于合并
                );

                // 转换为 SearchResultItem 格式
                const items = results.map(r => ({
                    documentId: r.documentId,
                    chunkId: r.chunkId,
                    score: r.similarity,
                    content: r.content,
                    metadata: {
                        filename: '',
                        fileType: '',
                        chunkIndex: 0,
                        documentMetadata: r.metadata || {},
                        relevanceFactors: {
                            vectorScore: r.similarity,
                            combinedScore: r.similarity,
                        },
                    },
                }));

                allResults.push(...items);
            }

            return allResults;
        } catch (error: any) {
            console.error('Vector search failed:', error.message);
            return [];
        }
    }

    /**
     * 合并搜索结果
     */
    private mergeSearchResults(
        keywordResults: SearchResultItem[],
        pageIndexResults: SearchResultItem[],
        vectorResults: SearchResultItem[],
        weights: SearchWeights
    ): SearchResultItem[] {
        const resultMap = new Map<string, SearchResultItem>();

        // 处理关键词搜索结果
        for (const result of keywordResults) {
            const key = result.chunkId;
            const weightedScore = result.score * weights.keywordWeight;

            resultMap.set(key, {
                ...result,
                score: weightedScore,
                metadata: {
                    ...result.metadata,
                    relevanceFactors: {
                        keywordScore: result.score,
                        combinedScore: weightedScore,
                    },
                },
            });
        }

        // 处理 PageIndex 搜索结果
        for (const result of pageIndexResults) {
            const key = result.chunkId;
            const weightedScore = result.score * weights.pageIndexWeight;

            if (resultMap.has(key)) {
                // 合并得分
                const existing = resultMap.get(key)!;
                const combinedScore = existing.score + weightedScore;

                resultMap.set(key, {
                    ...existing,
                    score: combinedScore,
                    metadata: {
                        ...existing.metadata,
                        relevanceFactors: {
                            ...existing.metadata.relevanceFactors,
                            pageIndexScore: result.score,
                            combinedScore,
                        },
                    },
                });
            } else {
                resultMap.set(key, {
                    ...result,
                    score: weightedScore,
                    metadata: {
                        ...result.metadata,
                        relevanceFactors: {
                            pageIndexScore: result.score,
                            combinedScore: weightedScore,
                        },
                    },
                });
            }
        }

        // 处理向量搜索结果
        for (const result of vectorResults) {
            const key = result.chunkId;
            const weightedScore = result.score * weights.vectorWeight;

            if (resultMap.has(key)) {
                // 合并得分
                const existing = resultMap.get(key)!;
                const combinedScore = existing.score + weightedScore;

                resultMap.set(key, {
                    ...existing,
                    score: combinedScore,
                    metadata: {
                        ...existing.metadata,
                        relevanceFactors: {
                            ...existing.metadata.relevanceFactors,
                            vectorScore: result.score,
                            combinedScore,
                        },
                    },
                });
            } else {
                resultMap.set(key, {
                    ...result,
                    score: weightedScore,
                    metadata: {
                        ...result.metadata,
                        relevanceFactors: {
                            vectorScore: result.score,
                            combinedScore: weightedScore,
                        },
                    },
                });
            }
        }

        return Array.from(resultMap.values());
    }

    /**
     * 应用过滤器
     */
    private applyFilters(results: SearchResultItem[], query: SearchQuery): SearchResultItem[] {
        let filtered = results;

        // 文件类型过滤
        if (query.filters?.fileTypes && query.filters.fileTypes.length > 0) {
            filtered = filtered.filter(r =>
                query.filters!.fileTypes!.includes(r.metadata.fileType)
            );
        }

        // 最小分数过滤
        if (query.options?.minScore !== undefined) {
            filtered = filtered.filter(r => r.score >= query.options!.minScore!);
        }

        return filtered;
    }

    /**
     * 高亮文本
     */
    private highlightText(text: string, query: string): string {
        const words = query.toLowerCase().split(/\s+/);
        let highlighted = text;

        for (const word of words) {
            if (word.length < 2) continue;

            const regex = new RegExp(`(${this.escapeRegex(word)})`, 'gi');
            highlighted = highlighted.replace(regex, '<mark>$1</mark>');
        }

        return highlighted;
    }

    /**
     * 转义正则表达式特殊字符
     */
    private escapeRegex(str: string): string {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**
     * 流式搜索 (用于 SSE)
     */
    async *streamSearch(query: SearchQuery): AsyncGenerator<SearchResultItem> {
        const results = await this.search(query);

        for (const result of results.results) {
            yield result;
            // 添加小延迟以模拟流式效果
            await new Promise(resolve => setTimeout(resolve, 50));
        }
    }
}
