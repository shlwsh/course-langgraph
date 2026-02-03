-- 分布式锁表
-- 用于实现 thread_id 级别的并发控制，防止多节点同时处理同一会话

CREATE TABLE IF NOT EXISTS distributed_locks (
    lock_key VARCHAR(255) PRIMARY KEY,
    lock_token VARCHAR(255) NOT NULL,
    acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    owner_node VARCHAR(255),
    metadata JSONB DEFAULT '{}'
);

-- 索引用于清理过期锁
CREATE INDEX IF NOT EXISTS idx_distributed_locks_expires_at ON distributed_locks(expires_at);
CREATE INDEX IF NOT EXISTS idx_distributed_locks_owner_node ON distributed_locks(owner_node);

-- 注释
COMMENT ON TABLE distributed_locks IS '分布式锁表';
COMMENT ON COLUMN distributed_locks.lock_key IS '锁的键（通常是 thread_id）';
COMMENT ON COLUMN distributed_locks.lock_token IS '锁令牌（用于验证锁的持有者）';
COMMENT ON COLUMN distributed_locks.acquired_at IS '锁获取时间';
COMMENT ON COLUMN distributed_locks.expires_at IS '锁过期时间';
COMMENT ON COLUMN distributed_locks.owner_node IS '持有锁的节点标识';
COMMENT ON COLUMN distributed_locks.metadata IS '锁的元数据';
