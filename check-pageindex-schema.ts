import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/personnel_db'
});

async function checkSchema() {
    try {
        // 检查表是否存在
        const tableCheck = await pool.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = 'page_index_entries'
            );
        `);

        console.log('page_index_entries 表存在:', tableCheck.rows[0].exists);

        if (tableCheck.rows[0].exists) {
            // 查看表结构
            const result = await pool.query(`
                SELECT column_name, data_type, udt_name
                FROM information_schema.columns
                WHERE table_name = 'page_index_entries'
                ORDER BY ordinal_position
            `);

            console.log('\npage_index_entries 表字段:');
            result.rows.forEach(col => {
                console.log(`  - ${col.column_name}: ${col.data_type} (${col.udt_name})`);
            });

            // 检查 structure_type_enum 类型是否存在
            const enumCheck = await pool.query(`
                SELECT EXISTS (
                    SELECT FROM pg_type 
                    WHERE typname = 'structure_type_enum'
                );
            `);

            console.log('\nstructure_type_enum 类型存在:', enumCheck.rows[0].exists);
        } else {
            console.log('\n❌ page_index_entries 表不存在，需要运行迁移');
        }
    } catch (error: any) {
        console.error('查询失败:', error.message);
    } finally {
        await pool.end();
    }
}

checkSchema();
