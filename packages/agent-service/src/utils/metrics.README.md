# Prometheus 指标模块

本模块提供了系统运行时的关键指标收集功能，用于监控和可观测性。

## 功能概述

该模块实现了以下指标：

### 核心指标

1. **请求计数器** (`agent_requests_total`)
   - 记录系统接收的总请求数
   - 标签：`method`（HTTP 方法）、`path`（请求路径）、`status`（状态码）

2. **请求延迟** (`agent_request_duration_seconds`)
   - 记录请求处理时长的分布
   - 标签：`method`、`path`
   - Buckets: [0.1, 0.5, 1, 2, 5, 10] 秒

3. **活跃会话数** (`agent_active_sessions`)
   - 记录当前系统中活跃的会话数量

4. **分布式锁等待时间** (`agent_lock_wait_duration_seconds`)
   - 记录获取分布式锁的等待时长分布
   - Buckets: [0.01, 0.05, 0.1, 0.5, 1, 5] 秒

### 扩展指标

5. **数据库连接池状态** (`agent_db_pool_size`)
   - 记录数据库连接池的使用情况
   - 标签：`pool_type`（连接池类型）、`state`（total/idle/active）

6. **技能缓存命中率** (`agent_skill_cache_hits_total`)
   - 记录技能缓存的命中和未命中次数
   - 标签：`result`（hit/miss）

7. **向量存储操作** (`agent_vector_store_operations_total`)
   - 记录向量存储的操作次数和结果
   - 标签：`operation`（操作类型）、`status`（success/error）

8. **向量存储延迟** (`agent_vector_store_latency_seconds`)
   - 记录向量存储操作的延迟分布
   - 标签：`operation`
   - Buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5] 秒

9. **LLM 调用计数** (`agent_llm_calls_total`)
   - 记录 LLM 调用次数和结果
   - 标签：`model`（模型名称）、`status`（success/error）

10. **LLM 调用延迟** (`agent_llm_latency_seconds`)
    - 记录 LLM 调用的延迟分布
    - 标签：`model`
    - Buckets: [0.5, 1, 2, 5, 10, 30, 60] 秒

11. **Token 使用量** (`agent_token_usage_total`)
    - 记录 LLM 的 token 使用情况
    - 标签：`model`、`type`（prompt/completion）

12. **错误计数** (`agent_errors_total`)
    - 记录系统中发生的错误次数
    - 标签：`type`（错误类型）、`component`（组件名称）

13. **优雅停机状态** (`agent_shutdown_status`)
    - 记录系统是否处于优雅停机状态
    - 值：0=正常运行，1=正在关闭

## 使用方法

### 1. 记录 HTTP 请求指标

```typescript
import { recordRequest } from './utils/metrics';

// 在路由处理器中
router.get('/api/chat', async (req, res) => {
    const startTime = Date.now();
    
    try {
        // 处理请求
        const result = await handleChat(req.body);
        
        // 记录成功请求
        const duration = (Date.now() - startTime) / 1000;
        recordRequest('GET', '/api/chat', 200, duration);
        
        res.json(result);
    } catch (error) {
        // 记录失败请求
        const duration = (Date.now() - startTime) / 1000;
        recordRequest('GET', '/api/chat', 500, duration);
        
        res.status(500).json({ error: error.message });
    }
});
```

### 2. 记录分布式锁等待时间

```typescript
import { recordLockWait } from './utils/metrics';
import { distributedLock } from './utils/distributed-lock';

async function processWithLock(threadId: string) {
    const startTime = Date.now();
    
    // 获取锁
    const lockToken = await distributedLock.acquire(threadId);
    
    // 记录等待时间
    const waitTime = (Date.now() - startTime) / 1000;
    recordLockWait(waitTime);
    
    try {
        // 处理业务逻辑
        await doWork();
    } finally {
        await distributedLock.release(threadId, lockToken);
    }
}
```

### 3. 更新活跃会话数

```typescript
import { updateActiveSessions } from './utils/metrics';

// 定期更新活跃会话数
setInterval(async () => {
    const count = await getActiveSessionCount();
    updateActiveSessions(count);
}, 10000); // 每 10 秒更新一次
```

### 4. 记录技能缓存结果

```typescript
import { recordSkillCache } from './utils/metrics';

async function loadSkills() {
    // 尝试从缓存加载
    const cached = await skillCache.getSkills();
    
    if (cached) {
        recordSkillCache(true); // 缓存命中
        return cached;
    }
    
    recordSkillCache(false); // 缓存未命中
    
    // 从文件系统加载
    const skills = await scanSkillsFromFileSystem();
    await skillCache.setSkills(skills);
    
    return skills;
}
```

### 5. 记录向量存储操作

```typescript
import { recordVectorStoreOperation } from './utils/metrics';

async function searchVectors(query: string) {
    const startTime = Date.now();
    
    try {
        const results = await vectorStore.search(query);
        
        const duration = (Date.now() - startTime) / 1000;
        recordVectorStoreOperation('search', 'success', duration);
        
        return results;
    } catch (error) {
        const duration = (Date.now() - startTime) / 1000;
        recordVectorStoreOperation('search', 'error', duration);
        
        throw error;
    }
}
```

### 6. 记录 LLM 调用

```typescript
import { recordLLMCall } from './utils/metrics';

async function callLLM(prompt: string, model: string) {
    const startTime = Date.now();
    
    try {
        const response = await llm.invoke(prompt);
        
        const duration = (Date.now() - startTime) / 1000;
        const tokens = {
            prompt: response.usage?.prompt_tokens || 0,
            completion: response.usage?.completion_tokens || 0,
        };
        
        recordLLMCall(model, 'success', duration, tokens);
        
        return response;
    } catch (error) {
        const duration = (Date.now() - startTime) / 1000;
        recordLLMCall(model, 'error', duration);
        
        throw error;
    }
}
```

### 7. 记录错误

```typescript
import { recordError } from './utils/metrics';

try {
    await processRequest();
} catch (error) {
    // 记录错误
    recordError('database_error', 'checkpointer');
    
    // 处理错误
    logger.error('处理请求失败', { error });
}
```

### 8. 更新数据库连接池状态

```typescript
import { updateDbPoolStatus } from './utils/metrics';

// 定期更新连接池状态
setInterval(() => {
    const pool = getPostgresPool();
    
    updateDbPoolStatus(
        'postgres',
        pool.totalCount,
        pool.idleCount,
        pool.totalCount - pool.idleCount
    );
}, 10000); // 每 10 秒更新一次
```

### 9. 设置优雅停机状态

```typescript
import { setShutdownStatus } from './utils/metrics';

// 在优雅停机管理器中
class GracefulShutdownManager {
    private async shutdown() {
        // 标记为正在关闭
        setShutdownStatus(true);
        
        // 执行关闭逻辑
        await this.waitForActiveRequests();
        await this.closeConnections();
        
        process.exit(0);
    }
}
```

## 暴露指标

### Prometheus 格式

```typescript
import { getMetrics } from './utils/metrics';
import express from 'express';

const app = express();

// 暴露 Prometheus 格式的指标
app.get('/metrics', async (req, res) => {
    res.set('Content-Type', 'text/plain');
    res.send(await getMetrics());
});
```

### JSON 格式

```typescript
import { getMetricsJSON } from './utils/metrics';

// 暴露 JSON 格式的指标（供前端使用）
app.get('/metrics/json', async (req, res) => {
    res.json(await getMetricsJSON());
});
```

## 指标查询示例

### Prometheus 查询语言 (PromQL)

```promql
# 每秒请求数（QPS）
rate(agent_requests_total[5m])

# 按状态码分组的请求数
sum by (status) (agent_requests_total)

# P95 请求延迟
histogram_quantile(0.95, rate(agent_request_duration_seconds_bucket[5m]))

# 平均锁等待时间
rate(agent_lock_wait_duration_seconds_sum[5m]) / rate(agent_lock_wait_duration_seconds_count[5m])

# 技能缓存命中率
sum(rate(agent_skill_cache_hits_total{result="hit"}[5m])) / sum(rate(agent_skill_cache_hits_total[5m]))

# 向量存储错误率
sum(rate(agent_vector_store_operations_total{status="error"}[5m])) / sum(rate(agent_vector_store_operations_total[5m]))

# LLM Token 使用量（每分钟）
sum by (model) (rate(agent_token_usage_total[1m]) * 60)
```

## 最佳实践

1. **及时记录指标**：在关键操作点记录指标，不要延迟
2. **使用合适的标签**：标签应该有限且有意义，避免高基数标签
3. **选择合适的指标类型**：
   - Counter：单调递增的计数（请求数、错误数）
   - Gauge：可增可减的值（活跃会话数、连接池大小）
   - Histogram：分布统计（延迟、大小）
4. **设置合理的 buckets**：根据实际业务场景调整 histogram 的 buckets
5. **避免过度记录**：不要在高频循环中记录指标，会影响性能
6. **错误容错**：指标记录失败不应影响主业务逻辑

## 监控告警建议

### 关键告警规则

```yaml
# 高错误率告警
- alert: HighErrorRate
  expr: rate(agent_errors_total[5m]) > 10
  for: 5m
  annotations:
    summary: "错误率过高"

# 请求延迟告警
- alert: HighLatency
  expr: histogram_quantile(0.95, rate(agent_request_duration_seconds_bucket[5m])) > 5
  for: 5m
  annotations:
    summary: "P95 延迟超过 5 秒"

# 锁等待时间告警
- alert: HighLockWaitTime
  expr: histogram_quantile(0.95, rate(agent_lock_wait_duration_seconds_bucket[5m])) > 1
  for: 5m
  annotations:
    summary: "锁等待时间过长"

# 数据库连接池耗尽告警
- alert: DbPoolExhausted
  expr: agent_db_pool_size{state="idle"} < 2
  for: 2m
  annotations:
    summary: "数据库连接池几乎耗尽"
```

## 相关文档

- [Prometheus 官方文档](https://prometheus.io/docs/)
- [prom-client 库文档](https://github.com/siimon/prom-client)
- [PromQL 查询语言](https://prometheus.io/docs/prometheus/latest/querying/basics/)
