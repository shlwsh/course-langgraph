-- 回滚脚本：移除文档结构化处理支持
-- 创建时间：2026-02-05
-- 描述：回滚 006_add_structured_processing_support.sql 的更改
-- ============================================
-- 1. 删除辅助函数
-- ============================================
DROP FUNCTION IF EXISTS get_document_validation_stats(UUID);
DROP FUNCTION IF EXISTS get_document_page_references(UUID);
-- ============================================
-- 2. 删除索引
-- ============================================
DROP INDEX IF EXISTS idx_pageindex_raw_document;
DROP INDEX IF EXISTS idx_pageindex_raw_page;
DROP INDEX IF EXISTS idx_chunks_page_refs;
DROP INDEX IF EXISTS idx_pageindex_page_refs;
-- ============================================
-- 3. 删除字段
-- ============================================
-- 从 page_index_entries 表删除字段
ALTER TABLE page_index_entries DROP COLUMN IF EXISTS page_references;
-- 从 document_chunks 表删除字段
ALTER TABLE document_chunks DROP COLUMN IF EXISTS page_references;
-- 从 knowledge_documents 表删除字段
ALTER TABLE knowledge_documents DROP COLUMN IF EXISTS verification_result;
ALTER TABLE knowledge_documents DROP COLUMN IF EXISTS verification_status;
-- ============================================
-- 4. 删除表
-- ============================================
DROP TABLE IF EXISTS pageindex_raw;
-- ============================================
-- 5. 验证回滚结果
-- ============================================
DO $$ BEGIN IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_name = 'pageindex_raw'
) THEN RAISE EXCEPTION 'pageindex_raw 表删除失败';
END IF;
IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'knowledge_documents'
        AND column_name = 'verification_status'
) THEN RAISE EXCEPTION 'verification_status 字段删除失败';
END IF;
RAISE NOTICE '回滚成功完成！';
END $$;