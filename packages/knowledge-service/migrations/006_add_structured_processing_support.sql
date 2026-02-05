-- 迁移脚本：添加文档结构化处理支持
-- 创建时间：2026-02-05
-- 描述：添加 pageindex_raw 表和扩展现有表字段以支持结构化处理
-- ============================================
-- 1. 创建 pageindex_raw 表
-- ============================================
-- 存储 OCR 提取的原始页面信息
CREATE TABLE IF NOT EXISTS pageindex_raw (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(document_id, page_number)
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_document ON pageindex_raw(document_id);
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_page ON pageindex_raw(document_id, page_number);
COMMENT ON TABLE pageindex_raw IS 'OCR 提取的原始页面信息';
COMMENT ON COLUMN pageindex_raw.document_id IS '文档 ID';
COMMENT ON COLUMN pageindex_raw.page_number IS '页码';
COMMENT ON COLUMN pageindex_raw.content IS '页面原始文本内容';
COMMENT ON COLUMN pageindex_raw.content_hash IS '内容哈希值（用于检测变更）';
-- ============================================
-- 2. 扩展 knowledge_documents 表
-- ============================================
-- 添加验证状态字段
ALTER TABLE knowledge_documents
ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'pending';
-- 添加验证结果字段
ALTER TABLE knowledge_documents
ADD COLUMN IF NOT EXISTS verification_result JSONB;
COMMENT ON COLUMN knowledge_documents.verification_status IS '验证状态：pending, passed, failed';
COMMENT ON COLUMN knowledge_documents.verification_result IS '验证详情（JSON 格式）';
-- ============================================
-- 3. 扩展 document_chunks 表
-- ============================================
-- 添加页面引用字段
ALTER TABLE document_chunks
ADD COLUMN IF NOT EXISTS page_references INTEGER [] DEFAULT '{}';
-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_chunks_page_refs ON document_chunks USING GIN(page_references);
COMMENT ON COLUMN document_chunks.page_references IS '该分片涉及的页码列表';
-- ============================================
-- 4. 扩展 page_index_entries 表
-- ============================================
-- 确保 page_references 字段存在
ALTER TABLE page_index_entries
ADD COLUMN IF NOT EXISTS page_references INTEGER [] DEFAULT '{}';
-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_pageindex_page_refs ON page_index_entries USING GIN(page_references);
COMMENT ON COLUMN page_index_entries.page_references IS '该条目涉及的页码列表';
-- ============================================
-- 5. 创建辅助函数
-- ============================================
-- 函数：获取文档的验证统计信息
CREATE OR REPLACE FUNCTION get_document_validation_stats(doc_id UUID) RETURNS TABLE (
        document_id UUID,
        chunk_count BIGINT,
        embedding_count BIGINT,
        pageindex_count BIGINT,
        pageindex_raw_count BIGINT,
        has_markdown BOOLEAN,
        verification_status VARCHAR(50)
    ) AS $$ BEGIN RETURN QUERY
SELECT d.id,
    (
        SELECT COUNT(*)
        FROM document_chunks
        WHERE document_id = doc_id
    ),
    (
        SELECT COUNT(*)
        FROM knowledge_embeddings
        WHERE chunk_id IN (
                SELECT id
                FROM document_chunks
                WHERE document_id = doc_id
            )
    ),
    (
        SELECT COUNT(*)
        FROM page_index_entries
        WHERE document_id = doc_id
    ),
    (
        SELECT COUNT(*)
        FROM pageindex_raw
        WHERE document_id = doc_id
    ),
    d.extracted_metadata->>'hasMarkdown' = 'true',
    d.verification_status
FROM knowledge_documents d
WHERE d.id = doc_id;
END;
$$ LANGUAGE plpgsql;
COMMENT ON FUNCTION get_document_validation_stats IS '获取文档的验证统计信息';
-- 函数：批量获取文档的页面引用
CREATE OR REPLACE FUNCTION get_document_page_references(doc_id UUID) RETURNS TABLE (
        chunk_id UUID,
        page_numbers INTEGER []
    ) AS $$ BEGIN RETURN QUERY
SELECT c.id,
    c.page_references
FROM document_chunks c
WHERE c.document_id = doc_id
    AND c.page_references IS NOT NULL
    AND array_length(c.page_references, 1) > 0
ORDER BY c.chunk_index;
END;
$$ LANGUAGE plpgsql;
COMMENT ON FUNCTION get_document_page_references IS '批量获取文档的页面引用';
-- ============================================
-- 6. 数据迁移（如果需要）
-- ============================================
-- 为现有文档设置默认验证状态
UPDATE knowledge_documents
SET verification_status = 'pending'
WHERE verification_status IS NULL;
-- 为现有分片初始化空的页面引用数组
UPDATE document_chunks
SET page_references = '{}'
WHERE page_references IS NULL;
-- 为现有 PageIndex 条目初始化空的页面引用数组
UPDATE page_index_entries
SET page_references = '{}'
WHERE page_references IS NULL;
-- ============================================
-- 7. 验证迁移结果
-- ============================================
-- 验证表是否创建成功
DO $$ BEGIN IF NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_name = 'pageindex_raw'
) THEN RAISE EXCEPTION 'pageindex_raw 表创建失败';
END IF;
IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'knowledge_documents'
        AND column_name = 'verification_status'
) THEN RAISE EXCEPTION 'verification_status 字段添加失败';
END IF;
IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'document_chunks'
        AND column_name = 'page_references'
) THEN RAISE EXCEPTION 'page_references 字段添加失败';
END IF;
RAISE NOTICE '迁移成功完成！';
END $$;