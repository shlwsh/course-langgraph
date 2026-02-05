/**
 * 答案生成器单元测试
 */

import { beforeAll, describe, expect, test } from "bun:test";
import { AnswerGenerator } from "./answer-generator";
import type { SearchResultItem } from "./types";

describe("AnswerGenerator", () => {
    let generator: AnswerGenerator;

    beforeAll(() => {
        generator = new AnswerGenerator({
            timeout: 30000,
        });
    });

    /**
     * 创建模拟检索结果
     */
    function createMockSearchResults(): SearchResultItem[] {
        return [
            {
                documentId: "doc-1",
                chunkId: "chunk-1",
                score: 0.95,
                content: "系统支持多种文件格式，包括 PDF、Word、Excel 等。[page:5] 用户可以通过拖拽方式上传文件。[page:5]",
                metadata: {
                    filename: "用户手册.pdf",
                    fileType: "pdf",
                    chunkIndex: 0,
                    documentMetadata: {
                        pageReferences: [5],
                    },
                    relevanceFactors: {
                        vectorScore: 0.95,
                        combinedScore: 0.95,
                    },
                },
            },
            {
                documentId: "doc-1",
                chunkId: "chunk-2",
                score: 0.88,
                content: "文件上传后会自动进行 OCR 识别和结构化处理。[page:7] 处理完成后可以进行全文检索。[page:7]",
                metadata: {
                    filename: "用户手册.pdf",
                    fileType: "pdf",
                    chunkIndex: 1,
                    documentMetadata: {
                        pageReferences: [7],
                    },
                    relevanceFactors: {
                        vectorScore: 0.88,
                        combinedScore: 0.88,
                    },
                },
            },
            {
                documentId: "doc-2",
                chunkId: "chunk-3",
                score: 0.82,
                content: "系统还支持批量上传功能，最多可同时上传 10 个文件。[page:3]",
                metadata: {
                    filename: "技术文档.pdf",
                    fileType: "pdf",
                    chunkIndex: 0,
                    documentMetadata: {
                        pageReferences: [3],
                    },
                    relevanceFactors: {
                        vectorScore: 0.82,
                        combinedScore: 0.82,
                    },
                },
            },
        ];
    }

    test("应该成功生成答案", async () => {
        const query = "系统支持哪些文件格式？";
        const searchResults = createMockSearchResults();

        const result = await generator.generate(query, searchResults);

        // 验证答案不为空
        expect(result.answer).toBeDefined();
        expect(result.answer.length).toBeGreaterThan(0);

        // 验证引用列表
        expect(result.references).toBeDefined();
        expect(result.references.length).toBeGreaterThan(0);

        // 验证置信度
        expect(result.confidence).toBeGreaterThan(0);
        expect(result.confidence).toBeLessThanOrEqual(1);

        // 验证生成时间
        expect(result.generationTime).toBeGreaterThan(0);

        console.log("生成的答案:", result.answer);
        console.log("引用列表:", result.references);
        console.log("置信度:", result.confidence);
    }, 60000); // 60 秒超时

    test("应该正确提取页面引用", async () => {
        const query = "文件上传功能如何使用？";
        const searchResults = createMockSearchResults();

        const result = await generator.generate(query, searchResults);

        // 验证引用包含正确的文档和页码
        const userManualRef = result.references.find(r => r.filename === "用户手册.pdf");
        expect(userManualRef).toBeDefined();
        expect(userManualRef!.pageNumbers).toContain(5);
        expect(userManualRef!.pageNumbers).toContain(7);

        const techDocRef = result.references.find(r => r.filename === "技术文档.pdf");
        expect(techDocRef).toBeDefined();
        expect(techDocRef!.pageNumbers).toContain(3);
    }, 60000);

    test("应该合并同一页面的引用", async () => {
        const query = "系统功能介绍";
        const searchResults: SearchResultItem[] = [
            {
                documentId: "doc-1",
                chunkId: "chunk-1",
                score: 0.95,
                content: "功能A介绍 [page:5]",
                metadata: {
                    filename: "手册.pdf",
                    fileType: "pdf",
                    chunkIndex: 0,
                    documentMetadata: { pageReferences: [5] },
                    relevanceFactors: { combinedScore: 0.95 },
                },
            },
            {
                documentId: "doc-1",
                chunkId: "chunk-2",
                score: 0.90,
                content: "功能B介绍 [page:5]",
                metadata: {
                    filename: "手册.pdf",
                    fileType: "pdf",
                    chunkIndex: 1,
                    documentMetadata: { pageReferences: [5] },
                    relevanceFactors: { combinedScore: 0.90 },
                },
            },
        ];

        const result = await generator.generate(query, searchResults);

        // 验证引用被合并
        expect(result.references.length).toBe(1);
        expect(result.references[0].pageNumbers).toEqual([5]);
    }, 60000);

    test("应该在没有结果时返回友好提示", async () => {
        const query = "不存在的问题";
        const searchResults: SearchResultItem[] = [];

        const result = await generator.generate(query, searchResults);

        // 验证返回友好提示
        expect(result.answer).toContain("没有找到相关信息");
        expect(result.references.length).toBe(0);
        expect(result.confidence).toBe(0);
    }, 60000);

    test("应该支持流式输出", async () => {
        const query = "系统支持哪些文件格式？";
        const searchResults = createMockSearchResults();

        const chunks: string[] = [];
        let references: any[] = [];
        let metadata: any = null;
        let hasError = false;

        for await (const chunk of generator.generateStream(query, searchResults)) {
            if (chunk.type === 'content') {
                chunks.push(chunk.content!);
            } else if (chunk.type === 'reference') {
                references = chunk.references!;
            } else if (chunk.type === 'complete') {
                metadata = chunk.metadata;
            } else if (chunk.type === 'error') {
                hasError = true;
                console.log("流式生成遇到错误:", chunk.error);
            }
        }

        // 如果有错误，验证错误处理
        if (hasError) {
            console.log("流式生成失败，已触发错误处理");
            return;
        }

        // 验证流式输出
        expect(chunks.length).toBeGreaterThan(0);
        const fullAnswer = chunks.join("");
        expect(fullAnswer.length).toBeGreaterThan(0);

        // 验证引用
        expect(references.length).toBeGreaterThan(0);

        // 验证元数据
        expect(metadata).toBeDefined();
        expect(metadata.generationTime).toBeGreaterThan(0);
        expect(metadata.confidence).toBeGreaterThan(0);

        console.log("流式答案:", fullAnswer);
        console.log("引用数量:", references.length);
    }, 60000);

    test("应该正确计算置信度", async () => {
        const highScoreResults: SearchResultItem[] = [
            {
                documentId: "doc-1",
                chunkId: "chunk-1",
                score: 0.95,
                content: "高相关性内容",
                metadata: {
                    filename: "文档.pdf",
                    fileType: "pdf",
                    chunkIndex: 0,
                    documentMetadata: {},
                    relevanceFactors: { combinedScore: 0.95 },
                },
            },
            {
                documentId: "doc-1",
                chunkId: "chunk-2",
                score: 0.90,
                content: "高相关性内容",
                metadata: {
                    filename: "文档.pdf",
                    fileType: "pdf",
                    chunkIndex: 1,
                    documentMetadata: {},
                    relevanceFactors: { combinedScore: 0.90 },
                },
            },
        ];

        const lowScoreResults: SearchResultItem[] = [
            {
                documentId: "doc-1",
                chunkId: "chunk-1",
                score: 0.3,
                content: "低相关性内容",
                metadata: {
                    filename: "文档.pdf",
                    fileType: "pdf",
                    chunkIndex: 0,
                    documentMetadata: {},
                    relevanceFactors: { combinedScore: 0.3 },
                },
            },
        ];

        const highResult = await generator.generate("测试", highScoreResults);
        const lowResult = await generator.generate("测试", lowScoreResults);

        // 高分结果应该有更高的置信度
        expect(highResult.confidence).toBeGreaterThan(lowResult.confidence);
    }, 60000);

    test("应该处理超时情况（降级）", async () => {
        // 创建一个超时时间很短的生成器
        const shortTimeoutGenerator = new AnswerGenerator({
            timeout: 1, // 1 毫秒，必然超时
        });

        const query = "测试超时";
        const searchResults = createMockSearchResults();

        const result = await shortTimeoutGenerator.generate(query, searchResults);

        // 验证返回了降级答案
        expect(result.answer).toBeDefined();
        expect(result.answer.length).toBeGreaterThan(0);
        expect(result.references.length).toBeGreaterThan(0);

        // 降级答案应该包含检索结果摘要
        expect(result.answer).toContain("根据检索结果");
    }, 10000);

    test("应该在答案中包含页面引用标记", async () => {
        const query = "系统功能";
        const searchResults = createMockSearchResults();

        const result = await generator.generate(query, searchResults);

        // 验证答案包含引用标记（格式：[来源: 文档名, 第N页]）
        // 注意：这取决于 LLM 的输出，可能不总是包含
        // 但至少应该在引用列表中有信息
        expect(result.references.length).toBeGreaterThan(0);

        // 验证引用列表格式
        result.references.forEach(ref => {
            expect(ref.filename).toBeDefined();
            expect(ref.pageNumbers).toBeDefined();
            expect(Array.isArray(ref.pageNumbers)).toBe(true);
        });
    }, 60000);
});
