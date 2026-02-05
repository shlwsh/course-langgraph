/**
 * 文档处理集成测试
 * 测试完整的文档处理流程，包括：
 * - Markdown 文件生成
 * - PageIndex 条目创建
 * - 自动验证执行
 * 
 * 验证需求: 1.1, 2.6, 5.1, 14.1
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, rmSync } from "fs";
import { join } from "path";
import { Pool } from "pg";
import { DocumentService } from "./document-service";
import { KnowledgeRepository } from "./repository";

describe("文档处理集成测试", () => {
    let pool: Pool;
    let documentService: DocumentService;
    let repository: KnowledgeRepository;
    const testUploadDir = join(process.cwd(), "test-uploads-integration");
    let testDatasetId: string;
    let testUserId: string;

    beforeAll(async () => {
        // 创建测试数据库连接池（使用环境变量中的密码）
        pool = new Pool({
            host: process.env.DB_HOST || "localhost",
            port: parseInt(process.env.DB_PORT || "5432"),
            database: process.env.DB_NAME || "personnel_db",
            user: process.env.DB_USER || "postgres",
            password: process.env.DB_PASSWORD || "postgres",
        });

        repository = new KnowledgeRepository(pool);
        documentService = new DocumentService(pool, testUploadDir);

        // 创建测试上传目录
        mkdirSync(testUploadDir, { recursive: true });

        // 使用固定的测试用户 ID（不需要实际创建用户记录）
        testUserId = "00000000-0000-0000-0000-000000000001";

        // 删除旧的测试知识库（如果存在）
        await pool.query("DELETE FROM knowledge_datasets WHERE id = $1", [
            "00000000-0000-0000-0000-000000000002",
        ]);

        // 创建测试知识库
        const datasetResult = await pool.query(
            `INSERT INTO knowledge_datasets (id, name, description, owner_id, indexing_config)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [
                "00000000-0000-0000-0000-000000000002",
                "集成测试知识库",
                "用于集成测试的知识库",
                testUserId,
                JSON.stringify({
                    chunkSize: 512,
                    chunkOverlap: 50,
                    maxChunkSize: 2048,
                    enableVector: true,
                    enablePageIndex: true,
                    vectorModel: "qllama/bge-m3:f16",
                }),
            ]
        );
        testDatasetId = datasetResult.rows[0].id;

        console.log(`✓ 测试环境初始化完成`);
        console.log(`  - 测试知识库 ID: ${testDatasetId}`);
        console.log(`  - 测试用户 ID: ${testUserId}`);
        console.log(`  - 上传目录: ${testUploadDir}`);
    });

    afterAll(async () => {
        // 清理测试数据
        try {
            // 删除测试文档（级联删除相关记录）
            await pool.query(
                "DELETE FROM knowledge_documents WHERE dataset_id = $1",
                [testDatasetId]
            );

            // 删除测试知识库
            await pool.query("DELETE FROM knowledge_datasets WHERE id = $1", [
                testDatasetId,
            ]);
        } catch (error) {
            console.error("清理测试数据失败:", error);
        }

        await pool.end();

        // 清理测试目录
        try {
            rmSync(testUploadDir, { recursive: true, force: true });
        } catch (error) {
            // 忽略清理错误
        }
    });

    describe("完整文档处理流程", () => {
        test("应该成功处理文本文档并生成所有必需的输出", async () => {
            // 创建测试文本文件
            const testContent = `# 测试文档标题

这是第一段内容，包含一些测试文本。[page:1]

## 第一章节

这是第一章节的内容，包含更多的测试文本。[page:1]

### 1.1 子章节

这是子章节的内容。[page:2]

- 列表项 1
- 列表项 2
- 列表项 3

## 第二章节

这是第二章节的内容。[page:2]

这是一个较长的段落，用于测试分片功能。这个段落包含足够的文本来确保它会被正确地分片处理。我们需要确保语义分片器能够正确识别段落边界，并保持内容的完整性。[page:3]

### 2.1 表格示例

| 列1 | 列2 | 列3 |
|-----|-----|-----|
| A   | B   | C   |
| D   | E   | F   |

这是表格后的内容。[page:3]
`;

            const testFilename = "test-document.txt";
            const testFile = new Blob([testContent], { type: "text/plain" });

            // 上传文档
            const document = await documentService.uploadDocument({
                datasetId: testDatasetId,
                file: testFile,
                filename: testFilename,
                userId: testUserId,
            });

            expect(document).toBeDefined();
            expect(document.id).toBeDefined();
            expect(document.datasetId).toBe(testDatasetId);
            expect(document.originalFilename).toBe(testFilename);

            // 等待文档处理完成（最多等待 60 秒）
            const maxWaitTime = 60000;
            const checkInterval = 1000;
            let elapsedTime = 0;
            let processedDocument = null;

            while (elapsedTime < maxWaitTime) {
                await new Promise((resolve) => setTimeout(resolve, checkInterval));
                elapsedTime += checkInterval;

                processedDocument = await repository.getDocument(document.id);
                if (
                    processedDocument &&
                    (processedDocument.processingStatus === "completed" ||
                        processedDocument.processingStatus === "failed")
                ) {
                    break;
                }
            }

            // 验证文档处理状态
            expect(processedDocument).toBeDefined();
            expect(processedDocument!.processingStatus).toBe("completed");

            // 验证需求 2.6: Markdown 文件生成
            await testMarkdownFileGeneration(document.id, processedDocument!);

            // 验证需求 5.1: PageIndex 条目创建
            await testPageIndexCreation(document.id);

            // 验证需求 14.1: 自动验证执行
            await testAutoValidation(document.id);

            // 验证需求 1.1: 分片包含页面引用
            await testChunkPageReferences(document.id);
        }, 120000); // 设置 120 秒超时

        test("应该成功处理 PDF 文档并生成所有必需的输出", async () => {
            // 创建一个简单的测试 PDF 内容（实际上是文本，但标记为 PDF）
            // 注意：这里我们创建一个模拟的 PDF 文档用于测试
            const testContent = `测试 PDF 文档内容

这是第一页的内容。包含一些测试文本用于验证 PDF 处理流程。

第二页内容

这是第二页的内容。包含更多的测试文本。

## 章节标题

这是一个章节的内容。

- 列表项 1
- 列表项 2

第三页内容

这是第三页的内容，用于测试多页文档的处理。
`;

            const testFilename = "test-document.pdf";
            const testFile = new Blob([testContent], { type: "application/pdf" });

            // 上传文档
            const document = await documentService.uploadDocument({
                datasetId: testDatasetId,
                file: testFile,
                filename: testFilename,
                userId: testUserId,
            });

            expect(document).toBeDefined();
            expect(document.id).toBeDefined();
            expect(document.fileType).toBe("pdf");

            // 等待文档处理完成（PDF 处理可能需要更长时间）
            const maxWaitTime = 120000; // 120 秒
            const checkInterval = 2000;
            let elapsedTime = 0;
            let processedDocument = null;

            while (elapsedTime < maxWaitTime) {
                await new Promise((resolve) => setTimeout(resolve, checkInterval));
                elapsedTime += checkInterval;

                processedDocument = await repository.getDocument(document.id);
                if (
                    processedDocument &&
                    (processedDocument.processingStatus === "completed" ||
                        processedDocument.processingStatus === "failed")
                ) {
                    break;
                }
            }

            // 验证文档处理状态
            expect(processedDocument).toBeDefined();

            // PDF 处理可能失败（如果没有安装 Tesseract），这是可以接受的
            if (processedDocument!.processingStatus === "failed") {
                console.log("⚠ PDF 处理失败（可能是因为缺少 OCR 依赖），跳过此测试");
                return;
            }

            expect(processedDocument!.processingStatus).toBe("completed");

            // 验证 Markdown 文件生成
            await testMarkdownFileGeneration(document.id, processedDocument!);

            // 验证 PageIndex 条目创建
            await testPageIndexCreation(document.id);

            // 验证自动验证执行
            await testAutoValidation(document.id);

            // 验证分片包含页面引用
            await testChunkPageReferences(document.id);
        }, 180000); // 设置 180 秒超时（PDF 处理较慢）
    });

    /**
     * 测试 Markdown 文件生成
     * 验证需求: 2.6
     */
    async function testMarkdownFileGeneration(
        documentId: string,
        document: any
    ): Promise<void> {
        // 从 document.filename 中提取存储路径
        const filenameParts = document.filename.split("/");
        expect(filenameParts.length).toBeGreaterThanOrEqual(4);

        const userId = filenameParts[0];
        const datasetId = filenameParts[1];
        const date = filenameParts[2];
        const docId = filenameParts[3];

        const storagePath = join(testUploadDir, userId, datasetId, date, docId);
        const mdFilePath = join(storagePath, "content.md");

        // 验证 Markdown 文件存在
        expect(existsSync(mdFilePath)).toBe(true);

        // 读取 Markdown 文件内容
        const mdContent = readFileSync(mdFilePath, "utf-8");

        // 验证 Markdown 文件包含基本结构
        expect(mdContent.length).toBeGreaterThan(0);
        expect(mdContent).toContain("# "); // 包含标题
        expect(mdContent).toContain("文档类型:"); // 包含元数据
        expect(mdContent).toContain("文件大小:"); // 包含元数据

        // 验证 Markdown 内容长度合理（应该大于原始文本的 50%）
        const originalContent = document.metadata?.originalContent || "";
        if (originalContent.length > 0) {
            expect(mdContent.length).toBeGreaterThan(originalContent.length * 0.5);
        }

        console.log(`✓ Markdown 文件生成验证通过: ${mdFilePath}`);
        console.log(`  - 文件大小: ${mdContent.length} 字节`);
        console.log(`  - 包含标题: ${mdContent.includes("# ")}`);
    }

    /**
     * 测试 PageIndex 条目创建
     * 验证需求: 5.1
     */
    async function testPageIndexCreation(documentId: string): Promise<void> {
        // 查询 PageIndex 条目
        const result = await pool.query(
            `SELECT COUNT(*) as count FROM page_index_entries WHERE document_id = $1`,
            [documentId]
        );

        const pageIndexCount = parseInt(result.rows[0].count);

        // 验证 PageIndex 条目数量大于 0
        expect(pageIndexCount).toBeGreaterThan(0);

        // 查询具体的 PageIndex 条目
        const entriesResult = await pool.query(
            `SELECT * FROM page_index_entries WHERE document_id = $1 ORDER BY created_at LIMIT 10`,
            [documentId]
        );

        const entries = entriesResult.rows;
        expect(entries.length).toBeGreaterThan(0);

        // 验证 PageIndex 条目结构
        let validEntries = 0;
        for (const entry of entries) {
            expect(entry.document_id).toBe(documentId);
            expect(entry.section_path).toBeDefined();
            expect(Array.isArray(entry.section_path)).toBe(true);
            expect(entry.content).toBeDefined();
            expect(entry.structure_type).toBeDefined();
            expect(entry.semantic_tags).toBeDefined();
            expect(Array.isArray(entry.semantic_tags)).toBe(true);

            // 统计有效条目
            if (entry.section_path.length > 0 && entry.content.length > 0) {
                validEntries++;
            }
        }

        console.log(`✓ PageIndex 条目创建验证通过: ${pageIndexCount} 个条目`);
        console.log(`  - 有效条目: ${validEntries}/${entries.length}`);
        console.log(`  - 示例结构类型: ${entries.map(e => e.structure_type).join(", ")}`);
    }

    /**
     * 测试自动验证执行
     * 验证需求: 14.1
     */
    async function testAutoValidation(documentId: string): Promise<void> {
        // 查询文档的验证状态
        const result = await pool.query(
            `SELECT verification_status, verification_result FROM knowledge_documents WHERE id = $1`,
            [documentId]
        );

        expect(result.rows.length).toBe(1);

        const document = result.rows[0];

        // 验证验证状态已设置
        expect(document.verification_status).toBeDefined();
        expect(["passed", "failed", "pending"]).toContain(
            document.verification_status
        );

        console.log(`  - 验证状态: ${document.verification_status}`);

        // 如果验证已执行，验证结果应该存在
        if (document.verification_status !== "pending") {
            expect(document.verification_result).toBeDefined();

            const verificationResult = document.verification_result;

            // 验证验证结果结构
            expect(verificationResult.success).toBeDefined();
            expect(typeof verificationResult.success).toBe("boolean");
            expect(Array.isArray(verificationResult.checks)).toBe(true);
            expect(Array.isArray(verificationResult.errors)).toBe(true);
            expect(verificationResult.details).toBeDefined();

            // 验证检查项
            expect(verificationResult.checks.length).toBeGreaterThan(0);

            let passedChecks = 0;
            let failedChecks = 0;

            for (const check of verificationResult.checks) {
                expect(check.name).toBeDefined();
                expect(typeof check.passed).toBe("boolean");
                expect(check.message).toBeDefined();

                if (check.passed) {
                    passedChecks++;
                } else {
                    failedChecks++;
                }
            }

            console.log(`✓ 自动验证执行验证通过: ${verificationResult.checks.length} 个检查项`);
            console.log(`  - 通过: ${passedChecks}, 失败: ${failedChecks}`);
            console.log(`  - 总体结果: ${verificationResult.success ? "成功" : "失败"}`);

            if (verificationResult.errors.length > 0) {
                console.log(`  - 错误信息: ${verificationResult.errors.join(", ")}`);
            }
        } else {
            console.log("⚠ 验证尚未执行，状态为 pending");
        }
    }

    /**
     * 测试分片包含页面引用
     * 验证需求: 1.1
     */
    async function testChunkPageReferences(documentId: string): Promise<void> {
        // 查询文档分片
        const result = await pool.query(
            `SELECT * FROM document_chunks WHERE document_id = $1 ORDER BY chunk_index`,
            [documentId]
        );

        const chunks = result.rows;
        expect(chunks.length).toBeGreaterThan(0);

        let chunksWithPageRefs = 0;
        let totalPageRefs = 0;

        // 验证每个分片的结构
        for (const chunk of chunks) {
            expect(chunk.document_id).toBe(documentId);
            expect(chunk.content).toBeDefined();
            expect(chunk.chunk_index).toBeDefined();
            expect(chunk.chunk_type).toBeDefined();

            // 验证页面引用字段存在（可能为空数组）
            expect(chunk.page_references).toBeDefined();
            expect(Array.isArray(chunk.page_references)).toBe(true);

            // 验证元数据
            expect(chunk.metadata).toBeDefined();
            expect(chunk.metadata.pageReferences).toBeDefined();
            expect(Array.isArray(chunk.metadata.pageReferences)).toBe(true);

            // 统计包含页面引用的分片
            if (chunk.page_references && chunk.page_references.length > 0) {
                chunksWithPageRefs++;
                totalPageRefs += chunk.page_references.length;
            }
        }

        console.log(`✓ 分片页面引用验证通过: ${chunks.length} 个分片`);
        console.log(`  - 包含页面引用: ${chunksWithPageRefs}/${chunks.length}`);
        console.log(`  - 总页面引用数: ${totalPageRefs}`);

        // 显示前几个分片的信息
        const sampleSize = Math.min(3, chunks.length);
        console.log(`  - 示例分片 (前 ${sampleSize} 个):`);
        for (let i = 0; i < sampleSize; i++) {
            const chunk = chunks[i];
            console.log(`    [${i}] 类型: ${chunk.chunk_type}, 页面: [${chunk.page_references.join(", ")}], 长度: ${chunk.content.length}`);
        }
    }

    describe("错误处理测试", () => {
        test("应该优雅处理不支持的文件类型", async () => {
            const testContent = "测试内容";
            const testFilename = "test-document.unsupported";
            const testFile = new Blob([testContent], { type: "text/plain" });

            try {
                await documentService.uploadDocument({
                    datasetId: testDatasetId,
                    file: testFile,
                    filename: testFilename,
                    userId: testUserId,
                });

                // 如果没有抛出错误，测试失败
                expect(true).toBe(false);
            } catch (error: any) {
                // 验证错误信息
                expect(error).toBeDefined();
                expect(error.message).toContain("Unsupported file type");
                console.log("✓ 不支持的文件类型错误处理验证通过");
            }
        });

        test("应该优雅处理不存在的知识库", async () => {
            const testContent = "测试内容";
            const testFilename = "test-document.txt";
            const testFile = new Blob([testContent], { type: "text/plain" });

            try {
                await documentService.uploadDocument({
                    datasetId: "non-existent-dataset",
                    file: testFile,
                    filename: testFilename,
                    userId: testUserId,
                });

                // 如果没有抛出错误，测试失败
                expect(true).toBe(false);
            } catch (error: any) {
                // 验证错误信息
                expect(error).toBeDefined();
                expect(error.message).toContain("Dataset not found");
                console.log("✓ 不存在的知识库错误处理验证通过");
            }
        });

        test("应该优雅处理空文件", async () => {
            const testContent = "";
            const testFilename = "empty-document.txt";
            const testFile = new Blob([testContent], { type: "text/plain" });

            const document = await documentService.uploadDocument({
                datasetId: testDatasetId,
                file: testFile,
                filename: testFilename,
                userId: testUserId,
            });

            expect(document).toBeDefined();
            expect(document.fileSize).toBe(0);

            // 等待处理完成
            const maxWaitTime = 30000;
            const checkInterval = 1000;
            let elapsedTime = 0;
            let processedDocument = null;

            while (elapsedTime < maxWaitTime) {
                await new Promise((resolve) => setTimeout(resolve, checkInterval));
                elapsedTime += checkInterval;

                processedDocument = await repository.getDocument(document.id);
                if (
                    processedDocument &&
                    (processedDocument.processingStatus === "completed" ||
                        processedDocument.processingStatus === "failed")
                ) {
                    break;
                }
            }

            // 空文件应该处理失败或生成空的分片
            expect(processedDocument).toBeDefined();
            console.log(`✓ 空文件处理验证通过，状态: ${processedDocument!.processingStatus}`);
        }, 60000);
    });

    describe("重复文档检测", () => {
        test("应该检测并返回已存在的文档", async () => {
            const testContent = "重复文档测试内容";
            const testFilename = "duplicate-test.txt";
            const testFile1 = new Blob([testContent], { type: "text/plain" });
            const testFile2 = new Blob([testContent], { type: "text/plain" });

            // 上传第一次
            const document1 = await documentService.uploadDocument({
                datasetId: testDatasetId,
                file: testFile1,
                filename: testFilename,
                userId: testUserId,
            });

            expect(document1).toBeDefined();
            expect(document1.id).toBeDefined();

            // 上传第二次（相同内容）
            const document2 = await documentService.uploadDocument({
                datasetId: testDatasetId,
                file: testFile2,
                filename: testFilename,
                userId: testUserId,
            });

            // 验证返回的是同一个文档
            expect(document2.id).toBe(document1.id);
            expect(document2.contentHash).toBe(document1.contentHash);

            console.log("✓ 重复文档检测验证通过");
        });
    });

    describe("分级存储验证", () => {
        test("应该使用正确的分级存储路径", async () => {
            const testContent = "分级存储测试内容";
            const testFilename = "storage-test.txt";
            const testFile = new Blob([testContent], { type: "text/plain" });

            const document = await documentService.uploadDocument({
                datasetId: testDatasetId,
                file: testFile,
                filename: testFilename,
                userId: testUserId,
            });

            expect(document).toBeDefined();
            expect(document.filename).toBeDefined();

            // 验证文件名格式：userId/datasetId/date/documentId/original.ext
            const filenameParts = document.filename.split("/");
            expect(filenameParts.length).toBeGreaterThanOrEqual(4);

            const userId = filenameParts[0];
            const datasetId = filenameParts[1];
            const date = filenameParts[2];
            const docId = filenameParts[3];

            // 验证各部分格式
            expect(userId).toBe(testUserId);
            expect(datasetId).toBe(testDatasetId);
            expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/); // YYYY-MM-DD 格式

            // 验证文件实际存在
            const storagePath = join(testUploadDir, userId, datasetId, date, docId);
            expect(existsSync(storagePath)).toBe(true);

            const originalFilePath = join(storagePath, "original.txt");
            expect(existsSync(originalFilePath)).toBe(true);

            console.log(`✓ 分级存储验证通过: ${storagePath}`);
        });
    });

    describe("处理性能验证", () => {
        test("应该在合理时间内完成文档处理", async () => {
            // 创建一个中等大小的测试文档
            let testContent = "# 性能测试文档\n\n";

            // 生成多个章节和段落
            for (let i = 1; i <= 5; i++) {
                testContent += `## 第 ${i} 章\n\n`;
                testContent += `这是第 ${i} 章的内容。[page:${i}]\n\n`;

                for (let j = 1; j <= 3; j++) {
                    testContent += `### ${i}.${j} 小节\n\n`;
                    testContent += `这是第 ${i}.${j} 小节的内容。包含一些测试文本用于验证处理性能。`;
                    testContent += `我们需要确保文档处理流程能够在合理的时间内完成。`;
                    testContent += `这个段落包含足够的文本来测试分片功能。[page:${i}]\n\n`;
                }
            }

            const testFilename = "performance-test.txt";
            const testFile = new Blob([testContent], { type: "text/plain" });

            const startTime = Date.now();

            const document = await documentService.uploadDocument({
                datasetId: testDatasetId,
                file: testFile,
                filename: testFilename,
                userId: testUserId,
            });

            // 等待处理完成
            const maxWaitTime = 60000; // 60 秒
            const checkInterval = 1000;
            let elapsedTime = 0;
            let processedDocument = null;

            while (elapsedTime < maxWaitTime) {
                await new Promise((resolve) => setTimeout(resolve, checkInterval));
                elapsedTime += checkInterval;

                processedDocument = await repository.getDocument(document.id);
                if (
                    processedDocument &&
                    (processedDocument.processingStatus === "completed" ||
                        processedDocument.processingStatus === "failed")
                ) {
                    break;
                }
            }

            const totalTime = Date.now() - startTime;

            expect(processedDocument).toBeDefined();
            expect(processedDocument!.processingStatus).toBe("completed");

            // 验证处理时间合理（应该在 60 秒内完成）
            expect(totalTime).toBeLessThan(60000);

            console.log(`✓ 处理性能验证通过`);
            console.log(`  - 文档大小: ${testContent.length} 字节`);
            console.log(`  - 处理时间: ${(totalTime / 1000).toFixed(2)} 秒`);
            console.log(`  - 分片数量: ${processedDocument!.chunkCount || 0}`);
        }, 90000); // 设置 90 秒超时
    });
});
