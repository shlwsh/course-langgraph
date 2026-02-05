/**
 * 批量文档上传和处理验证
 * 测试 E:\tmp\testfiles 目录下的所有 PDF 文件
 */

import * as fs from "fs";
import * as path from "path";
import { Pool } from "pg";

const KNOWLEDGE_SERVICE_URL = "http://localhost:8912";
const TEST_DIR = "E:\\tmp\\testfiles";
const TEST_USER_ID = "00000000-0000-0000-0000-000000000000";

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/personnel_db",
});

interface TestResult {
  filename: string;
  success: boolean;
  documentId?: string;
  error?: string;
  chunkCount?: number;
  hasMarkdown?: boolean;
  hasPageIndex?: boolean;
  processingTime?: number;
}

console.log("=".repeat(80));
console.log("📦 批量文档上传和处理验证");
console.log("=".repeat(80));
console.log("测试目录:", TEST_DIR);
console.log("服务地址:", KNOWLEDGE_SERVICE_URL);
console.log("=".repeat(80));

const results: TestResult[] = [];

try {
  // 1. 获取所有 PDF 文件
  const files = fs
    .readdirSync(TEST_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"));

  if (files.length === 0) {
    console.log("❌ 测试目录中没有 PDF 文件");
    process.exit(1);
  }

  console.log(`\n找到 ${files.length} 个 PDF 文件:`);
  files.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));

  // 2. 创建测试知识库
  console.log("\n📁 创建测试知识库...");
  const createDatasetRes = await fetch(
    `${KNOWLEDGE_SERVICE_URL}/api/datasets`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `批量测试_${Date.now()}`,
        description: `批量上传测试 - ${files.length} 个文件`,
        userId: TEST_USER_ID,
      }),
    },
  );

  if (!createDatasetRes.ok) {
    throw new Error(`创建知识库失败: ${await createDatasetRes.text()}`);
  }

  const dataset = await createDatasetRes.json();
  const datasetId = dataset.data.id;
  console.log("✅ 知识库创建成功, ID:", datasetId);

  // 3. 逐个上传并处理文件
  console.log("\n" + "=".repeat(80));
  console.log("开始批量上传和处理");
  console.log("=".repeat(80));

  for (let i = 0; i < files.length; i++) {
    const filename = files[i];
    const filePath = path.join(TEST_DIR, filename);
    const startTime = Date.now();

    console.log(`\n[${i + 1}/${files.length}] 处理文件: ${filename}`);
    console.log("-".repeat(80));

    try {
      // 上传文件
      console.log("  📤 上传中...");
      const file = Bun.file(filePath);
      const formData = new FormData();
      formData.append("files", file);

      const uploadRes = await fetch(
        `${KNOWLEDGE_SERVICE_URL}/api/datasets/${datasetId}/documents`,
        {
          method: "POST",
          body: formData,
        },
      );

      if (!uploadRes.ok) {
        throw new Error(`上传失败: ${await uploadRes.text()}`);
      }

      const uploadData = await uploadRes.json();
      const documentId = uploadData.data.documents[0].id;
      console.log("  ✅ 上传成功, ID:", documentId);

      // 等待处理完成
      console.log("  ⏳ 等待处理...");
      const maxWaitTime = 120000; // 2 分钟
      const checkInterval = 2000; // 2 秒
      const processStartTime = Date.now();
      let processed = false;

      while (Date.now() - processStartTime < maxWaitTime) {
        await new Promise((resolve) => setTimeout(resolve, checkInterval));

        // 直接查询数据库
        const docResult = await pool.query(
          "SELECT processing_status, chunk_count FROM knowledge_documents WHERE id = $1",
          [documentId],
        );

        if (docResult.rows.length > 0) {
          const status = docResult.rows[0].processing_status;
          const chunkCount = docResult.rows[0].chunk_count;

          if (status === "completed") {
            const processingTime = Date.now() - startTime;
            console.log(
              `  ✅ 处理完成 (${(processingTime / 1000).toFixed(1)}秒)`,
            );
            console.log(`     分块数: ${chunkCount}`);

            // 检查 Markdown 文件
            const uploadDir =
              "E:\\work\\trae\\claudecode\\bun-langgraph\\packages\\knowledge-service\\packages\\knowledge-service\\data\\uploads";
            const docPath = await pool.query(
              "SELECT filename FROM knowledge_documents WHERE id = $1",
              [documentId],
            );

            if (docPath.rows.length > 0) {
              const docFilename = docPath.rows[0].filename;
              const mdPath = path.join(
                uploadDir,
                docFilename.replace(/\.[^.]+$/, ".md"),
              );
              const hasMarkdown = fs.existsSync(mdPath);
              console.log(`     Markdown: ${hasMarkdown ? "✅" : "❌"}`);

              // 检查 PageIndex
              const pageIndexResult = await pool.query(
                "SELECT COUNT(*) as count FROM page_index_entries WHERE document_id = $1",
                [documentId],
              );
              const hasPageIndex = parseInt(pageIndexResult.rows[0].count) > 0;
              console.log(
                `     PageIndex: ${hasPageIndex ? "✅" : "❌"} (${pageIndexResult.rows[0].count} 条)`,
              );

              results.push({
                filename,
                success: true,
                documentId,
                chunkCount,
                hasMarkdown,
                hasPageIndex,
                processingTime,
              });
            }

            processed = true;
            break;
          } else if (status === "failed") {
            throw new Error("文档处理失败");
          }
        }
      }

      if (!processed) {
        throw new Error("处理超时");
      }
    } catch (error: any) {
      console.log(`  ❌ 失败: ${error.message}`);
      results.push({
        filename,
        success: false,
        error: error.message,
      });
    }
  }

  // 4. 输出汇总报告
  console.log("\n" + "=".repeat(80));
  console.log("📊 批量处理汇总报告");
  console.log("=".repeat(80));

  const successCount = results.filter((r) => r.success).length;
  const failCount = results.filter((r) => !r.success).length;
  const markdownCount = results.filter((r) => r.hasMarkdown).length;
  const pageIndexCount = results.filter((r) => r.hasPageIndex).length;

  console.log(`\n总文件数: ${results.length}`);
  console.log(`成功: ${successCount} ✅`);
  console.log(`失败: ${failCount} ❌`);
  console.log(`Markdown 生成: ${markdownCount}/${successCount}`);
  console.log(`PageIndex 创建: ${pageIndexCount}/${successCount}`);

  if (successCount > 0) {
    const avgTime =
      results
        .filter((r) => r.success && r.processingTime)
        .reduce((sum, r) => sum + (r.processingTime || 0), 0) / successCount;
    console.log(`平均处理时间: ${(avgTime / 1000).toFixed(1)} 秒`);
  }

  console.log("\n详细结果:");
  results.forEach((r, i) => {
    console.log(`\n${i + 1}. ${r.filename}`);
    if (r.success) {
      console.log(`   ✅ 成功`);
      console.log(`   文档 ID: ${r.documentId}`);
      console.log(`   分块数: ${r.chunkCount}`);
      console.log(`   Markdown: ${r.hasMarkdown ? "✅" : "❌"}`);
      console.log(`   PageIndex: ${r.hasPageIndex ? "✅" : "❌"}`);
      console.log(
        `   处理时间: ${((r.processingTime || 0) / 1000).toFixed(1)}秒`,
      );
    } else {
      console.log(`   ❌ 失败: ${r.error}`);
    }
  });

  console.log("\n" + "=".repeat(80));
  console.log(
    `✅ 批量测试完成！成功率: ${((successCount / results.length) * 100).toFixed(1)}%`,
  );
  console.log("=".repeat(80));
} catch (error: any) {
  console.error("\n❌ 批量测试失败:", error.message);
  console.error(error.stack);
  process.exit(1);
} finally {
  await pool.end();
}
