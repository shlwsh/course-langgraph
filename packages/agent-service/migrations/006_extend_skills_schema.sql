-- Skill 可视化管理系统 - 数据库 Schema 扩展
-- 扩展 skills_metadata 表，添加新字段
-- 创建新表：skill_versions、skill_test_history、skill_ai_suggestions、user_preferences、skill_collaborations

-- ============================================
-- 1. 扩展 skills_metadata 表
-- ============================================

-- 添加新字段（使用 IF NOT EXISTS 确保幂等性）
DO $$ 
BEGIN
    -- workflow 字段：存储 Workflow 数据
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'workflow'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN workflow JSONB;
        COMMENT ON COLUMN skills_metadata.workflow IS 'Workflow 可视化数据（节点和边）';
    END IF;

    -- tags 字段：标签数组
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'tags'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN tags TEXT[];
        COMMENT ON COLUMN skills_metadata.tags IS '技能标签数组';
    END IF;

    -- author 字段：作者
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'author'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN author VARCHAR(255);
        COMMENT ON COLUMN skills_metadata.author IS '技能作者';
    END IF;

    -- is_deleted 字段：软删除标记
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'is_deleted'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN is_deleted BOOLEAN DEFAULT FALSE;
        COMMENT ON COLUMN skills_metadata.is_deleted IS '软删除标记';
    END IF;

    -- deleted_at 字段：删除时间
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'deleted_at'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN deleted_at TIMESTAMPTZ;
        COMMENT ON COLUMN skills_metadata.deleted_at IS '删除时间';
    END IF;

    -- created_by 字段：创建者
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'created_by'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN created_by VARCHAR(255);
        COMMENT ON COLUMN skills_metadata.created_by IS '创建者';
    END IF;

    -- updated_by 字段：更新者
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'updated_by'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN updated_by VARCHAR(255);
        COMMENT ON COLUMN skills_metadata.updated_by IS '最后更新者';
    END IF;

    -- access_level 字段：访问级别
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'access_level'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN access_level VARCHAR(50) DEFAULT 'private';
        COMMENT ON COLUMN skills_metadata.access_level IS '访问级别（private/public/shared）';
    END IF;

    -- dependencies 字段：依赖的其他 Skill
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'dependencies'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN dependencies TEXT[];
        COMMENT ON COLUMN skills_metadata.dependencies IS '依赖的其他 Skill ID 数组';
    END IF;

    -- usage_count 字段：使用次数
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'usage_count'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN usage_count INTEGER DEFAULT 0;
        COMMENT ON COLUMN skills_metadata.usage_count IS '技能使用次数';
    END IF;

    -- last_used_at 字段：最后使用时间
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'skills_metadata' AND column_name = 'last_used_at'
    ) THEN
        ALTER TABLE skills_metadata ADD COLUMN last_used_at TIMESTAMPTZ;
        COMMENT ON COLUMN skills_metadata.last_used_at IS '最后使用时间';
    END IF;
END $$;

-- 创建新索引
CREATE INDEX IF NOT EXISTS idx_skills_metadata_tags ON skills_metadata USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_skills_metadata_author ON skills_metadata(author);
CREATE INDEX IF NOT EXISTS idx_skills_metadata_deleted ON skills_metadata(is_deleted);
CREATE INDEX IF NOT EXISTS idx_skills_metadata_usage ON skills_metadata(usage_count DESC);

-- ============================================
-- 2. 创建 skill_versions 表（版本管理）
-- ============================================

CREATE TABLE IF NOT EXISTS skill_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL,
    version_number INTEGER NOT NULL,
    metadata JSONB NOT NULL,
    content TEXT NOT NULL,
    script TEXT NOT NULL,
    workflow JSONB,
    ai_description TEXT,
    changes JSONB,
    created_by VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(skill_id, version_number)
);

-- 外键约束（如果 skills_metadata 表存在）
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_skill_versions_skill_id'
    ) THEN
        ALTER TABLE skill_versions 
        ADD CONSTRAINT fk_skill_versions_skill_id 
        FOREIGN KEY (skill_id) REFERENCES skills_metadata(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 索引
CREATE INDEX IF NOT EXISTS idx_skill_versions_skill ON skill_versions(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_versions_created ON skill_versions(created_at DESC);

-- 注释
COMMENT ON TABLE skill_versions IS '技能版本历史表';
COMMENT ON COLUMN skill_versions.id IS '版本唯一标识符';
COMMENT ON COLUMN skill_versions.skill_id IS '技能 ID';
COMMENT ON COLUMN skill_versions.version_number IS '版本号（递增）';
COMMENT ON COLUMN skill_versions.metadata IS '版本元数据快照';
COMMENT ON COLUMN skill_versions.content IS 'SKILL.md 内容快照';
COMMENT ON COLUMN skill_versions.script IS 'process.ts 脚本快照';
COMMENT ON COLUMN skill_versions.workflow IS 'Workflow 数据快照';
COMMENT ON COLUMN skill_versions.ai_description IS 'AI 生成的版本描述';
COMMENT ON COLUMN skill_versions.changes IS '变更摘要（JSONB 数组）';
COMMENT ON COLUMN skill_versions.created_by IS '创建此版本的用户';

-- ============================================
-- 3. 创建 skill_test_history 表（测试历史）
-- ============================================

CREATE TABLE IF NOT EXISTS skill_test_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL,
    params JSONB NOT NULL,
    result JSONB,
    success BOOLEAN NOT NULL,
    duration INTEGER,
    error TEXT,
    stack_trace TEXT,
    tested_by VARCHAR(255),
    tested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 外键约束
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_skill_test_history_skill_id'
    ) THEN
        ALTER TABLE skill_test_history 
        ADD CONSTRAINT fk_skill_test_history_skill_id 
        FOREIGN KEY (skill_id) REFERENCES skills_metadata(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 索引
CREATE INDEX IF NOT EXISTS idx_skill_test_history_skill ON skill_test_history(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_test_history_tested ON skill_test_history(tested_at DESC);

-- 注释
COMMENT ON TABLE skill_test_history IS '技能测试历史表';
COMMENT ON COLUMN skill_test_history.id IS '测试记录唯一标识符';
COMMENT ON COLUMN skill_test_history.skill_id IS '技能 ID';
COMMENT ON COLUMN skill_test_history.params IS '测试参数（JSONB）';
COMMENT ON COLUMN skill_test_history.result IS '测试结果（JSONB）';
COMMENT ON COLUMN skill_test_history.success IS '测试是否成功';
COMMENT ON COLUMN skill_test_history.duration IS '执行耗时（毫秒）';
COMMENT ON COLUMN skill_test_history.error IS '错误信息';
COMMENT ON COLUMN skill_test_history.stack_trace IS '错误堆栈跟踪';
COMMENT ON COLUMN skill_test_history.tested_by IS '测试执行者';

-- ============================================
-- 4. 创建 skill_ai_suggestions 表（AI 建议）
-- ============================================

CREATE TABLE IF NOT EXISTS skill_ai_suggestions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    priority VARCHAR(20) NOT NULL,
    description TEXT NOT NULL,
    changes JSONB NOT NULL,
    user_rating INTEGER,
    applied BOOLEAN DEFAULT FALSE,
    applied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 外键约束
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_skill_ai_suggestions_skill_id'
    ) THEN
        ALTER TABLE skill_ai_suggestions 
        ADD CONSTRAINT fk_skill_ai_suggestions_skill_id 
        FOREIGN KEY (skill_id) REFERENCES skills_metadata(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 索引
CREATE INDEX IF NOT EXISTS idx_skill_ai_suggestions_skill ON skill_ai_suggestions(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_ai_suggestions_applied ON skill_ai_suggestions(applied);

-- 注释
COMMENT ON TABLE skill_ai_suggestions IS 'AI 改进建议表';
COMMENT ON COLUMN skill_ai_suggestions.id IS '建议唯一标识符';
COMMENT ON COLUMN skill_ai_suggestions.skill_id IS '技能 ID';
COMMENT ON COLUMN skill_ai_suggestions.type IS '建议类型（quality/error-handling/performance/security/documentation）';
COMMENT ON COLUMN skill_ai_suggestions.priority IS '优先级（high/medium/low）';
COMMENT ON COLUMN skill_ai_suggestions.description IS '建议描述';
COMMENT ON COLUMN skill_ai_suggestions.changes IS '建议的代码修改（JSONB）';
COMMENT ON COLUMN skill_ai_suggestions.user_rating IS '用户评分（1-5）';
COMMENT ON COLUMN skill_ai_suggestions.applied IS '是否已应用';
COMMENT ON COLUMN skill_ai_suggestions.applied_at IS '应用时间';

-- ============================================
-- 5. 创建 user_preferences 表（用户偏好）
-- ============================================

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id VARCHAR(255) PRIMARY KEY,
    favorite_skills TEXT[],
    recent_skills TEXT[],
    language VARCHAR(10) DEFAULT 'zh',
    theme VARCHAR(20) DEFAULT 'light',
    editor_settings JSONB,
    ai_learning_data JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 注释
COMMENT ON TABLE user_preferences IS '用户偏好设置表';
COMMENT ON COLUMN user_preferences.user_id IS '用户唯一标识符';
COMMENT ON COLUMN user_preferences.favorite_skills IS '收藏的技能 ID 数组';
COMMENT ON COLUMN user_preferences.recent_skills IS '最近使用的技能 ID 数组';
COMMENT ON COLUMN user_preferences.language IS '界面语言（zh/en）';
COMMENT ON COLUMN user_preferences.theme IS '界面主题（light/dark）';
COMMENT ON COLUMN user_preferences.editor_settings IS '编辑器设置（JSONB）';
COMMENT ON COLUMN user_preferences.ai_learning_data IS 'AI 学习数据（JSONB）';

-- ============================================
-- 6. 创建 skill_collaborations 表（协作记录）
-- ============================================

CREATE TABLE IF NOT EXISTS skill_collaborations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    action VARCHAR(50) NOT NULL,
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 外键约束
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_skill_collaborations_skill_id'
    ) THEN
        ALTER TABLE skill_collaborations 
        ADD CONSTRAINT fk_skill_collaborations_skill_id 
        FOREIGN KEY (skill_id) REFERENCES skills_metadata(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 索引
CREATE INDEX IF NOT EXISTS idx_skill_collaborations_skill ON skill_collaborations(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_collaborations_user ON skill_collaborations(user_id);
CREATE INDEX IF NOT EXISTS idx_skill_collaborations_created ON skill_collaborations(created_at DESC);

-- 注释
COMMENT ON TABLE skill_collaborations IS '技能协作记录表';
COMMENT ON COLUMN skill_collaborations.id IS '协作记录唯一标识符';
COMMENT ON COLUMN skill_collaborations.skill_id IS '技能 ID';
COMMENT ON COLUMN skill_collaborations.user_id IS '用户 ID';
COMMENT ON COLUMN skill_collaborations.user_name IS '用户名称';
COMMENT ON COLUMN skill_collaborations.action IS '操作类型（join/edit/save/leave）';
COMMENT ON COLUMN skill_collaborations.details IS '操作详情（JSONB）';

-- ============================================
-- 7. 创建触发器：自动更新 updated_at
-- ============================================

-- 创建更新时间戳函数（如果不存在）
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 为 skills_metadata 表创建触发器
DROP TRIGGER IF EXISTS update_skills_metadata_updated_at ON skills_metadata;
CREATE TRIGGER update_skills_metadata_updated_at
    BEFORE UPDATE ON skills_metadata
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 为 user_preferences 表创建触发器
DROP TRIGGER IF EXISTS update_user_preferences_updated_at ON user_preferences;
CREATE TRIGGER update_user_preferences_updated_at
    BEFORE UPDATE ON user_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 8. 数据迁移完成标记
-- ============================================

-- 记录迁移版本
DO $$
BEGIN
    -- 创建迁移版本表（如果不存在）
    CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(50) PRIMARY KEY,
        description TEXT,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- 插入迁移记录
    INSERT INTO schema_migrations (version, description)
    VALUES ('006', 'Skill 可视化管理系统 - 数据库 Schema 扩展')
    ON CONFLICT (version) DO NOTHING;
END $$;

-- 迁移完成
SELECT '✅ Skill 可视化管理系统数据库 Schema 扩展完成' AS status;
