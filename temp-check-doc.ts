import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/personnel_db'
});

async function checkDocument() {
    try {
        // 先查看表结构
        const columns = await pool.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'knowledge_documents'
            ORDER BY ordinal_position
        `);

        console.log('knowledge_documents 表字段:');
        columns.rows.forEach(col => {
            console.log(`  - ${col.column_name}: ${col.data_type}`);
        });

        console.log('\n');

        // 查询最新的文档
        const result = await pool.query(`
            SELECT *
            FROM knowledge_documents
            ORDER BY created_at DESC
            LIMIT 1
        `);

        if (result.rows.length > 0) {
            const doc = result.rows[0];
            console.log('最新文档信息:');
            console.log(JSON.stringify(doc, null, 2));
        } else {
            console.log('没有找到文档');
        }
    } catch (error: any) {
        console.error('查询失败:', error.message);
    } finally {
        await pool.end();
    }
}

checkDocument();
