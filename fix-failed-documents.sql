-- 删除处理失败的文档（chunk_count = 0）
-- 1. 删除相关的 document_chunks
DELETE FROM document_chunks
WHERE document_id IN (
        SELECT id
        FROM knowledge_documents
        WHERE chunk_count = 0
            AND processing_status = 'completed'
    );
-- 2. 删除相关的 page_index_entries
DELETE FROM page_index_entries
WHERE document_id IN (
        SELECT id
        FROM knowledge_documents
        WHERE chunk_count = 0
            AND processing_status = 'completed'
    );
-- 3. 删除文档记录
DELETE FROM knowledge_documents
WHERE chunk_count = 0
    AND processing_status = 'completed';
-- 查看删除结果
SELECT COUNT(*) as remaining_failed_docs
FROM knowledge_documents
WHERE chunk_count = 0
    AND processing_status = 'completed';