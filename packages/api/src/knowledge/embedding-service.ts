/**
 * 向量嵌入服务
 * 支持 OpenAI 和 Ollama 两种 embedding 提供商
 */

import { OpenAIEmbeddings } from '@langchain/openai';
import { OllamaEmbeddings } from '@langchain/ollama';
import { config } from '../config';

export interface EmbeddingResult {
    embedding: number[];
    dimensions: number;
}

export class EmbeddingService {
    private embeddings: OpenAIEmbeddings | OllamaEmbeddings;
    private readonly provider: string;
    private readonly modelName: string;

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
     * 生成单个文本的向量嵌入
     */
    async embedText(text: string): Promise<EmbeddingResult> {
        try {
            const embedding = await this.embeddings.embedQuery(text);

            return {
                embedding,
                dimensions: embedding.length,
            };
        } catch (error: any) {
            throw new Error(`Failed to generate embedding: ${error.message}`);
        }
    }

    /**
     * 批量生成文本向量嵌入
     */
    async embedBatch(texts: string[]): Promise<EmbeddingResult[]> {
        try {
            const embeddings = await this.embeddings.embedDocuments(texts);

            return embeddings.map(embedding => ({
                embedding,
                dimensions: embedding.length,
            }));
        } catch (error: any) {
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
