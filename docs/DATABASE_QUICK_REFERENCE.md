# 数据库快速参考

> 快速查询常用表结构和关系

## 核心表概览

### 知识库模块

| 表名 | 用途 | 主要字段 |
|------|------|---------|
| knowledge_datasets | 知识库 | id, name, indexing_config |
| knowledge_documents | 文档 | id, dataset_id, processing_status |
| document_chunks | 文档块 | id, document_id, content, chunk_index |
| page_index_entries | 结构索引 | id, document_id, section_path |

### 向量存储 (LanceDB)

| 表名 | 用途 | 主要字段 |
|------|------|---------|
| knowledge_embeddings | 向量嵌入 | chunk_id, vector[1024], dataset_id |

### 会话管理

| 表名 | 用途 | 主要字段 |
|------|------|---------|
| checkpoint_blobs | 会话状态 | thread_id, channel, blob |
| distributed_locks | 分布式锁 | lock_key, lock_token, expires_at |

### 系统管理

| 表名 | 用途 | 主要字段 |
|------|------|---------|
| skills_metadata | 技能元数据 | id, name, metadata |
| trace_events | 追踪事件 | run_id, type, duration |

## 常用查询

### 知识库查询

```sql
-- 查看所有知识库
SELECT id, name, document_count, total_size 
FROM knowledge_datasets 
ORDER BY created_at DESC;

-- 查看知识库详情
SELECT 
    d.*,
    COUNT(doc.id) as actual_docs,
    SUM(doc.file_size) as actual_size
FROM knowledge_datasets d
LEFT JOIN knowledge_documents doc ON doc.dataset_id = d.id
WHERE d.id = 'your-dataset-id'
GROUP BY d.id;

-- 查看文档处理状态
SELECT 
    processing_status,
    COUNT(*) as count,
    SUM(file_size) as total_size
FROM knowledge_documents
WHERE dataset_id = 'your-dataset-id'
GROUP BY processing_status;
```

### 文档查询

```sql
-- 查看文档及其块数
SELECT 
    d.id,
    d.original_filename,
    d.processing_status,
    d.chunk_count,
    COUNT(c.id) as actual_chunks
FROM knowledge_documents d
LEFT JOIN document_chunks c ON c.document_id = d.id
WHERE d.dataset_id = 'your-dataset-id'
GROUP BY d.id;

-- 查看文档的 PageIndex
SELECT 
    section_path,
    structure_type,
    content
FROM page_index_entries
WHERE document_id = 'your-document-id'
ORDER BY created_at;
```

### 向量查询

```sql
-- 查看向量统计（需要在应用层调用 LanceDB）
-- 使用 lanceDBVectorStore.getStats(datasetId)
```

### 会话查询

```sql
-- 查看活跃会话数
SELECT COUNT(DISTINCT thread_id) as active_sessions
FROM checkpoint_blobs;

-- 查看会话详情
SELECT 
    thread_id,
    channel,
    version,
    type
FROM checkpoint_blobs
WHERE thread_id = 'your-thread-id'
ORDER BY version DESC;

-- 查看分布式锁
SELECT 
    lock_key,
    owner_node,
    acquired_at,
    expires_at
FROM distributed_locks
WHERE expires_at > NOW()
ORDER BY acquired_at DESC;
```

### 追踪查询

```sql
-- 查看最近的追踪事件
SELECT 
    run_id,
    type,
    name,
    duration,
    timestamp
FROM trace_events
ORDER BY timestamp DESC
LIMIT 20;

-- 查看事件类型统计
SELECT 
    type,
    COUNT(*) as count,
    AVG(duration) as avg_duration_ms,
    MAX(duration) as max_duration_ms
FROM trace_events
WHERE timestamp > NOW() - INTERVAL '1 hour'
GROUP BY type
ORDER BY count DESC;

-- 查看错误事件
SELECT 
    run_id,
    type,
    name,
    error,
    timestamp
FROM trace_events
WHERE error IS NOT NULL
ORDER BY timestamp DESC
LIMIT 10;
```

## 数据关系

```
知识库 (knowledge_datasets)
  └─ 文档 (knowledge_documents)
      ├─ 文档块 (document_chunks)
      │   ├─ 向量 (LanceDB: knowledge_embeddings)
      │   └─ PageIndex (page_index_entries)
      └─ PageIndex (page_index_entries)

会话 (checkpoint_blobs)
  └─ 锁 (distributed_locks)

技能 (skills_metadata)
  └─ 追踪 (trace_events)
```

## 清理操作

### 清理过期会话

```sql
-- 查看过期会话（超过 30 分钟无活动）
SELECT DISTINCT thread_id
FROM checkpoint_blobs
WHERE thread_id NOT IN (
    SELECT DISTINCT thread_id
    FROM checkpoint_blobs
    WHERE created_at > NOW() - INTERVAL '30 minutes'
);

-- 清理由应用层的定时任务自动执行
```

### 清理过期锁

```sql
-- 查看过期锁
SELECT * FROM distributed_locks
WHERE expires_at < NOW();

-- 删除过期锁
DELETE FROM distributed_locks
WHERE expires_at < NOW();
```

### 清理旧追踪数据

```sql
-- 查看旧追踪数据
SELECT COUNT(*) 
FROM trace_events
WHERE created_at < NOW() - INTERVAL '30 days';

-- 删除旧追踪数据
DELETE FROM trace_events
WHERE created_at < NOW() - INTERVAL '30 days';
```

## 性能监控

### 表大小查询

```sql
-- 查看所有表大小
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- 查看索引大小
SELECT 
    schemaname,
    tablename,
    indexname,
    pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY pg_relation_size(indexrelid) DESC;
```

### 慢查询监控

```sql
-- 启用慢查询日志（需要超级用户权限）
-- ALTER SYSTEM SET log_min_duration_statement = 1000; -- 1秒
-- SELECT pg_reload_conf();

-- 查看当前活动查询
SELECT 
    pid,
    usename,
    application_name,
    state,
    query,
    query_start
FROM pg_stat_activity
WHERE state != 'idle'
ORDER BY query_start;
```

## 备份命令

```bash
# PostgreSQL 完整备份
pg_dump -h localhost -U postgres -d personnel_db \
  -F c -f personnel_db_backup_$(date +%Y%m%d_%H%M%S).dump

# PostgreSQL SQL 格式备份
pg_dump -h localhost -U postgres -d personnel_db \
  -f personnel_db_backup_$(date +%Y%m%d_%H%M%S).sql

# LanceDB 备份
cp -r packages/knowledge-service/data/lancedb \
     packages/knowledge-service/data/lancedb.backup-$(date +%Y%m%d-%H%M%S)
```

## 恢复命令

```bash
# PostgreSQL 恢复（自定义格式）
pg_restore -h localhost -U postgres -d personnel_db \
  -c personnel_db_backup_20260203_100325.dump

# PostgreSQL 恢复（SQL 格式）
psql -h localhost -U postgres -d personnel_db \
  -f personnel_db_backup_20260203_100325.sql

# LanceDB 恢复
rm -rf packages/knowledge-service/data/lancedb
cp -r packages/knowledge-service/data/lancedb.backup-20260203-100325 \
     packages/knowledge-service/data/lancedb
```

## 环境变量

```bash
# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=personnel_db
DB_USER=postgres
DB_PASSWORD=postgres

# LanceDB
LANCEDB_PATH=./data/lancedb
LANCEDB_TABLE_NAME=knowledge_embeddings
VECTOR_DIMENSION=1024

# 会话管理
SESSION_TTL=1800000  # 30分钟（毫秒）
SESSION_CLEANUP_INTERVAL=300000  # 5分钟（毫秒）
```

---

**提示：** 更详细的信息请参考 [DATABASE_DESIGN_V2.md](./DATABASE_DESIGN_V2.md)
