-- 追踪事件表
-- 用于存储 LangGraph 执行过程中的追踪日志

CREATE TABLE IF NOT EXISTS trace_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id VARCHAR(255) NOT NULL,
    parent_run_id VARCHAR(255),
    type VARCHAR(50) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    duration INTEGER,
    name VARCHAR(255),
    input JSONB,
    output JSONB,
    token_usage JSONB,
    error TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 索引优化查询性能
CREATE INDEX IF NOT EXISTS idx_trace_events_run_id ON trace_events(run_id);
CREATE INDEX IF NOT EXISTS idx_trace_events_parent_run_id ON trace_events(parent_run_id);
CREATE INDEX IF NOT EXISTS idx_trace_events_type ON trace_events(type);
CREATE INDEX IF NOT EXISTS idx_trace_events_timestamp ON trace_events(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_trace_events_created_at ON trace_events(created_at DESC);

-- 注释
COMMENT ON TABLE trace_events IS 'LangGraph 追踪事件表';
COMMENT ON COLUMN trace_events.run_id IS '运行 ID';
COMMENT ON COLUMN trace_events.parent_run_id IS '父运行 ID';
COMMENT ON COLUMN trace_events.type IS '事件类型（graph_start, llm_start, tool_start 等）';
COMMENT ON COLUMN trace_events.timestamp IS '事件时间戳';
COMMENT ON COLUMN trace_events.duration IS '执行时长（毫秒）';
COMMENT ON COLUMN trace_events.name IS '节点/工具名称';
COMMENT ON COLUMN trace_events.input IS '输入数据（JSONB）';
COMMENT ON COLUMN trace_events.output IS '输出数据（JSONB）';
COMMENT ON COLUMN trace_events.token_usage IS 'Token 使用情况（JSONB）';
COMMENT ON COLUMN trace_events.error IS '错误信息';
COMMENT ON COLUMN trace_events.metadata IS '元数据';
