import * as fs from 'fs';
import * as path from 'path';
import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/personnel_db'
});

const documentId = 'da39d17c-bc35-4f41-a88f-3c2cc57e91f0';
const uploadDir = 'E:\\work\\trae\\claudecode\\bun-langgraph\\packages\\knowledge-service\\packages\\knowledge-service\\data\\uploads';

async function verifyFlow() {
    try {
        console.log('='.repeat(80));
        console.log('完整文档处理流程验证');
        console.log('='.repeat(80));

        // 1. 文档基本信息
        const docResult = await pool.query(
            'SELECT * FROM knowledge_documents WHERE id = $1',
            [documentId]
        );

        if (docResult.rows.length === 0) {
            console.log('❌ 文档不存在');
            return;
        }

        const doc = docResult.rows[0];
        console.log('\n✅ 1. 文档基本信息:');
        console.log('   - ID:', doc.id);
        console.log('   - 原始文件名:', doc.original_filename);
        console.log('   - 文件类型:', doc.file_type);
        console.log('   - 文件大小:', (doc.file_size / 1024).toFixed(2), 'KB');
        console.log('   - 处理状态:', doc.processing_status);
        console.log('   - 分块数:', doc.chunk_count);
        console.log('   - 解析方法:', doc.extracted_metadata?.ocrMethod);
        console.log('   - 页数:', doc.extracted_metadata?.pageCount);
        console.log('   - 字数:', doc.extracted_metadata?.wordCount);

        // 2. 检查原始文件
        const originalPath = path.join(uploadDir, doc.filename);
        console.log('\n✅ 2. 原始文件存储:');
        console.log('   - 路径:', originalPath);
        if (fs.existsSync(originalPath)) {
            const stats = fs.statSync(originalPath);
            console.log('   - 存在: 是');
            console.log('   - 大小:', (stats.size / 1024).toFixed(2), 'KB');
        } else {
            console.log('   - 存在: 否 ❌');
        }

        // 3. 检查 Markdown 文件
        const mdPath = originalPath.replace(/\.[^.]+$/, '.md');
        console.log('\n📄 3. Markdown 文件:');
        console.log('   - 路径:', mdPath);
        if (fs.existsSync(mdPath)) {
            const stats = fs.statSync(mdPath);
            const content = fs.readFileSync(mdPath, 'utf-8');
            console.log('   - 存在: 是 ✅');
            console.log('   - 大小:', (stats.size / 1024).toFixed(2), 'KB');
            console.log('   - 内容预览:', content.substring(0, 200) + '...');
        } else {
            console.log('   - 存在: 否 ❌');
        }

        // 4. 文档分块信息
        const chunksResult = await pool.query(
            `SELECT chunk_index, content, token_count, metadata
             FROM document_chunks
             WHERE document_id = $1
             ORDER BY chunk_index`,
            [documentId]
        );

        console.log('\n✅ 4. 文档分块信息:');
        console.log('   - 分块总数:', chunksResult.rows.length);
        chunksResult.rows.forEach((chunk, i) => {
            console.log(`   - 分块 ${i}:`, {
                index: chunk.chunk_index,
                length: chunk.content.length,
                tokens: chunk.token_count,
                preview: chunk.content.substring(0, 50) + '...'
            });
        });

        // 5. PageIndex 信息
        const pageIndexResult = await pool.query(
            `SELECT COUNT(*) as count FROM page_index_entries WHERE document_id = $1`,
            [documentId]
        );

        console.log('\n📑 5. PageIndex 信息:');
        console.log('   - 条目数:', pageIndexResult.rows[0].count);

        if (parseInt(pageIndexResult.rows[0].count) > 0) {
            const sampleResult = await pool.query(
                `SELECT * FROM page_index_entries WHERE document_id = $1 LIMIT 3`,
                [documentId]
            );
            console.log('   - 示例条目:');
            sampleResult.rows.forEach((entry, i) => {
                console.log(`     ${i + 1}.`, {
                    page: entry.page_number,
                    chunk: entry.chunk_index,
                    offset: entry.char_offset
                });
            });
        } else {
            console.log('   - 状态: 未创建 ❌');
        }

        // 6. 向量嵌入信息
        const embeddingResult = await pool.query(
            `SELECT COUNT(*) as count 
             FROM document_embeddings de
             JOIN document_chunks dc ON de.id = dc.embedding_id
             WHERE dc.document_id = $1`,
            [documentId]
        );

        console.log('\n🔢 6. 向量嵌入信息:');
        console.log('   - 嵌入数量:', embeddingResult.rows[0].count);

        if (parseInt(embeddingResult.rows[0].count) > 0) {
            console.log('   - 状态: 已创建 ✅');
        } else {
            console.log('   - 状态: 未创建 ❌');
        }

        // 7. LanceDB 向量数据库
        const lancedbPath = 'E:\\work\\trae\\claudecode\\bun-langgraph\\packages\\knowledge-service\\data\\lancedb\\knowledge_embeddings.lance';
        console.log('\n💾 7. LanceDB 向量数据库:');
        console.log('   - 路径:', lancedbPath);
        if (fs.existsSync(lancedbPath)) {
            console.log('   - 存在: 是 ✅');
        } else {
            console.log('   - 存在: 否 ❌');
        }

        console.log('\n' + '='.repeat(80));
        console.log('验证完成');
        console.log('='.repeat(80));

    } catch (error: any) {
        console.error('❌ 验证失败:', error.message);
        console.error(error.stack);
    } finally {
        await pool.end();
    }
}

verifyFlow();
