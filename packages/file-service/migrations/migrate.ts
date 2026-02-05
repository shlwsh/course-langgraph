/**
 * 数据库迁移：创建文件服务表
 */

import pg from 'pg';
import { logger } from '../src/utils/logger.js';

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/personnel_db'
});

async function up() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    logger.info('开始创建文件服务表...');

    // 创建 files 表
    await client.query(`
      CREATE TABLE IF NOT EXISTS files (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        filename VARCHAR(255) NOT NULL,
        original_filename VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        size BIGINT NOT NULL,
        content_hash VARCHAR(64) NOT NULL,
        storage_path TEXT NOT NULL,
        user_id VARCHAR(100),
        topic_id VARCHAR(100),
        custom_metadata JSONB,
        reference_count INTEGER DEFAULT 1,
        is_deleted BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP WITH TIME ZONE
      );
    `);
    logger.info('✓ 创建 files 表');

    // 创建索引
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_files_content_hash ON files(content_hash);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_files_user_id ON files(user_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_files_topic_id ON files(topic_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_files_user_topic ON files(user_id, topic_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_files_created_at ON files(created_at);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_files_is_deleted ON files(is_deleted);
    `);

    // 启用 pg_trgm 扩展（用于模糊搜索）
    await client.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);
    logger.info('✓ 启用 pg_trgm 扩展');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_files_filename_trgm ON files USING gin(filename gin_trgm_ops);
    `);
    logger.info('✓ 创建 files 表索引');

    // 创建 page_index_entries 表
    await client.query(`
      CREATE TABLE IF NOT EXISTS page_index_entries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        document_id UUID NOT NULL,
        node_type VARCHAR(50) NOT NULL,
        title TEXT,
        content TEXT,
        level INTEGER,
        position INTEGER NOT NULL,
        parent_id UUID,
        path TEXT,
        semantic_tags TEXT[],
        metadata JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    logger.info('✓ 创建 page_index_entries 表');

    // 添加外键约束（如果不存在）
    await client.query(`
      DO $$ 
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'fk_pageindex_parent'
        ) THEN
          ALTER TABLE page_index_entries 
          ADD CONSTRAINT fk_pageindex_parent 
          FOREIGN KEY (parent_id) REFERENCES page_index_entries(id) ON DELETE CASCADE;
        END IF;
      END $$;
    `);
    logger.info('✓ 添加 page_index_entries 外键约束');

    // 创建 page_index_entries 索引
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_pageindex_document_id ON page_index_entries(document_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_pageindex_parent_id ON page_index_entries(parent_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_pageindex_position ON page_index_entries(document_id, position);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_pageindex_semantic_tags ON page_index_entries USING gin(semantic_tags);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_pageindex_path ON page_index_entries(path);
    `);
    logger.info('✓ 创建 page_index_entries 表索引');

    // 创建 file_references 表
    await client.query(`
      CREATE TABLE IF NOT EXISTS file_references (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
        reference_type VARCHAR(50) NOT NULL,
        reference_id VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(file_id, reference_type, reference_id)
      );
    `);
    logger.info('✓ 创建 file_references 表');

    // 创建 file_references 索引
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_filereferences_file_id ON file_references(file_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_filereferences_reference ON file_references(reference_type, reference_id);
    `);
    logger.info('✓ 创建 file_references 表索引');

    // 启用 pg_trgm 扩展（用于模糊搜索）
    await client.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);
    logger.info('✓ 启用 pg_trgm 扩展');

    await client.query('COMMIT');
    logger.info('✅ 数据库迁移完成');

  } catch (error: any) {
    await client.query('ROLLBACK');
    logger.error('数据库迁移失败', { error: error.message });
    throw error;
  } finally {
    client.release();
  }
}

async function down() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    logger.info('开始回滚数据库迁移...');

    await client.query('DROP TABLE IF EXISTS file_references CASCADE;');
    await client.query('DROP TABLE IF EXISTS page_index_entries CASCADE;');
    await client.query('DROP TABLE IF EXISTS files CASCADE;');

    logger.info('✅ 数据库回滚完成');

    await client.query('COMMIT');
  } catch (error: any) {
    await client.query('ROLLBACK');
    logger.error('数据库回滚失败', { error: error.message });
    throw error;
  } finally {
    client.release();
  }
}

// 执行迁移
const command = process.argv[2];

if (command === 'up') {
  up()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} else if (command === 'down') {
  down()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} else {
  logger.error('无效的命令。使用: bun run migrations/migrate.ts [up|down]');
  process.exit(1);
}
