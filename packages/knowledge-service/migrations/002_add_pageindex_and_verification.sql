-- ============================================
-- 文档结构化处理与精准检索系统 - 数据库扩展
-- ============================================

-- ============================================
-- 1. 创建 PageIndex 原始记录表 (pageindex_raw)
-- ============================================
CREATE TABLE IF NOT EXISTS pageindex_raw (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    page_number INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_pageindex_raw_document FOREIGN KEY (document_id) 
        REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT unique_page_per_document UNIQUE (document_id, page_number),
    CONSTRAINT check_page_number_positive CHECK (page_number > 0)
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_document ON pageindex_raw(document_id);
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_page ON pageindex_raw(document_id, page_number);
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_hash ON pageindex_raw(content_hash);

COMMENT ON TABLE pageindex_raw IS 'PageIndex 原始记录表，存储 OCR 提取的原始页面信息';
COMMENT ON COLUMN pageindex_raw.page_number IS '页码（从 1 开始）';
COMMENT ON COLUMN pageindex_raw.content IS '页面原始文本内容';
COMMENT ON COLUMN pageindex_raw.content_hash IS '内容哈希值，用于检测变更';

-- ============================================
-- 2. 扩展 knowledge_documents 表
-- ============================================
-- 添加验证状态字段
ALTER TABLE knowledge_documents 
ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'pending';

-- 添加验证结果字段
ALTER TABLE knowledge_documents
ADD COLUMN IF NOT EXISTS verification_result JSONB;

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_documents_verification_status 
    ON knowledge_documents(verification_status);

COMMENT ON COLUMN knowledge_documents.verification_status IS '验证状态: pending, passed, failed';
COMMENT ON COLUMN knowledge_documents.verification_result IS '验证结果详情（JSON 格式）';

-- ============================================
-- 3. 扩展 document_chunks 表
-- ============================================
-- 添加页面引用数组字段
ALTER TABLE document_chunks
ADD COLUMN IF NOT EXISTS page_references INTEGER[] DEFAULT '{}';

-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_chunks_page_refs 
    ON document_chunks USING GIN(page_references);

COMMENT ON COLUMN document_chunks.page_references IS '该分片涉及的页码列表';

-- ============================================
-- 4. 扩展 page_index_entries 表
-- ============================================
-- 添加页面引用数组字段
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS page_references INTEGER[] DEFAULT '{}';

-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_pageindex_page_refs 
    ON page_index_entries USING GIN(page_references);

COMMENT ON COLUMN page_index_entries.page_references IS '该条目涉及的页码列表';

-- ============================================
-- 5. 创建辅助函数
-- ============================================

-- 获取文档的 PageIndex 统计信息
CREATE OR REPLACE FUNCTION get_pageindex_stats(doc_id UUID)
RETURNS TABLE (
    raw_page_count BIGINT,
    index_entry_count BIGINT,
    chunk_count BIGINT,
    embedding_count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        (SELECT COUNT(*) FROM pageindex_raw WHERE document_id = doc_id),
        (SELECT COUNT(*) FROM page_index_entries WHERE document_id = doc_id),
        (SELECT COUNT(*) FROM document_chunks WHERE document_id = doc_id),
        (SELECT COUNT(*) FROM document_embeddings e 
         JOIN document_chunks c ON e.chunk_id = c.id 
         WHERE c.document_id = doc_id);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_pageindex_stats IS '获取文档的 PageIndex 和处理统计信息';

-- ============================================
-- 6. 更新统计视图
-- ============================================
CREATE OR REPLACE VIEW dataset_statistics AS
SELECT 
    d.id,
    d.name,
    d.document_count,
    d.total_size,
    COUNT(DISTINCT doc.id) AS actual_document_count,
    SUM(doc.file_size) AS actual_total_size,
    COUNT(DISTINCT c.id) AS total_chunks,
    COUNT(DISTINCT e.id) AS total_embeddings,
    COUNT(DISTINCT p.id) AS total_pageindex_entries,
    COUNT(DISTINCT pr.id) AS total_pageindex_raw
FROM knowledge_datasets d
    LEFT JOIN knowledge_documents doc ON d.id = doc.dataset_id
    LEFT JOIN document_chunks c ON doc.id = c.document_id
    LEFT JOIN document_embeddings e ON c.id = e.chunk_id
    LEFT JOIN page_index_entries p ON doc.id = p.document_id
    LEFT JOIN pageindex_raw pr ON doc.id = pr.document_id
GROUP BY 
    d.id,
    d.name,
    d.document_count,
    d.total_size;

-- ============================================
-- 完成
-- ============================================
SELECT '✅ PageIndex 和验证功能数据库扩展完成!' as status;
