-- LangGraph Checkpointer 表结构
-- 用于存储会话状态快照和检查点

-- 检查点表：存储状态快照
CREATE TABLE IF NOT EXISTS checkpoints (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    checkpoint_id TEXT NOT NULL,
    parent_checkpoint_id TEXT,
    type TEXT,
    checkpoint JSONB NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

-- 检查点写入表：存储状态写入记录
CREATE TABLE IF NOT EXISTS checkpoint_writes (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    checkpoint_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    idx INTEGER NOT NULL,
    channel TEXT NOT NULL,
    type TEXT,
    value JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

-- 索引优化查询性能
CREATE INDEX IF NOT EXISTS idx_checkpoints_thread_id ON checkpoints(thread_id);
CREATE INDEX IF NOT EXISTS idx_checkpoints_created_at ON checkpoints(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkpoint_writes_thread_id ON checkpoint_writes(thread_id);
CREATE INDEX IF NOT EXISTS idx_checkpoint_writes_checkpoint_id ON checkpoint_writes(checkpoint_id);

-- 注释
COMMENT ON TABLE checkpoints IS 'LangGraph 状态检查点表';
COMMENT ON TABLE checkpoint_writes IS 'LangGraph 检查点写入记录表';
COMMENT ON COLUMN checkpoints.thread_id IS '会话线程 ID';
COMMENT ON COLUMN checkpoints.checkpoint_id IS '检查点 ID';
COMMENT ON COLUMN checkpoints.checkpoint IS '检查点状态数据（JSONB）';
COMMENT ON COLUMN checkpoints.metadata IS '检查点元数据';
