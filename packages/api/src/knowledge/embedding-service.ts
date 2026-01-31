/**
 * 向量嵌入服务
 * 使用 OpenAI Embeddings API 生成文本向量
 */

import { OpenAIEmbeddings } from '@langchain/openai';

export interface EmbeddingResult {
    embedding: number[];
    dimensions: number;
}

export class EmbeddingService {
    private embeddings: OpenAIEmbeddings;
    private readonly dimensions: number = 1536; // OpenAI text-embedding-ada-002 维度

    constructor(apiKey?: string) {
        this.embeddings = new OpenAIEmbeddings({
            openAIApiKey: apiKey || process.env.OPENAI_API_KEY,
            modelName: 'text-embedding-ada-002',
        });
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
     * 计算余弦相似度
     */
    cosineSimilarity(vecA: number[], vecB: number[]): number {
        if (vecA.length !== vecB.length) {
            throw new Error('Vectors must have the same dimensions');
        }

        let dotProduct = 0;
        let normA = 0;
        let normB = 0;

        for (let i = 0; i < vecA.length; i++) {
            dotProduct += vecA[i] * vecB[i];
            normA += vecA[i] * vecA[i];
            normB += vecB[i] * vecB[i];
        }

        return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    /**
     * 获取嵌入维度
     */
    getDimensions(): number {
        return this.dimensions;
    }
}
