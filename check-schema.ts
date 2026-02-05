import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/personnel_db'
});

async function checkSchema() {
    try {
        // 查看 document_chunks 表结构
        const result = await pool.query(`
            SELECT column_name, data_type, character_maximum_length
            FROM information_schema.columns
            WHERE table_name = 'document_chunks'
            ORDER BY ordinal_position
        `);

        console.log('document_chunks 表字段:');
        result.rows.forEach(col => {
            console.log(`  - ${col.column_name}: ${col.data_type}${col.character_maximum_length ? `(${col.character_maximum_length})` : ''}`);
        });
    } catch (error: any) {
        console.error('查询失败:', error.message);
    } finally {
        await pool.end();
    }
}

checkSchema();
