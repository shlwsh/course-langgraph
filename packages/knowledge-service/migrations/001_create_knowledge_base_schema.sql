-- ============================================
-- 0. 准备工作：启用必要的扩展
-- ============================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- UUID 生成支持
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
-- 模糊匹配支持
CREATE EXTENSION IF NOT EXISTS "btree_gin";
-- GIN 索引加速支持
-- 1. 创建枚举类型
-- ============================================
-- 访问级别
DO $$ BEGIN CREATE TYPE access_level_enum AS ENUM ('private', 'team', 'public');
EXCEPTION
WHEN duplicate_object THEN null;
END $$;
-- 处理状态
DO $$ BEGIN CREATE TYPE processing_status_enum AS ENUM ('pending', 'processing', 'completed', 'failed');
EXCEPTION
WHEN duplicate_object THEN null;
END $$;
-- 文档块类型
DO $$ BEGIN CREATE TYPE chunk_type_enum AS ENUM (
    'text',
    'table',
    'image',
    'code',
    'header',
    'list'
);
EXCEPTION
WHEN duplicate_object THEN null;
END $$;
-- 结构类型
DO $$ BEGIN CREATE TYPE structure_type_enum AS ENUM (
    'document',
    'section',
    'paragraph',
    'table',
    'list',
    'code_block'
);
EXCEPTION
WHEN duplicate_object THEN null;
END $$;
-- 同步类型
DO $$ BEGIN CREATE TYPE sync_type_enum AS ENUM ('notion', 'web_crawl', 'file_upload', 'api');
EXCEPTION
WHEN duplicate_object THEN null;
END $$;
-- 同步状态
DO $$ BEGIN CREATE TYPE sync_status_enum AS ENUM (
    'pending',
    'running',
    'completed',
    'failed',
    'cancelled'
);
EXCEPTION
WHEN duplicate_object THEN null;
END $$;
-- ============================================
-- 2. 创建知识库表 (knowledge_datasets)
-- ============================================
CREATE TABLE IF NOT EXISTS knowledge_datasets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    owner_id UUID NOT NULL,
    access_level access_level_enum NOT NULL DEFAULT 'private',
    indexing_config JSONB NOT NULL DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    document_count INTEGER DEFAULT 0,
    total_size BIGINT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT check_name_not_empty CHECK (name <> ''),
    CONSTRAINT check_document_count_positive CHECK (document_count >= 0),
    CONSTRAINT check_total_size_positive CHECK (total_size >= 0)
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_datasets_owner ON knowledge_datasets(owner_id);
CREATE INDEX IF NOT EXISTS idx_datasets_access ON knowledge_datasets(access_level);
CREATE INDEX IF NOT EXISTS idx_datasets_created ON knowledge_datasets(created_at);
CREATE INDEX IF NOT EXISTS idx_datasets_name ON knowledge_datasets(name);
-- 创建更新时间触发器函数
CREATE OR REPLACE FUNCTION update_updated_at_column() RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = NOW();
RETURN NEW;
END;
$$ language 'plpgsql';
-- 创建触发器
DROP TRIGGER IF EXISTS update_datasets_updated_at ON knowledge_datasets;
CREATE TRIGGER update_datasets_updated_at BEFORE
UPDATE ON knowledge_datasets FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
-- ============================================
-- 3. 创建文档表 (knowledge_documents)
-- ============================================
CREATE TABLE IF NOT EXISTS knowledge_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID NOT NULL,
    filename VARCHAR(500) NOT NULL,
    original_filename VARCHAR(500) NOT NULL,
    file_type VARCHAR(50) NOT NULL,
    file_size BIGINT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    processing_status processing_status_enum NOT NULL DEFAULT 'pending',
    processing_error TEXT,
    metadata JSONB DEFAULT '{}',
    extracted_metadata JSONB DEFAULT '{}',
    chunk_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT fk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE,
    CONSTRAINT unique_content_per_dataset UNIQUE (dataset_id, content_hash),
    CONSTRAINT check_file_size_positive CHECK (file_size > 0),
    CONSTRAINT check_chunk_count_positive CHECK (chunk_count >= 0)
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_documents_dataset ON knowledge_documents(dataset_id);
CREATE INDEX IF NOT EXISTS idx_documents_status ON knowledge_documents(processing_status);
CREATE INDEX IF NOT EXISTS idx_documents_type ON knowledge_documents(file_type);
CREATE INDEX IF NOT EXISTS idx_documents_created ON knowledge_documents(created_at);
CREATE INDEX IF NOT EXISTS idx_documents_hash ON knowledge_documents(content_hash);
-- ============================================
-- 4. 创建文档段落表 (document_chunks)
-- ============================================
CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    start_offset INTEGER NOT NULL,
    end_offset INTEGER NOT NULL,
    chunk_type chunk_type_enum NOT NULL DEFAULT 'text',
    metadata JSONB DEFAULT '{}',
    token_count INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT unique_chunk_per_document UNIQUE (document_id, chunk_index),
    CONSTRAINT check_chunk_index_positive CHECK (chunk_index >= 0),
    CONSTRAINT check_offsets_valid CHECK (
        start_offset >= 0
        AND end_offset > start_offset
    ),
    CONSTRAINT check_token_count_positive CHECK (
        token_count IS NULL
        OR token_count > 0
    )
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_chunks_document ON document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_chunks_type ON document_chunks(chunk_type);
CREATE INDEX IF NOT EXISTS idx_chunks_hash ON document_chunks(content_hash);
CREATE INDEX IF NOT EXISTS idx_chunks_index ON document_chunks(chunk_index);
-- 创建全文搜索索引
CREATE INDEX IF NOT EXISTS idx_chunks_content_fts ON document_chunks USING GIN (to_tsvector('english', content));
-- ============================================
-- 5. 创建向量嵌入表 (暂时不使用 vector 类型)
-- ============================================
CREATE TABLE IF NOT EXISTS document_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL,
    embedding_model VARCHAR(100) NOT NULL,
    embedding_data JSONB NOT NULL,
    -- 暂时使用 JSONB 存储向量数据
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_chunk FOREIGN KEY (chunk_id) REFERENCES document_chunks(id) ON DELETE CASCADE,
    CONSTRAINT unique_embedding_per_chunk UNIQUE (chunk_id, embedding_model)
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_embeddings_chunk ON document_embeddings(chunk_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_model ON document_embeddings(embedding_model);
-- ============================================
-- 6. 创建 PageIndex 索引表 (page_index_entries)
-- ============================================
CREATE TABLE IF NOT EXISTS page_index_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    chunk_id UUID,
    section_path TEXT [] NOT NULL,
    content TEXT NOT NULL,
    structure_type structure_type_enum NOT NULL,
    semantic_tags TEXT [] DEFAULT '{}',
    relationships JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_chunk FOREIGN KEY (chunk_id) REFERENCES document_chunks(id) ON DELETE CASCADE
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_pageindex_document ON page_index_entries(document_id);
CREATE INDEX IF NOT EXISTS idx_pageindex_chunk ON page_index_entries(chunk_id);
CREATE INDEX IF NOT EXISTS idx_pageindex_structure ON page_index_entries(structure_type);
CREATE INDEX IF NOT EXISTS idx_pageindex_tags ON page_index_entries USING GIN (semantic_tags);
CREATE INDEX IF NOT EXISTS idx_pageindex_path ON page_index_entries USING GIN (section_path);
CREATE INDEX IF NOT EXISTS idx_pageindex_content ON page_index_entries USING GIN (to_tsvector('english', content));
-- ============================================
-- 7. 创建同步作业表 (sync_jobs)
-- ============================================
CREATE TABLE IF NOT EXISTS sync_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID NOT NULL,
    sync_type sync_type_enum NOT NULL,
    config JSONB NOT NULL,
    schedule_config JSONB,
    status sync_status_enum NOT NULL DEFAULT 'pending',
    last_sync_at TIMESTAMP WITH TIME ZONE,
    next_sync_at TIMESTAMP WITH TIME ZONE,
    sync_result JSONB,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_syncjobs_dataset ON sync_jobs(dataset_id);
CREATE INDEX IF NOT EXISTS idx_syncjobs_status ON sync_jobs(status);
CREATE INDEX IF NOT EXISTS idx_syncjobs_type ON sync_jobs(sync_type);
CREATE INDEX IF NOT EXISTS idx_syncjobs_next_sync ON sync_jobs(next_sync_at);
-- 创建更新时间触发器
DROP TRIGGER IF EXISTS update_syncjobs_updated_at ON sync_jobs;
CREATE TRIGGER update_syncjobs_updated_at BEFORE
UPDATE ON sync_jobs FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
-- ============================================
-- 8. 创建命中测试表 (hit_test_records)
-- ============================================
CREATE TABLE IF NOT EXISTS hit_test_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID NOT NULL,
    query_text TEXT NOT NULL,
    query_hash VARCHAR(64) NOT NULL,
    search_results JSONB NOT NULL,
    user_feedback JSONB,
    relevance_scores JSONB,
    search_parameters JSONB NOT NULL,
    response_time_ms INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE,
    CONSTRAINT check_response_time_positive CHECK (response_time_ms >= 0)
);
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_hittest_dataset ON hit_test_records(dataset_id);
CREATE INDEX IF NOT EXISTS idx_hittest_query_hash ON hit_test_records(query_hash);
CREATE INDEX IF NOT EXISTS idx_hittest_created ON hit_test_records(created_at);
-- ============================================
-- 9. 创建统计视图
-- ============================================
-- 先删除旧视图（如果存在）
DROP VIEW IF EXISTS dataset_statistics CASCADE;
CREATE OR REPLACE VIEW dataset_statistics AS
SELECT d.id,
    d.name,
    d.document_count,
    d.total_size,
    COUNT(DISTINCT doc.id) AS actual_document_count,
    SUM(doc.file_size) AS actual_total_size,
    COUNT(DISTINCT c.id) AS total_chunks,
    COUNT(DISTINCT e.id) AS total_embeddings,
    COUNT(DISTINCT p.id) AS total_pageindex_entries
FROM knowledge_datasets d
    LEFT JOIN knowledge_documents doc ON d.id = doc.dataset_id
    LEFT JOIN document_chunks c ON doc.id = c.document_id
    LEFT JOIN document_embeddings e ON c.id = e.chunk_id
    LEFT JOIN page_index_entries p ON doc.id = p.document_id
GROUP BY d.id,
    d.name,
    d.document_count,
    d.total_size;
-- ============================================
-- 10. 创建辅助函数
-- ============================================
-- 更新知识库统计信息的函数
CREATE OR REPLACE FUNCTION update_dataset_statistics(dataset_uuid UUID) RETURNS void AS $$ BEGIN
UPDATE knowledge_datasets
SET document_count = (
        SELECT COUNT(*)
        FROM knowledge_documents
        WHERE dataset_id = dataset_uuid
            AND processing_status = 'completed'
    ),
    total_size = (
        SELECT COALESCE(SUM(file_size), 0)
        FROM knowledge_documents
        WHERE dataset_id = dataset_uuid
            AND processing_status = 'completed'
    )
WHERE id = dataset_uuid;
END;
$$ LANGUAGE plpgsql;
-- 文档处理完成后自动更新统计信息的触发器
CREATE OR REPLACE FUNCTION trigger_update_dataset_statistics() RETURNS TRIGGER AS $$ BEGIN IF (
        TG_OP = 'INSERT'
        OR TG_OP = 'UPDATE'
    )
    AND NEW.processing_status = 'completed' THEN PERFORM update_dataset_statistics(NEW.dataset_id);
ELSIF TG_OP = 'DELETE' THEN PERFORM update_dataset_statistics(OLD.dataset_id);
END IF;
RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trigger_documents_statistics ON knowledge_documents;
CREATE TRIGGER trigger_documents_statistics
AFTER
INSERT
    OR
UPDATE
    OR DELETE ON knowledge_documents FOR EACH ROW EXECUTE FUNCTION trigger_update_dataset_statistics();
-- ============================================
-- 11. 插入测试数据
-- ============================================
-- 插入示例知识库
INSERT INTO knowledge_datasets (
        name,
        description,
        owner_id,
        access_level,
        indexing_config
    )
VALUES (
        '技术文档库',
        '存储所有技术文档和API文档',
        gen_random_uuid(),
        'private',
        '{"enableVector": true, "enablePageIndex": true, "enableKeyword": true, "vectorModel": "text-embedding-ada-002", "chunkSize": 512, "chunkOverlap": 50}'::jsonb
    ),
    (
        '产品知识库',
        '产品相关的所有文档和资料',
        gen_random_uuid(),
        'team',
        '{"enableVector": true, "enablePageIndex": true, "enableKeyword": true, "vectorModel": "text-embedding-ada-002", "chunkSize": 512, "chunkOverlap": 50}'::jsonb
    ) ON CONFLICT DO NOTHING;
-- ============================================
-- 完成
-- ============================================
COMMENT ON TABLE knowledge_datasets IS '知识库表,存储知识库的基本信息和配置';
COMMENT ON TABLE knowledge_documents IS '文档表,存储上传到知识库的文档信息';
COMMENT ON TABLE document_chunks IS '文档段落表,存储文档分块后的内容';
COMMENT ON TABLE document_embeddings IS '向量嵌入表,存储文档块的向量表示(暂时使用JSONB)';
COMMENT ON TABLE page_index_entries IS 'PageIndex索引表,存储文档的结构化索引信息';
COMMENT ON TABLE sync_jobs IS '同步作业表,管理数据源同步任务';
COMMENT ON TABLE hit_test_records IS '命中测试表,记录搜索查询和结果用于优化';
SELECT '✅ 数据库迁移完成!' as status;