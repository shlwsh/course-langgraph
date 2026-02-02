/**
 * 向量嵌入服务
 * 支持 OpenAI 和 Ollama 两种 embedding 提供商
 * 包含超时和重试机制
 */

import { OpenAIEmbeddings } from '@langchain/openai';
import { OllamaEmbeddings } from '@langchain/ollama';
import { config } from '../config';
import { getKnowledgeLogger } from './utils/knowledge-logger';

export interface EmbeddingResult {
    embedding: number[];
    dimensions: number;
}

export interface EmbeddingOptions {
    timeout?: number;      // 超时时间（毫秒），默认 60000 (60秒)
    maxRetries?: number;   // 最大重试次数，默认 3
    retryDelay?: number;   // 重试延迟（毫秒），默认 1000
}

export class EmbeddingService {
    private embeddings: OpenAIEmbeddings | OllamaEmbeddings;
    private readonly provider: string;
    private readonly modelName: string;
    private readonly defaultTimeout: number = 60000;  // 60秒
    private readonly defaultMaxRetries: number = 3;
    private readonly defaultRetryDelay: number = 1000;

    constructor() {
        this.provider = config.EMBEDDING_PROVIDER;
        this.modelName = config.EMBEDDING_MODEL;

        if (this.provider === 'ollama') {
            // 使用 Ollama (本地部署的 bge-m3)
            this.embeddings = new OllamaEmbeddings({
                baseUrl: config.OLLAMA_BASE_URL,
                model: this.modelName,
            });
        } else {
            // 使用 OpenAI
            if (!config.OPENAI_API_KEY) {
                throw new Error('OPENAI_API_KEY is required when using OpenAI embeddings');
            }
            this.embeddings = new OpenAIEmbeddings({
                openAIApiKey: config.OPENAI_API_KEY,
                modelName: this.modelName,
            });
        }
    }

    /**
     * 带超时的 Promise 包装器
     */
    private withTimeout<T>(promise: Promise<T>, timeoutMs: number, operation: string): Promise<T> {
        return Promise.race([
            promise,
            new Promise<T>((_, reject) =>
                setTimeout(() => reject(new Error(`${operation} 超时 (${timeoutMs}ms)`)), timeoutMs)
            ),
        ]);
    }

    /**
     * 带重试的执行函数
     */
    private async withRetry<T>(
        fn: () => Promise<T>,
        operation: string,
        options: EmbeddingOptions = {}
    ): Promise<T> {
        const maxRetries = options.maxRetries ?? this.defaultMaxRetries;
        const retryDelay = options.retryDelay ?? this.defaultRetryDelay;
        const logger = getKnowledgeLogger();

        let lastError: Error | null = null;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                if (attempt > 0) {
                    logger.info(`重试 ${operation}`, { attempt, maxRetries });
                    await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
                }

                return await fn();
            } catch (error: any) {
                lastError = error;
                logger.warn(`${operation} 失败`, {
                    attempt: attempt + 1,
                    maxRetries: maxRetries + 1,
                    error: error.message,
                });

                if (attempt === maxRetries) {
                    break;
                }
            }
        }

        throw new Error(`${operation} 失败 (已重试 ${maxRetries} 次): ${lastError?.message}`);
    }

    /**
     * 生成单个文本的向量嵌入（带超时和重试）
     */
    async embedText(text: string, options: EmbeddingOptions = {}): Promise<EmbeddingResult> {
        const logger = getKnowledgeLogger();
        logger.setContext({ operation: 'embedding' });

        const timeout = options.timeout ?? this.defaultTimeout;

        logger.startTimer('embedding_single');
        logger.debug('调用 Embedding API', {
            provider: this.provider,
            model: this.modelName,
            textLength: text.length,
            timeout,
        });

        try {
            const embedding = await this.withRetry(
                async () => {
                    return await this.withTimeout(
                        this.embeddings.embedQuery(text),
                        timeout,
                        'Embedding 生成'
                    );
                },
                'Embedding 生成',
                options
            );

            const metrics = logger.endTimer('embedding_single');

            logger.logEmbedding(this.modelName, 1, metrics.duration!, {
                dimensions: embedding.length,
                provider: this.provider,
                textLength: text.length,
            });

            logger.info('Embedding 生成成功', {
                provider: this.provider,
                model: this.modelName,
                dimensions: embedding.length,
                ...metrics,
            });

            return {
                embedding,
                dimensions: embedding.length,
            };
        } catch (error: any) {
            logger.endTimer('embedding_single');
            logger.error('Embedding 生成失败', {
                provider: this.provider,
                model: this.modelName,
                textLength: text.length,
                error: error.message,
                stack: error.stack,
            });
            throw new Error(`Failed to generate embedding: ${error.message}`);
        }
    }

    /**
     * 批量生成文本向量嵌入（带超时和重试）
     */
    async embedBatch(texts: string[], options: EmbeddingOptions = {}): Promise<EmbeddingResult[]> {
        const logger = getKnowledgeLogger();
        logger.setContext({ operation: 'embedding_batch' });

        const timeout = options.timeout ?? this.defaultTimeout;

        logger.info('批量 Embedding 开始', {
            provider: this.provider,
            model: this.modelName,
            count: texts.length,
            totalChars: texts.reduce((sum, t) => sum + t.length, 0),
            timeout,
        });

        logger.startTimer('embedding_batch');

        try {
            const embeddings = await this.withRetry(
                async () => {
                    return await this.withTimeout(
                        this.embeddings.embedDocuments(texts),
                        timeout,
                        '批量 Embedding 生成'
                    );
                },
                '批量 Embedding 生成',
                options
            );

            const metrics = logger.endTimer('embedding_batch');

            logger.logEmbedding(this.modelName, texts.length, metrics.duration!, {
                avgDuration: metrics.duration! / texts.length,
                provider: this.provider,
                totalChars: texts.reduce((sum, t) => sum + t.length, 0),
                dimensions: embeddings[0]?.length || 0,
            });

            logger.info('批量 Embedding 完成', {
                provider: this.provider,
                model: this.modelName,
                count: texts.length,
                avgDuration: (metrics.duration! / texts.length).toFixed(2),
                ...metrics,
            });

            return embeddings.map(embedding => ({
                embedding,
                dimensions: embedding.length,
            }));
        } catch (error: any) {
            logger.endTimer('embedding_batch');
            logger.error('批量 Embedding 失败', {
                provider: this.provider,
                model: this.modelName,
                count: texts.length,
                error: error.message,
                stack: error.stack,
            });
            throw new Error(`Failed to generate batch embeddings: ${error.message}`);
        }
    }

    /**
     * 获取 embedding 维度
     */
    getDimensions(): number {
        // bge-m3 的维度是 1024
        // OpenAI text-embedding-ada-002 的维度是 1536
        if (this.provider === 'ollama' && this.modelName === 'bge-m3') {
            return 1024;
        }
        return 1536; // OpenAI 默认维度
    }

    /**
     * 获取当前配置信息
     */
    getInfo() {
        return {
            provider: this.provider,
            model: this.modelName,
            dimensions: this.getDimensions(),
            baseUrl: this.provider === 'ollama' ? config.OLLAMA_BASE_URL : 'https://api.openai.com',
        };
    }
}

// 导出单例实例
let embeddingServiceInstance: EmbeddingService | null = null;

export function getEmbeddingService(): EmbeddingService {
    if (!embeddingServiceInstance) {
        embeddingServiceInstance = new EmbeddingService();
    }
    return embeddingServiceInstance;
}
