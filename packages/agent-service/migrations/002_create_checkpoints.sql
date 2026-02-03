-- LangGraph Checkpointer 表结构
-- PostgresSaver v1.0.0 需要以下 4 个表

-- 表 1: checkpoint_migrations (v0)
CREATE TABLE IF NOT EXISTS checkpoint_migrations (
    v INTEGER PRIMARY KEY
);

-- 表 2: checkpoints (v1) - 主检查点表
CREATE TABLE IF NOT EXISTS checkpoints (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    checkpoint_id TEXT NOT NULL,
    parent_checkpoint_id TEXT,
    type TEXT,
    checkpoint JSONB NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}',
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

-- 表 3: checkpoint_blobs (v2) - 存储二进制数据
CREATE TABLE IF NOT EXISTS checkpoint_blobs (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL,
    version TEXT NOT NULL,
    type TEXT NOT NULL,
    blob BYTEA,
    PRIMARY KEY (thread_id, checkpoint_ns, channel, version)
);

-- 表 4: checkpoint_writes (v3) - 检查点写入记录
CREATE TABLE IF NOT EXISTS checkpoint_writes (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    checkpoint_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    idx INTEGER NOT NULL,
    channel TEXT NOT NULL,
    type TEXT,
    blob BYTEA NOT NULL,
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

-- v4: 修改 checkpoint_blobs.blob 列为可空
ALTER TABLE checkpoint_blobs ALTER COLUMN blob DROP NOT NULL;

-- 索引优化查询性能
CREATE INDEX IF NOT EXISTS idx_checkpoints_thread_id ON checkpoints(thread_id);
CREATE INDEX IF NOT EXISTS idx_checkpoint_blobs_thread_id ON checkpoint_blobs(thread_id);
CREATE INDEX IF NOT EXISTS idx_checkpoint_writes_thread_id ON checkpoint_writes(thread_id);

-- 注释
COMMENT ON TABLE checkpoints IS 'LangGraph 主检查点表';
COMMENT ON TABLE checkpoint_blobs IS 'LangGraph 二进制数据存储表';
COMMENT ON TABLE checkpoint_writes IS 'LangGraph 检查点写入记录表';
COMMENT ON TABLE checkpoint_migrations IS 'LangGraph 迁移版本跟踪表';
