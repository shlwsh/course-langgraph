/**
 * 检查文档处理问题
 */

import { pool } from "./packages/knowledge-service/src/config/database";

async function checkDocument() {
    try {
        console.log("🔍 查询文档信息...\n");

        // 查询指定文件
        const result = await pool.query(
            `
      SELECT 
        id,
        filename,
        original_filename,
        file_type,
        file_size,
        processing_status,
        processing_error,
        chunk_count,
        created_at,
        metadata
      FROM knowledge_documents 
      WHERE filename LIKE '%1770119719890_3fe8985e%'
      ORDER BY created_at DESC
      LIMIT 5
    `,
        );

        if (result.rows.length === 0) {
            console.log("❌ 未找到该文档");
            return;
        }

        console.log(`📄 找到 ${result.rows.length} 条记录:\n`);

        for (const doc of result.rows) {
            console.log("=".repeat(60));
            console.log(`文档 ID: ${doc.id}`);
            console.log(`文件名: ${doc.filename}`);
            console.log(`原始文件名: ${doc.original_filename}`);
            console.log(`文件类型: ${doc.file_type}`);
            console.log(`文件大小: ${doc.file_size} bytes`);
            console.log(`处理状态: ${doc.processing_status}`);
            console.log(`分片数量: ${doc.chunk_count}`);
            console.log(`创建时间: ${doc.created_at}`);

            if (doc.processing_error) {
                console.log(`❌ 处理错误: ${doc.processing_error}`);
            }

            if (doc.metadata) {
                console.log(`元数据: ${JSON.stringify(doc.metadata, null, 2)}`);
            }

            // 查询 page_index_entries
            const pageIndexResult = await pool.query(
                `
        SELECT COUNT(*) as count
        FROM page_index_entries
        WHERE document_id = $1
      `,
                [doc.id],
            );

            console.log(
                `PageIndex 条目数: ${pageIndexResult.rows[0].count}`,
            );

            // 查询向量嵌入
            const vectorResult = await pool.query(
                `
        SELECT COUNT(*) as count
        FROM knowledge_embeddings
        WHERE document_id = $1
      `,
                [doc.id],
            );

            console.log(`向量嵌入数: ${vectorResult.rows[0].count}`);
            console.log();
        }

        // 检查最近失败的文档
        console.log("\n🔍 检查最近处理失败的文档...\n");

        const failedDocs = await pool.query(
            `
      SELECT 
        id,
        filename,
        original_filename,
        processing_status,
        processing_error,
        chunk_count,
        created_at
      FROM knowledge_documents 
      WHERE processing_status = 'failed'
      OR chunk_count = 0
      ORDER BY created_at DESC
      LIMIT 10
    `,
        );

        if (failedDocs.rows.length > 0) {
            console.log(`⚠️ 找到 ${failedDocs.rows.length} 个问题文档:\n`);

            for (const doc of failedDocs.rows) {
                console.log(`- ${doc.original_filename}`);
                console.log(`  状态: ${doc.processing_status}`);
                console.log(`  分片: ${doc.chunk_count}`);
                if (doc.processing_error) {
                    console.log(`  错误: ${doc.processing_error}`);
                }
                console.log();
            }
        } else {
            console.log("✅ 没有发现问题文档");
        }
    } catch (error: any) {
        console.error("❌ 查询失败:", error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

checkDocument();
