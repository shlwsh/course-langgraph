# 文档结构化处理系统 - 数据库设计文档

> **版本**: 2.0.0  
> **更新日期**: 2026-02-05  
> **状态**: 已实现

## 概述

本文档描述文档结构化处理与精准检索系统的数据库架构设计，包括新增的表结构、字段扩展和索引优化。

## 目录

- [1. 数据库架构](#1-数据库架构)
- [2. 核心表结构](#2-核心表结构)
- [3. 表关系图](#3-表关系图)
- [4. 索引设计](#4-索引设计)
- [5. 数据迁移](#5-数据迁移)

---

## 1. 数据库架构

### 1.1 技术栈

- **主数据库**: PostgreSQL 14+
- **向量数据库**: LanceDB
- **扩展功能**: 
  - `pg_trgm`: 全文检索
  - `btree_gin`: GIN 索引优化

### 1.2 设计原则

1. **数据完整性**: 使用外键约束确保引用完整性
2. **查询性能**: 合理使用索引优化查询速度
3. **可扩展性**: 使用 JSONB 存储灵活的元数据
4. **数据一致性**: 使用事务确保原子性操作

---

## 2. 核心表结构

### 2.1 pageindex_raw 表

存储文档每页的原始 OCR 文本，用于后续的结构化处理。

```sql
CREATE TABLE IF NOT EXISTS pageindex_raw (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- 唯一约束：每个文档的每页只能有一条记录
    CONSTRAINT unique_document_page UNIQUE (document_id, page_number)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_document 
    ON pageindex_raw(document_id);
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_document_page 
    ON pageindex_raw(document_id, page_number);
CREATE INDEX IF NOT EXISTS idx_pageindex_raw_hash 
    ON pageindex_raw(content_hash);
```

**字段说明**:
- `id`: 主键，UUID 类型
- `document_id`: 关联的文档 ID
- `page_number`: 页码（从 1 开始）
- `content`: 页面原始文本内容
- `content_hash`: 内容哈希值，用于检测变更
- `created_at`: 创建时间

**使用场景**:
- OCR 文本提取后立即存储
- 支持部分恢复和重新处理
- 内容变更检测

---

### 2.2 knowledge_documents 表扩展

在现有的 `knowledge_documents` 表中添加验证相关字段。

```sql
-- 添加验证状态字段
ALTER TABLE knowledge_documents 
ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'pending';

-- 添加验证结果字段（JSONB 格式）
ALTER TABLE knowledge_documents 
ADD COLUMN IF NOT EXISTS verification_result JSONB;

-- 添加索引
CREATE INDEX IF NOT EXISTS idx_documents_verification_status 
    ON knowledge_documents(verification_status);
```

**新增字段说明**:
- `verification_status`: 验证状态
  - `pending`: 待验证
  - `verified`: 已验证通过
  - `failed`: 验证失败
- `verification_result`: 验证结果详情（JSON 格式）
  ```json
  {
    "status": "passed",
    "score": 8,
    "total": 10,
    "checks": [
      {
        "name": "Markdown 文件验证",
        "status": "passed",
        "details": {...}
      }
    ],
    "timestamp": "2026-02-05T10:00:00Z"
  }
  ```

---

### 2.3 document_chunks 表扩展

在现有的 `document_chunks` 表中添加页面引用和元数据字段。

```sql
-- 添加页面引用数组字段
ALTER TABLE document_chunks 
ADD COLUMN IF NOT EXISTS page_references INTEGER[] DEFAULT '{}';

-- 添加分片元数据字段
ALTER TABLE document_chunks 
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';

-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_chunks_page_references 
    ON document_chunks USING GIN (page_references);

-- 创建 GIN 索引支持 JSONB 查询
CREATE INDEX IF NOT EXISTS idx_chunks_metadata 
    ON document_chunks USING GIN (metadata);
```

**新增字段说明**:
- `page_references`: 页面引用数组，记录分片内容来源的页码
  - 示例: `{1, 2, 3}` 表示该分片内容来自第 1、2、3 页
- `metadata`: 分片元数据（JSON 格式）
  ```json
  {
    "chunkType": "text",
    "semanticTags": ["技术", "架构", "设计"],
    "parentSection": "系统架构",
    "titleLevel": 2,
    "titleText": "数据库设计"
  }
  ```

**元数据字段说明**:
- `chunkType`: 分片类型（text, table, list, code, header）
- `semanticTags`: 语义标签数组
- `parentSection`: 所属章节
- `titleLevel`: 标题层级（如果是标题）
- `titleText`: 标题文本（如果是标题）

---

### 2.4 page_index_entries 表扩展

在现有的 `page_index_entries` 表中添加页面引用字段。

```sql
-- 添加页面引用数组字段
ALTER TABLE page_index_entries 
ADD COLUMN IF NOT EXISTS page_references INTEGER[] DEFAULT '{}';

-- 创建 GIN 索引支持数组查询
CREATE INDEX IF NOT EXISTS idx_pageindex_page_references 
    ON page_index_entries USING GIN (page_references);
```

**新增字段说明**:
- `page_references`: 页面引用数组，记录 PageIndex 条目对应的页码

---

## 3. 表关系图

```
┌─────────────────────────┐
│  knowledge_documents    │
│  ─────────────────────  │
│  id (PK)                │
│  dataset_id (FK)        │
│  filename               │
│  processing_status      │
│  verification_status ◄──┼── 新增
│  verification_result ◄──┼── 新增
│  created_at             │
└────────┬────────────────┘
         │
         │ 1:N
         │
    ┌────┴─────────────────────────────────┐
    │                                      │
    │                                      │
┌───▼──────────────────┐      ┌───────────▼──────────────┐
│  pageindex_raw       │      │  document_chunks         │
│  ──────────────────  │      │  ──────────────────────  │
│  id (PK)             │      │  id (PK)                 │
│  document_id (FK)    │      │  document_id (FK)        │
│  page_number         │      │  content                 │
│  content             │      │  page_references ◄───────┼── 新增
│  content_hash        │      │  metadata ◄──────────────┼── 新增
│  created_at          │      │  created_at              │
└──────────────────────┘      └──────────┬───────────────┘
                                         │
                                         │ 1:1
                                         │
                              ┌──────────▼───────────────┐
                              │  chunk_embeddings        │
                              │  ──────────────────────  │
                              │  id (PK)                 │
                              │  chunk_id (FK)           │
                              │  embedding (vector)      │
                              │  created_at              │
                              └──────────────────────────┘

┌─────────────────────────┐
│  page_index_entries     │
│  ─────────────────────  │
│  id (PK)                │
│  document_id (FK)       │
│  section_path           │
│  content                │
│  structure_type         │
│  semantic_tags          │
│  page_references ◄──────┼── 新增
│  created_at             │
└─────────────────────────┘
```

---

## 4. 索引设计

### 4.1 性能优化索引

```sql
-- pageindex_raw 表索引
CREATE INDEX idx_pageindex_raw_document ON pageindex_raw(document_id);
CREATE INDEX idx_pageindex_raw_document_page ON pageindex_raw(document_id, page_number);
CREATE INDEX idx_pageindex_raw_hash ON pageindex_raw(content_hash);

-- knowledge_documents 表索引
CREATE INDEX idx_documents_verification_status ON knowledge_documents(verification_status);
CREATE INDEX idx_documents_processing_status ON knowledge_documents(processing_status);
CREATE INDEX idx_documents_dataset_status ON knowledge_documents(dataset_id, processing_status);

-- document_chunks 表索引
CREATE INDEX idx_chunks_page_references ON document_chunks USING GIN (page_references);
CREATE INDEX idx_chunks_metadata ON document_chunks USING GIN (metadata);
CREATE INDEX idx_chunks_document ON document_chunks(document_id);

-- page_index_entries 表索引
CREATE INDEX idx_pageindex_page_references ON page_index_entries USING GIN (page_references);
CREATE INDEX idx_pageindex_document ON page_index_entries(document_id);
CREATE INDEX idx_pageindex_semantic_tags ON page_index_entries USING GIN (semantic_tags);
```

### 4.2 索引使用场景

| 索引名称 | 使用场景 | 查询类型 |
|---------|---------|---------|
| `idx_pageindex_raw_document` | 查询文档的所有页面 | `WHERE document_id = ?` |
| `idx_pageindex_raw_document_page` | 查询特定页面 | `WHERE document_id = ? AND page_number = ?` |
| `idx_chunks_page_references` | 按页码查询分片 | `WHERE ? = ANY(page_references)` |
| `idx_chunks_metadata` | 按元数据查询分片 | `WHERE metadata @> ?` |
| `idx_pageindex_page_references` | 按页码查询 PageIndex | `WHERE ? = ANY(page_references)` |
| `idx_documents_verification_status` | 按验证状态过滤文档 | `WHERE verification_status = ?` |

---

## 5. 数据迁移

### 5.1 迁移脚本

迁移脚本位于: `packages/knowledge-service/migrations/006_add_structured_processing_support.sql`

```sql
-- 执行迁移
psql -U postgres -d personnel_db -f 006_add_structured_processing_support.sql
```

### 5.2 回滚脚本

回滚脚本位于: `packages/knowledge-service/migrations/006_rollback_structured_processing_support.sql`

```sql
-- 执行回滚
psql -U postgres -d personnel_db -f 006_rollback_structured_processing_support.sql
```

### 5.3 迁移验证

使用测试脚本验证迁移是否成功:

```bash
bun run packages/knowledge-service/migrations/test-migration.ts
```

验证内容:
- ✓ pageindex_raw 表是否创建
- ✓ 字段是否正确添加
- ✓ 索引是否创建
- ✓ 约束是否生效

---

## 6. 查询示例

### 6.1 查询文档的所有页面

```sql
SELECT page_number, content, content_hash
FROM pageindex_raw
WHERE document_id = 'xxx-xxx-xxx'
ORDER BY page_number;
```

### 6.2 查询包含特定页面的分片

```sql
SELECT id, content, page_references
FROM document_chunks
WHERE document_id = 'xxx-xxx-xxx'
  AND 5 = ANY(page_references);
```

### 6.3 查询特定类型的分片

```sql
SELECT id, content, metadata
FROM document_chunks
WHERE document_id = 'xxx-xxx-xxx'
  AND metadata->>'chunkType' = 'table';
```

### 6.4 查询验证失败的文档

```sql
SELECT id, filename, verification_status, verification_result
FROM knowledge_documents
WHERE verification_status = 'failed'
ORDER BY created_at DESC;
```

### 6.5 查询包含特定语义标签的 PageIndex

```sql
SELECT id, content, semantic_tags, page_references
FROM page_index_entries
WHERE document_id = 'xxx-xxx-xxx'
  AND semantic_tags @> ARRAY['技术', '架构'];
```

---

## 7. 性能考虑

### 7.1 批量操作

- **PageIndex 条目插入**: 当条目数 > 1000 时，使用批量插入（每批 100 条）
- **向量嵌入生成**: 每批处理 10 个分片
- **数据库查询**: 使用连接池，最大连接数 20

### 7.2 查询优化

- 使用 GIN 索引加速数组和 JSONB 查询
- 使用复合索引优化多条件查询
- 使用 EXPLAIN ANALYZE 分析慢查询

### 7.3 存储优化

- 使用 `content_hash` 避免重复存储
- 定期清理过期的 `pageindex_raw` 数据
- 使用 JSONB 而非 JSON 提升查询性能

---

## 8. 数据完整性

### 8.1 外键约束

```sql
-- pageindex_raw 表
ALTER TABLE pageindex_raw
ADD CONSTRAINT fk_pageindex_raw_document
FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE;

-- document_chunks 表
ALTER TABLE document_chunks
ADD CONSTRAINT fk_chunks_document
FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE;

-- page_index_entries 表
ALTER TABLE page_index_entries
ADD CONSTRAINT fk_pageindex_document
FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE;
```

### 8.2 唯一约束

```sql
-- pageindex_raw 表：每个文档的每页只能有一条记录
ALTER TABLE pageindex_raw
ADD CONSTRAINT unique_document_page UNIQUE (document_id, page_number);
```

### 8.3 检查约束

```sql
-- page_number 必须大于 0
ALTER TABLE pageindex_raw
ADD CONSTRAINT check_page_number_positive CHECK (page_number > 0);

-- verification_status 只能是指定值
ALTER TABLE knowledge_documents
ADD CONSTRAINT check_verification_status 
CHECK (verification_status IN ('pending', 'verified', 'failed'));
```

---

## 9. 监控与维护

### 9.1 表大小监控

```sql
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('pageindex_raw', 'document_chunks', 'page_index_entries')
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

### 9.2 索引使用情况

```sql
SELECT 
    schemaname,
    tablename,
    indexname,
    idx_scan,
    idx_tup_read,
    idx_tup_fetch
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY idx_scan DESC;
```

### 9.3 定期维护

```sql
-- 更新统计信息
ANALYZE pageindex_raw;
ANALYZE document_chunks;
ANALYZE page_index_entries;

-- 清理死元组
VACUUM ANALYZE pageindex_raw;
VACUUM ANALYZE document_chunks;
VACUUM ANALYZE page_index_entries;
```

---

## 10. 相关文档

- [技术架构文档](./ARCHITECTURE_STRUCTURED_PROCESSING.md)
- [API 文档](./API_STRUCTURED_PROCESSING.md)
- [使用指南](./GUIDE_STRUCTURED_PROCESSING.md)
- [数据库快速参考](./DATABASE_QUICK_REFERENCE.md)

---

## 更新日志

### v2.0.0 (2026-02-05)
- ✅ 新增 `pageindex_raw` 表
- ✅ 扩展 `knowledge_documents` 表（验证字段）
- ✅ 扩展 `document_chunks` 表（页面引用和元数据）
- ✅ 扩展 `page_index_entries` 表（页面引用）
- ✅ 添加 GIN 索引支持数组和 JSONB 查询
- ✅ 完善外键约束和唯一约束
