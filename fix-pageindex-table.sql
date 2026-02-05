-- 修复 page_index_entries 表结构
-- 添加缺失的字段以匹配代码期望
-- 1. 添加 structure_type 字段（如果不存在）
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS structure_type VARCHAR(50);
-- 2. 添加 chunk_id 字段（如果不存在）
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS chunk_id UUID;
-- 3. 添加 section_path 字段（如果不存在）
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS section_path TEXT [];
-- 4. 添加 relationships 字段（如果不存在）
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS relationships JSONB DEFAULT '{}';
-- 5. 添加 chunk_index 字段（如果不存在）
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS chunk_index INTEGER;
-- 6. 添加 page_number 字段（如果不存在）
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS page_number INTEGER;
-- 7. 添加 char_offset 字段（如果不存在）
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS char_offset INTEGER;
-- 8. 创建索引
CREATE INDEX IF NOT EXISTS idx_pageindex_chunk_id ON page_index_entries(chunk_id);
CREATE INDEX IF NOT EXISTS idx_pageindex_chunk_index ON page_index_entries(chunk_index);
CREATE INDEX IF NOT EXISTS idx_pageindex_page_number ON page_index_entries(page_number);
CREATE INDEX IF NOT EXISTS idx_pageindex_structure_type ON page_index_entries(structure_type);
-- 9. 添加注释
COMMENT ON COLUMN page_index_entries.structure_type IS '结构类型：document, section, paragraph 等';
COMMENT ON COLUMN page_index_entries.chunk_id IS '关联的分块 ID';
COMMENT ON COLUMN page_index_entries.section_path IS '章节路径数组';
COMMENT ON COLUMN page_index_entries.relationships IS '与其他条目的关系';
COMMENT ON COLUMN page_index_entries.chunk_index IS '分块索引';
COMMENT ON COLUMN page_index_entries.page_number IS '页码';
COMMENT ON COLUMN page_index_entries.char_offset IS '字符偏移量';