/**
 * 诊断文档处理问题
 */

import { existsSync } from "fs";
import { join } from "path";
import { pool } from "./packages/knowledge-service/src/config/database";

async function diagnose() {
    try {
        console.log("🔍 诊断文档处理问题...\n");

        // 1. 检查最近上传的文档
        const recentDocs = await pool.query(
            `
      SELECT 
        id,
        filename,
        original_filename,
        file_type,
        processing_status,
        processing_error,
        chunk_count,
        created_at
      FROM knowledge_documents 
      ORDER BY created_at DESC
      LIMIT 5
    `,
        );

        console.log("📄 最近上传的 5 个文档:\n");
        for (const doc of recentDocs.rows) {
            console.log(`文件: ${doc.original_filename}`);
            console.log(`  ID: ${doc.id}`);
            console.log(`  状态: ${doc.processing_status}`);
            console.log(`  分片数: ${doc.chunk_count}`);
            console.log(`  创建时间: ${doc.created_at}`);

            if (doc.processing_error) {
                console.log(`  ❌ 错误: ${doc.processing_error}`);
            }

            // 检查文件是否存在
            const uploadDir = "./packages/knowledge-service/data/uploads";
            const filePath = join(uploadDir, doc.filename);
            const fileExists = existsSync(filePath);
            console.log(`  文件存在: ${fileExists ? "✅" : "❌"}`);

            // 检查 chunks
            const chunksResult = await pool.query(
                "SELECT COUNT(*) as count FROM document_chunks WHERE document_id = $1",
                [doc.id],
            );
            console.log(`  实际 chunks: ${chunksResult.rows[0].count}`);

            // 检查 page_index
            const indexResult = await pool.query(
                "SELECT COUNT(*) as count FROM page_index_entries WHERE document_id = $1",
                [doc.id],
            );
            console.log(`  实际 index: ${indexResult.rows[0].count}`);

            console.log();
        }

        // 2. 检查知识库配置
        console.log("\n📚 检查知识库配置:\n");
        const datasets = await pool.query(
            "SELECT id, name, indexing_config FROM knowledge_datasets LIMIT 5",
        );

        for (const dataset of datasets.rows) {
            console.log(`知识库: ${dataset.name}`);
            console.log(`  ID: ${dataset.id}`);
            console.log(
                `  配置: ${JSON.stringify(dataset.indexing_config, null, 2)}`,
            );
            console.log();
        }

        // 3. 检查是否有处理中的文档
        const processingDocs = await pool.query(
            `
      SELECT COUNT(*) as count
      FROM knowledge_documents 
      WHERE processing_status = 'processing'
    `,
        );
        console.log(
            `\n⏳ 处理中的文档: ${processingDocs.rows[0].count} 个`,
        );

        // 4. 检查失败的文档
        const failedDocs = await pool.query(
            `
      SELECT COUNT(*) as count
      FROM knowledge_documents 
      WHERE processing_status = 'failed'
    `,
        );
        console.log(`❌ 失败的文档: ${failedDocs.rows[0].count} 个`);

        // 5. 检查 chunk_count 为 0 的文档
        const zeroChunkDocs = await pool.query(
            `
      SELECT COUNT(*) as count
      FROM knowledge_documents 
      WHERE chunk_count = 0 AND processing_status = 'completed'
    `,
        );
        console.log(
            `⚠️  分片为 0 的已完成文档: ${zeroChunkDocs.rows[0].count} 个`,
        );

        // 6. 检查 pending 状态的文档
        const pendingDocs = await pool.query(
            `
      SELECT 
        id,
        filename,
        original_filename,
        created_at
      FROM knowledge_documents 
      WHERE processing_status = 'pending'
      ORDER BY created_at DESC
      LIMIT 10
    `,
        );

        if (pendingDocs.rows.length > 0) {
            console.log(`\n⏸️  待处理的文档 (${pendingDocs.rows.length} 个):`);
            for (const doc of pendingDocs.rows) {
                console.log(`  - ${doc.original_filename} (${doc.created_at})`);
            }
        }
    } catch (error: any) {
        console.error("❌ 诊断失败:", error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

diagnose();
