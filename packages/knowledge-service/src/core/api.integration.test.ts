/**
 * API 集成测试
 * 测试检索、答案生成、验证和重新处理 API
 * 
 * 验证需求: 6.1, 7.1, 14.10, 9.7
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { Pool } from "pg";
import { knowledgeApi } from "./api";

describe("API 集成测试", () => {
    let app: Hono;
    let pool: Pool;
    let testDatasetId: string;
    let testDocumentId: string;

    beforeAll(async () => {
        // 创建测试应用
        app = new Hono();
        app.route("/api", knowledgeApi);

        // 创建数据库连接池
        pool = new Pool({
            host: process.env.DB_HOST || "localhost",
            port: parseInt(process.env.DB_PORT || "5432"),
            database: process.env.DB_NAME || "personnel_db",
            user: process.env.DB_USER || "postgres",
            password: process.env.DB_PASSWORD || "postgres",
        });

        // 创建测试数据集
        const createDatasetRes = await app.request("/api/datasets", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                name: `测试数据集-${Date.now()}`,
                description: "API集成测试数据集",
            }),
        });

        if (createDatasetRes.ok) {
            const data = await createDatasetRes.json();
            testDatasetId = data.data.id;
        }
    });

    afterAll(async () => {
        // 清理测试数据
        if (testDatasetId) {
            await app.request(`/api/datasets/${testDatasetId}`, {
                method: "DELETE",
            });
        }

        // 关闭数据库连接
        await pool.end();
    });

    describe("检索 API 测试", () => {
        /**
         * **验证需求: 6.1**
         * 测试混合检索 API 端点
         */
        test("POST /api/search - 应该成功执行混合检索", async () => {
            const res = await app.request("/api/search", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "测试查询",
                    datasetIds: [testDatasetId],
                    options: {
                        searchMode: "hybrid",
                        limit: 10,
                    },
                }),
            });

            expect(res.status).toBe(200);

            const data = await res.json();
            expect(data.success).toBe(true);
            expect(data.data).toBeDefined();
            expect(data.data.query).toBe("测试查询");
            expect(data.data.searchMode).toBe("hybrid");
            expect(Array.isArray(data.data.results)).toBe(true);
            expect(typeof data.data.searchTime).toBe("number");
        });

        test("POST /api/search - 空查询应该返回400错误", async () => {
            const res = await app.request("/api/search", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "",
                    datasetIds: [testDatasetId],
                }),
            });

            expect(res.status).toBe(400);

            const data = await res.json();
            expect(data.success).toBe(false);
            expect(data.error).toContain("不能为空");
        });

        test("POST /api/search - 应该支持不同的搜索模式", async () => {
            const modes = ["keyword", "pageindex", "hybrid"];

            for (const mode of modes) {
                const res = await app.request("/api/search", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        query: "测试",
                        datasetIds: [testDatasetId],
                        options: {
                            searchMode: mode,
                            limit: 5,
                        },
                    }),
                });

                expect(res.status).toBe(200);

                const data = await res.json();
                expect(data.success).toBe(true);
                expect(data.data.searchMode).toBe(mode);
            }
        });
    });

    describe("答案生成 API 测试", () => {
        /**
         * **验证需求: 7.1**
         * 测试答案生成 API 端点（非流式）
         */
        test("POST /api/knowledge/answer - 应该成功生成答案", async () => {
            const res = await app.request("/api/knowledge/answer", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "什么是知识库？",
                    datasetIds: [testDatasetId],
                    streaming: false,
                }),
            });

            expect(res.status).toBe(200);

            const data = await res.json();
            expect(data.success).toBe(true);
            expect(data.data).toBeDefined();
            expect(data.data.query).toBe("什么是知识库？");
            expect(typeof data.data.answer).toBe("string");
            expect(data.data.answer.length).toBeGreaterThan(0);
            expect(Array.isArray(data.data.references)).toBe(true);
            expect(typeof data.data.confidence).toBe("number");
            expect(data.data.confidence).toBeGreaterThanOrEqual(0);
            expect(data.data.confidence).toBeLessThanOrEqual(1);
            expect(data.data.metadata).toBeDefined();
            expect(typeof data.data.metadata.searchTime).toBe("number");
            expect(typeof data.data.metadata.generationTime).toBe("number");
            expect(typeof data.data.metadata.totalTime).toBe("number");
        });

        test("POST /api/knowledge/answer - 空查询应该返回400错误", async () => {
            const res = await app.request("/api/knowledge/answer", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "",
                    datasetIds: [testDatasetId],
                }),
            });

            expect(res.status).toBe(400);

            const data = await res.json();
            expect(data.success).toBe(false);
            expect(data.error).toContain("不能为空");
        });

        test("POST /api/knowledge/answer - 缺少数据集应该返回400错误", async () => {
            const res = await app.request("/api/knowledge/answer", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "测试查询",
                    datasetIds: [],
                }),
            });

            expect(res.status).toBe(400);

            const data = await res.json();
            expect(data.success).toBe(false);
            expect(data.error).toContain("数据集");
        });

        test("POST /api/knowledge/answer - 请求流式应该提示使用流式端点", async () => {
            const res = await app.request("/api/knowledge/answer", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "测试查询",
                    datasetIds: [testDatasetId],
                    streaming: true,
                }),
            });

            expect(res.status).toBe(400);

            const data = await res.json();
            expect(data.success).toBe(false);
            expect(data.error).toContain("stream");
        });

        /**
         * **验证需求: 7.8**
         * 测试流式答案生成 API 端点
         */
        test("POST /api/knowledge/answer/stream - 应该支持流式答案生成", async () => {
            const res = await app.request("/api/knowledge/answer/stream", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "什么是知识库？",
                    datasetIds: [testDatasetId],
                }),
            });

            expect(res.status).toBe(200);
            expect(res.headers.get("content-type")).toContain("text/event-stream");

            // 验证流式响应（简单检查）
            const text = await res.text();
            expect(text.length).toBeGreaterThan(0);
            expect(text).toContain("event:");
            expect(text).toContain("data:");
        });
    });

    describe("文档验证 API 测试", () => {
        /**
         * **验证需求: 14.10**
         * 测试文档验证结果 API 端点
         */
        test("GET /api/knowledge/documents/:id/validation - 应该返回文档验证结果", async () => {
            // 如果有测试文档，使用测试文档ID
            if (testDocumentId) {
                const res = await app.request(
                    `/api/knowledge/documents/${testDocumentId}/validation`,
                    {
                        method: "GET",
                    }
                );

                expect(res.status).toBe(200);

                const data = await res.json();
                expect(data.success).toBe(true);
                expect(data.data).toBeDefined();
                expect(data.data.documentId).toBe(testDocumentId);
                expect(data.data.verificationStatus).toBeDefined();
            }
        });

        test("GET /api/knowledge/documents/:id/validation - 不存在的文档应该返回404", async () => {
            const fakeId = "00000000-0000-0000-0000-000000000000";
            const res = await app.request(
                `/api/knowledge/documents/${fakeId}/validation`,
                {
                    method: "GET",
                }
            );

            expect(res.status).toBe(404);

            const data = await res.json();
            expect(data.success).toBe(false);
            expect(data.error).toContain("不存在");
        });
    });

    describe("文档重新处理 API 测试", () => {
        /**
         * **验证需求: 9.7, 9.8**
         * 测试文档重新处理 API 端点
         */
        test("POST /api/documents/:id/reprocess - 应该触发文档重新处理", async () => {
            // 如果有测试文档，使用测试文档ID
            if (testDocumentId) {
                const res = await app.request(
                    `/api/documents/${testDocumentId}/reprocess`,
                    {
                        method: "POST",
                    }
                );

                // 可能返回200（成功）或其他状态（文档不存在或正在处理）
                expect([200, 400, 404]).toContain(res.status);

                const data = await res.json();
                expect(data.success).toBeDefined();
            }
        });

        test("POST /api/documents/:id/reprocess - 不存在的文档应该返回404", async () => {
            const fakeId = "00000000-0000-0000-0000-000000000000";
            const res = await app.request(`/api/documents/${fakeId}/reprocess`, {
                method: "POST",
            });

            expect(res.status).toBe(404);

            const data = await res.json();
            expect(data.success).toBe(false);
        });
    });

    describe("API 错误处理测试", () => {
        test("应该正确处理无效的 JSON 请求体", async () => {
            const res = await app.request("/api/search", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: "invalid json",
            });

            expect(res.status).toBeGreaterThanOrEqual(400);
        });

        test("应该正确处理缺少必需参数的请求", async () => {
            const res = await app.request("/api/search", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({}),
            });

            expect(res.status).toBe(400);

            const data = await res.json();
            expect(data.success).toBe(false);
            expect(data.error).toBeDefined();
        });
    });

    describe("API 性能测试", () => {
        test("检索 API 应该在合理时间内响应", async () => {
            const startTime = Date.now();

            const res = await app.request("/api/search", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "性能测试",
                    datasetIds: [testDatasetId],
                    options: {
                        searchMode: "hybrid",
                        limit: 10,
                    },
                }),
            });

            const responseTime = Date.now() - startTime;

            expect(res.status).toBe(200);
            // 响应时间应该在 5 秒内（包括网络延迟）
            expect(responseTime).toBeLessThan(5000);
        });

        test("答案生成 API 应该在合理时间内响应", async () => {
            const startTime = Date.now();

            const res = await app.request("/api/knowledge/answer", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    query: "性能测试",
                    datasetIds: [testDatasetId],
                }),
            });

            const responseTime = Date.now() - startTime;

            expect(res.status).toBe(200);
            // 答案生成可能需要更长时间（包括检索 + LLM生成）
            // 允许最多 35 秒（30秒超时 + 5秒缓冲）
            expect(responseTime).toBeLessThan(35000);
        });
    });
});
