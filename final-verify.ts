/**
 * 最终验证脚本 - 完整文档处理流程
 */
import * as fs from 'fs';
import * as path from 'path';
import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/personnel_db'
});

const documentId = 'da39d17c-bc35-4f41-a88f-3c2cc57e91f0';
const uploadDir = 'E:\\work\\trae\\claudecode\\bun-langgraph\\packages\\knowledge-service\\packages\\knowledge-service\\data\\uploads';

console.log('='.repeat(80));
console.log('📋 完整文档处理流程验证报告');
console.log('='.repeat(80));
console.log('测试文件: E:\\tmp\\testfiles\\语音病历功能交互方案.pdf');
console.log('文档 ID:', documentId);
console.log('='.repeat(80));

try {
    // 1. 文档基本信息
    const docResult = await pool.query(
        'SELECT * FROM knowledge_documents WHERE id = $1',
        [documentId]
    );

    const doc = docResult.rows[0];
    console.log('\n✅ 1. 文档上传与解析');
    console.log('   原始文件名:', doc.original_filename);
    console.log('   文件类型:', doc.file_type);
    console.log('   文件大小:', (parseInt(doc.file_size) / 1024).toFixed(2), 'KB');
    console.log('   处理状态:', doc.processing_status);
    console.log('   解析方法:', doc.extracted_metadata?.ocrMethod);
    console.log('   提取页数:', doc.extracted_metadata?.pageCount);
    console.log('   提取字数:', doc.extracted_metadata?.wordCount);

    // 2. 原始文件存储
    const originalPath = path.join(uploadDir, doc.filename);
    console.log('\n✅ 2. 原始文件存储');
    console.log('   存储路径:', originalPath);
    if (fs.existsSync(originalPath)) {
        const stats = fs.statSync(originalPath);
        console.log('   文件存在: 是');
        console.log('   文件大小:', (stats.size / 1024).toFixed(2), 'KB');
    } else {
        console.log('   文件存在: 否 ❌');
    }

    // 3. Markdown 文件
    const mdPath = originalPath.replace(/\.[^.]+$/, '.md');
    console.log('\n📄 3. Markdown 文件');
    console.log('   预期路径:', mdPath);
    if (fs.existsSync(mdPath)) {
        const stats = fs.statSync(mdPath);
        const content = fs.readFileSync(mdPath, 'utf-8');
        console.log('   文件存在: 是 ✅');
        console.log('   文件大小:', (stats.size / 1024).toFixed(2), 'KB');
        console.log('   内容预览:');
        console.log('   ' + content.substring(0, 300).replace(/\n/g, '\n   '));
    } else {
        console.log('   文件存在: 否 ❌ (需要生成)');
    }

    // 4. 文档分块
    const chunksResult = await pool.query(
        `SELECT chunk_index, content, token_count
         FROM document_chunks
         WHERE document_id = $1
         ORDER BY chunk_index`,
        [documentId]
    );

    console.log('\n✅ 4. 文档分块');
    console.log('   分块总数:', chunksResult.rows.length);
    console.log('   总 Token 数:', chunksResult.rows.reduce((sum, c) => sum + c.token_count, 0));
    chunksResult.rows.forEach((chunk, i) => {
        console.log(`   分块 ${i}: ${chunk.token_count} tokens, ${chunk.content.length} 字符`);
        console.log(`      预览: ${chunk.content.substring(0, 60)}...`);
    });

    // 5. 向量嵌入
    const embeddingResult = await pool.query(
        `SELECT COUNT(*) as count,
                COUNT(CASE WHEN embedding_vector IS NOT NULL THEN 1 END) as with_vector
         FROM document_chunks
         WHERE document_id = $1`,
        [documentId]
    );

    console.log('\n🔢 5. 向量嵌入');
    console.log('   总分块数:', embeddingResult.rows[0].count);
    console.log('   已生成向量:', embeddingResult.rows[0].with_vector);

    if (parseInt(embeddingResult.rows[0].with_vector) > 0) {
        const vectorResult = await pool.query(
            `SELECT array_length(embedding_vector, 1) as dimension
             FROM document_chunks
             WHERE document_id = $1 AND embedding_vector IS NOT NULL
             LIMIT 1`,
            [documentId]
        );
        console.log('   向量维度:', vectorResult.rows[0]?.dimension || '未知');
        console.log('   状态: 已完成 ✅');
    } else {
        console.log('   状态: 未生成 ❌');
    }

    // 6. PageIndex
    const pageIndexResult = await pool.query(
        `SELECT COUNT(*) as count FROM page_index_entries WHERE document_id = $1`,
        [documentId]
    );

    console.log('\n📑 6. PageIndex (页面索引)');
    console.log('   索引条目数:', pageIndexResult.rows[0].count);

    if (parseInt(pageIndexResult.rows[0].count) > 0) {
        console.log('   状态: 已创建 ✅');
        const sampleResult = await pool.query(
            `SELECT page_number, chunk_index FROM page_index_entries 
             WHERE document_id = $1 
             ORDER BY page_number, chunk_index 
             LIMIT 5`,
            [documentId]
        );
        console.log('   示例条目:');
        sampleResult.rows.forEach(entry => {
            console.log(`      页 ${entry.page_number} -> 分块 ${entry.chunk_index}`);
        });
    } else {
        console.log('   状态: 未创建 ❌');
    }

    // 7. LanceDB 向量数据库
    const lancedbPath = path.join(uploadDir, '../../lancedb/knowledge_embeddings.lance');
    console.log('\n💾 7. LanceDB 向量数据库');
    console.log('   数据库路径:', path.resolve(lancedbPath));
    if (fs.existsSync(lancedbPath)) {
        console.log('   数据库存在: 是 ✅');
    } else {
        console.log('   数据库存在: 否 ❌');
    }

    // 总结
    console.log('\n' + '='.repeat(80));
    console.log('📊 验证总结');
    console.log('='.repeat(80));

    const checks = {
        '文档上传': doc.processing_status === 'completed',
        '原始文件': fs.existsSync(originalPath),
        'Markdown文件': fs.existsSync(mdPath),
        '文档分块': chunksResult.rows.length > 0,
        '向量嵌入': parseInt(embeddingResult.rows[0].with_vector) > 0,
        'PageIndex': parseInt(pageIndexResult.rows[0].count) > 0,
        'LanceDB': fs.existsSync(lancedbPath)
    };

    Object.entries(checks).forEach(([name, passed]) => {
        console.log(`   ${passed ? '✅' : '❌'} ${name}`);
    });

    const passedCount = Object.values(checks).filter(v => v).length;
    const totalCount = Object.keys(checks).length;

    console.log('\n   通过率:', `${passedCount}/${totalCount}`, `(${(passedCount / totalCount * 100).toFixed(1)}%)`);

    if (passedCount === totalCount) {
        console.log('\n🎉 所有检查项通过！文档处理流程完整。');
    } else {
        console.log('\n⚠️  部分检查项未通过，需要修复。');
    }

    console.log('='.repeat(80));

} catch (error: any) {
    console.error('\n❌ 验证过程出错:', error.message);
    console.error(error.stack);
} finally {
    await pool.end();
}
