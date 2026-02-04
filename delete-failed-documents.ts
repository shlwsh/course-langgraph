/**
 * 删除处理失败的文档
 */

import { pool } from "./packages/knowledge-service/src/config/database";

async function deleteFailedDocuments() {
    try {
        console.log("🔍 查找需要删除的文档...\n");

        // 查找 chunk_count 为 0 的文档
        const result = await pool.query(
            `
      SELECT 
        id,
        filename,
        original_filename,
        processing_status,
        chunk_count
      FROM knowledge_documents 
      WHERE chunk_count = 0
      AND processing_status = 'completed'
      ORDER BY created_at DESC
    `,
        );

        if (result.rows.length === 0) {
            console.log("✅ 没有需要删除的文档");
            return;
        }

        console.log(`📄 找到 ${result.rows.length} 个失败的文档:\n`);

        for (const doc of result.rows) {
            console.log(`- ${doc.original_filename} (ID: ${doc.id})`);
        }

        console.log(`\n⚠️  即将删除这 ${result.rows.length} 个文档`);
        console.log("按 Ctrl+C 取消，或等待 5 秒后自动继续...\n");

        // 等待 5 秒
        await new Promise((resolve) => setTimeout(resolve, 5000));

        console.log("开始删除...\n");

        let deleted = 0;
        for (const doc of result.rows) {
            try {
                // 删除相关的 chunks
                await pool.query("DELETE FROM knowledge_chunks WHERE document_id = $1", [
                    doc.id,
                ]);

                // 删除相关的 page_index_entries
                await pool.query(
                    "DELETE FROM page_index_entries WHERE document_id = $1",
                    [doc.id],
                );

                // 删除文档记录
                await pool.query("DELETE FROM knowledge_documents WHERE id = $1", [
                    doc.id,
                ]);

                console.log(`✅ 已删除: ${doc.original_filename}`);
                deleted++;
            } catch (error: any) {
                console.error(`❌ 删除失败 ${doc.original_filename}: ${error.message}`);
            }
        }

        console.log(`\n✅ 成功删除 ${deleted} 个文档`);
        console.log("现在可以重新上传这些文档进行处理");
    } catch (error: any) {
        console.error("❌ 执行失败:", error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

deleteFailedDocuments();
