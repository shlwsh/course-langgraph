-- 知识库管理模块数据库回滚脚本
-- 版本: 001
-- 描述: 删除所有知识库相关的表、视图、函数和枚举类型
-- ============================================
-- 1. 删除触发器
-- ============================================
DROP TRIGGER IF EXISTS trigger_documents_statistics ON knowledge_documents;
DROP TRIGGER IF EXISTS update_syncjobs_updated_at ON sync_jobs;
DROP TRIGGER IF EXISTS update_datasets_updated_at ON knowledge_datasets;
-- ============================================
-- 2. 删除函数
-- ============================================
DROP FUNCTION IF EXISTS trigger_update_dataset_statistics();
DROP FUNCTION IF EXISTS update_dataset_statistics(UUID);
DROP FUNCTION IF EXISTS update_updated_at_column();
-- ============================================
-- 3. 删除视图
-- ============================================
DROP VIEW IF EXISTS dataset_statistics;
-- ============================================
-- 4. 删除表 (按依赖关系逆序删除)
-- ============================================
DROP TABLE IF EXISTS hit_test_records CASCADE;
DROP TABLE IF EXISTS sync_jobs CASCADE;
DROP TABLE IF EXISTS page_index_entries CASCADE;
DROP TABLE IF EXISTS document_embeddings CASCADE;
DROP TABLE IF EXISTS document_chunks CASCADE;
DROP TABLE IF EXISTS knowledge_documents CASCADE;
DROP TABLE IF EXISTS knowledge_datasets CASCADE;
-- ============================================
-- 5. 删除枚举类型
-- ============================================
DROP TYPE IF EXISTS sync_status_enum;
DROP TYPE IF EXISTS sync_type_enum;
DROP TYPE IF EXISTS structure_type_enum;
DROP TYPE IF EXISTS chunk_type_enum;
DROP TYPE IF EXISTS processing_status_enum;
DROP TYPE IF EXISTS access_level_enum;
-- ============================================
-- 6. 删除 pgvector 扩展 (可选,谨慎操作)
-- ============================================
-- DROP EXTENSION IF EXISTS vector;
-- ============================================
-- 完成
-- ============================================