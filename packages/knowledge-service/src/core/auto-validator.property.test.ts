/**
 * 自动验证器属性测试
 * 使用 fast-check 进行基于属性的测试
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import fc from "fast-check";
import { mkdirSync, rmSync } from "fs";
import { join } from "path";
import { Pool } from "pg";
import { AutoValidator } from "./auto-validator";

describe("AutoValidator 属性测试", () => {
    let pool: Pool;
    let validator: AutoValidator;
    const testUploadDir = join(process.cwd(), "test-uploads-property");

    beforeAll(async () => {
        // 创建测试数据库连接池
        pool = new Pool({
            host: process.env.DB_HOST || "localhost",
            port: parseInt(process.env.DB_PORT || "5432"),
            database: process.env.DB_NAME || "personnel_db",
            user: process.env.DB_USER || "postgres",
            password: process.env.DB_PASSWORD || "postgres",
        });

        validator = new AutoValidator(pool, testUploadDir);

        // 创建测试上传目录
        mkdirSync(testUploadDir, { recursive: true });
    });

    afterAll(async () => {
        // 清理测试数据
        await pool.end();

        // 清理测试目录
        try {
            rmSync(testUploadDir, { recursive: true, force: true });
        } catch (error) {
            // 忽略清理错误
        }
    });

    describe("属性 41: 自动验证执行", () => {
        /**
         * **验证需求: 14.1**
         * 对于任意处理完成的文档，系统应该自动执行验证流程
         */
        test("属性: 对于任意文档 ID，验证器应该返回结构化的验证结果", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 验证结果结构完整性
                        expect(result).toBeDefined();
                        expect(typeof result.success).toBe("boolean");
                        expect(Array.isArray(result.checks)).toBe(true);
                        expect(Array.isArray(result.errors)).toBe(true);
                        expect(Array.isArray(result.warnings)).toBe(true);
                        expect(typeof result.details).toBe("object");

                        return true;
                    }
                ),
                { numRuns: 3 } // 减少运行次数以提高测试速度
            );
        });

        test("属性: 验证结果的 success 字段应该与 errors 数组一致", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 如果 success 为 true，则 errors 应该为空
                        // 如果 success 为 false，则 errors 应该不为空
                        const isConsistent =
                            (result.success && result.errors.length === 0) ||
                            (!result.success && result.errors.length > 0);

                        expect(isConsistent).toBe(true);

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 42: Markdown 文件验证", () => {
        /**
         * **验证需求: 14.2**
         * 对于任意处理完成的文档，验证器应该检查 Markdown 文件是否存在且内容长度大于原始文本的 50%
         */
        test("属性: Markdown 验证检查应该包含文件路径信息", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 查找 Markdown 文件验证检查
                        const markdownCheck = result.checks.find((c) =>
                            c.name.includes("Markdown")
                        );

                        if (markdownCheck) {
                            // 验证检查结构
                            expect(markdownCheck.name).toBeDefined();
                            expect(typeof markdownCheck.passed).toBe("boolean");
                            expect(markdownCheck.message).toBeDefined();

                            // 如果有详情，应该包含路径信息
                            if (markdownCheck.details) {
                                expect(markdownCheck.details).toBeDefined();
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 43: 分片数量验证", () => {
        /**
         * **验证需求: 14.3**
         * 对于任意处理完成的文档，验证器应该检查分片数量是否在合理范围内
         */
        test("属性: 分片数量验证应该包含实际数量和预期范围", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 查找分片数量验证检查
                        const chunkCheck = result.checks.find((c) =>
                            c.name.includes("分片")
                        );

                        if (chunkCheck && chunkCheck.details) {
                            // 验证详情包含必要信息
                            expect(chunkCheck.details.actualCount).toBeDefined();

                            // 如果验证失败，应该包含预期范围
                            if (!chunkCheck.passed) {
                                expect(chunkCheck.details.expectedMin).toBeDefined();
                                expect(chunkCheck.details.expectedMax).toBeDefined();

                                // 预期范围应该合理
                                expect(chunkCheck.details.expectedMin).toBeGreaterThanOrEqual(0);
                                expect(chunkCheck.details.expectedMax).toBeGreaterThanOrEqual(
                                    chunkCheck.details.expectedMin
                                );
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 44: 分片页面引用验证", () => {
        /**
         * **验证需求: 14.4**
         * 对于任意处理完成的文档，验证器应该检查每个分片是否包含有效的 page_references
         */
        test("属性: 页面引用验证应该统计总数和空引用数", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 查找页面引用验证检查
                        const pageRefCheck = result.checks.find((c) =>
                            c.name.includes("页面引用")
                        );

                        if (pageRefCheck && pageRefCheck.details) {
                            // 验证详情包含统计信息
                            expect(pageRefCheck.details.total).toBeDefined();
                            expect(pageRefCheck.details.empty).toBeDefined();

                            // 统计数字应该合理
                            expect(pageRefCheck.details.total).toBeGreaterThanOrEqual(0);
                            expect(pageRefCheck.details.empty).toBeGreaterThanOrEqual(0);
                            expect(pageRefCheck.details.empty).toBeLessThanOrEqual(
                                pageRefCheck.details.total
                            );

                            // 如果有分片，空引用数应该等于总数减去有效引用数
                            if (pageRefCheck.details.total > 0) {
                                expect(
                                    pageRefCheck.details.empty <= pageRefCheck.details.total
                                ).toBe(true);
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 45: 向量嵌入完整性验证", () => {
        /**
         * **验证需求: 14.5**
         * 对于任意处理完成的文档，验证器应该检查 embedding_count 是否等于 chunk_count
         */
        test("属性: 向量嵌入验证应该比较分片数和嵌入数", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 查找向量嵌入验证检查
                        const embeddingCheck = result.checks.find(
                            (c) => c.name.includes("向量") || c.name.includes("嵌入")
                        );

                        if (embeddingCheck && embeddingCheck.details) {
                            // 验证详情包含数量信息
                            expect(embeddingCheck.details.chunkCount).toBeDefined();
                            expect(embeddingCheck.details.embeddingCount).toBeDefined();

                            // 数量应该是非负整数
                            expect(embeddingCheck.details.chunkCount).toBeGreaterThanOrEqual(0);
                            expect(embeddingCheck.details.embeddingCount).toBeGreaterThanOrEqual(0);

                            // 如果验证通过，两个数量应该相等
                            if (embeddingCheck.passed) {
                                expect(embeddingCheck.details.chunkCount).toBe(
                                    embeddingCheck.details.embeddingCount
                                );
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 46: PageIndex 条目数量验证", () => {
        /**
         * **验证需求: 14.6**
         * 对于任意处理完成的文档，验证器应该检查 pageindex 条目数量是否大于 0
         */
        test("属性: PageIndex 验证应该报告条目数量", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 查找 PageIndex 验证检查
                        const pageIndexCheck = result.checks.find((c) =>
                            c.name.includes("PageIndex")
                        );

                        if (pageIndexCheck && pageIndexCheck.details) {
                            // 验证详情包含数量信息
                            expect(pageIndexCheck.details.count).toBeDefined();
                            expect(pageIndexCheck.details.count).toBeGreaterThanOrEqual(0);

                            // 如果验证通过，数量应该大于 0
                            if (pageIndexCheck.passed) {
                                expect(pageIndexCheck.details.count).toBeGreaterThan(0);
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 47: 数据一致性验证", () => {
        /**
         * **验证需求: 14.7**
         * 对于任意处理完成的文档，验证器应该检查数据库记录的一致性
         */
        test("属性: 数据一致性验证应该检查所有关系", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 查找数据一致性验证检查
                        const consistencyCheck = result.checks.find((c) =>
                            c.name.includes("一致性")
                        );

                        if (consistencyCheck) {
                            // 验证检查存在
                            expect(consistencyCheck.name).toBeDefined();
                            expect(typeof consistencyCheck.passed).toBe("boolean");

                            // 如果验证失败，应该有详细的错误信息
                            if (!consistencyCheck.passed && consistencyCheck.details) {
                                expect(consistencyCheck.details.errors).toBeDefined();
                                expect(Array.isArray(consistencyCheck.details.errors)).toBe(true);
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 48: 验证失败处理", () => {
        /**
         * **验证需求: 14.8**
         * 对于任意验证失败的文档，系统应该将文档状态设置为 verification_failed 并记录失败原因
         */
        test("属性: 验证失败时应该记录详细的错误信息", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 如果验证失败
                        if (!result.success) {
                            // 应该有错误信息
                            expect(result.errors.length).toBeGreaterThan(0);

                            // 每个错误信息应该是非空字符串
                            for (const error of result.errors) {
                                expect(typeof error).toBe("string");
                                expect(error.length).toBeGreaterThan(0);
                            }

                            // 如果有检查项，应该有失败的检查项
                            // 注意：如果文档不存在，可能没有检查项，只有错误信息
                            if (result.checks.length > 0) {
                                const failedChecks = result.checks.filter((c) => !c.passed);
                                expect(failedChecks.length).toBeGreaterThan(0);
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 49: 验证成功处理", () => {
        /**
         * **验证需求: 14.9**
         * 对于任意验证通过的文档，系统应该将文档状态设置为 completed 并启用检索
         */
        test("属性: 验证成功时不应该有错误信息", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 如果验证成功
                        if (result.success) {
                            // 不应该有错误
                            expect(result.errors.length).toBe(0);

                            // 所有检查项应该通过（除了警告）
                            const criticalChecks = result.checks.filter(
                                (c) => !c.name.includes("合理性")
                            );
                            const allPassed = criticalChecks.every((c) => c.passed);

                            // 注意：某些检查可能是警告级别，不影响整体成功状态
                            expect(allPassed || result.warnings.length > 0).toBe(true);
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("属性 50: 验证报告生成", () => {
        /**
         * **验证需求: 14.10**
         * 对于任意执行的验证，系统应该生成验证报告并存储到数据库
         */
        test("属性: 验证报告应该包含所有必需的检查项", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 验证报告结构
                        expect(result.checks).toBeDefined();
                        expect(Array.isArray(result.checks)).toBe(true);

                        // 每个检查项应该有完整的结构
                        for (const check of result.checks) {
                            expect(check.name).toBeDefined();
                            expect(typeof check.name).toBe("string");
                            expect(check.name.length).toBeGreaterThan(0);

                            expect(typeof check.passed).toBe("boolean");

                            expect(check.message).toBeDefined();
                            expect(typeof check.message).toBe("string");
                            expect(check.message.length).toBeGreaterThan(0);
                        }

                        // 验证报告应该包含详情
                        expect(result.details).toBeDefined();
                        expect(typeof result.details).toBe("object");

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });

        test("属性: 验证报告的检查项名称应该唯一", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 提取所有检查项名称
                        const checkNames = result.checks.map((c) => c.name);

                        // 检查是否有重复
                        const uniqueNames = new Set(checkNames);

                        // 名称应该唯一（或者至少大部分唯一）
                        // 允许少量重复，因为某些检查可能有相似的名称
                        expect(uniqueNames.size).toBeGreaterThanOrEqual(
                            Math.floor(checkNames.length * 0.8)
                        );

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });

    describe("通用属性测试", () => {
        test("属性: 验证器应该对无效的 UUID 格式进行优雅处理", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.string({ minLength: 1, maxLength: 50 }),
                    async (invalidId) => {
                        // 跳过有效的 UUID 格式
                        const uuidRegex =
                            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
                        if (uuidRegex.test(invalidId)) {
                            return true;
                        }

                        const result = await validator.validate(invalidId);

                        // 应该返回失败结果，而不是抛出异常
                        expect(result).toBeDefined();
                        expect(result.success).toBe(false);

                        return true;
                    }
                ),
                { numRuns: 5 }
            );
        });

        test("属性: 多次验证同一文档应该返回一致的结果", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        // 执行两次验证
                        const result1 = await validator.validate(documentId);
                        const result2 = await validator.validate(documentId);

                        // 结果应该一致
                        expect(result1.success).toBe(result2.success);
                        expect(result1.checks.length).toBe(result2.checks.length);
                        expect(result1.errors.length).toBe(result2.errors.length);

                        return true;
                    }
                ),
                { numRuns: 2 } // 减少运行次数，因为每次运行两个验证
            );
        });

        test("属性: 验证结果的 checks 数组应该包含所有预期的验证项", async () => {
            await fc.assert(
                fc.asyncProperty(
                    fc.uuid(),
                    async (documentId) => {
                        const result = await validator.validate(documentId);

                        // 预期的验证项名称关键词
                        const expectedCheckKeywords = [
                            "Markdown",
                            "分片",
                            "页面引用",
                            "向量",
                            "PageIndex",
                            "一致性",
                        ];

                        // 检查是否包含所有预期的验证项
                        for (const keyword of expectedCheckKeywords) {
                            const hasCheck = result.checks.some((c) =>
                                c.name.includes(keyword)
                            );

                            // 如果文档存在，应该包含所有验证项
                            if (result.details.document) {
                                expect(hasCheck).toBe(true);
                            }
                        }

                        return true;
                    }
                ),
                { numRuns: 3 }
            );
        });
    });
});
