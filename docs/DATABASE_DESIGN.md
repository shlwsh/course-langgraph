# 数据库设计规范文档

> **版本**: 1.1.0  
> **最后更新**: 2026-02-08  
> **状态**: 强制执行 - 禁止随意变更表名和结构

## 目录

- [1. 概述](#1-概述)
- [2. 命名规范](#2-命名规范)
- [3. 知识库模块](#3-知识库模块)
- [4. Agent 模块](#4-agent-模块)
  - [4.5 Skill 管理子模块](#45-skills_metadata-技能元数据缓存)
- [5. 人员管理模块](#5-人员管理模块)
- [6. 系统管理模块](#6-系统管理模块)
- [7. 数据类型定义](#7-数据类型定义)
- [8. 迁移管理](#8-迁移管理)

---

## 1. 概述

### 1.1 设计原则

1. **表名不可随意变更** - 所有表名一经确定，必须通过正式的迁移脚本进行修改
2. **结构同步冥等性** - 所有数据库变更必须通过迁移脚本执行，确保多环境一致性
3. **外键约束** - 使用外键保证数据完整性，级联删除相关数据
4. **索引优化** - 为常用查询字段建立索引
5. **时间戳** - 所有表必须包含 `created_at`，重要表包含 `updated_at`
6. **UUID 主键** - 核心业务表使用 UUID 作为主键
7. **JSONB 扩展** - 使用 JSONB 存储灵活的元数据和配置

### 1.2 数据库信息

- **数据库名称**: `personnel_db`
- **数据库类型**: PostgreSQL 14+
- **字符集**: UTF-8
- **时区**: Asia/Shanghai (UTC+8)

---

## 2. 命名规范

### 2.1 表命名规范

| 模块 | 前缀 | 示例 |
|------|------|------|
| 知识库 | `knowledge_` | `knowledge_datasets`, `knowledge_documents` |
| 文档处理 | `document_` | `document_chunks`, `document_embeddings` |
| Agent | `bun_agent_` | `bun_agent_runs`, `bun_agent_checkpoints` |
| 会话 | `bun_` | `bun_sessions`, `bun_messages` |
| Skill 管理 | `skill_` | `skill_versions`, `skill_test_history` |
| 系统 | `sys_` | `sys_user`, `sys_role` |
| 业务 | 无前缀 | `employees`, `departments`, `skills_metadata` |

### 2.2 字段命名规范

- 主键: `id` (UUID 或 SERIAL)
- 外键: `{表名}_id` (如 `dataset_id`, `document_id`)
- 时间戳: `created_at`, `updated_at`, `processed_at`
- 状态: `{业务}_status` (如 `processing_status`, `sync_status`)
- 配置: `{业务}_config` (如 `indexing_config`, `schedule_config`)
- 元数据: `metadata`, `extracted_metadata`

### 2.3 索引命名规范

- 主键: `{表名}_pkey`
- 唯一索引: `unique_{描述}`
- 普通索引: `idx_{表名}_{字段}`
- 外键: `fk_{字段名}`

---

## 3. 知识库模块

### 3.1 knowledge_datasets (知识库数据集)

**表名**: `knowledge_datasets` ⚠️ **禁止修改**

**用途**: 存储知识库数据集的基本信息和配置

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| name | VARCHAR(255) | NOT NULL, UNIQUE | - | 数据集名称 |
| description | TEXT | - | - | 数据集描述 |
| owner_id | UUID | NOT NULL | - | 所有者ID |
| access_level | access_level_enum | NOT NULL | 'private' | 访问级别 |
| indexing_config | JSONB | NOT NULL | '{}' | 索引配置 |
| metadata | JSONB | - | '{}' | 扩展元数据 |
| document_count | INTEGER | - | 0 | 文档数量 |
| total_size | BIGINT | - | 0 | 总大小(字节) |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |
| updated_at | TIMESTAMPTZ | - | now() | 更新时间 |

**索引**:
- `idx_datasets_name` - 名称索引
- `idx_datasets_access` - 访问级别索引
- `idx_datasets_created` - 创建时间索引

**约束**:
- `check_name_not_empty` - 名称不能为空
- `check_document_count_positive` - 文档数量 >= 0
- `check_total_size_positive` - 总大小 >= 0

**触发器**:
- `update_datasets_updated_at` - 自动更新 updated_at

---

### 3.2 knowledge_documents (知识库文档)

**表名**: `knowledge_documents` ⚠️ **禁止修改**

**用途**: 存储上传的文档信息和处理状态

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| dataset_id | UUID | FK, NOT NULL | - | 所属数据集ID |
| filename | VARCHAR(500) | NOT NULL | - | 存储文件名 |
| original_filename | VARCHAR(500) | NOT NULL | - | 原始文件名 |
| file_type | VARCHAR(50) | NOT NULL | - | 文件类型 |
| file_size | BIGINT | NOT NULL | - | 文件大小 |
| content_hash | VARCHAR(64) | NOT NULL | - | 内容哈希(SHA256) |
| processing_status | processing_status_enum | NOT NULL | 'pending' | 处理状态 |
| processing_error | TEXT | - | - | 处理错误信息 |
| metadata | JSONB | - | '{}' | 上传元数据 |
| extracted_metadata | JSONB | - | '{}' | 提取的文档元数据 |
| chunk_count | INTEGER | - | 0 | 分块数量 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |
| processed_at | TIMESTAMPTZ | - | - | 处理完成时间 |

**索引**:
- `idx_documents_created` - 创建时间索引
- `idx_documents_hash` - 内容哈希索引
- `idx_documents_type` - 文件类型索引
- `unique_content_per_dataset` - 数据集内容唯一性

**外键**:
- `fk_dataset` → `knowledge_datasets(id)` ON DELETE CASCADE

**约束**:
- `check_file_size_positive` - 文件大小 > 0
- `check_chunk_count_positive` - 分块数量 >= 0

**触发器**:
- `trigger_documents_statistics` - 自动更新数据集统计信息

---

### 3.3 document_chunks (文档分块)

**表名**: `document_chunks` ⚠️ **禁止修改**

**用途**: 存储文档分块后的内容

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| document_id | UUID | FK, NOT NULL | - | 所属文档ID |
| chunk_index | INTEGER | NOT NULL | - | 分块索引 |
| content | TEXT | NOT NULL | - | 分块内容 |
| content_hash | VARCHAR(64) | NOT NULL | - | 内容哈希 |
| start_offset | INTEGER | NOT NULL | - | 起始偏移量 |
| end_offset | INTEGER | NOT NULL | - | 结束偏移量 |
| chunk_type | chunk_type_enum | NOT NULL | 'text' | 分块类型 |
| metadata | JSONB | - | '{}' | 分块元数据 |
| token_count | INTEGER | - | - | Token 数量 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |

**索引**:
- `idx_chunks_document` - 文档ID索引
- `idx_chunks_index` - 分块索引
- `idx_chunks_type` - 分块类型索引
- `idx_chunks_hash` - 内容哈希索引
- `idx_chunks_content_fts` - 全文搜索索引 (GIN)
- `unique_chunk_per_document` - 文档内分块唯一性

**外键**:
- `fk_document` → `knowledge_documents(id)` ON DELETE CASCADE

**约束**:
- `check_chunk_index_positive` - 分块索引 >= 0
- `check_offsets_valid` - 偏移量有效性
- `check_token_count_positive` - Token数量 > 0

---

### 3.4 document_embeddings (文档嵌入)

**表名**: `document_embeddings` ⚠️ **禁止修改**

**用途**: 存储文档分块的向量嵌入（PostgreSQL 存储，LanceDB 用于向量搜索）

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| chunk_id | UUID | FK, NOT NULL | - | 分块ID |
| embedding_model | VARCHAR(100) | NOT NULL | - | 嵌入模型名称 |
| embedding_data | JSONB | NOT NULL | - | 嵌入向量数据 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |

**索引**:
- `idx_embeddings_chunk` - 分块ID索引
- `idx_embeddings_model` - 模型名称索引
- `unique_embedding_per_chunk` - 分块+模型唯一性

**外键**:
- `fk_chunk` → `document_chunks(id)` ON DELETE CASCADE

---

### 3.5 page_index_entries (页面索引)

**表名**: `page_index_entries` ⚠️ **禁止修改**

**用途**: 存储文档的结构化索引信息

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| document_id | UUID | FK, NOT NULL | - | 文档ID |
| chunk_id | UUID | FK | - | 分块ID |
| section_path | TEXT[] | NOT NULL | - | 章节路径 |
| content | TEXT | NOT NULL | - | 内容 |
| structure_type | structure_type_enum | NOT NULL | - | 结构类型 |
| semantic_tags | TEXT[] | - | '{}' | 语义标签 |
| relationships | JSONB | - | '{}' | 关系信息 |
| metadata | JSONB | - | '{}' | 元数据 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |

**索引**:
- `idx_pageindex_document` - 文档ID索引
- `idx_pageindex_chunk` - 分块ID索引
- `idx_pageindex_structure` - 结构类型索引
- `idx_pageindex_path` - 章节路径索引 (GIN)
- `idx_pageindex_tags` - 语义标签索引 (GIN)
- `idx_pageindex_content` - 内容全文索引 (GIN)

**外键**:
- `fk_document` → `knowledge_documents(id)` ON DELETE CASCADE
- `fk_chunk` → `document_chunks(id)` ON DELETE CASCADE

---

### 3.6 sync_jobs (同步作业)

**表名**: `sync_jobs` ⚠️ **禁止修改**

**用途**: 管理数据源同步作业

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| dataset_id | UUID | FK, NOT NULL | - | 数据集ID |
| sync_type | sync_type_enum | NOT NULL | - | 同步类型 |
| config | JSONB | NOT NULL | - | 同步配置 |
| schedule_config | JSONB | - | - | 调度配置 |
| status | sync_status_enum | NOT NULL | 'pending' | 同步状态 |
| last_sync_at | TIMESTAMPTZ | - | - | 上次同步时间 |
| next_sync_at | TIMESTAMPTZ | - | - | 下次同步时间 |
| sync_result | JSONB | - | - | 同步结果 |
| error_message | TEXT | - | - | 错误信息 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |
| updated_at | TIMESTAMPTZ | - | now() | 更新时间 |

**索引**:
- `idx_syncjobs_dataset` - 数据集ID索引
- `idx_syncjobs_type` - 同步类型索引
- `idx_syncjobs_status` - 状态索引
- `idx_syncjobs_next_sync` - 下次同步时间索引

**外键**:
- `fk_dataset` → `knowledge_datasets(id)` ON DELETE CASCADE

**触发器**:
- `update_syncjobs_updated_at` - 自动更新 updated_at

---

### 3.7 hit_test_records (命中测试记录)

**表名**: `hit_test_records` ⚠️ **禁止修改**

**用途**: 记录搜索查询和结果，用于评估和优化

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| dataset_id | UUID | FK, NOT NULL | - | 数据集ID |
| query_text | TEXT | NOT NULL | - | 查询文本 |
| query_hash | VARCHAR(64) | NOT NULL | - | 查询哈希 |
| search_results | JSONB | NOT NULL | - | 搜索结果 |
| user_feedback | JSONB | - | - | 用户反馈 |
| relevance_scores | JSONB | - | - | 相关性评分 |
| search_parameters | JSONB | NOT NULL | - | 搜索参数 |
| response_time_ms | INTEGER | NOT NULL | - | 响应时间(毫秒) |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |

**索引**:
- `idx_hittest_dataset` - 数据集ID索引
- `idx_hittest_query_hash` - 查询哈希索引
- `idx_hittest_created` - 创建时间索引

**外键**:
- `fk_dataset` → `knowledge_datasets(id)` ON DELETE CASCADE

**约束**:
- `check_response_time_positive` - 响应时间 >= 0

---

## 4. Agent 模块

### 4.1 bun_agent_runs (Agent 运行记录)

**表名**: `bun_agent_runs` ⚠️ **禁止修改**

**用途**: 记录 Agent 的每次运行

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | SERIAL | PK, NOT NULL | - | 主键 |
| run_id | VARCHAR(100) | UNIQUE, NOT NULL | - | 运行ID |
| thread_id | VARCHAR(100) | - | - | 线程ID |
| user_id | VARCHAR(100) | - | - | 用户ID |
| session_id | VARCHAR(100) | - | - | 会话ID |
| status | VARCHAR(20) | NOT NULL | 'running' | 运行状态 |
| input | TEXT | - | - | 输入内容 |
| output | TEXT | - | - | 输出内容 |
| error | TEXT | - | - | 错误信息 |
| iterations | INTEGER | - | 0 | 迭代次数 |
| started_at | TIMESTAMPTZ | - | now() | 开始时间 |
| completed_at | TIMESTAMPTZ | - | - | 完成时间 |
| total_tokens | INTEGER | - | 0 | 总Token数 |
| prompt_tokens | INTEGER | - | 0 | 提示Token数 |
| completion_tokens | INTEGER | - | 0 | 完成Token数 |
| duration_ms | INTEGER | - | - | 持续时间(毫秒) |

**索引**:
- `idx_bun_agent_runs_thread` - 线程ID索引
- `idx_bun_agent_runs_user` - 用户ID索引
- `idx_bun_agent_runs_session` - 会话ID索引
- `idx_bun_agent_runs_status` - 状态索引
- `idx_bun_agent_runs_started` - 开始时间索引(降序)

---

### 4.2 bun_agent_checkpoints (Agent 检查点)

**表名**: `bun_agent_checkpoints` ⚠️ **禁止修改**

**用途**: 存储 Agent 的状态检查点

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| thread_id | VARCHAR(100) | PK, NOT NULL | - | 线程ID |
| checkpoint | JSONB | NOT NULL | - | 检查点数据 |
| metadata | JSONB | - | '{}' | 元数据 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |
| updated_at | TIMESTAMPTZ | - | now() | 更新时间 |

**触发器**:
- `trigger_update_bun_agent_checkpoints_timestamp` - 自动更新时间戳

---

### 4.3 bun_sessions (会话)

**表名**: `bun_sessions` ⚠️ **禁止修改**

**用途**: 管理用户会话

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 主键 |
| user_id | VARCHAR(255) | NOT NULL | - | 用户ID |
| title | VARCHAR(500) | - | - | 会话标题 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |
| updated_at | TIMESTAMPTZ | - | now() | 更新时间 |
| metadata | JSONB | - | '{}' | 扩展元数据 |
| project_id | VARCHAR(50) | - | - | 项目ID |

**索引**:
- `idx_bun_sessions_user` - 用户ID+创建时间索引(降序)
- `idx_sessions_project` - 项目ID索引

**触发器**:
- `trigger_bun_sessions_updated_at` - 自动更新 updated_at

---

### 4.4 bun_messages (消息)

**表名**: `bun_messages` ⚠️ **禁止修改**

**用途**: 存储会话中的消息

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | BIGSERIAL | PK, NOT NULL | - | 主键 |
| session_id | UUID | FK, NOT NULL | - | 会话ID |
| role | VARCHAR(50) | NOT NULL | - | 角色(user/assistant/system) |
| content | TEXT | NOT NULL | - | 消息内容 |
| ui_element | JSONB | - | - | SDUI JSON结构 |
| code_generated | TEXT | - | - | AI生成的代码 |
| skills_used | TEXT[] | - | - | 调用的Skills列表 |
| tokens_used | INTEGER | - | - | 使用的Token数 |
| created_at | TIMESTAMPTZ | - | now() | 创建时间 |

**索引**:
- `idx_bun_messages_session` - 会话ID+创建时间复合索引

**外键**:
- `bun_messages_session_id_fkey` → `bun_sessions(id)` ON DELETE CASCADE

**约束**:
- `bun_messages_role_check` - 角色必须是 user/assistant/system

---

## 4.5 skills_metadata (技能元数据缓存)

**表名**: `skills_metadata` ⚠️ **禁止修改**

**用途**: 缓存技能信息，避免每次请求都扫描文件系统

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | VARCHAR(255) | PK, NOT NULL | - | 技能唯一标识符 |
| name | VARCHAR(255) | NOT NULL | - | 技能名称 |
| description | TEXT | - | - | 技能描述 |
| metadata | JSONB | - | - | 技能元数据（JSONB） |
| script_path | TEXT | - | - | 技能脚本路径 |
| workflow | JSONB | - | - | Workflow 可视化数据（节点和边） |
| tags | TEXT[] | - | - | 技能标签数组 |
| author | VARCHAR(255) | - | - | 技能作者 |
| is_deleted | BOOLEAN | - | FALSE | 软删除标记 |
| deleted_at | TIMESTAMPTZ | - | - | 删除时间 |
| created_by | VARCHAR(255) | - | - | 创建者 |
| updated_by | VARCHAR(255) | - | - | 最后更新者 |
| access_level | VARCHAR(50) | - | 'private' | 访问级别（private/public/shared） |
| dependencies | TEXT[] | - | - | 依赖的其他 Skill ID 数组 |
| usage_count | INTEGER | - | 0 | 技能使用次数 |
| last_used_at | TIMESTAMPTZ | - | - | 最后使用时间 |
| updated_at | TIMESTAMPTZ | NOT NULL | now() | 更新时间 |
| created_at | TIMESTAMPTZ | NOT NULL | now() | 创建时间 |

**索引**:
- `idx_skills_metadata_updated_at` - 更新时间索引(降序)
- `idx_skills_metadata_name` - 名称索引
- `idx_skills_metadata_tags` - 标签索引 (GIN)
- `idx_skills_metadata_author` - 作者索引
- `idx_skills_metadata_deleted` - 软删除标记索引
- `idx_skills_metadata_usage` - 使用次数索引(降序)

**触发器**:
- `update_skills_metadata_updated_at` - 自动更新 updated_at

---

### 4.6 skill_versions (技能版本历史)

**表名**: `skill_versions` ⚠️ **禁止修改**

**用途**: 存储技能的版本历史，支持版本回滚

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 版本唯一标识符 |
| skill_id | VARCHAR(255) | FK, NOT NULL | - | 技能 ID |
| version_number | INTEGER | NOT NULL | - | 版本号（递增） |
| metadata | JSONB | NOT NULL | - | 版本元数据快照 |
| content | TEXT | NOT NULL | - | SKILL.md 内容快照 |
| script | TEXT | NOT NULL | - | process.ts 脚本快照 |
| workflow | JSONB | - | - | Workflow 数据快照 |
| ai_description | TEXT | - | - | AI 生成的版本描述 |
| changes | JSONB | - | - | 变更摘要（JSONB 数组） |
| created_by | VARCHAR(255) | - | - | 创建此版本的用户 |
| created_at | TIMESTAMPTZ | NOT NULL | now() | 创建时间 |

**索引**:
- `idx_skill_versions_skill` - 技能ID索引
- `idx_skill_versions_created` - 创建时间索引(降序)

**外键**:
- `fk_skill_versions_skill_id` → `skills_metadata(id)` ON DELETE CASCADE

**约束**:
- `unique_skill_version` - (skill_id, version_number) 唯一约束

---

### 4.7 skill_test_history (技能测试历史)

**表名**: `skill_test_history` ⚠️ **禁止修改**

**用途**: 记录技能的测试执行历史

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 测试记录唯一标识符 |
| skill_id | VARCHAR(255) | FK, NOT NULL | - | 技能 ID |
| params | JSONB | NOT NULL | - | 测试参数（JSONB） |
| result | JSONB | - | - | 测试结果（JSONB） |
| success | BOOLEAN | NOT NULL | - | 测试是否成功 |
| duration | INTEGER | - | - | 执行耗时（毫秒） |
| error | TEXT | - | - | 错误信息 |
| stack_trace | TEXT | - | - | 错误堆栈跟踪 |
| tested_by | VARCHAR(255) | - | - | 测试执行者 |
| tested_at | TIMESTAMPTZ | NOT NULL | now() | 测试时间 |

**索引**:
- `idx_skill_test_history_skill` - 技能ID索引
- `idx_skill_test_history_tested` - 测试时间索引(降序)

**外键**:
- `fk_skill_test_history_skill_id` → `skills_metadata(id)` ON DELETE CASCADE

---

### 4.8 skill_ai_suggestions (AI 改进建议)

**表名**: `skill_ai_suggestions` ⚠️ **禁止修改**

**用途**: 存储 AI 对技能的改进建议

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 建议唯一标识符 |
| skill_id | VARCHAR(255) | FK, NOT NULL | - | 技能 ID |
| type | VARCHAR(50) | NOT NULL | - | 建议类型（quality/error-handling/performance/security/documentation） |
| priority | VARCHAR(20) | NOT NULL | - | 优先级（high/medium/low） |
| description | TEXT | NOT NULL | - | 建议描述 |
| changes | JSONB | NOT NULL | - | 建议的代码修改（JSONB） |
| user_rating | INTEGER | - | - | 用户评分（1-5） |
| applied | BOOLEAN | - | FALSE | 是否已应用 |
| applied_at | TIMESTAMPTZ | - | - | 应用时间 |
| created_at | TIMESTAMPTZ | NOT NULL | now() | 创建时间 |

**索引**:
- `idx_skill_ai_suggestions_skill` - 技能ID索引
- `idx_skill_ai_suggestions_applied` - 应用状态索引

**外键**:
- `fk_skill_ai_suggestions_skill_id` → `skills_metadata(id)` ON DELETE CASCADE

---

### 4.9 user_preferences (用户偏好设置)

**表名**: `user_preferences` ⚠️ **禁止修改**

**用途**: 存储用户的偏好设置和 AI 学习数据

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| user_id | VARCHAR(255) | PK, NOT NULL | - | 用户唯一标识符 |
| favorite_skills | TEXT[] | - | - | 收藏的技能 ID 数组 |
| recent_skills | TEXT[] | - | - | 最近使用的技能 ID 数组 |
| language | VARCHAR(10) | - | 'zh' | 界面语言（zh/en） |
| theme | VARCHAR(20) | - | 'light' | 界面主题（light/dark） |
| editor_settings | JSONB | - | - | 编辑器设置（JSONB） |
| ai_learning_data | JSONB | - | - | AI 学习数据（JSONB） |
| updated_at | TIMESTAMPTZ | NOT NULL | now() | 更新时间 |
| created_at | TIMESTAMPTZ | NOT NULL | now() | 创建时间 |

**触发器**:
- `update_user_preferences_updated_at` - 自动更新 updated_at

---

### 4.10 skill_collaborations (技能协作记录)

**表名**: `skill_collaborations` ⚠️ **禁止修改**

**用途**: 记录技能的协作编辑历史

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | UUID | PK, NOT NULL | gen_random_uuid() | 协作记录唯一标识符 |
| skill_id | VARCHAR(255) | FK, NOT NULL | - | 技能 ID |
| user_id | VARCHAR(255) | NOT NULL | - | 用户 ID |
| user_name | VARCHAR(255) | NOT NULL | - | 用户名称 |
| action | VARCHAR(50) | NOT NULL | - | 操作类型（join/edit/save/leave） |
| details | JSONB | - | - | 操作详情（JSONB） |
| created_at | TIMESTAMPTZ | NOT NULL | now() | 创建时间 |

**索引**:
- `idx_skill_collaborations_skill` - 技能ID索引
- `idx_skill_collaborations_user` - 用户ID索引
- `idx_skill_collaborations_created` - 创建时间索引(降序)

**外键**:
- `fk_skill_collaborations_skill_id` → `skills_metadata(id)` ON DELETE CASCADE

---

## 5. 人员管理模块

### 5.1 employees (员工)

**表名**: `employees` ⚠️ **禁止修改**

**用途**: 存储员工基本信息

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | SERIAL | PK, NOT NULL | - | 主键 |
| name | TEXT | NOT NULL | - | 姓名 |
| department | TEXT | NOT NULL | - | 部门 |
| role | TEXT | NOT NULL | - | 职位 |

---

### 5.2 departments (部门)

**表名**: `departments` ⚠️ **禁止修改**

**用途**: 存储部门信息

**字段定义**:

| 字段名 | 类型 | 约束 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | SERIAL | PK, NOT NULL | - | 主键 |
| name | VARCHAR(100) | UNIQUE, NOT NULL | - | 部门名称 |
| code | VARCHAR(50) | UNIQUE | - | 部门代码 |
| description | TEXT | - | - | 部门描述 |
| parent_id | INTEGER | FK | - | 父部门ID |
| created_at | TIMESTAMP | - | CURRENT_TIMESTAMP | 创建时间 |
| location | TEXT | - | - | 部门位置 |

**索引**:
- `idx_departments_name` - 名称唯一索引

**外键**:
- `departments_parent_id_fkey` → `departments(id)` (自引用)

---

## 6. 系统管理模块

### 6.1 schema_migrations (迁移记录)

**表名**: `schema_migrations` ⚠️ **禁止修改**

**用途**: 记录数据库迁移历史

**字段定义**:

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| version | VARCHAR(255) | PK | 迁移版本号 |
| applied_at | TIMESTAMPTZ | DEFAULT now() | 应用时间 |

---

## 7. 数据类型定义

### 7.1 枚举类型

```sql
-- 访问级别
CREATE TYPE access_level_enum AS ENUM ('private', 'team', 'public');

-- 处理状态
CREATE TYPE processing_status_enum AS ENUM ('pending', 'processing', 'completed', 'failed');

-- 分块类型
CREATE TYPE chunk_type_enum AS ENUM ('text', 'table', 'image', 'code', 'header', 'list');

-- 结构类型
CREATE TYPE structure_type_enum AS ENUM ('document', 'section', 'paragraph', 'table', 'list', 'code_block');

-- 同步类型
CREATE TYPE sync_type_enum AS ENUM ('notion', 'web_crawl', 'file_upload', 'api');

-- 同步状态
CREATE TYPE sync_status_enum AS ENUM ('pending', 'running', 'completed', 'failed', 'cancelled');
```

### 7.2 触发器函数

```sql
-- 更新 updated_at 字段
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 更新数据集统计信息
CREATE OR REPLACE FUNCTION trigger_update_dataset_statistics()
RETURNS TRIGGER AS $$
BEGIN
    -- 实现统计更新逻辑
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

---

## 8. 迁移管理

### 8.1 迁移文件命名规范

```
{序号}_{操作}_{描述}.sql
```

示例:
- `001_create_knowledge_base_schema.sql`
- `002_add_sync_jobs_table.sql`
- `003_alter_documents_add_metadata.sql`

### 8.2 迁移文件结构

```sql
-- 迁移: {描述}
-- 版本: {版本号}
-- 日期: {日期}

BEGIN;

-- 向上迁移
-- ... SQL 语句 ...

-- 记录迁移
INSERT INTO schema_migrations (version) VALUES ('{版本号}');

COMMIT;
```

### 8.3 回滚文件命名规范

```
{序号}_rollback_{描述}.sql
```

示例:
- `001_rollback_knowledge_base_schema.sql`

### 8.4 迁移执行规则

1. **禁止直接修改表结构** - 必须通过迁移脚本
2. **向后兼容** - 新迁移不能破坏现有功能
3. **测试验证** - 迁移前在测试环境验证
4. **备份数据** - 重要迁移前备份数据库
5. **原子操作** - 使用事务确保迁移原子性
6. **文档更新** - 迁移后更新本文档

### 8.5 迁移脚本位置

```
packages/agent-service/migrations/
packages/knowledge-service/migrations/
```

---

## 9. 变更记录

| 版本 | 日期 | 变更内容 | 负责人 |
|------|------|----------|--------|
| 1.0.0 | 2026-02-03 | 初始版本，整理现有表结构 | System |
| 1.1.0 | 2026-02-08 | 新增 Skill 可视化管理系统表结构 | System |

---

## 10. 附录

### 10.1 表关系图

```
knowledge_datasets (1) ──< (N) knowledge_documents
                                    │
                                    ├──< (N) document_chunks
                                    │         │
                                    │         ├──< (N) document_embeddings
                                    │         └──< (N) page_index_entries
                                    │
                                    └──< (N) page_index_entries

knowledge_datasets (1) ──< (N) sync_jobs
knowledge_datasets (1) ──< (N) hit_test_records

bun_sessions (1) ──< (N) bun_messages

departments (1) ──< (N) departments (自引用)
```

### 10.2 重要提示

⚠️ **警告**: 
1. 本文档定义的表名和结构为强制规范，不得随意修改
2. 任何结构变更必须通过正式的迁移脚本执行
3. 迁移脚本必须保证冥等性，可重复执行
4. 生产环境变更必须经过审批流程

---

**文档结束**
