# 设计文档：计算状态分离

## 概述

本设计文档描述了将当前 LangGraph 多智能体系统从单体架构改造为支持集群化部署的计算与状态分离架构的技术方案。改造的核心目标是实现计算节点的无状态化，使系统能够水平扩展并支持高可用部署。

### 设计原则

1. **计算与状态彻底分离**：所有状态数据存储在外部持久化层
2. **无状态计算节点**：任何计算节点可以处理任何请求
3. **幂等性设计**：节点可重复执行不产生副作用
4. **优雅降级**：外部依赖故障时系统仍可部分运行
5. **可观测性优先**：完整的追踪、日志和监控指标

### 架构变更概览

**当前架构问题**：
- 会话数据存储在内存 Map 中
- 技能从本地文件系统动态加载
- 追踪日志写入本地文件
- LanceDB 使用本地文件存储
- 缺少 LangGraph Checkpointer 配置

**目标架构**：
- 会话状态通过 AsyncPostgresSaver 持久化到 PostgreSQL
- 技能元数据缓存到 PostgreSQL
- 追踪日志写入 PostgreSQL
- LanceDB 迁移到独立的向量存储服务（Rust 封装，支持多种后端）
- 使用 PostgreSQL 实现分布式锁（首期），支持扩展到 Redis


## 架构设计

### 整体架构图

```mermaid
graph TB
    subgraph "负载均衡层"
        LB[负载均衡器]
    end
    
    subgraph "计算节点集群"
        CN1[计算节点 1<br/>agent-service]
        CN2[计算节点 2<br/>agent-service]
        CN3[计算节点 N<br/>agent-service]
    end
    
    subgraph "状态存储层"
        PG[(PostgreSQL<br/>会话状态 + Checkpoints<br/>追踪日志<br/>技能元数据缓存<br/>分布式锁)]
        REDIS[(Redis<br/>可选扩展)]
        LANCE[向量存储服务 Rust<br/>LanceDB/Weaviate/Qdrant]
    end
    
    subgraph "知识服务"
        KS[knowledge-service]
    end
    
    Client[客户端] --> LB
    LB --> CN1
    LB --> CN2
    LB --> CN3
    
    CN1 --> PG
    CN2 --> PG
    CN3 --> PG
    
    CN1 --> REDIS
    CN2 --> REDIS
    CN3 --> REDIS
    
    CN1 --> LANCE
    CN2 --> LANCE
    CN3 --> LANCE
    
    KS --> PG
    KS --> LANCE
```

### 数据流设计

**请求处理流程**：
1. 客户端请求到达负载均衡器
2. 负载均衡器选择健康的计算节点
3. 计算节点尝试获取 thread_id 的分布式锁（PostgreSQL）
4. 从 PostgreSQL 加载会话状态（通过 Checkpointer）
5. 从 PostgreSQL 读取技能元数据缓存
6. 执行图节点，每个节点后自动保存检查点
7. 需要时调用向量存储服务进行向量检索
8. 追踪事件写入 PostgreSQL
9. 释放分布式锁（PostgreSQL）
10. 返回响应给客户端


## 组件与接口

### 1. PostgreSQL Checkpointer 集成

**目的**：使用 LangGraph 的 AsyncPostgresSaver 实现会话状态持久化

**实现方案**：

```typescript
// packages/agent-service/src/config/checkpointer.ts

import { Pool } from 'pg';
import { AsyncPostgresSaver } from '@langchain/langgraph-checkpoint-postgres';

/**
 * 创建 PostgreSQL 连接池
 */
export function createCheckpointerPool(): Pool {
    return new Pool({
        host: process.env.POSTGRES_HOST || 'localhost',
        port: parseInt(process.env.POSTGRES_PORT || '5432'),
        database: process.env.POSTGRES_DB || 'langgraph',
        user: process.env.POSTGRES_USER || 'postgres',
        password: process.env.POSTGRES_PASSWORD,
        max: parseInt(process.env.POSTGRES_POOL_MAX || '20'),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
    });
}

/**
 * 初始化 Checkpointer
 */
export async function initializeCheckpointer(): Promise<AsyncPostgresSaver> {
    const pool = createCheckpointerPool();
    const checkpointer = new AsyncPostgresSaver(pool);
    
    // 创建必要的表结构
    await checkpointer.setup();
    
    logger.info('Checkpointer 初始化完成');
    return checkpointer;
}
```

**数据库表结构**：

AsyncPostgresSaver 会自动创建以下表：
- `checkpoints`: 存储状态快照
- `checkpoint_writes`: 存储状态写入记录

**配置图编译**：

```typescript
// packages/agent-service/src/agents/graph.ts

import { initializeCheckpointer } from '../config/checkpointer';

let checkpointer: AsyncPostgresSaver;

async function initializeGraph() {
    checkpointer = await initializeCheckpointer();
    
    // 编译图时传入 checkpointer
    const compiledGraph = new StateGraph(AgentState)
        // ... 添加节点和边
        .compile({ checkpointer });
    
    return compiledGraph;
}
```


### 2. 技能元数据缓存（PostgreSQL）

**目的**：将技能元数据缓存到 PostgreSQL，避免每次请求都扫描文件系统

**数据库表结构**：

```sql
-- packages/agent-service/migrations/002_create_skills_cache.sql

CREATE TABLE IF NOT EXISTS skills_metadata (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    metadata JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 索引
CREATE INDEX idx_skills_metadata_updated_at ON skills_metadata(updated_at DESC);
```

**实现方案**：

```typescript
// packages/agent-service/src/skills/cache.ts

import { Pool } from 'pg';
import type { SkillBrief } from './loader';

/**
 * 技能缓存服务（基于 PostgreSQL）
 */
export class SkillCache {
    private pgPool: Pool;
    
    constructor(pgPool: Pool) {
        this.pgPool = pgPool;
        logger.info('技能缓存初始化（PostgreSQL）');
    }
    
    /**
     * 获取缓存的技能列表
     */
    async getSkills(): Promise<SkillBrief[] | null> {
        try {
            const result = await this.pgPool.query(
                'SELECT id, name, description FROM skills_metadata ORDER BY name'
            );
            
            if (result.rows.length > 0) {
                logger.debug('从 PostgreSQL 加载技能', { count: result.rows.length });
                return result.rows;
            }
            
            return null;
        } catch (error: any) {
            logger.error('从 PostgreSQL 读取技能缓存失败', { error: error.message });
            return null;
        }
    }
    
    /**
     * 设置技能缓存
     */
    async setSkills(skills: SkillBrief[]): Promise<void> {
        try {
            const client = await this.pgPool.connect();
            try {
                await client.query('BEGIN');
                
                // 清空旧数据
                await client.query('DELETE FROM skills_metadata');
                
                // 批量插入新数据
                for (const skill of skills) {
                    await client.query(
                        `INSERT INTO skills_metadata (id, name, description, updated_at)
                         VALUES ($1, $2, $3, NOW())
                         ON CONFLICT (id) DO UPDATE
                         SET name = $2, description = $3, updated_at = NOW()`,
                        [skill.id, skill.name, skill.description]
                    );
                }
                
                await client.query('COMMIT');
                logger.info('技能缓存已更新到 PostgreSQL', { count: skills.length });
            } catch (error) {
                await client.query('ROLLBACK');
                throw error;
            } finally {
                client.release();
            }
        } catch (error: any) {
            logger.error('设置 PostgreSQL 技能缓存失败', { error: error.message });
        }
    }
    
    /**
     * 清除技能缓存
     */
    async clearSkills(): Promise<void> {
        try {
            await this.pgPool.query('DELETE FROM skills_metadata');
            logger.info('PostgreSQL 技能缓存已清除');
        } catch (error: any) {
            logger.error('清除 PostgreSQL 技能缓存失败', { error: error.message });
        }
    }
}
```

**技能加载器改造**：

```typescript
// packages/agent-service/src/skills/loader.ts

import { SkillCache } from './cache';
import { checkpointerPool } from '../config/checkpointer';

const skillCache = new SkillCache(checkpointerPool);

/**
 * 加载技能元数据（优先从缓存）
 */
export async function loadSkillsMetadata(): Promise<SkillBrief[]> {
    // 1. 尝试从 PostgreSQL 缓存读取
    const cached = await skillCache.getSkills();
    if (cached) {
        return cached;
    }
    
    // 2. 缓存未命中，扫描文件系统
    const skills = await scanSkillsFromFileSystem();
    
    // 3. 更新缓存
    await skillCache.setSkills(skills);
    
    return skills;
}
```
```


### 3. PostgreSQL 追踪日志

**目的**：将追踪日志从本地文件迁移到 PostgreSQL，支持集群环境下的集中查询

**数据库表结构**：

```sql
-- packages/agent-service/migrations/001_create_trace_events.sql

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
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 索引优化查询性能
CREATE INDEX idx_trace_events_run_id ON trace_events(run_id);
CREATE INDEX idx_trace_events_parent_run_id ON trace_events(parent_run_id);
CREATE INDEX idx_trace_events_type ON trace_events(type);
CREATE INDEX idx_trace_events_timestamp ON trace_events(timestamp DESC);
```

**实现方案**：

```typescript
// packages/agent-service/src/tracing/postgres-tracer.ts

import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import { Pool } from 'pg';
import type { TraceEvent, TraceEventType } from './types';

/**
 * PostgreSQL 追踪器
 */
export class PostgresTracer extends BaseCallbackHandler {
    name = 'postgres_tracer';
    private pool: Pool;
    private runStartTimes = new Map<string, number>();
    
    constructor(pool: Pool) {
        super();
        this.pool = pool;
    }
    
    /**
     * 记录追踪事件到数据库
     */
    private async log(
        type: TraceEventType,
        runId: string,
        data: {
            name?: string;
            input?: unknown;
            output?: unknown;
            tokenUsage?: TokenUsage;
            error?: string;
            parentRunId?: string;
            duration?: number;
        }
    ): Promise<void> {
        try {
            await this.pool.query(
                `INSERT INTO trace_events 
                (run_id, parent_run_id, type, duration, name, input, output, token_usage, error)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                    runId,
                    data.parentRunId || null,
                    type,
                    data.duration || null,
                    data.name || null,
                    data.input ? JSON.stringify(this.truncate(data.input)) : null,
                    data.output ? JSON.stringify(this.truncate(data.output)) : null,
                    data.tokenUsage ? JSON.stringify(data.tokenUsage) : null,
                    data.error || null,
                ]
            );
        } catch (error: any) {
            // 追踪失败不应阻塞主流程
            logger.error('写入追踪日志失败', { error: error.message });
        }
    }
    
    // ... 实现 handleChainStart, handleLLMStart 等方法
}
```


### 4. 分布式锁实现（PostgreSQL）

**目的**：使用 PostgreSQL 实现 thread_id 级别的分布式锁，防止并发冲突

**数据库表结构**：

```sql
-- packages/agent-service/migrations/003_create_distributed_locks.sql

CREATE TABLE IF NOT EXISTS distributed_locks (
    lock_key VARCHAR(255) PRIMARY KEY,
    lock_token VARCHAR(255) NOT NULL,
    acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    owner_node VARCHAR(255)
);

-- 索引用于清理过期锁
CREATE INDEX idx_distributed_locks_expires_at ON distributed_locks(expires_at);
```

**实现方案**：

```typescript
// packages/agent-service/src/utils/distributed-lock.ts

import { Pool } from 'pg';

/**
 * 分布式锁服务（基于 PostgreSQL）
 */
export class DistributedLock {
    private pool: Pool;
    private lockTimeout: number; // 锁超时时间（毫秒）
    private nodeId: string;
    
    constructor(pool: Pool, lockTimeout = 30000) {
        this.pool = pool;
        this.lockTimeout = lockTimeout;
        this.nodeId = `node_${process.pid}_${Date.now()}`;
    }
    
    /**
     * 尝试获取锁
     * @param key 锁的键（通常是 thread_id）
     * @param maxWaitMs 最大等待时间
     * @returns 锁令牌，获取失败返回 null
     */
    async acquire(key: string, maxWaitMs = 5000): Promise<string | null> {
        const lockKey = `lock:${key}`;
        const token = `${Date.now()}_${Math.random()}`;
        const expiresAt = new Date(Date.now() + this.lockTimeout);
        const startTime = Date.now();
        
        while (Date.now() - startTime < maxWaitMs) {
            try {
                // 使用 INSERT ... ON CONFLICT DO NOTHING 实现原子获取锁
                const result = await this.pool.query(
                    `INSERT INTO distributed_locks (lock_key, lock_token, expires_at, owner_node)
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT (lock_key) DO NOTHING
                     RETURNING lock_token`,
                    [lockKey, token, expiresAt, this.nodeId]
                );
                
                if (result.rowCount && result.rowCount > 0) {
                    logger.debug('获取分布式锁成功', { key, token, nodeId: this.nodeId });
                    return token;
                }
                
                // 锁已被占用，检查是否过期
                await this.cleanExpiredLock(lockKey);
                
                // 等待一小段时间后重试
                await new Promise(resolve => setTimeout(resolve, 50));
            } catch (error: any) {
                logger.error('获取分布式锁异常', { key, error: error.message });
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }
        
        logger.warn('获取分布式锁超时', { key, maxWaitMs });
        return null;
    }
    
    /**
     * 释放锁
     * @param key 锁的键
     * @param token 锁令牌
     */
    async release(key: string, token: string): Promise<boolean> {
        const lockKey = `lock:${key}`;
        
        try {
            // 只有持有锁的客户端才能释放
            const result = await this.pool.query(
                `DELETE FROM distributed_locks
                 WHERE lock_key = $1 AND lock_token = $2`,
                [lockKey, token]
            );
            
            const released = result.rowCount && result.rowCount > 0;
            
            if (released) {
                logger.debug('释放分布式锁成功', { key, token });
            } else {
                logger.warn('释放分布式锁失败（锁已过期或被其他客户端持有）', { key });
            }
            
            return released;
        } catch (error: any) {
            logger.error('释放分布式锁异常', { key, error: error.message });
            return false;
        }
    }
    
    /**
     * 延长锁的过期时间
     */
    async extend(key: string, token: string, extendMs: number): Promise<boolean> {
        const lockKey = `lock:${key}`;
        const newExpiresAt = new Date(Date.now() + extendMs);
        
        try {
            const result = await this.pool.query(
                `UPDATE distributed_locks
                 SET expires_at = $1
                 WHERE lock_key = $2 AND lock_token = $3`,
                [newExpiresAt, lockKey, token]
            );
            
            return result.rowCount && result.rowCount > 0;
        } catch (error: any) {
            logger.error('延长锁过期时间异常', { key, error: error.message });
            return false;
        }
    }
    
    /**
     * 清理过期的锁
     */
    private async cleanExpiredLock(lockKey: string): Promise<void> {
        try {
            await this.pool.query(
                `DELETE FROM distributed_locks
                 WHERE lock_key = $1 AND expires_at < NOW()`,
                [lockKey]
            );
        } catch (error: any) {
            // 清理失败不影响主流程
            logger.debug('清理过期锁失败', { lockKey, error: error.message });
        }
    }
    
    /**
     * 清理所有过期的锁（定时任务）
     */
    async cleanupExpiredLocks(): Promise<number> {
        try {
            const result = await this.pool.query(
                `DELETE FROM distributed_locks WHERE expires_at < NOW()`
            );
            
            const count = result.rowCount || 0;
            if (count > 0) {
                logger.info('清理过期锁', { count });
            }
            
            return count;
        } catch (error: any) {
            logger.error('清理过期锁异常', { error: error.message });
            return 0;
        }
    }
}
```

**使用示例**：

```typescript
// packages/agent-service/src/routes/chat.ts

import { checkpointerPool } from '../config/checkpointer';

const distributedLock = new DistributedLock(checkpointerPool);

// 启动定时清理任务（每分钟）
setInterval(() => {
    distributedLock.cleanupExpiredLocks();
}, 60000);

async function handleChatRequest(req, res) {
    const threadId = req.body.thread_id;
    
    // 1. 获取分布式锁
    const lockToken = await distributedLock.acquire(threadId);
    if (!lockToken) {
        return res.status(503).json({
            error: '会话正在被其他节点处理，请稍后重试'
        });
    }
    
    try {
        // 2. 处理请求
        const result = await processChat(threadId, req.body.message);
        res.json(result);
    } finally {
        // 3. 释放锁
        await distributedLock.release(threadId, lockToken);
    }
}
```

**扩展支持 Redis**：

未来如果需要更高性能，可以通过配置切换到 Redis 实现：

```typescript
// packages/agent-service/src/utils/distributed-lock-factory.ts

export function createDistributedLock(): DistributedLock {
    const lockType = process.env.LOCK_TYPE || 'postgres';
    
    if (lockType === 'redis' && redisClient) {
        return new RedisDistributedLock(redisClient);
    }
    
    return new PostgresDistributedLock(checkpointerPool);
}
```


### 5. 向量存储服务化

**目的**：将向量存储封装为独立的统一服务，支持多种向量数据库后端（LanceDB、Weaviate 等）

**架构设计**：

```
┌─────────────────────────────────────────┐
│      Knowledge Service / Agent Service  │
│                                         │
│  ┌───────────────────────────────────┐ │
│  │   Vector Store Client (TypeScript) │ │
│  └───────────────┬───────────────────┘ │
└──────────────────┼─────────────────────┘
                   │ HTTP/gRPC
                   ▼
┌─────────────────────────────────────────┐
│    Vector Store Service (Rust)          │
│                                         │
│  ┌─────────────────────────────────┐   │
│  │  Unified Vector Store Interface  │   │
│  └──────────┬──────────────────────┘   │
│             │                           │
│  ┌──────────┴──────────┬───────────┐   │
│  │                     │           │   │
│  ▼                     ▼           ▼   │
│ LanceDB            Weaviate    Qdrant  │
│ Backend            Backend     Backend │
└─────────────────────────────────────────┘
```

**统一接口设计**：

```rust
// vector-store-service/src/interface.rs

/// 统一向量存储接口
#[async_trait]
pub trait VectorStore: Send + Sync {
    /// 添加向量
    async fn add_vectors(&self, request: AddVectorsRequest) -> Result<AddVectorsResponse>;
    
    /// 搜索向量
    async fn search(&self, request: SearchRequest) -> Result<SearchResponse>;
    
    /// 删除向量（按文档 ID）
    async fn delete_by_document(&self, document_id: &str) -> Result<()>;
    
    /// 删除向量（按数据集 ID）
    async fn delete_by_dataset(&self, dataset_id: &str) -> Result<()>;
    
    /// 获取统计信息
    async fn get_stats(&self, dataset_id: Option<&str>) -> Result<StatsResponse>;
    
    /// 健康检查
    async fn health_check(&self) -> Result<HealthStatus>;
}

/// 添加向量请求
#[derive(Debug, Serialize, Deserialize)]
pub struct AddVectorsRequest {
    pub vectors: Vec<VectorRecord>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VectorRecord {
    pub chunk_id: String,
    pub document_id: String,
    pub dataset_id: String,
    pub embedding: Vec<f32>,
    pub content: String,
    pub metadata: serde_json::Value,
}

/// 搜索请求
#[derive(Debug, Serialize, Deserialize)]
pub struct SearchRequest {
    pub embedding: Vec<f32>,
    pub dataset_id: String,
    pub limit: usize,
    pub filter: Option<serde_json::Value>,
}

/// 搜索响应
#[derive(Debug, Serialize, Deserialize)]
pub struct SearchResponse {
    pub results: Vec<SearchResult>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchResult {
    pub chunk_id: String,
    pub document_id: String,
    pub dataset_id: String,
    pub content: String,
    pub similarity: f32,
    pub metadata: serde_json::Value,
}
```

**LanceDB 后端实现**：

```rust
// vector-store-service/src/backends/lancedb.rs

use lancedb::{Connection, Table};

pub struct LanceDBBackend {
    connection: Connection,
    table_name: String,
}

impl LanceDBBackend {
    pub async fn new(db_path: &str, table_name: &str) -> Result<Self> {
        let connection = lancedb::connect(db_path).await?;
        Ok(Self {
            connection,
            table_name: table_name.to_string(),
        })
    }
}

#[async_trait]
impl VectorStore for LanceDBBackend {
    async fn add_vectors(&self, request: AddVectorsRequest) -> Result<AddVectorsResponse> {
        let table = self.connection.open_table(&self.table_name).await?;
        
        // 转换为 LanceDB 格式
        let records: Vec<_> = request.vectors.iter().map(|v| {
            // LanceDB 记录格式
            json!({
                "chunk_id": v.chunk_id,
                "document_id": v.document_id,
                "dataset_id": v.dataset_id,
                "embedding": v.embedding,
                "content": v.content,
                "metadata": v.metadata,
            })
        }).collect();
        
        table.add(records).await?;
        
        Ok(AddVectorsResponse {
            count: request.vectors.len(),
        })
    }
    
    async fn search(&self, request: SearchRequest) -> Result<SearchResponse> {
        let table = self.connection.open_table(&self.table_name).await?;
        
        let results = table
            .search(&request.embedding)
            .limit(request.limit)
            .filter(&format!("dataset_id = '{}'", request.dataset_id))
            .execute()
            .await?;
        
        let search_results = results.iter().map(|row| {
            SearchResult {
                chunk_id: row["chunk_id"].as_str().unwrap().to_string(),
                document_id: row["document_id"].as_str().unwrap().to_string(),
                dataset_id: row["dataset_id"].as_str().unwrap().to_string(),
                content: row["content"].as_str().unwrap().to_string(),
                similarity: 1.0 - row["_distance"].as_f64().unwrap() as f32,
                metadata: row["metadata"].clone(),
            }
        }).collect();
        
        Ok(SearchResponse {
            results: search_results,
        })
    }
    
    // ... 其他方法实现
}
```

**HTTP API 服务**：

```rust
// vector-store-service/src/api.rs

use axum::{Router, routing::{post, get}, Json};

pub fn create_router(store: Arc<dyn VectorStore>) -> Router {
    Router::new()
        .route("/vectors", post(add_vectors))
        .route("/search", post(search))
        .route("/vectors/document/:id", delete(delete_by_document))
        .route("/vectors/dataset/:id", delete(delete_by_dataset))
        .route("/stats", get(get_stats))
        .route("/health", get(health_check))
        .with_state(store)
}

async fn add_vectors(
    State(store): State<Arc<dyn VectorStore>>,
    Json(request): Json<AddVectorsRequest>,
) -> Result<Json<AddVectorsResponse>, ApiError> {
    let response = store.add_vectors(request).await?;
    Ok(Json(response))
}

async fn search(
    State(store): State<Arc<dyn VectorStore>>,
    Json(request): Json<SearchRequest>,
) -> Result<Json<SearchResponse>, ApiError> {
    let response = store.search(request).await?;
    Ok(Json(response))
}

// ... 其他路由处理器
```

**TypeScript 客户端**：

```typescript
// packages/knowledge-service/src/core/vector-store-client.ts

/**
 * 向量存储客户端（连接到 Rust 服务）
 */
export class VectorStoreClient {
    private serviceUrl: string;
    
    constructor() {
        this.serviceUrl = process.env.VECTOR_STORE_SERVICE_URL || 'http://localhost:8080';
    }
    
    /**
     * 添加向量
     */
    async addVectors(vectors: VectorRecord[]): Promise<void> {
        const response = await fetch(`${this.serviceUrl}/vectors`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vectors }),
        });
        
        if (!response.ok) {
            throw new Error(`添加向量失败: ${response.statusText}`);
        }
    }
    
    /**
     * 搜索向量
     */
    async search(query: {
        embedding: number[];
        datasetId: string;
        limit: number;
    }): Promise<SearchResult[]> {
        const response = await fetch(`${this.serviceUrl}/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                embedding: query.embedding,
                dataset_id: query.datasetId,
                limit: query.limit,
            }),
        });
        
        if (!response.ok) {
            throw new Error(`向量搜索失败: ${response.statusText}`);
        }
        
        const data = await response.json();
        return data.results;
    }
    
    /**
     * 删除文档向量
     */
    async deleteByDocument(documentId: string): Promise<void> {
        const response = await fetch(`${this.serviceUrl}/vectors/document/${documentId}`, {
            method: 'DELETE',
        });
        
        if (!response.ok) {
            throw new Error(`删除文档向量失败: ${response.statusText}`);
        }
    }
    
    /**
     * 健康检查
     */
    async healthCheck(): Promise<boolean> {
        try {
            const response = await fetch(`${this.serviceUrl}/health`);
            return response.ok;
        } catch {
            return false;
        }
    }
}

// 导出单例
export const vectorStoreClient = new VectorStoreClient();
```

**配置说明**：

```bash
# 向量存储服务配置
VECTOR_STORE_SERVICE_URL=http://vector-store:8080

# Rust 服务配置（在 vector-store-service 中）
VECTOR_STORE_BACKEND=lancedb  # 或 weaviate, qdrant
LANCEDB_PATH=/data/lancedb
WEAVIATE_URL=http://weaviate:8080
```

**优势**：

1. **统一接口**：所有向量操作通过统一的 API，便于切换后端
2. **性能优化**：Rust 实现提供更高的性能和更低的资源消耗
3. **可扩展性**：轻松添加新的向量数据库后端（Weaviate、Qdrant、Milvus 等）
4. **独立部署**：向量服务可以独立扩展和升级
5. **类型安全**：Rust 的类型系统提供编译时保证

**迁移路径**：

1. **阶段 1**：实现 LanceDB 后端，保持 API 兼容
2. **阶段 2**：将现有代码迁移到新的客户端
3. **阶段 3**：添加 Weaviate 后端支持
4. **阶段 4**：根据需要添加其他后端


### 6. 优雅停机机制

**目的**：支持滚动更新时的平滑关闭，不中断正在处理的请求

**实现方案**：

```typescript
// packages/agent-service/src/utils/graceful-shutdown.ts

/**
 * 优雅停机管理器
 */
export class GracefulShutdownManager {
    private isShuttingDown = false;
    private activeRequests = new Set<string>();
    private shutdownTimeout: number;
    
    constructor(shutdownTimeout = 30000) {
        this.shutdownTimeout = shutdownTimeout;
        this.setupSignalHandlers();
    }
    
    /**
     * 注册请求
     */
    registerRequest(requestId: string): void {
        if (this.isShuttingDown) {
            throw new Error('服务正在关闭，不接受新请求');
        }
        this.activeRequests.add(requestId);
    }
    
    /**
     * 注销请求
     */
    unregisterRequest(requestId: string): void {
        this.activeRequests.delete(requestId);
    }
    
    /**
     * 检查是否正在关闭
     */
    isShutdown(): boolean {
        return this.isShuttingDown;
    }
    
    /**
     * 设置信号处理器
     */
    private setupSignalHandlers(): void {
        process.on('SIGTERM', () => this.shutdown('SIGTERM'));
        process.on('SIGINT', () => this.shutdown('SIGINT'));
    }
    
    /**
     * 执行优雅停机
     */
    private async shutdown(signal: string): Promise<void> {
        if (this.isShuttingDown) {
            return;
        }
        
        logger.info('收到停机信号，开始优雅关闭', { signal });
        this.isShuttingDown = true;
        
        // 1. 标记健康检查为不健康
        healthCheckManager.setUnhealthy();
        
        // 2. 等待活跃请求完成
        const startTime = Date.now();
        while (this.activeRequests.size > 0) {
            const elapsed = Date.now() - startTime;
            
            if (elapsed > this.shutdownTimeout) {
                logger.warn('等待请求完成超时，强制关闭', {
                    remainingRequests: this.activeRequests.size
                });
                break;
            }
            
            logger.info('等待请求完成', {
                activeRequests: this.activeRequests.size,
                elapsed
            });
            
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        // 3. 关闭数据库连接
        await closeAllConnections();
        
        logger.info('优雅停机完成');
        process.exit(0);
    }
}

// 全局实例
export const shutdownManager = new GracefulShutdownManager();
```

**在路由中使用**：

```typescript
// packages/agent-service/src/routes/chat.ts

import { shutdownManager } from '../utils/graceful-shutdown';

router.post('/chat', async (req, res) => {
    // 检查是否正在关闭
    if (shutdownManager.isShutdown()) {
        return res.status(503).json({ error: '服务正在关闭' });
    }
    
    const requestId = generateRequestId();
    
    try {
        // 注册请求
        shutdownManager.registerRequest(requestId);
        
        // 处理请求
        const result = await handleChat(req.body);
        res.json(result);
    } finally {
        // 注销请求
        shutdownManager.unregisterRequest(requestId);
    }
});
```


### 7. 健康检查增强

**目的**：验证所有外部依赖的连接状态，确保负载均衡器能准确判断节点健康

**实现方案**：

```typescript
// packages/agent-service/src/utils/health-check.ts

/**
 * 健康检查管理器
 */
export class HealthCheckManager {
    private healthy = true;
    
    /**
     * 设置为不健康（用于优雅停机）
     */
    setUnhealthy(): void {
        this.healthy = false;
    }
    
    /**
     * 执行完整健康检查
     */
    async check(): Promise<HealthCheckResult> {
        // 如果正在关闭，直接返回不健康
        if (!this.healthy) {
            return {
                status: 'unhealthy',
                reason: '服务正在关闭'
            };
        }
        
        const checks = await Promise.allSettled([
            this.checkPostgreSQL(),
            this.checkVectorStore(),
        ]);
        
        const results = {
            postgres: checks[0],
            vectorStore: checks[1],
        };
        
        // 任何依赖失败都返回不健康
        const allHealthy = checks.every(c => c.status === 'fulfilled');
        
        return {
            status: allHealthy ? 'healthy' : 'unhealthy',
            checks: results,
            timestamp: new Date().toISOString(),
        };
    }
    
    /**
     * 检查 PostgreSQL 连接
     */
    private async checkPostgreSQL(): Promise<void> {
        const client = await checkpointerPool.connect();
        try {
            await client.query('SELECT 1');
        } finally {
            client.release();
        }
    }
    
    /**
     * 检查向量存储服务连接
     */
    private async checkVectorStore(): Promise<void> {
        const response = await fetch(`${process.env.VECTOR_STORE_SERVICE_URL}/health`);
        if (!response.ok) {
            throw new Error('向量存储服务不可用');
        }
    }
    
    /**
     * 检查向量存储服务连接
     */
    private async checkVectorStore(): Promise<void> {
        // 检查向量存储服务健康状态
        const response = await fetch(`${process.env.VECTOR_STORE_SERVICE_URL}/health`);
        if (!response.ok) {
            throw new Error('向量存储服务不可用');
        }
    }
}

export const healthCheckManager = new HealthCheckManager();
```

**健康检查路由**：

```typescript
// packages/agent-service/src/routes/health.ts

router.get('/health', async (req, res) => {
    try {
        const result = await healthCheckManager.check();
        
        if (result.status === 'healthy') {
            res.status(200).json(result);
        } else {
            res.status(503).json(result);
        }
    } catch (error: any) {
        res.status(503).json({
            status: 'unhealthy',
            error: error.message
        });
    }
});

// 简单的存活检查（不检查依赖）
router.get('/health/liveness', (req, res) => {
    res.status(200).json({ status: 'alive' });
});

// 就绪检查（检查所有依赖）
router.get('/health/readiness', async (req, res) => {
    const result = await healthCheckManager.check();
    res.status(result.status === 'healthy' ? 200 : 503).json(result);
});
```


## 数据模型

### 会话状态模型

会话状态通过 LangGraph Checkpointer 自动管理，存储在 PostgreSQL 的 `checkpoints` 表中：

```typescript
interface CheckpointRecord {
    thread_id: string;          // 会话标识符
    checkpoint_ns: string;       // 命名空间（用于多租户）
    checkpoint_id: string;       // 检查点 ID
    parent_checkpoint_id: string | null;
    type: string;                // 检查点类型
    checkpoint: any;             // 状态快照（JSONB）
    metadata: any;               // 元数据
    created_at: Date;
}
```

### 技能缓存模型

```typescript
interface SkillBrief {
    id: string;                  // 技能 ID
    name: string;                // 技能名称
    description: string;         // 技能描述
}

// Redis 存储格式
// Key: skills:metadata
// Value: JSON.stringify(SkillBrief[])
// TTL: 3600 秒
```

### 追踪事件模型

```typescript
interface TraceEvent {
    id: string;                  // 事件 UUID
    run_id: string;              // 运行 ID
    parent_run_id: string | null;
    type: TraceEventType;        // 事件类型
    timestamp: Date;             // 时间戳
    duration: number | null;     // 执行时长（毫秒）
    name: string | null;         // 节点/工具名称
    input: any;                  // 输入数据（JSONB）
    output: any;                 // 输出数据（JSONB）
    token_usage: TokenUsage | null;
    error: string | null;        // 错误信息
    metadata: any;               // 额外元数据
    created_at: Date;
}
```

### 分布式锁模型

```typescript
// Redis 存储格式
// Key: lock:{thread_id}
// Value: {timestamp}_{random}  (锁令牌)
// TTL: 30000 毫秒（锁超时时间）
```


## 正确性属性

属性是一种特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性是人类可读规范和机器可验证正确性保证之间的桥梁。

### 属性 1：会话状态持久化一致性

*对于任何*会话状态更新操作，执行后应该在 PostgreSQL 的 checkpoints 表中存在对应的状态快照记录，且该记录的内容应该与当前会话状态一致。

**验证需求**：需求 1.1, 1.4, 5.2

### 属性 2：状态恢复幂等性

*对于任何*已持久化的会话状态，从数据库恢复后再次持久化应该产生等价的状态快照（忽略时间戳等元数据）。

**验证需求**：需求 1.2

### 属性 3：技能缓存命中优先

*对于任何*技能列表查询请求，如果 Redis 缓存中存在有效数据，则应该从缓存返回而不扫描文件系统，且返回的数据应该与文件系统扫描结果一致。

**验证需求**：需求 2.2, 2.4

### 属性 4：追踪事件持久化

*对于任何*追踪事件（graph_start、llm_start、tool_start 等），触发后应该在 PostgreSQL 的 trace_events 表中存在对应的记录。

**验证需求**：需求 3.1

### 属性 5：追踪失败不阻塞主流程

*对于任何*图执行过程，即使追踪日志写入失败，主流程也应该正常完成并返回正确结果。

**验证需求**：需求 3.4

### 属性 6：节点执行幂等性

*对于任何*图节点和输入状态，重复执行该节点应该产生相同的输出状态（对于确定性节点）或等价的输出状态（对于非确定性节点如 LLM 调用）。

**验证需求**：需求 6.1

### 属性 7：节点重试安全性

*对于任何*节点执行失败后的重试，重试执行不应该导致数据重复写入或状态不一致。

**验证需求**：需求 6.4

### 属性 8：分布式锁生命周期完整性

*对于任何*会话处理请求，如果成功获取了分布式锁，则在请求处理完成（无论成功或失败）后都应该释放该锁。

**验证需求**：需求 7.1, 7.3

### 属性 9：会话清理级联性

*对于任何*被标记为过期的会话，清理操作应该同时删除该会话在 checkpoints 表中的所有相关记录。

**验证需求**：需求 11.1, 11.3


## 错误处理

### 错误处理策略

**分层错误处理**：
1. **节点级别**：捕获节点内部错误，记录到状态中
2. **图级别**：通过条件边路由到错误处理节点
3. **应用级别**：全局错误处理器、熔断器、限流

### 外部依赖故障处理

**PostgreSQL 故障**：
- Checkpointer 写入失败：记录错误日志，继续执行（状态丢失风险）
- Checkpointer 读取失败：返回 503 错误，拒绝请求
- 连接池耗尽：等待可用连接或超时返回错误

**Redis 故障**：
- 技能缓存读取失败：降级到文件系统扫描
- 分布式锁获取失败：等待重试或返回 503 错误
- 连接断开：自动重连（ioredis 内置）

**LanceDB 故障**：
- 向量检索失败：返回空结果或降级到关键词搜索
- 服务不可用：健康检查返回不健康，负载均衡器摘除节点

### 重试策略

**指数退避重试**：
```typescript
async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    maxRetries = 3,
    baseDelay = 100
): Promise<T> {
    for (let i = 0; i < maxRetries; i++) {
        try {
            return await fn();
        } catch (error) {
            if (i === maxRetries - 1) throw error;
            
            const delay = baseDelay * Math.pow(2, i);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    throw new Error('不应该到达这里');
}
```

### 超时控制

**各层超时配置**：
- HTTP 请求超时：60 秒
- 数据库查询超时：10 秒
- Redis 操作超时：5 秒
- LLM 调用超时：90 秒
- 分布式锁等待超时：5 秒
- 优雅停机超时：30 秒


## 测试策略

### 双重测试方法

本系统采用单元测试和属性测试相结合的方式：

**单元测试**：
- 验证特定示例和边界情况
- 测试错误条件和异常处理
- 测试组件集成点
- 快速反馈，易于调试

**属性测试**：
- 验证跨所有输入的通用属性
- 通过随机化实现全面的输入覆盖
- 发现边界情况和意外行为
- 每个属性测试最少运行 100 次迭代

### 单元测试重点

**避免过多单元测试**：属性测试已经覆盖了大量输入场景，单元测试应该聚焦于：
- 特定的示例场景（如健康检查接口）
- 边界条件（如锁超时、连接池耗尽）
- 错误处理路径（如数据库连接失败）
- 集成点验证（如 Checkpointer 配置）

### 属性测试配置

**测试库选择**：
- 使用 `fast-check` 库（TypeScript 的属性测试库）
- 每个属性测试配置为最少 100 次迭代
- 使用种子值确保可重现性

**属性测试标签格式**：
```typescript
// Feature: compute-state-separation, Property 1: 会话状态持久化一致性
test('会话状态更新后应该在数据库中存在对应的检查点', async () => {
    await fc.assert(
        fc.asyncProperty(
            fc.record({
                threadId: fc.string(),
                messages: fc.array(fc.string()),
            }),
            async ({ threadId, messages }) => {
                // 测试逻辑
            }
        ),
        { numRuns: 100 }
    );
});
```

### 测试环境

**依赖服务**：
- 使用 Docker Compose 启动测试环境
- PostgreSQL 测试数据库
- Redis 测试实例
- Mock LanceDB 服务

**测试隔离**：
- 每个测试使用独立的 thread_id
- 测试后清理数据库状态
- 使用事务回滚确保隔离

### 集成测试

**端到端场景**：
1. 创建会话 → 发送消息 → 验证状态持久化
2. 模拟节点重启 → 恢复会话 → 继续对话
3. 并发请求 → 验证分布式锁 → 检查状态一致性
4. 触发优雅停机 → 验证请求完成 → 检查资源释放

### 性能测试

**负载测试场景**：
- 并发会话数：100-1000
- 每秒请求数：50-500
- 测试持续时间：10 分钟
- 监控指标：响应时间、错误率、资源使用

**压力测试**：
- 逐步增加负载直到系统饱和
- 识别瓶颈（数据库连接池、Redis 连接等）
- 验证优雅降级行为


## 部署架构

### 容器化部署

**Docker Compose 配置示例**：

```yaml
version: '3.8'

services:
  # 负载均衡器
  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
    depends_on:
      - agent-1
      - agent-2
  
  # 计算节点 1
  agent-1:
    build: ./packages/agent-service
    environment:
      - POSTGRES_HOST=postgres
      - REDIS_HOST=redis
      - LANCEDB_PATH=/mnt/shared/lancedb
    volumes:
      - shared-storage:/mnt/shared
    depends_on:
      - postgres
      - redis
  
  # 计算节点 2
  agent-2:
    build: ./packages/agent-service
    environment:
      - POSTGRES_HOST=postgres
      - REDIS_HOST=redis
      - LANCEDB_PATH=/mnt/shared/lancedb
    volumes:
      - shared-storage:/mnt/shared
    depends_on:
      - postgres
      - redis
  
  # PostgreSQL
  postgres:
    image: postgres:15
    environment:
      - POSTGRES_DB=langgraph
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=password
    volumes:
      - postgres-data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
  
  # Redis
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
  
  # 知识服务
  knowledge:
    build: ./packages/knowledge-service
    environment:
      - POSTGRES_HOST=postgres
      - LANCEDB_PATH=/mnt/shared/lancedb
    volumes:
      - shared-storage:/mnt/shared
    depends_on:
      - postgres

volumes:
  postgres-data:
  redis-data:
  shared-storage:
```

### Kubernetes 部署

**关键配置**：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: agent-service
spec:
  replicas: 3
  selector:
    matchLabels:
      app: agent-service
  template:
    metadata:
      labels:
        app: agent-service
    spec:
      containers:
      - name: agent
        image: agent-service:latest
        env:
        - name: POSTGRES_HOST
          value: "postgres-service"
        - name: REDIS_HOST
          value: "redis-service"
        - name: LANCEDB_PATH
          value: "/mnt/shared/lancedb"
        volumeMounts:
        - name: shared-storage
          mountPath: /mnt/shared
        livenessProbe:
          httpGet:
            path: /health/liveness
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health/readiness
            port: 3000
          initialDelaySeconds: 10
          periodSeconds: 5
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "2000m"
      volumes:
      - name: shared-storage
        persistentVolumeClaim:
          claimName: lancedb-pvc
```

### 环境变量配置

**必需配置**：
```bash
# PostgreSQL
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=langgraph
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password
POSTGRES_POOL_MAX=20

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=your_password
REDIS_DB=0

# LanceDB
LANCEDB_PATH=/mnt/shared/lancedb
# 或使用远程服务
# LANCEDB_SERVICE_URL=http://lancedb:8000

# 会话配置
SESSION_TIMEOUT_MS=1800000  # 30 分钟

# 锁配置
LOCK_TIMEOUT_MS=30000       # 30 秒
LOCK_WAIT_MS=5000           # 5 秒

# 优雅停机
SHUTDOWN_TIMEOUT_MS=30000   # 30 秒
```

### 监控和可观测性

**Prometheus 指标**：
```typescript
// packages/agent-service/src/utils/metrics.ts

import { Registry, Counter, Histogram, Gauge } from 'prom-client';

export const register = new Registry();

// 请求计数
export const requestCounter = new Counter({
    name: 'agent_requests_total',
    help: '总请求数',
    labelNames: ['method', 'path', 'status'],
    registers: [register],
});

// 请求延迟
export const requestDuration = new Histogram({
    name: 'agent_request_duration_seconds',
    help: '请求处理时长',
    labelNames: ['method', 'path'],
    buckets: [0.1, 0.5, 1, 2, 5, 10],
    registers: [register],
});

// 活跃会话数
export const activeSessions = new Gauge({
    name: 'agent_active_sessions',
    help: '当前活跃会话数',
    registers: [register],
});

// 分布式锁等待时间
export const lockWaitDuration = new Histogram({
    name: 'agent_lock_wait_duration_seconds',
    help: '分布式锁等待时长',
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
    registers: [register],
});
```

**日志聚合**：
- 使用结构化日志（JSON 格式）
- 集成 ELK Stack 或 Loki
- 包含 trace_id 用于分布式追踪

**分布式追踪**：
- 集成 OpenTelemetry
- 追踪跨服务调用链路
- 关联日志和指标


## 迁移策略

### 渐进式迁移路径

**阶段 1：基础设施准备**（1-2 天）
1. 部署 PostgreSQL 和 Redis
2. 创建数据库表结构
3. 配置连接池和客户端
4. 验证基础连接

**阶段 2：Checkpointer 集成**（2-3 天）
1. 安装 `@langchain/langgraph-checkpoint-postgres`
2. 实现 Checkpointer 初始化
3. 修改图编译配置
4. 测试状态持久化
5. 保留旧的 session.ts 作为备份

**阶段 3：技能缓存迁移**（1-2 天）
1. 实现 SkillCache 类
2. 修改 loadSkillsMetadata 函数
3. 添加缓存刷新 API
4. 测试缓存命中和降级

**阶段 4：追踪日志迁移**（2-3 天）
1. 创建 trace_events 表
2. 实现 PostgresTracer
3. 修改 tracer-factory 配置
4. 测试日志写入和查询
5. 保留 LocalFileTracer 作为备选

**阶段 5：分布式锁实现**（2-3 天）
1. 实现 DistributedLock 类
2. 在路由中集成锁机制
3. 测试并发场景
4. 监控锁等待时间

**阶段 6：优雅停机和健康检查**（1-2 天）
1. 实现 GracefulShutdownManager
2. 增强 HealthCheckManager
3. 配置 Kubernetes 探针
4. 测试滚动更新

**阶段 7：LanceDB 服务化**（3-5 天）
1. 配置共享存储（NFS/EFS）
2. 迁移 LanceDB 数据
3. 更新配置路径
4. 测试多节点访问
5. （可选）实现远程服务封装

**阶段 8：监控和可观测性**（2-3 天）
1. 集成 Prometheus 指标
2. 配置日志聚合
3. 设置告警规则
4. 创建监控仪表板

**阶段 9：压力测试和优化**（3-5 天）
1. 执行负载测试
2. 识别性能瓶颈
3. 优化连接池配置
4. 调整超时参数
5. 验证水平扩展能力

**阶段 10：生产部署**（1-2 天）
1. 准备生产环境配置
2. 执行数据库迁移
3. 滚动更新服务
4. 监控关键指标
5. 准备回滚方案

### 回滚策略

**快速回滚**：
- 保留旧版本镜像
- 使用 Kubernetes Deployment 回滚
- 数据库迁移使用可逆脚本

**数据一致性**：
- Checkpointer 数据向后兼容
- 技能缓存可以重建
- 追踪日志不影响主流程

### 风险评估

**高风险项**：
1. **Checkpointer 故障**：可能导致会话状态丢失
   - 缓解：保留内存备份，逐步切换
2. **分布式锁死锁**：可能导致请求阻塞
   - 缓解：设置合理超时，监控锁等待时间
3. **数据库连接池耗尽**：可能导致服务不可用
   - 缓解：配置合理的池大小，实现熔断机制

**中风险项**：
1. **Redis 故障**：技能缓存失效，性能下降
   - 缓解：降级到文件系统扫描
2. **LanceDB 迁移**：向量数据迁移耗时
   - 缓解：使用共享存储，避免数据复制

**低风险项**：
1. **追踪日志迁移**：不影响主流程
2. **监控指标集成**：可以后续补充

## 总结

本设计文档描述了将 LangGraph 多智能体系统改造为支持集群化部署的完整方案。通过实现计算与状态的彻底分离，系统将具备水平扩展能力和高可用性。核心改造包括：

1. **状态持久化**：使用 AsyncPostgresSaver 替代内存存储
2. **缓存共享**：使用 Redis 缓存技能元数据
3. **日志集中化**：追踪日志写入 PostgreSQL
4. **并发控制**：使用 Redis 分布式锁
5. **优雅运维**：支持优雅停机和健康检查

改造后的系统将能够：
- 支持多个计算节点并行处理请求
- 节点故障时自动恢复会话状态
- 通过增加节点实现水平扩展
- 支持滚动更新不中断服务
- 提供完整的监控和可观测性

通过渐进式迁移策略，可以降低风险并确保平滑过渡。
