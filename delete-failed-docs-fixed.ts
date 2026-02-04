/**
 * 删除处理失败的文档（修正版）
 */

import { pool } from "./packages/knowledge-service/src/config/database";

async function deleteFailedDocuments() {
    const client = await pool.connect();

    try {
        console.log("🔍 查找需要删除的文档...\n");

        // 开始事务
        await client.query("BEGIN");

        // 查找 chunk_count 为 0 的文档
        const result = await client.query(
            `
      SELECT 
        id,
        filename,
        original_filename
      FROM knowledge_documents 
      WHERE chunk_count = 0
      AND processing_status = 'completed'
      ORDER BY created_at DESC
    `,
        );

        if (result.rows.length === 0) {
            console.log("✅ 没有需要删除的文档");
            await client.query("ROLLBACK");
            return;
        }

        console.log(`📄 找到 ${result.rows.length} 个失败的文档\n`);

        // 1. 删除相关的 document_chunks
        const deleteChunksResult = await client.query(
            `
      DELETE FROM document_chunks 
      WHERE document_id IN (
        SELECT id FROM knowledge_documents 
        WHERE chunk_count = 0 AND processing_status = 'completed'
      )
    `,
        );
        console.log(`✅ 删除了 ${deleteChunksResult.rowCount} 个文档块`);

        // 2. 删除相关的 page_index_entries
        const deleteIndexResult = await client.query(
            `
      DELETE FROM page_index_entries 
      WHERE document_id IN (
        SELECT id FROM knowledge_documents 
        WHERE chunk_count = 0 AND processing_status = 'completed'
      )
    `,
        );
        console.log(`✅ 删除了 ${deleteIndexResult.rowCount} 个索引条目`);

        // 3. 删除文档记录
        const deleteDocsResult = await client.query(
            `
      DELETE FROM knowledge_documents 
      WHERE chunk_count = 0 AND processing_status = 'completed'
    `,
        );
        console.log(`✅ 删除了 ${deleteDocsResult.rowCount} 个文档记录`);

        // 提交事务
        await client.query("COMMIT");

        console.log(`\n✅ 成功删除 ${deleteDocsResult.rowCount} 个失败的文档`);
        console.log("💡 提示：现在可以重新上传这些文档进行处理");
    } catch (error: any) {
        await client.query("ROLLBACK");
        console.error("❌ 执行失败:", error.message);
        console.error(error.stack);
    } finally {
        client.release();
        await pool.end();
    }
}

deleteFailedDocuments();
