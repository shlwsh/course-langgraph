-- 知识库管理模块数据库迁移脚本（基础版本）
-- 版本: 001
-- 描述: 创建知识库管理相关的基础数据库表（不依赖 pgvector）

-- 启用必要的扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";      -- UUID 生成
CREATE EXTENSION IF NOT EXISTS "pg_trgm";        -- 模糊匹配
CREATE EXTENSION IF NOT EXISTS "btree_gin";      -- GIN 索引优化

-- 创建枚举类型
CREATE TYPE access_level_enum AS ENUM ('private', 'team', 'public');
CREATE TYPE processing_status_enum AS ENUM ('pending', 'processing', 'completed', 'failed');
CREATE TYPE chunk_type_enum AS ENUM ('text', 'table', 'image', 'code', 'header', 'list');
CREATE TYPE structure_type_enum AS ENUM ('document', 'section', 'paragraph', 'table', 'list', 'code_block');
CREATE TYPE sync_type_enum AS ENUM ('notion', 'web_crawl', 'file_upload', 'api');
CREATE TYPE sync_status_enum AS ENUM ('pending', 'running', 'completed', 'failed', 'cancelled');

-- 1. 知识库表 (knowledge_datasets)
CREATE TABLE knowledge_datasets (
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
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 知识库表索引
CREATE INDEX idx_datasets_owner ON knowledge_datasets(owner_id);
CREATE INDEX idx_datasets_access ON knowledge_datasets(access_level);
CREATE INDEX idx_datasets_created ON knowledge_datasets(created_at DESC);
CREATE INDEX idx_datasets_name ON knowledge_datasets(name);

-- 2. 文档表 (knowledge_documents)
CREATE TABLE knowledge_documents (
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
    full_markdown TEXT,
    pageindex_tree JSONB,
    word_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE,
    CONSTRAINT unique_content_per_dataset UNIQUE (dataset_id, content_hash)
);

-- 文档表索引
CREATE INDEX idx_documents_dataset ON knowledge_documents(dataset_id);
CREATE INDEX idx_documents_status ON knowledge_documents(processing_status);
CREATE INDEX idx_documents_type ON knowledge_documents(file_type);
CREATE INDEX idx_documents_created ON knowledge_documents(created_at DESC);
CREATE INDEX idx_documents_hash ON knowledge_documents(content_hash);

-- 3. 文档段落表 (document_chunks)
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    dataset_id UUID NOT NULL,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    start_offset INTEGER NOT NULL,
    end_offset INTEGER NOT NULL,
    chunk_type chunk_type_enum NOT NULL DEFAULT 'text',
    metadata JSONB DEFAULT '{}',
    token_count INTEGER,
    word_count INTEGER DEFAULT 0,
    pageindex_node_id VARCHAR(255),
    hit_count INTEGER DEFAULT 0,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_chunk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE,
    CONSTRAINT unique_chunk_per_document UNIQUE (document_id, chunk_index)
);

-- 文档段落表索引
CREATE INDEX idx_chunks_document ON document_chunks(document_id);
CREATE INDEX idx_chunks_dataset ON document_chunks(dataset_id);
CREATE INDEX idx_chunks_type ON document_chunks(chunk_type);
CREATE INDEX idx_chunks_hash ON document_chunks(content_hash);
CREATE INDEX idx_chunks_enabled ON document_chunks(enabled);
CREATE INDEX idx_chunks_pageindex_node ON document_chunks(pageindex_node_id);

-- 4. 向量嵌入表 (document_embeddings) - 暂时使用 TEXT 存储向量
CREATE TABLE document_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL,
    document_id UUID NOT NULL,
    dataset_id UUID NOT NULL,
    embedding_model VARCHAR(100) NOT NULL,
    embedding_vector TEXT NOT NULL, -- 暂时使用 TEXT 存储，后续可升级为 vector 类型
    embedding_dimensions INTEGER DEFAULT 1536,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_embedding_chunk FOREIGN KEY (chunk_id) REFERENCES document_chunks(id) ON DELETE CASCADE,
    CONSTRAINT fk_embedding_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_embedding_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE,
    CONSTRAINT unique_embedding_per_chunk UNIQUE (chunk_id, embedding_model)
);

-- 向量嵌入表索引
CREATE INDEX idx_embeddings_chunk ON document_embeddings(chunk_id);
CREATE INDEX idx_embeddings_document ON document_embeddings(document_id);
CREATE INDEX idx_embeddings_dataset ON document_embeddings(dataset_id);
CREATE INDEX idx_embeddings_model ON document_embeddings(embedding_model);

-- 5. PageIndex 索引表 (page_index_entries)
CREATE TABLE page_index_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    dataset_id UUID NOT NULL,
    chunk_id UUID,
    section_path TEXT[] NOT NULL,
    content TEXT NOT NULL,
    structure_type structure_type_enum NOT NULL,
    semantic_tags TEXT[] DEFAULT '{}',
    relationships JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    level INTEGER DEFAULT 0,
    parent_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_pageindex_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_pageindex_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE,
    CONSTRAINT fk_pageindex_chunk FOREIGN KEY (chunk_id) REFERENCES document_chunks(id) ON DELETE CASCADE,
    CONSTRAINT fk_pageindex_parent FOREIGN KEY (parent_id) REFERENCES page_index_entries(id) ON DELETE CASCADE
);

-- PageIndex 索引表索引
CREATE INDEX idx_pageindex_document ON page_index_entries(document_id);
CREATE INDEX idx_pageindex_dataset ON page_index_entries(dataset_id);
CREATE INDEX idx_pageindex_chunk ON page_index_entries(chunk_id);
CREATE INDEX idx_pageindex_structure ON page_index_entries(structure_type);
CREATE INDEX idx_pageindex_level ON page_index_entries(level);
CREATE INDEX idx_pageindex_parent ON page_index_entries(parent_id);
CREATE INDEX idx_pageindex_tags ON page_index_entries USING GIN (semantic_tags);
CREATE INDEX idx_pageindex_path ON page_index_entries USING GIN (section_path);

-- 6. 同步作业表 (sync_jobs)
CREATE TABLE sync_jobs (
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
    
    CONSTRAINT fk_syncjob_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE
);

-- 同步作业表索引
CREATE INDEX idx_syncjobs_dataset ON sync_jobs(dataset_id);
CREATE INDEX idx_syncjobs_status ON sync_jobs(status);
CREATE INDEX idx_syncjobs_type ON sync_jobs(sync_type);
CREATE INDEX idx_syncjobs_next_sync ON sync_jobs(next_sync_at);

-- 7. 命中测试表 (hit_test_records)
CREATE TABLE hit_test_records (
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
    
    CONSTRAINT fk_hittest_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE
);

-- 命中测试表索引
CREATE INDEX idx_hittest_dataset ON hit_test_records(dataset_id);
CREATE INDEX idx_hittest_query_hash ON hit_test_records(query_hash);
CREATE INDEX idx_hittest_created ON hit_test_records(created_at DESC);

-- 8. API 密钥表 (api_keys)
CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    key_hash VARCHAR(64) NOT NULL UNIQUE,
    dataset_id UUID,
    permissions JSONB DEFAULT '[]',
    last_used_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_apikey_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE
);

-- API 密钥表索引
CREATE INDEX idx_apikeys_hash ON api_keys(key_hash);
CREATE INDEX idx_apikeys_dataset ON api_keys(dataset_id);
CREATE INDEX idx_apikeys_expires ON api_keys(expires_at);

-- 创建全文搜索配置
CREATE TEXT SEARCH CONFIGURATION chinese (COPY = simple);

-- 为 document_chunks 表添加全文搜索向量列
ALTER TABLE document_chunks ADD COLUMN content_tsvector TSVECTOR;

-- 创建全文搜索索引
CREATE INDEX idx_chunks_tsvector ON document_chunks USING GIN(content_tsvector);

-- 创建触发器自动更新 tsvector
CREATE OR REPLACE FUNCTION update_content_tsvector() RETURNS TRIGGER AS $$
BEGIN
    NEW.content_tsvector = to_tsvector('chinese', NEW.content);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tsvector_update 
    BEFORE INSERT OR UPDATE ON document_chunks 
    FOR EACH ROW EXECUTE FUNCTION update_content_tsvector();

-- 创建更新时间戳触发器函数
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 为相关表添加更新时间戳触发器
CREATE TRIGGER update_knowledge_datasets_updated_at 
    BEFORE UPDATE ON knowledge_datasets 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_documents_updated_at 
    BEFORE UPDATE ON knowledge_documents 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_document_chunks_updated_at 
    BEFORE UPDATE ON document_chunks 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sync_jobs_updated_at 
    BEFORE UPDATE ON sync_jobs 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_api_keys_updated_at 
    BEFORE UPDATE ON api_keys 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 创建统计信息更新函数
CREATE OR REPLACE FUNCTION update_dataset_stats()
RETURNS TRIGGER AS $$
BEGIN
    -- 更新知识库的文档数量和总大小
    UPDATE knowledge_datasets 
    SET 
        document_count = (
            SELECT COUNT(*) 
            FROM knowledge_documents 
            WHERE dataset_id = COALESCE(NEW.dataset_id, OLD.dataset_id)
        ),
        total_size = (
            SELECT COALESCE(SUM(file_size), 0) 
            FROM knowledge_documents 
            WHERE dataset_id = COALESCE(NEW.dataset_id, OLD.dataset_id)
        ),
        updated_at = NOW()
    WHERE id = COALESCE(NEW.dataset_id, OLD.dataset_id);
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- 为文档表添加统计信息更新触发器
CREATE TRIGGER update_dataset_stats_on_document_change
    AFTER INSERT OR UPDATE OR DELETE ON knowledge_documents
    FOR EACH ROW EXECUTE FUNCTION update_dataset_stats();

-- 创建文档块数量更新函数
CREATE OR REPLACE FUNCTION update_document_chunk_count()
RETURNS TRIGGER AS $$
BEGIN
    -- 更新文档的块数量
    UPDATE knowledge_documents 
    SET 
        chunk_count = (
            SELECT COUNT(*) 
            FROM document_chunks 
            WHERE document_id = COALESCE(NEW.document_id, OLD.document_id)
        ),
        updated_at = NOW()
    WHERE id = COALESCE(NEW.document_id, OLD.document_id);
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- 为文档块表添加数量更新触发器
CREATE TRIGGER update_document_chunk_count_trigger
    AFTER INSERT OR UPDATE OR DELETE ON document_chunks
    FOR EACH ROW EXECUTE FUNCTION update_document_chunk_count();

-- 创建视图用于查询统计信息
CREATE VIEW dataset_statistics AS
SELECT 
    d.id,
    d.name,
    d.document_count,
    d.total_size,
    COALESCE(chunk_stats.total_chunks, 0) as total_chunks,
    COALESCE(chunk_stats.total_words, 0) as total_words,
    COALESCE(embedding_stats.embedding_count, 0) as embedding_count,
    COALESCE(pageindex_stats.pageindex_count, 0) as pageindex_count
FROM knowledge_datasets d
LEFT JOIN (
    SELECT 
        dataset_id,
        COUNT(*) as total_chunks,
        SUM(word_count) as total_words
    FROM document_chunks 
    WHERE enabled = true
    GROUP BY dataset_id
) chunk_stats ON d.id = chunk_stats.dataset_id
LEFT JOIN (
    SELECT 
        dataset_id,
        COUNT(*) as embedding_count
    FROM document_embeddings
    GROUP BY dataset_id
) embedding_stats ON d.id = embedding_stats.dataset_id
LEFT JOIN (
    SELECT 
        dataset_id,
        COUNT(*) as pageindex_count
    FROM page_index_entries
    GROUP BY dataset_id
) pageindex_stats ON d.id = pageindex_stats.dataset_id;

-- 创建搜索性能统计视图
CREATE VIEW search_performance_stats AS
SELECT 
    dataset_id,
    COUNT(*) as total_searches,
    AVG(response_time_ms) as avg_response_time,
    MIN(response_time_ms) as min_response_time,
    MAX(response_time_ms) as max_response_time,
    COUNT(CASE WHEN user_feedback IS NOT NULL THEN 1 END) as feedback_count,
    DATE_TRUNC('day', created_at) as search_date
FROM hit_test_records
GROUP BY dataset_id, DATE_TRUNC('day', created_at)
ORDER BY search_date DESC;

-- 添加注释
COMMENT ON TABLE knowledge_datasets IS '知识库表 - 存储知识库的基本信息和配置';
COMMENT ON TABLE knowledge_documents IS '文档表 - 存储上传到知识库的文档信息';
COMMENT ON TABLE document_chunks IS '文档段落表 - 存储文档分块后的段落内容';
COMMENT ON TABLE document_embeddings IS '向量嵌入表 - 存储文档段落的向量嵌入（暂时使用TEXT存储）';
COMMENT ON TABLE page_index_entries IS 'PageIndex索引表 - 存储文档的树状结构索引';
COMMENT ON TABLE sync_jobs IS '同步作业表 - 存储数据源同步任务信息';
COMMENT ON TABLE hit_test_records IS '命中测试表 - 存储搜索测试和优化数据';
COMMENT ON TABLE api_keys IS 'API密钥表 - 存储API访问密钥信息';

-- 插入示例数据
INSERT INTO knowledge_datasets (name, description, owner_id, access_level, indexing_config) 
VALUES (
    '示例知识库',
    '这是一个示例知识库，用于演示系统功能',
    gen_random_uuid(), -- 这里使用随机UUID作为示例
    'private',
    '{
        "enableVector": true,
        "enablePageIndex": true,
        "enableKeyword": true,
        "vectorModel": "text-embedding-3-large",
        "chunkSize": 1000,
        "chunkOverlap": 200,
        "searchWeights": {
            "vectorWeight": 0.4,
            "keywordWeight": 0.3,
            "pageIndexWeight": 0.3
        }
    }'::jsonb
) ON CONFLICT DO NOTHING;

-- 创建完成标记
SELECT 'Knowledge Base Management Database Schema Created Successfully!' as status;