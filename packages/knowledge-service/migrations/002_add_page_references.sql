-- ============================================
-- 添加 page_references 字段到相关表
-- 任务 1.2: 扩展现有表结构
-- ============================================
-- 1. 在 document_chunks 表添加 page_references 数组字段
ALTER TABLE document_chunks
ADD COLUMN IF NOT EXISTS page_references INTEGER [] DEFAULT '{}';
-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_chunks_page_refs ON document_chunks USING GIN(page_references);
-- 2. 在 page_index_entries 表添加 page_references 数组字段
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS page_references INTEGER [] DEFAULT '{}';
-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_pageindex_page_refs ON page_index_entries USING GIN(page_references);
-- 3. 在 knowledge_documents 表添加验证相关字段
ALTER TABLE knowledge_documents
ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'pending';
ALTER TABLE knowledge_documents
ADD COLUMN IF NOT EXISTS verification_result JSONB;
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_documents_verification ON knowledge_documents(verification_status);
-- 4. 创建 pageindex_raw 表（存储 OCR 提取的原始页面信息）
CREATE TABLE IF NOT EXISTS pageindex_raw (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    page_number INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT unique_page_per_document UNIQUE (document_id, page_number)
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_document ON pageindex_raw(document_id);
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_page ON pageindex_raw(document_id, page_number);
-- ============================================
-- 完成
-- ============================================
COMMENT ON COLUMN document_chunks.page_references IS '该分片涉及的页码列表';
COMMENT ON COLUMN page_index_entries.page_references IS '该条目涉及的页码列表';
COMMENT ON COLUMN knowledge_documents.verification_status IS '文档验证状态: pending, passed, failed';
COMMENT ON COLUMN knowledge_documents.verification_result IS '文档验证结果详情';
COMMENT ON TABLE pageindex_raw IS 'PageIndex原始记录表,存储OCR提取的原始页面信息';
SELECT '✅ page_references 字段添加完成!' as status;