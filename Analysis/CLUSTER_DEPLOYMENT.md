# 集群部署指南

## 概述

本系统支持 Kubernetes 集群化部署，实现计算与状态分离架构，支持水平扩展和高可用。

## 架构特性

### 计算状态分离

- **无状态计算节点**: Agent Service 不保存任何本地状态
- **状态持久化**: 所有状态存储在 PostgreSQL
- **会话共享**: 任意节点可处理任意会话
- **分布式锁**: 防止并发冲突
- **优雅停机**: 滚动更新零停机

### 核心组件

1. **Agent Service** (无状态)
   - 副本数: 3-10 (自动扩缩容)
   - 资源: 512Mi-2Gi 内存, 500m-2000m CPU
   - 健康检查: Liveness + Readiness 探针

2. **PostgreSQL** (有状态)
   - StatefulSet 部署
   - 持久化存储: 10Gi
   - 存储内容: 会话、检查点、技能缓存、分布式锁、追踪日志

3. **Vector Store Service** (有状态)
   - 副本数: 2
   - 持久化存储: 50Gi (ReadWriteMany)
   - 存储内容: 向量嵌入数据

## 快速部署

### 前置条件

- Kubernetes 集群 (v1.20+)
- kubectl 命令行工具
- 持久化存储支持 (StorageClass)

### 部署步骤

```bash
# 1. 创建命名空间
kubectl apply -f k8s/namespace-and-ingress.yaml

# 2. 部署 PostgreSQL
kubectl apply -f k8s/postgres-statefulset.yaml

# 3. 等待 PostgreSQL 就绪
kubectl wait --for=condition=ready pod -l app=postgres -n langgraph --timeout=300s

# 4. 执行数据库迁移
kubectl exec -it postgres-0 -n langgraph -- psql -U postgres -d personnel_db -f /migrations/init.sql

# 5. 部署向量存储服务
kubectl apply -f k8s/vector-store-deployment.yaml

# 6. 部署 Agent Service
kubectl apply -f k8s/agent-service-deployment.yaml

# 7. 验证部署
kubectl get pods -n langgraph
kubectl get svc -n langgraph
```

### 配置说明

#### 1. 修改 Secret

编辑 `k8s/agent-service-deployment.yaml`:

```yaml
stringData:
  DASHSCOPE_API_KEY: "your_actual_api_key"  # 替换为实际 API Key
  DATABASE_URL: "postgres://user:pass@postgres-service:5432/personnel_db"
```

#### 2. 修改 ConfigMap

根据需要调整配置参数:

```yaml
data:
  # 会话过期时间（30分钟）
  SESSION_TTL: "1800000"
  
  # 数据库连接池（生产环境建议增大）
  DB_POOL_MAX: "20"
  
  # 副本数（通过 HPA 自动调整）
  # 在 Deployment 中配置
```

#### 3. 资源限制

根据实际负载调整资源配置:

```yaml
resources:
  requests:
    memory: "512Mi"   # 最小内存
    cpu: "500m"       # 最小 CPU
  limits:
    memory: "2Gi"     # 最大内存
    cpu: "2000m"      # 最大 CPU
```

## 水平扩缩容

### 自动扩缩容 (HPA)

系统已配置 HorizontalPodAutoscaler:

```yaml
minReplicas: 3      # 最小副本数
maxReplicas: 10     # 最大副本数
metrics:
  - CPU: 70%        # CPU 使用率阈值
  - Memory: 80%     # 内存使用率阈值
```

### 手动扩缩容

```bash
# 扩容到 5 个副本
kubectl scale deployment agent-service -n langgraph --replicas=5

# 查看扩容状态
kubectl get pods -n langgraph -l app=agent-service
```

## 健康检查

### Liveness 探针

检查服务是否存活:

```yaml
livenessProbe:
  httpGet:
    path: /api/health/liveness
    port: 8910
  initialDelaySeconds: 30
  periodSeconds: 10
```

### Readiness 探针

检查服务是否就绪:

```yaml
readinessProbe:
  httpGet:
    path: /api/health/readiness
    port: 8910
  initialDelaySeconds: 10
  periodSeconds: 5
```

## 滚动更新

### 更新策略

```bash
# 1. 构建新镜像
docker build -t agent-service:v2 .

# 2. 推送到镜像仓库
docker push agent-service:v2

# 3. 更新 Deployment
kubectl set image deployment/agent-service agent-service=agent-service:v2 -n langgraph

# 4. 查看更新状态
kubectl rollout status deployment/agent-service -n langgraph
```

### 回滚

```bash
# 回滚到上一个版本
kubectl rollout undo deployment/agent-service -n langgraph

# 查看回滚历史
kubectl rollout history deployment/agent-service -n langgraph
```

## 监控和日志

### 查看日志

```bash
# 查看所有 Pod 日志
kubectl logs -f -l app=agent-service -n langgraph

# 查看特定 Pod 日志
kubectl logs -f agent-service-xxx-yyy -n langgraph

# 查看最近 100 行日志
kubectl logs --tail=100 agent-service-xxx-yyy -n langgraph
```

### 监控指标

访问 Prometheus 指标端点:

```bash
# 端口转发
kubectl port-forward svc/agent-service 8910:8910 -n langgraph

# 访问指标
curl http://localhost:8910/api/metrics
```

### 健康检查

```bash
# Liveness 检查
curl http://localhost:8910/api/health/liveness

# Readiness 检查
curl http://localhost:8910/api/health/readiness
```

## 故障排查

### Pod 无法启动

```bash
# 查看 Pod 状态
kubectl describe pod agent-service-xxx-yyy -n langgraph

# 查看事件
kubectl get events -n langgraph --sort-by='.lastTimestamp'

# 常见问题:
# 1. 镜像拉取失败 - 检查镜像名称和仓库权限
# 2. 资源不足 - 检查节点资源
# 3. 配置错误 - 检查 ConfigMap 和 Secret
```

### 数据库连接失败

```bash
# 检查 PostgreSQL 状态
kubectl get pods -l app=postgres -n langgraph

# 测试数据库连接
kubectl exec -it postgres-0 -n langgraph -- psql -U postgres -d personnel_db -c "SELECT 1"

# 检查 DATABASE_URL 配置
kubectl get secret agent-service-secret -n langgraph -o yaml
```

### 服务不可达

```bash
# 检查 Service
kubectl get svc -n langgraph

# 检查 Endpoints
kubectl get endpoints agent-service -n langgraph

# 测试服务连接
kubectl run -it --rm debug --image=curlimages/curl --restart=Never -n langgraph -- curl http://agent-service:8910/api/health/liveness
```

## 性能调优

### 数据库连接池

根据副本数调整连接池大小:

```yaml
# 副本数 * DB_POOL_MAX 不应超过 PostgreSQL max_connections
DB_POOL_MAX: "20"  # 3 副本 * 20 = 60 连接
```

### 会话清理

调整清理频率和批次大小:

```yaml
SESSION_CLEANUP_INTERVAL: "300000"  # 5 分钟
SESSION_CLEANUP_BATCH_SIZE: "100"   # 每次 100 个
```

### 资源配置

根据实际负载调整:

```yaml
# 低负载 (< 100 QPS)
requests:
  memory: "512Mi"
  cpu: "500m"

# 中负载 (100-500 QPS)
requests:
  memory: "1Gi"
  cpu: "1000m"

# 高负载 (> 500 QPS)
requests:
  memory: "2Gi"
  cpu: "2000m"
```

## 安全建议

### 1. Secret 管理

使用外部 Secret 管理工具:

```bash
# 使用 Sealed Secrets
kubeseal --format=yaml < secret.yaml > sealed-secret.yaml

# 使用 External Secrets Operator
# 从 AWS Secrets Manager / HashiCorp Vault 同步
```

### 2. 网络策略

限制 Pod 间通信:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: agent-service-netpol
spec:
  podSelector:
    matchLabels:
      app: agent-service
  policyTypes:
  - Ingress
  - Egress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          app: ingress-nginx
  egress:
  - to:
    - podSelector:
        matchLabels:
          app: postgres
```

### 3. RBAC

最小权限原则:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: agent-service-sa
  namespace: langgraph
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: agent-service-role
  namespace: langgraph
rules:
- apiGroups: [""]
  resources: ["configmaps"]
  verbs: ["get", "list"]
```

## 备份和恢复

### 数据库备份

```bash
# 创建备份
kubectl exec postgres-0 -n langgraph -- pg_dump -U postgres personnel_db > backup.sql

# 恢复备份
kubectl exec -i postgres-0 -n langgraph -- psql -U postgres personnel_db < backup.sql
```

### 向量数据备份

```bash
# 备份 PVC 数据
kubectl cp langgraph/vector-store-xxx:/data/lancedb ./lancedb-backup

# 恢复数据
kubectl cp ./lancedb-backup langgraph/vector-store-xxx:/data/lancedb
```

## 相关文档

- [迁移指南](./MIGRATION_GUIDE.md) - 从单节点迁移到集群
- [数据库设计](./DATABASE_DESIGN.md) - 数据库表结构说明
- [配置说明](./CONFIGURATION.md) - 环境变量配置详解
- [架构设计](../ARCHITECTURE.md) - 系统架构说明

## 常见问题

### Q: 如何增加副本数？

A: 修改 Deployment 的 replicas 或调整 HPA 的 minReplicas/maxReplicas。

### Q: 数据库连接数不够怎么办？

A: 增大 PostgreSQL 的 max_connections 或减小 DB_POOL_MAX。

### Q: 如何实现跨区域部署？

A: 使用 PostgreSQL 主从复制或 CockroachDB 等分布式数据库。

### Q: 向量数据如何共享？

A: 使用支持 ReadWriteMany 的存储类（如 NFS、CephFS）。

### Q: 如何监控系统性能？

A: 集成 Prometheus + Grafana，使用 /api/metrics 端点。
