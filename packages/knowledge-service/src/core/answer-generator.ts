/**
 * 答案生成器
 * 基于检索结果生成带页面引用的答案
 */

import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import type { SearchResultItem } from "./types";
import { getKnowledgeLogger } from "./utils/knowledge-logger";

/**
 * 生成选项
 */
export interface GenerateOptions {
    model?: string;
    timeout?: number;
    streaming?: boolean;
    maxTokens?: number;
}

/**
 * 页面引用
 */
export interface Reference {
    documentId: string;
    filename: string;
    pageNumbers: number[];
    snippet: string;
}

/**
 * 生成的答案
 */
export interface GeneratedAnswer {
    answer: string;
    references: Reference[];
    confidence: number;
    generationTime: number;
}

/**
 * 流式答案块
 */
export interface AnswerChunk {
    type: 'content' | 'reference' | 'complete' | 'error';
    content?: string;
    references?: Reference[];
    error?: string;
    metadata?: {
        generationTime?: number;
        confidence?: number;
    };
}

/**
 * 答案生成器类
 */
export class AnswerGenerator {
    private llm: ChatOpenAI;
    private logger = getKnowledgeLogger();
    private timeout: number;

    constructor(options: GenerateOptions = {}) {
        // 从环境变量读取配置
        const apiKey = process.env.DASHSCOPE_API_KEY || process.env.OPENAI_API_KEY || "";
        const baseURL = process.env.DASHSCOPE_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1";
        const model = options.model || process.env.DASHSCOPE_MODEL || "deepseek-v3";

        this.timeout = options.timeout || 30000; // 30 秒超时

        this.llm = new ChatOpenAI({
            model,
            temperature: 0.7, // 适中的温度以获得流畅的答案
            apiKey,
            configuration: {
                baseURL,
                timeout: this.timeout,
            },
            maxTokens: options.maxTokens || 2000,
        });

        this.logger.info("答案生成器已初始化", {
            model,
            timeout: this.timeout,
            maxTokens: options.maxTokens || 2000,
        });
    }

    /**
     * 生成答案
     */
    async generate(
        query: string,
        searchResults: SearchResultItem[],
        options?: GenerateOptions,
    ): Promise<GeneratedAnswer> {
        const startTime = Date.now();
        this.logger.info("开始生成答案", {
            query: query.substring(0, 100),
            resultCount: searchResults.length,
        });

        try {
            // 使用 AbortController 实现超时控制
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), this.timeout);

            try {
                const answer = await this.callLLM(query, searchResults, controller.signal);
                clearTimeout(timeoutId);

                // 提取引用
                const references = this.extractReferences(searchResults);

                // 计算置信度（基于检索结果的得分）
                const confidence = this.calculateConfidence(searchResults);

                const generationTime = Date.now() - startTime;
                this.logger.info("答案生成完成", {
                    generationTime,
                    answerLength: answer.length,
                    referenceCount: references.length,
                    confidence,
                });

                return {
                    answer,
                    references,
                    confidence,
                    generationTime,
                };
            } catch (error: any) {
                clearTimeout(timeoutId);

                if (error.name === "AbortError" || error.message?.includes("timeout")) {
                    this.logger.warn("答案生成超时，返回检索结果摘要", {
                        timeout: this.timeout,
                    });

                    // 超时降级：返回检索结果摘要
                    return this.generateFallbackAnswer(query, searchResults, Date.now() - startTime);
                }

                throw error;
            }
        } catch (error: any) {
            this.logger.error("答案生成失败", {
                error: error.message,
                stack: error.stack,
            });

            // 降级：返回检索结果摘要
            this.logger.info("降级为检索结果摘要");
            return this.generateFallbackAnswer(query, searchResults, Date.now() - startTime);
        }
    }

    /**
     * 流式生成答案
     */
    async *generateStream(
        query: string,
        searchResults: SearchResultItem[],
        options?: GenerateOptions,
    ): AsyncGenerator<AnswerChunk> {
        const startTime = Date.now();
        this.logger.info("开始流式生成答案", {
            query: query.substring(0, 100),
            resultCount: searchResults.length,
        });

        try {
            // 使用 AbortController 实现超时控制
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), this.timeout);

            try {
                // 调用 LLM 流式 API
                const systemPrompt = this.buildSystemPrompt();
                const userPrompt = this.buildUserPrompt(query, searchResults);

                const stream = await this.llm.stream(
                    [new SystemMessage(systemPrompt) as any, new HumanMessage(userPrompt) as any],
                    { signal: controller.signal },
                );

                // 流式输出内容
                for await (const chunk of stream) {
                    if (chunk.content) {
                        yield {
                            type: 'content',
                            content: chunk.content as string,
                        };
                    }
                }

                clearTimeout(timeoutId);

                // 输出引用
                const references = this.extractReferences(searchResults);
                yield {
                    type: 'reference',
                    references,
                };

                // 输出完成信息
                const generationTime = Date.now() - startTime;
                const confidence = this.calculateConfidence(searchResults);

                yield {
                    type: 'complete',
                    metadata: {
                        generationTime,
                        confidence,
                    },
                };

                this.logger.info("流式答案生成完成", {
                    generationTime,
                    referenceCount: references.length,
                    confidence,
                });
            } catch (error: any) {
                clearTimeout(timeoutId);

                if (error.name === "AbortError" || error.message?.includes("timeout")) {
                    this.logger.warn("流式答案生成超时，返回检索结果摘要");

                    // 超时降级：返回检索结果摘要
                    const fallbackAnswer = this.generateFallbackAnswer(
                        query,
                        searchResults,
                        Date.now() - startTime,
                    );

                    yield {
                        type: 'content',
                        content: fallbackAnswer.answer,
                    };

                    yield {
                        type: 'reference',
                        references: fallbackAnswer.references,
                    };

                    yield {
                        type: 'complete',
                        metadata: {
                            generationTime: fallbackAnswer.generationTime,
                            confidence: fallbackAnswer.confidence,
                        },
                    };

                    return;
                }

                throw error;
            }
        } catch (error: any) {
            this.logger.error("流式答案生成失败", {
                error: error.message,
                stack: error.stack,
            });

            yield {
                type: 'error',
                error: error.message,
            };
        }
    }

    /**
     * 调用 LLM 生成答案
     */
    private async callLLM(
        query: string,
        searchResults: SearchResultItem[],
        signal?: AbortSignal,
    ): Promise<string> {
        const systemPrompt = this.buildSystemPrompt();
        const userPrompt = this.buildUserPrompt(query, searchResults);

        this.logger.debug("调用 LLM 生成答案", {
            systemPromptLength: systemPrompt.length,
            userPromptLength: userPrompt.length,
        });

        const response = await this.llm.invoke(
            [new SystemMessage(systemPrompt) as any, new HumanMessage(userPrompt) as any],
            { signal },
        );

        return response.content as string;
    }

    /**
     * 构建系统提示词
     */
    private buildSystemPrompt(): string {
        return `你是一个知识库助手。你的任务是基于检索结果回答用户的问题。

要求：
1. 回答要准确、简洁、易懂
2. 基于检索结果回答，不要编造信息
3. 在回答中引用信息来源，格式：[来源: 文档名, 第N页]
4. 如果多个结果来自同一页面，合并引用，例如：[来源: 文档名, 第1,3,5页]
5. 在答案末尾附加完整的引用列表
6. 如果检索结果不足以回答问题，明确说明
7. 使用中文回答

引用格式示例：
- 单个页面：根据文档显示 [来源: 用户手册.pdf, 第5页]，系统支持...
- 多个页面：根据文档显示 [来源: 用户手册.pdf, 第5,7,9页]，系统支持...

答案结构：
1. 直接回答问题（包含内联引用）
2. 提供详细说明（如需要）
3. 引用列表（在答案末尾）

注意事项：
- 保持专业和客观
- 不要添加个人观点
- 如果信息不确定，说明不确定性`;
    }

    /**
     * 构建用户提示词
     */
    private buildUserPrompt(query: string, searchResults: SearchResultItem[]): string {
        // 构建检索结果摘要
        const resultsSummary = searchResults
            .slice(0, 10) // 最多使用前 10 个结果
            .map((result, index) => {
                const pageRefs = this.extractPageReferences(result);
                const pageInfo = pageRefs.length > 0 ? ` (第${pageRefs.join(',')}页)` : '';

                return `[结果 ${index + 1}] 文档: ${result.metadata.filename}${pageInfo}
内容: ${result.content.substring(0, 500)}...
相关性得分: ${result.score.toFixed(3)}`;
            })
            .join("\n\n");

        return `用户问题：
${query}

检索结果：
${resultsSummary}

请基于以上检索结果回答用户的问题，并在答案中标注信息来源。`;
    }

    /**
     * 提取页面引用
     */
    private extractPageReferences(result: SearchResultItem): number[] {
        const pageRefs: number[] = [];

        // 从 metadata 中提取 page_references
        if (result.metadata.documentMetadata?.pageReferences) {
            pageRefs.push(...result.metadata.documentMetadata.pageReferences);
        }

        // 从内容中提取 [page:N] 标记
        const pageMatches = result.content.match(/\[page:(\d+)\]/g);
        if (pageMatches) {
            pageMatches.forEach((match) => {
                const pageNum = parseInt(match.match(/\d+/)![0]);
                if (!pageRefs.includes(pageNum)) {
                    pageRefs.push(pageNum);
                }
            });
        }

        return pageRefs.sort((a, b) => a - b);
    }

    /**
     * 提取引用列表
     */
    private extractReferences(searchResults: SearchResultItem[]): Reference[] {
        const referenceMap = new Map<string, Reference>();

        for (const result of searchResults) {
            const key = `${result.documentId}-${result.metadata.filename}`;
            const pageRefs = this.extractPageReferences(result);

            if (referenceMap.has(key)) {
                // 合并页面引用
                const existing = referenceMap.get(key)!;
                pageRefs.forEach((page) => {
                    if (!existing.pageNumbers.includes(page)) {
                        existing.pageNumbers.push(page);
                    }
                });
                existing.pageNumbers.sort((a, b) => a - b);
            } else {
                // 创建新引用
                referenceMap.set(key, {
                    documentId: result.documentId,
                    filename: result.metadata.filename,
                    pageNumbers: pageRefs,
                    snippet: result.content.substring(0, 200),
                });
            }
        }

        return Array.from(referenceMap.values());
    }

    /**
     * 计算置信度
     */
    private calculateConfidence(searchResults: SearchResultItem[]): number {
        if (searchResults.length === 0) {
            return 0;
        }

        // 基于 top-3 结果的平均得分计算置信度
        const topResults = searchResults.slice(0, 3);
        const avgScore = topResults.reduce((sum, r) => sum + r.score, 0) / topResults.length;

        // 归一化到 0-1 范围
        return Math.min(1, Math.max(0, avgScore));
    }

    /**
     * 生成降级答案（检索结果摘要）
     */
    private generateFallbackAnswer(
        query: string,
        searchResults: SearchResultItem[],
        generationTime: number,
    ): GeneratedAnswer {
        this.logger.info("生成降级答案", {
            resultCount: searchResults.length,
        });

        if (searchResults.length === 0) {
            return {
                answer: "抱歉，没有找到相关信息来回答您的问题。请尝试使用不同的关键词重新搜索。",
                references: [],
                confidence: 0,
                generationTime,
            };
        }

        // 构建摘要答案
        const summaryParts: string[] = [
            `根据检索结果，找到了 ${searchResults.length} 条相关信息：\n`,
        ];

        // 添加 top-5 结果摘要
        searchResults.slice(0, 5).forEach((result, index) => {
            const pageRefs = this.extractPageReferences(result);
            const pageInfo = pageRefs.length > 0 ? `第${pageRefs.join(',')}页` : '未知页码';

            summaryParts.push(
                `${index + 1}. [来源: ${result.metadata.filename}, ${pageInfo}]\n` +
                `   ${result.content.substring(0, 200)}...\n`
            );
        });

        // 添加引用列表
        const references = this.extractReferences(searchResults);
        if (references.length > 0) {
            summaryParts.push("\n## 引用列表\n");
            references.forEach((ref, index) => {
                const pageInfo = ref.pageNumbers.length > 0
                    ? `第${ref.pageNumbers.join(',')}页`
                    : '未知页码';
                summaryParts.push(`${index + 1}. ${ref.filename} - ${pageInfo}\n`);
            });
        }

        const answer = summaryParts.join("");
        const confidence = this.calculateConfidence(searchResults);

        return {
            answer,
            references,
            confidence,
            generationTime,
        };
    }
}

/**
 * 创建答案生成器实例
 */
export function createAnswerGenerator(options?: GenerateOptions): AnswerGenerator {
    return new AnswerGenerator(options);
}
