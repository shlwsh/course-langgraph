-- 技能元数据缓存表
-- 用于缓存技能信息，避免每次请求都扫描文件系统

CREATE TABLE IF NOT EXISTS skills_metadata (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    metadata JSONB,
    script_path TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_skills_metadata_updated_at ON skills_metadata(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_skills_metadata_name ON skills_metadata(name);

-- 注释
COMMENT ON TABLE skills_metadata IS '技能元数据缓存表';
COMMENT ON COLUMN skills_metadata.id IS '技能唯一标识符';
COMMENT ON COLUMN skills_metadata.name IS '技能名称';
COMMENT ON COLUMN skills_metadata.description IS '技能描述';
COMMENT ON COLUMN skills_metadata.metadata IS '技能元数据（JSONB）';
COMMENT ON COLUMN skills_metadata.script_path IS '技能脚本路径';
