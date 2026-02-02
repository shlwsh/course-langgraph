/**
 * Reranker 服务
 * 使用 Ollama 部署的 bge-reranker-v2-m3 模型进行结果重排序
 */

import { config, logger } from '../config';
import type { SearchResultItem } from './types';

export interface RerankResult {
    index: number;
    score: number;
    item: SearchResultItem;
}

export class RerankService {
    private enabled: boolean;
    private model: string;
    private baseUrl: string;
    private topK: number;

    constructor() {
        this.enabled = config.ENABLE_RERANKER;
        this.model = config.RERANKER_MODEL;
        this.baseUrl = config.OLLAMA_BASE_URL;
        this.topK = config.RERANKER_TOP_K;
    }

    /**
     * 对搜索结果进行重排序
     */
    async rerank(
        query: string,
        candidates: SearchResultItem[],
        topK?: number
    ): Promise<SearchResultItem[]> {
        if (!this.enabled) {
            logger.debug('Reranker 已禁用，跳过重排序');
            return candidates.slice(0, topK || this.topK);
        }

        if (candidates.length === 0) {
            return [];
        }

        const limit = topK || this.topK;

        try {
            logger.info('执行 Rerank', {
                query,
                candidateCount: candidates.length,
                topK: limit,
                model: this.model,
            });

            // 并行计算所有候选的相关性分数
            const scoringPromises = candidates.map((item, index) =>
                this.scoreQueryDocumentPair(query, item.content, index)
            );

            const scores = await Promise.all(scoringPromises);

            // 合并分数并排序
            const rankedResults: RerankResult[] = candidates.map((item, index) => ({
                index,
                score: scores[index],
                item,
            }));

            // 按 rerank 分数降序排序
            rankedResults.sort((a, b) => b.score - a.score);

            // 返回 top-K 结果
            const topResults = rankedResults.slice(0, limit);

            logger.info('Rerank 完成', {
                originalTopScore: candidates[0]?.score.toFixed(4),
                rerankedTopScore: topResults[0]?.score.toFixed(4),
                scoreRange: `${Math.min(...scores).toFixed(4)} - ${Math.max(...scores).toFixed(4)}`,
                topK: topResults.length,
            });

            // 更新结果的分数为 rerank 分数
            return topResults.map(r => ({
                ...r.item,
                score: r.score,
                metadata: {
                    ...r.item.metadata,
                    relevanceFactors: {
                        ...r.item.metadata.relevanceFactors,
                        rerankScore: r.score,
                        originalScore: r.item.score,
                    },
                },
            }));
        } catch (error: any) {
            logger.error('Rerank 失败，返回原始结果', {
                error: error.message,
                stack: error.stack,
            });
            // 失败时返回原始结果
            return candidates.slice(0, limit);
        }
    }

    /**
     * 计算查询-文档对的相关性分数
     */
    private async scoreQueryDocumentPair(
        query: string,
        document: string,
        index: number
    ): Promise<number> {
        const url = `${this.baseUrl}/api/embed`;

        try {
            // bge-reranker-v2-m3 使用特殊的输入格式
            // 格式: "query: <query> passage: <passage>"
            const input = `query: ${query} passage: ${document}`;

            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    model: this.model,
                    input: input,
                }),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Ollama API error: ${response.status} ${errorText}`);
            }

            const data = await response.json();

            // bge-reranker 返回的 embeddings 数组，第一个维度是相关性分数
            const embeddings = data.embeddings || data.embedding;

            if (!embeddings || !Array.isArray(embeddings) || embeddings.length === 0) {
                throw new Error('Invalid response format from reranker');
            }

            // 取第一个维度作为相关性分数（logit）
            const rawScore = embeddings[0][0];

            // 使用 sigmoid 归一化到 [0, 1]
            const normalizedScore = this.sigmoid(rawScore);

            return normalizedScore;
        } catch (error: any) {
            logger.warn(`文档 ${index} 的 Rerank 评分失败`, {
                error: error.message,
            });
            // 失败时返回中等分数
            return 0.5;
        }
    }

    /**
     * Sigmoid 函数，将分数归一化到 [0, 1]
     */
    private sigmoid(x: number): number {
        return 1 / (1 + Math.exp(-x));
    }

    /**
     * 获取 Reranker 配置信息
     */
    getInfo() {
        return {
            enabled: this.enabled,
            model: this.model,
            baseUrl: this.baseUrl,
            topK: this.topK,
        };
    }
}

// 导出单例实例
let rerankServiceInstance: RerankService | null = null;

export function getRerankService(): RerankService {
    if (!rerankServiceInstance) {
        rerankServiceInstance = new RerankService();
    }
    return rerankServiceInstance;
}
