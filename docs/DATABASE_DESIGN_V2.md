# 数据库设计文档 V2

> 更新日期：2026-02-03  
> 版本：2.0  
> 数据库：PostgreSQL 18.0 + LanceDB

## 概述

本系统采用混合数据库架构：
- **PostgreSQL**：存储结构化数据、元数据、会话状态
- **LanceDB**：存储向量嵌入，支持高性能相似度搜索

## 一、知识库模块

### 1.1 知识库表 (knowledge_datasets)

存储知识库的基本信息和配置。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PRIMARY KEY | 知识库唯一标识 |
| name | VARCHAR(255) | NOT NULL | 知识库名称 |
| description | TEXT | | 知识库描述 |
| owner_id | UUID | NOT NULL | 所有者 ID |
| access_level | access_level_enum | NOT NULL, DEFAULT 'private' | 访问级别 |
| indexing_config | JSONB | NOT NULL, DEFAULT '{}' | 索引配置 |
| metadata | JSONB | DEFAULT '{}' | 元数据 |
| document_count | INTEGER | DEFAULT 0 | 文档数量 |
| total_size | BIGINT | DEFAULT 0 | 总大小（字节）|
| created_at | TIMESTAMPTZ | DEFAULT now() | 创建时间 |
| updated_at | TIMESTAMPTZ | DEFAULT now() | 更新时间 |

**索引：**
- `idx_datasets_name` (name)
- `idx_datasets_access` (access_level)
- `idx_datasets_created` (created_at)

**约束：**
- `check_name_not_empty`: name 不能为空
- `check_document_count_positive`: document_count >= 0
- `check_total_size_positive`: total_size >= 0

**触发器：**
- `update_datasets_updated_at`: 自动更新 updated_at

**indexing_config 结构：**
```json
{
  "chunkSize": 512,
  "chunkOverlap": 50,
  "enableVector": true,
  "enablePageIndex": true,
  "vectorModel": "bge-m3"
}
```

### 1.2 文档表 (knowledge_documents)

存储上传的文档信息。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PRIMARY KEY | 文档唯一标识 |
| dataset_id | UUID | NOT NULL, FK | 所属知识库 ID |
| filename | VARCHAR(500) | NOT NULL | 存储文件名 |
| original_filename | VARCHAR(500) | NOT NULL | 原始文件名 |
| file_type | VARCHAR(50) | NOT NULL | 文件类型 (pdf, md, txt 等) |
| file_size | BIGINT | NOT NULL | 文件大小（字节）|
| content_hash | VARCHAR(64) | NOT NULL | 内容哈希 (SHA-256) |
| processing_status | processing_status_enum | NOT NULL, DEFAULT 'pending' | 处理状态 |
| processing_error | TEXT | | 处理错误信息 |
| metadata | JSONB | DEFAULT '{}' | 元数据 |
| extracted_metadata | JSONB | DEFAULT '{}' | 提取的元数据 |
| chunk_count | INTEGER | DEFAULT 0 | 文档块数量 |
| created_at | TIMESTAMPTZ | DEFAULT now() | 创建时间 |
| processed_at | TIMESTAMPTZ | | 处理完成时间 |

**索引：**
- `idx_documents_type` (file_type)
- `idx_documents_hash` (content_hash)
- `idx_documents_created` (created_at)
- `unique_content_per_dataset` UNIQUE (dataset_id, content_hash)

**约束：**
- `check_file_size_positive`: file_size > 0
- `check_chunk_count_positive`: chunk_count >= 0
- `fk_dataset`: 外键关联 knowledge_datasets(id) ON DELETE CASCADE

**触发器：**
- `trigger_documents_statistics`: 自动更新知识库统计信息

**processing_status 枚举值：**
- `pending`: 待处理
- `processing`: 处理中
- `completed`: 已完成
- `failed`: 失败

**extracted_metadata 结构：**
```json
{
  "title": "文档标题",
  "language": "zh",
  "wordCount": 1000,
  "createdDate": "2026-02-03T14:01:32.641Z",
  "modifiedDate": "2026-02-03T14:01:32.641Z"
}
```

### 1.3 文档块表 (document_chunks)

存储文档分块后的内容。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PRIMARY KEY | 块唯一标识 |
| document_id | UUID | NOT NULL, FK | 所属文档 ID |
| chunk_index | INTEGER | NOT NULL | 块索引（从 0 开始）|
| content | TEXT | NOT NULL | 块内容 |
| content_hash | VARCHAR(64) | NOT NULL | 内容哈希 |
| start_offset | INTEGER | NOT NULL | 起始偏移量 |
| end_offset | INTEGER | NOT NULL | 结束偏移量 |
| chunk_type | chunk_type_enum | NOT NULL, DEFAULT 'text' | 块类型 |
| metadata | JSONB | DEFAULT '{}' | 元数据 |
| token_count | INTEGER | | Token 数量 |
| created_at | TIMESTAMPTZ | DEFAULT now() | 创建时间 |

**索引：**
- `idx_chunks_document` (document_id)
- `idx_chunks_index` (chunk_index)
- `idx_chunks_type` (chunk_type)
- `idx_chunks_hash` (content_hash)
- `idx_chunks_content_fts` GIN (to_tsvector('english', content))
- `unique_chunk_per_document` UNIQUE (document_id, chunk_index)

**约束：**
- `check_chunk_index_positive`: chunk_index >= 0
- `check_offsets_valid`: start_offset >= 0 AND end_offset > start_offset
- `check_token_count_positive`: token_count IS NULL OR token_count > 0
- `fk_document`: 外键关联 knowledge_documents(id) ON DELETE CASCADE

**chunk_type 枚举值：**
- `text`: 普通文本
- `header`: 标题
- `list`: 列表
- `table`: 表格
- `code`: 代码块

**metadata 结构示例：**
```json
{
  "sectionLevel": 2,
  "sectionTitle": "第一章：介绍"
}
```

### 1.4 PageIndex 表 (page_index_entries)

存储文档的结构化索引，用于快速导航和检索。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PRIMARY KEY | 索引条目唯一标识 |
| document_id | UUID | NOT NULL, FK | 所属文档 ID |
| chunk_id | UUID | FK | 关联的文档块 ID |
| section_path | TEXT[] | NOT NULL | 章节路径数组 |
| content | TEXT | NOT NULL | 章节内容 |
| structure_type | structure_type_enum | NOT NULL | 结构类型 |
| semantic_tags | TEXT[] | DEFAULT '{}' | 语义标签 |
| relationships | JSONB | DEFAULT '{}' | 关系数据 |
| metadata | JSONB | DEFAULT '{}' | 元数据 |
| created_at | TIMESTAMPTZ | DEFAULT now() | 创建时间 |

**索引：**
- `idx_pageindex_document` (document_id)
- `idx_pageindex_chunk` (chunk_id)
- `idx_pageindex_structure` (structure_type)
- `idx_pageindex_path` GIN (section_path)
- `idx_pageindex_tags` GIN (semantic_tags)
- `idx_pageindex_content` GIN (to_tsvector('english', content))

**约束：**
- `fk_document`: 外键关联 knowledge_documents(id) ON DELETE CASCADE
- `fk_chunk`: 外键关联 document_chunks(id) ON DELETE CASCADE

**structure_type 枚举值：**
- `section`: 章节
- `heading`: 标题
- `paragraph`: 段落
- `list`: 列表
- `table`: 表格

**section_path 示例：**
```json
["第一章：介绍", "1.1 背景"]
```

## 二、向量存储 (LanceDB)

### 2.1 向量表 (knowledge_embeddings)

存储文档块的向量嵌入，用于相似度搜索。

| 字段 | 类型 | 说明 |
|------|------|------|
| chunk_id | STRING | 文档块 ID (UUID) |
| document_id | STRING | 文档 ID (UUID) |
| dataset_id | STRING | 知识库 ID (UUID) |
| content | STRING | 文档块内容 |
| vector | FLOAT[1024] | 向量嵌入 (bge-m3 维度) |
| model | STRING | 嵌入模型名称 |
| created_at | TIMESTAMP | 创建时间戳 |

**特点：**
- 使用 LanceDB 的列式存储
- 支持高性能的向量相似度搜索
- 自动索引优化
- 支持按 dataset_id 过滤

## 三、会话管理模块

### 3.1 Checkpoint Blobs 表 (checkpoint_blobs)

存储 LangGraph 会话状态（LangGraph v1.0 格式）。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| thread_id | TEXT | PRIMARY KEY (组合) | 会话线程 ID |
| checkpoint_ns | TEXT | PRIMARY KEY (组合), DEFAULT '' | Checkpoint 命名空间 |
| channel | TEXT | PRIMARY KEY (组合) | 通道名称 |
| version | TEXT | PRIMARY KEY (组合) | 版本号 |
| type | TEXT | NOT NULL | 数据类型 |
| blob | BYTEA | | 序列化的状态数据 |

**索引：**
- 主键：(thread_id, checkpoint_ns, channel, version)

**channel 类型：**
- `messages`: 对话消息
- `__start__`: 起始状态
- `next`: 下一步状态
- `branch:to:*`: 分支状态

### 3.2 Checkpoint Migrations 表 (checkpoint_migrations)

记录 Checkpoint 表结构的迁移版本。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| v | INTEGER | PRIMARY KEY | 迁移版本号 |

**当前版本：** v4

### 3.3 分布式锁表 (distributed_locks)

用于多节点环境下的会话并发控制。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| lock_key | VARCHAR(255) | PRIMARY KEY | 锁的键（通常是 thread_id）|
| lock_token | VARCHAR(255) | NOT NULL | 锁令牌（用于验证持有者）|
| acquired_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | 锁获取时间 |
| expires_at | TIMESTAMPTZ | NOT NULL | 锁过期时间 |
| owner_node | VARCHAR(255) | | 持有锁的节点标识 |
| metadata | JSONB | DEFAULT '{}' | 锁的元数据 |

**索引：**
- `idx_distributed_locks_expires_at` (expires_at)
- `idx_distributed_locks_owner_node` (owner_node)

**特点：**
- 支持自动过期清理
- 防止会话并发冲突
- 支持集群环境

## 四、技能管理模块

### 4.1 技能元数据表 (skills_metadata)

存储技能的元数据信息，用于缓存和快速查询。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | VARCHAR(255) | PRIMARY KEY | 技能唯一标识符 |
| name | VARCHAR(255) | NOT NULL | 技能名称 |
| description | TEXT | | 技能描述 |
| metadata | JSONB | | 技能元数据 (JSONB) |
| script_path | TEXT | | 技能脚本路径 |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | 更新时间 |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | 创建时间 |

**索引：**
- `idx_skills_metadata_name` (name)
- `idx_skills_metadata_updated_at` (updated_at DESC)

**metadata 结构示例：**
```json
{
  "version": "1.0.0",
  "author": "system",
  "tags": ["database", "query"],
  "parameters": {
    "action": {
      "type": "string",
      "required": true,
      "enum": ["list", "get", "create"]
    }
  }
}
```

## 五、追踪和监控模块

### 5.1 追踪事件表 (trace_events)

存储 Agent 执行过程的追踪事件。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PRIMARY KEY | 事件唯一标识 |
| run_id | VARCHAR(255) | NOT NULL | 运行 ID |
| parent_run_id | VARCHAR(255) | | 父运行 ID |
| type | VARCHAR(50) | NOT NULL | 事件类型 |
| timestamp | TIMESTAMPTZ | NOT NULL, DEFAULT now() | 事件时间戳 |
| duration | INTEGER | | 执行时长（毫秒）|
| name | VARCHAR(255) | | 节点/工具名称 |
| input | JSONB | | 输入数据 (JSONB) |
| output | JSONB | | 输出数据 (JSONB) |
| token_usage | JSONB | | Token 使用情况 (JSONB) |
| error | TEXT | | 错误信息 |
| metadata | JSONB | DEFAULT '{}' | 元数据 |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | 创建时间 |

**索引：**
- `idx_trace_events_run_id` (run_id)
- `idx_trace_events_parent_run_id` (parent_run_id)
- `idx_trace_events_type` (type)
- `idx_trace_events_timestamp` (timestamp DESC)
- `idx_trace_events_created_at` (created_at DESC)

**事件类型：**
- `graph_start`: 图开始执行
- `graph_end`: 图执行结束
- `llm_start`: LLM 调用开始
- `llm_end`: LLM 调用结束
- `tool_start`: 工具调用开始
- `tool_end`: 工具调用结束
- `node_start`: 节点开始执行
- `node_end`: 节点执行结束

**token_usage 结构：**
```json
{
  "prompt_tokens": 100,
  "completion_tokens": 50,
  "total_tokens": 150
}
```

## 六、数据关系图

```
knowledge_datasets (知识库)
    ↓ (1:N)
knowledge_documents (文档)
    ↓ (1:N)
document_chunks (文档块)
    ↓ (1:1)
page_index_entries (PageIndex)

document_chunks (文档块)
    ↓ (1:1)
LanceDB: knowledge_embeddings (向量)

checkpoint_blobs (会话状态)
    ← (锁定)
distributed_locks (分布式锁)

trace_events (追踪事件)
    ← (关联)
skills_metadata (技能元数据)
```

## 七、性能优化

### 7.1 索引策略

1. **知识库模块**
   - 文档内容使用全文搜索索引 (GIN)
   - 向量搜索使用 LanceDB 的原生索引
   - PageIndex 使用数组和全文索引

2. **会话管理**
   - 组合主键优化查询性能
   - 过期时间索引支持自动清理

3. **追踪监控**
   - 时间戳降序索引支持最新记录查询
   - run_id 索引支持追踪链路查询

### 7.2 分区策略

- `trace_events` 表可按月分区（未来优化）
- 旧数据可归档到对象存储

### 7.3 清理策略

1. **会话数据**
   - 默认 TTL: 30 分钟
   - 定时清理任务: 每 5 分钟

2. **追踪数据**
   - 保留期: 30 天
   - 归档策略: 压缩存储

3. **分布式锁**
   - 自动过期清理
   - 清理间隔: 1 分钟

## 八、数据迁移

### 8.1 迁移文件位置

- Agent Service: `packages/agent-service/migrations/`
- Knowledge Service: `packages/knowledge-service/migrations/`

### 8.2 迁移执行

```bash
# Agent Service
cd packages/agent-service
bun run scripts/migrate.ts

# Knowledge Service
cd packages/knowledge-service
bun run scripts/migrate.ts
```

### 8.3 回滚策略

每个迁移文件都有对应的回滚文件：
- `001_create_xxx.sql` - 正向迁移
- `001_rollback_xxx.sql` - 回滚迁移

## 九、备份和恢复

### 9.1 PostgreSQL 备份

```bash
# 完整备份
cd database
./backup.sh

# 恢复
./restore.sh
```

### 9.2 LanceDB 备份

```bash
# 备份向量数据
cp -r packages/knowledge-service/data/lancedb \
     packages/knowledge-service/data/lancedb.backup-$(date +%Y%m%d-%H%M%S)
```

## 十、监控指标

### 10.1 数据库指标

- 连接池使用率
- 查询响应时间
- 慢查询日志
- 表大小和增长率

### 10.2 向量库指标

- 向量数量
- 搜索延迟
- 索引大小
- 内存使用

### 10.3 会话指标

- 活跃会话数
- 会话平均时长
- 锁等待时间
- 清理任务执行情况

## 十一、安全考虑

### 11.1 数据加密

- 传输加密: TLS/SSL
- 静态加密: 可选（生产环境推荐）

### 11.2 访问控制

- 数据库用户权限最小化
- 应用层访问控制
- API 认证和授权

### 11.3 数据隔离

- 多租户通过 dataset_id 隔离
- 会话数据通过 thread_id 隔离
- 向量数据通过 dataset_id 过滤

## 十二、附录

### 12.1 枚举类型定义

```sql
-- 访问级别
CREATE TYPE access_level_enum AS ENUM ('private', 'public', 'shared');

-- 处理状态
CREATE TYPE processing_status_enum AS ENUM ('pending', 'processing', 'completed', 'failed');

-- 块类型
CREATE TYPE chunk_type_enum AS ENUM ('text', 'header', 'list', 'table', 'code');

-- 结构类型
CREATE TYPE structure_type_enum AS ENUM ('section', 'heading', 'paragraph', 'list', 'table');
```

### 12.2 常用查询示例

```sql
-- 查询知识库统计
SELECT 
    d.id,
    d.name,
    d.document_count,
    d.total_size,
    COUNT(DISTINCT doc.id) as actual_doc_count
FROM knowledge_datasets d
LEFT JOIN knowledge_documents doc ON doc.dataset_id = d.id
GROUP BY d.id;

-- 查询文档处理状态
SELECT 
    processing_status,
    COUNT(*) as count
FROM knowledge_documents
GROUP BY processing_status;

-- 查询活跃会话
SELECT 
    COUNT(DISTINCT thread_id) as active_sessions
FROM checkpoint_blobs;

-- 查询追踪事件统计
SELECT 
    type,
    COUNT(*) as count,
    AVG(duration) as avg_duration_ms
FROM trace_events
WHERE timestamp > NOW() - INTERVAL '1 hour'
GROUP BY type
ORDER BY count DESC;
```

---

**文档维护者：** 系统架构团队  
**最后更新：** 2026-02-03  
**版本历史：**
- V2.0 (2026-02-03): 更新为最新数据库结构，添加 LanceDB 说明
- V1.0 (2025-12-27): 初始版本
