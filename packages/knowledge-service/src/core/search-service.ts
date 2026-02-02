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
import { getQueryPreprocessor } from './preprocessing';

/**
 * 搜索服务类
 */
export class SearchService {
    private preprocessor: ReturnType<typeof getQueryPreprocessor>;
    
    constructor(private pool: Pool) {
        this.preprocessor = getQueryPreprocessor();
    }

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
        let preprocessed: any = null;

        try {
            // ===== 新增：查询预处理 =====
            logger.startTimer('preprocess');
            try {
                preprocessed = await this.preprocessor.preprocess(
                    query.query,
                    query.preprocessConfig
                );
                logger.endTimer('preprocess');
                
                logger.info('查询预处理完成', {
                    original: query.query,
                    normalized: preprocessed.normalized,
                    expansions: preprocessed.expanded.length,
                    entities: preprocessed.entities.length,
                    processingTime: preprocessed.metadata.processingTime,
                });
            } catch (error: any) {
                logger.endTimer('preprocess');
                logger.error('查询预处理失败，使用原始查询', { error: error.message });
                // 预处理失败时使用原始查询
                preprocessed = {
                    original: query.query,
                    normalized: query.query,
                    expanded: [],
                    entities: [],
                    metadata: { processingTime: 0, modulesApplied: [], confidence: 0, cached: false },
                };
            }

            // 使用预处理后的查询
            const enhancedQuery = {
                ...query,
                query: preprocessed.normalized || query.query,
                expandedQueries: preprocessed.expanded || [],
                entities: preprocessed.entities || [],
            };
            // ===== 预处理结束 =====

            // 根据搜索模式选择搜索方法
            logger.startTimer(`search_${mode}`);
            logger.debug(`开始${mode}搜索`, { mode });

            switch (mode) {
                case 'keyword':
                    results = await this.keywordSearch(enhancedQuery);
                    break;
                case 'pageindex':
                    results = await this.pageIndexSearch(enhancedQuery);
                    break;
                case 'hybrid':
                    results = await this.hybridSearch(enhancedQuery);
                    break;
                default:
                    results = await this.hybridSearch(enhancedQuery);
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
                preprocessed, // 返回预处理信息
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
     * 支持扩展查询
     */
    private async hybridSearch(query: SearchQuery & { expandedQueries?: string[]; entities?: any[] }): Promise<SearchResultItem[]> {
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

        // 如果有扩展查询，也执行搜索
        if (query.expandedQueries && query.expandedQueries.length > 0) {
            logger.debug('执行扩展查询搜索', { count: query.expandedQueries.length });
            for (const expandedQuery of query.expandedQueries.slice(0, 2)) { // 最多使用2个扩展查询
                searchPromises.push(
                    this.keywordSearch({ ...query, query: expandedQuery })
                );
            }
        }

        // 并行执行所有召回
        logger.startTimer('parallel_recall');
        logger.debug('开始多路并行召回');
        const results = await Promise.all(searchPromises);
        const [keywordResults, pageIndexResults, vectorResults = [], ...expandedResults] = results;
        const recallMetrics = logger.endTimer('parallel_recall');

        logger.info('多路召回完成', {
            keywordCount: keywordResults.length,
            pageIndexCount: pageIndexResults.length,
            vectorCount: vectorResults.length,
            expandedCount: expandedResults.reduce((sum, r) => sum + r.length, 0),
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
        
        // 合并所有结果（包括扩展查询的结果）
        const allExpandedResults = expandedResults.flat();
        const mergedResults = this.mergeSearchResults(
            keywordResults,
            pageIndexResults,
            vectorResults,
            weights,
            allExpandedResults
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
        weights: SearchWeights,
        expandedResults: SearchResultItem[] = []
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

        // 处理扩展查询结果（权重较低）
        const expandedWeight = 0.2; // 扩展查询的权重
        for (const result of expandedResults) {
            const key = result.chunkId;
            const weightedScore = result.score * expandedWeight;

            if (resultMap.has(key)) {
                // 合并得分（提升已有结果的分数）
                const existing = resultMap.get(key)!;
                const combinedScore = existing.score + weightedScore;

                resultMap.set(key, {
                    ...existing,
                    score: combinedScore,
                    metadata: {
                        ...existing.metadata,
                        relevanceFactors: {
                            ...existing.metadata.relevanceFactors,
                            combinedScore,
                        },
                    },
                });
            } else {
                // 新结果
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

    /**
     * 带进度反馈的流式搜索
     * 实时发送每个处理阶段的详细信息
     */
    async *streamSearchWithProgress(query: SearchQuery & { expandedQueries?: string[]; entities?: any[]; preprocessConfig?: any }): AsyncGenerator<{ type: string; data: any }> {
        const logger = getKnowledgeLogger();
        const searchId = crypto.randomUUID();
        const requestId = generateRequestId();
        const startTime = Date.now();

        logger.setContext({
            requestId,
            operation: 'stream_search',
            metadata: { datasetIds: query.datasetIds?.join(',') },
        });

        const mode = query.options?.searchMode || 'hybrid';

        try {
            // ===== 阶段 1: 查询预处理 =====
            yield {
                type: 'stage',
                data: {
                    stage: 'preprocessing',
                    status: 'start',
                    message: '开始查询预处理',
                    timestamp: new Date().toISOString()
                }
            };

            let preprocessed: any = null;
            const preprocessStart = Date.now();

            try {
                preprocessed = await this.preprocessor.preprocess(
                    query.query,
                    query.preprocessConfig
                );

                const preprocessTime = Date.now() - preprocessStart;

                yield {
                    type: 'stage',
                    data: {
                        stage: 'preprocessing',
                        status: 'complete',
                        message: '查询预处理完成',
                        details: {
                            original: query.query,
                            normalized: preprocessed.normalized,
                            expansions: preprocessed.expanded,
                            entities: preprocessed.entities,
                            processingTime: preprocessTime,
                            modulesApplied: preprocessed.metadata.modulesApplied,
                            confidence: preprocessed.metadata.confidence
                        },
                        timestamp: new Date().toISOString()
                    }
                };
            } catch (error: any) {
                yield {
                    type: 'stage',
                    data: {
                        stage: 'preprocessing',
                        status: 'warning',
                        message: '预处理失败，使用原始查询',
                        error: error.message,
                        timestamp: new Date().toISOString()
                    }
                };

                preprocessed = {
                    original: query.query,
                    normalized: query.query,
                    expanded: [],
                    entities: [],
                    metadata: { processingTime: 0, modulesApplied: [], confidence: 0, cached: false },
                };
            }

            const enhancedQuery = {
                ...query,
                query: preprocessed.normalized || query.query,
                expandedQueries: preprocessed.expanded || [],
                entities: preprocessed.entities || [],
            };

            // ===== 阶段 2: 多路召回 =====
            yield {
                type: 'stage',
                data: {
                    stage: 'recall',
                    status: 'start',
                    message: `开始${mode}模式多路召回`,
                    details: {
                        mode,
                        enabledMethods: []
                    },
                    timestamp: new Date().toISOString()
                }
            };

            const searchPromises: Promise<SearchResultItem[]>[] = [];
            const enabledMethods: string[] = [];

            // 关键词搜索
            if (mode === 'keyword' || mode === 'hybrid') {
                enabledMethods.push('keyword');
                yield {
                    type: 'recall',
                    data: {
                        method: 'keyword',
                        status: 'start',
                        message: '开始关键词搜索',
                        timestamp: new Date().toISOString()
                    }
                };
                searchPromises.push(this.keywordSearch(enhancedQuery));
            }

            // PageIndex 搜索
            if (mode === 'pageindex' || mode === 'hybrid') {
                enabledMethods.push('pageindex');
                yield {
                    type: 'recall',
                    data: {
                        method: 'pageindex',
                        status: 'start',
                        message: '开始 PageIndex 推理搜索',
                        timestamp: new Date().toISOString()
                    }
                };
                searchPromises.push(this.pageIndexSearch(enhancedQuery));
            }

            // 向量搜索
            const enableVectorSearch = process.env.ENABLE_VECTOR_SEARCH !== 'false';
            if (enableVectorSearch && mode === 'hybrid' && query.datasetIds && query.datasetIds.length > 0) {
                enabledMethods.push('vector');
                yield {
                    type: 'recall',
                    data: {
                        method: 'vector',
                        status: 'start',
                        message: '开始向量相似度搜索',
                        timestamp: new Date().toISOString()
                    }
                };
                searchPromises.push(this.vectorSearch(enhancedQuery));
            }

            // 扩展查询搜索
            if (enhancedQuery.expandedQueries && enhancedQuery.expandedQueries.length > 0) {
                const expandedCount = Math.min(enhancedQuery.expandedQueries.length, 2);
                enabledMethods.push(`expanded(${expandedCount})`);
                
                yield {
                    type: 'recall',
                    data: {
                        method: 'expanded',
                        status: 'start',
                        message: `开始扩展查询搜索 (${expandedCount}个)`,
                        queries: enhancedQuery.expandedQueries.slice(0, 2),
                        timestamp: new Date().toISOString()
                    }
                };

                for (const expandedQuery of enhancedQuery.expandedQueries.slice(0, 2)) {
                    searchPromises.push(
                        this.keywordSearch({ ...enhancedQuery, query: expandedQuery })
                    );
                }
            }

            // 并行执行所有召回
            const recallStart = Date.now();
            const results = await Promise.all(searchPromises);
            const recallTime = Date.now() - recallStart;

            let keywordResults: SearchResultItem[] = [];
            let pageIndexResults: SearchResultItem[] = [];
            let vectorResults: SearchResultItem[] = [];
            let expandedResults: SearchResultItem[] = [];

            // 解析结果
            let resultIndex = 0;
            if (enabledMethods.includes('keyword')) {
                keywordResults = results[resultIndex++];
                yield {
                    type: 'recall',
                    data: {
                        method: 'keyword',
                        status: 'complete',
                        message: '关键词搜索完成',
                        count: keywordResults.length,
                        timestamp: new Date().toISOString()
                    }
                };
            }

            if (enabledMethods.includes('pageindex')) {
                pageIndexResults = results[resultIndex++];
                yield {
                    type: 'recall',
                    data: {
                        method: 'pageindex',
                        status: 'complete',
                        message: 'PageIndex 搜索完成',
                        count: pageIndexResults.length,
                        timestamp: new Date().toISOString()
                    }
                };
            }

            if (enabledMethods.includes('vector')) {
                vectorResults = results[resultIndex++];
                yield {
                    type: 'recall',
                    data: {
                        method: 'vector',
                        status: 'complete',
                        message: '向量搜索完成',
                        count: vectorResults.length,
                        timestamp: new Date().toISOString()
                    }
                };
            }

            if (enabledMethods.some(m => m.startsWith('expanded'))) {
                expandedResults = results.slice(resultIndex).flat();
                yield {
                    type: 'recall',
                    data: {
                        method: 'expanded',
                        status: 'complete',
                        message: '扩展查询搜索完成',
                        count: expandedResults.length,
                        timestamp: new Date().toISOString()
                    }
                };
            }

            yield {
                type: 'stage',
                data: {
                    stage: 'recall',
                    status: 'complete',
                    message: '多路召回完成',
                    details: {
                        methods: enabledMethods,
                        counts: {
                            keyword: keywordResults.length,
                            pageindex: pageIndexResults.length,
                            vector: vectorResults.length,
                            expanded: expandedResults.length
                        },
                        totalTime: recallTime
                    },
                    timestamp: new Date().toISOString()
                }
            };

            // ===== 阶段 3: 权重计算与结果合并 =====
            yield {
                type: 'stage',
                data: {
                    stage: 'merge',
                    status: 'start',
                    message: '开始权重计算与结果合并',
                    timestamp: new Date().toISOString()
                }
            };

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

            yield {
                type: 'merge',
                data: {
                    status: 'weights',
                    message: '权重配置',
                    weights,
                    timestamp: new Date().toISOString()
                }
            };

            const mergeStart = Date.now();
            const mergedResults = this.mergeSearchResults(
                keywordResults,
                pageIndexResults,
                vectorResults,
                weights,
                expandedResults
            );
            const mergeTime = Date.now() - mergeStart;

            mergedResults.sort((a, b) => b.score - a.score);

            yield {
                type: 'stage',
                data: {
                    stage: 'merge',
                    status: 'complete',
                    message: '结果合并完成',
                    details: {
                        mergedCount: mergedResults.length,
                        topScore: mergedResults[0]?.score,
                        mergeTime
                    },
                    timestamp: new Date().toISOString()
                }
            };

            // ===== 阶段 4: Reranker 精排 =====
            const { getRerankService } = await import('./rerank-service');
            const rerankService = getRerankService();
            let finalResults = mergedResults;

            if (rerankService.getInfo().enabled && mergedResults.length > 0) {
                yield {
                    type: 'stage',
                    data: {
                        stage: 'rerank',
                        status: 'start',
                        message: '开始 Reranker 精排',
                        details: {
                            candidateCount: Math.min(mergedResults.length, 50),
                            targetCount: query.options?.limit || 10
                        },
                        timestamp: new Date().toISOString()
                    }
                };

                const candidateCount = Math.min(mergedResults.length, 50);
                const candidates = mergedResults.slice(0, candidateCount);

                const rerankStart = Date.now();
                finalResults = await rerankService.rerank(
                    query.query,
                    candidates,
                    query.options?.limit || 10
                );
                const rerankTime = Date.now() - rerankStart;

                yield {
                    type: 'stage',
                    data: {
                        stage: 'rerank',
                        status: 'complete',
                        message: 'Reranker 精排完成',
                        details: {
                            candidateCount,
                            finalCount: finalResults.length,
                            rerankTime
                        },
                        timestamp: new Date().toISOString()
                    }
                };
            } else {
                yield {
                    type: 'stage',
                    data: {
                        stage: 'rerank',
                        status: 'skipped',
                        message: 'Reranker 已禁用或无结果',
                        timestamp: new Date().toISOString()
                    }
                };
            }

            // ===== 阶段 5: 应用过滤器和分页 =====
            yield {
                type: 'stage',
                data: {
                    stage: 'filter',
                    status: 'start',
                    message: '应用过滤器和分页',
                    timestamp: new Date().toISOString()
                }
            };

            finalResults = this.applyFilters(finalResults, query);

            const limit = query.options?.limit || 10;
            const offset = query.options?.offset || 0;
            const paginatedResults = finalResults.slice(offset, offset + limit);

            yield {
                type: 'stage',
                data: {
                    stage: 'filter',
                    status: 'complete',
                    message: '过滤和分页完成',
                    details: {
                        total: finalResults.length,
                        limit,
                        offset,
                        returned: paginatedResults.length
                    },
                    timestamp: new Date().toISOString()
                }
            };

            // ===== 阶段 6: 返回结果 =====
            const totalTime = Date.now() - startTime;

            yield {
                type: 'complete',
                data: {
                    searchId,
                    query: query.query,
                    searchMode: mode,
                    totalResults: finalResults.length,
                    returnedResults: paginatedResults.length,
                    searchTime: totalTime,
                    preprocessed,
                    results: paginatedResults,
                    timestamp: new Date().toISOString()
                }
            };

        } catch (error: any) {
            logger.error('流式搜索失败', {
                searchId,
                query: query.query,
                error: error.message,
                stack: error.stack,
            });

            yield {
                type: 'error',
                data: {
                    searchId,
                    error: error.message,
                    timestamp: new Date().toISOString()
                }
            };
        }
    }
}
