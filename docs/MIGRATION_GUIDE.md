# 迁移指南：从单节点到集群部署

## 概述

本指南帮助您将现有的单节点 LangGraph Agent 系统迁移到 Kubernetes 集群化部署。

## 迁移前准备

### 1. 评估当前系统

```bash
# 检查当前数据量
psql -U postgres -d personnel_db -c "
SELECT 
  'sessions' as table_name, COUNT(*) as count FROM bun_sessions
UNION ALL
SELECT 'messages', COUNT(*) FROM bun_messages
UNION ALL
SELECT 'checkpoints', COUNT(*) FROM checkpoints;
"

# 检查磁盘使用
du -sh ./data/lancedb
du -sh ./logs
```

### 2. 备份数据

```bash
# 备份数据库
pg_dump -U postgres personnel_db > backup_$(date +%Y%m%d).sql

# 备份向量数据
tar -czf lancedb_backup_$(date +%Y%m%d).tar.gz ./data/lancedb

# 备份配置
cp .env .env.backup
```

### 3. 准备集群环境

- Kubernetes 集群 (v1.20+)
- kubectl 配置完成
- 持久化存储 (StorageClass)
- 镜像仓库访问权限

## 迁移步骤

### 阶段1: 准备镜像

#### 1.1 构建 Agent Service 镜像

创建 `Dockerfile`:

```dockerfile
FROM oven/bun:1-alpine

WORKDIR /app

# 复制依赖文件
COPY package.json bun.lockb ./
COPY packages/agent-service/package.json ./packages/agent-service/

# 安装依赖
RUN bun install --frozen-lockfile

# 复制源代码
COPY packages/agent-service ./packages/agent-service
COPY skills ./skills

# 设置工作目录
WORKDIR /app/packages/agent-service

# 暴露端口
EXPOSE 8910

# 启动命令
CMD ["bun", "run", "src/main.ts"]
```

构建和推送:

```bash
# 构建镜像
docker build -t your-registry/agent-service:v1.0.0 .

# 推送到镜像仓库
docker push your-registry/agent-service:v1.0.0
```

#### 1.2 构建 Vector Store 镜像

```dockerfile
FROM rust:1.75-alpine as builder

WORKDIR /app
COPY vector-store-service ./

RUN cargo build --release

FROM alpine:latest
COPY --from=builder /app/target/release/vector-store-service /usr/local/bin/

EXPOSE 8914
CMD ["vector-store-service"]
```

```bash
docker build -t your-registry/vector-store:v1.0.0 -f Dockerfile.vector .
docker push your-registry/vector-store:v1.0.0
```

### 阶段2: 部署基础设施

#### 2.1 创建命名空间

```bash
kubectl apply -f k8s/namespace-and-ingress.yaml
```

#### 2.2 部署 PostgreSQL

```bash
# 应用配置
kubectl apply -f k8s/postgres-statefulset.yaml

# 等待就绪
kubectl wait --for=condition=ready pod -l app=postgres -n langgraph --timeout=300s

# 验证
kubectl exec -it postgres-0 -n langgraph -- psql -U postgres -c "SELECT version();"
```

#### 2.3 恢复数据库

```bash
# 复制备份文件到 Pod
kubectl cp backup_20260203.sql langgraph/postgres-0:/tmp/

# 恢复数据
kubectl exec -it postgres-0 -n langgraph -- psql -U postgres -d personnel_db -f /tmp/backup_20260203.sql

# 验证数据
kubectl exec -it postgres-0 -n langgraph -- psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM bun_sessions;"
```

### 阶段3: 迁移向量数据

#### 3.1 部署向量存储服务

```bash
kubectl apply -f k8s/vector-store-deployment.yaml

# 等待 PVC 创建
kubectl get pvc -n langgraph
```

#### 3.2 恢复向量数据

```bash
# 获取 Pod 名称
POD=$(kubectl get pod -l app=vector-store -n langgraph -o jsonpath='{.items[0].metadata.name}')

# 复制数据
kubectl cp lancedb_backup_20260203.tar.gz langgraph/$POD:/tmp/

# 解压数据
kubectl exec -it $POD -n langgraph -- tar -xzf /tmp/lancedb_backup_20260203.tar.gz -C /data/

# 验证
kubectl exec -it $POD -n langgraph -- ls -lh /data/lancedb
```

### 阶段4: 部署应用服务

#### 4.1 配置 Secret

编辑 `k8s/agent-service-deployment.yaml`:

```yaml
stringData:
  DASHSCOPE_API_KEY: "your_actual_api_key"
  DATABASE_URL: "postgres://postgres:postgres@postgres-service:5432/personnel_db"
```

#### 4.2 部署 Agent Service

```bash
# 应用配置
kubectl apply -f k8s/agent-service-deployment.yaml

# 查看部署状态
kubectl get pods -n langgraph -l app=agent-service

# 查看日志
kubectl logs -f -l app=agent-service -n langgraph
```

### 阶段5: 验证和测试

#### 5.1 健康检查

```bash
# 端口转发
kubectl port-forward svc/agent-service 8910:8910 -n langgraph &

# Liveness 检查
curl http://localhost:8910/api/health/liveness

# Readiness 检查
curl http://localhost:8910/api/health/readiness

# 预期输出
{
  "status": "healthy",
  "checks": {
    "database": "ok",
    "vectorStore": "ok"
  }
}
```

#### 5.2 功能测试

```bash
# 测试会话创建
curl -X POST http://localhost:8910/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "你好", "sessionId": "test-session"}'

# 测试会话列表
curl http://localhost:8910/api/sessions

# 测试监控指标
curl http://localhost:8910/api/metrics
```

#### 5.3 压力测试

```bash
# 使用 Apache Bench
ab -n 1000 -c 10 http://localhost:8910/api/health/liveness

# 观察 HPA 扩容
kubectl get hpa -n langgraph -w
```

### 阶段6: 切换流量

#### 6.1 配置 Ingress

```bash
# 应用 Ingress 配置
kubectl apply -f k8s/namespace-and-ingress.yaml

# 获取 Ingress IP
kubectl get ingress -n langgraph
```

#### 6.2 更新 DNS

```bash
# 将域名指向 Ingress IP
# agent.example.com -> <INGRESS_IP>
```

#### 6.3 灰度发布（可选）

使用 Ingress 权重分流:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  annotations:
    nginx.ingress.kubernetes.io/canary: "true"
    nginx.ingress.kubernetes.io/canary-weight: "20"  # 20% 流量到新集群
```

### 阶段7: 监控和优化

#### 7.1 配置监控

```bash
# 部署 Prometheus (如果未部署)
helm install prometheus prometheus-community/prometheus -n monitoring

# 配置 ServiceMonitor
kubectl apply -f k8s/service-monitor.yaml
```

#### 7.2 配置告警

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: agent-service-alerts
spec:
  groups:
  - name: agent-service
    rules:
    - alert: HighErrorRate
      expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.05
      annotations:
        summary: "High error rate detected"
```

#### 7.3 性能调优

根据监控数据调整:

```yaml
# 调整副本数
kubectl scale deployment agent-service -n langgraph --replicas=5

# 调整资源限制
kubectl set resources deployment agent-service -n langgraph \
  --requests=cpu=1000m,memory=1Gi \
  --limits=cpu=2000m,memory=2Gi
```

## 回滚方案

### 场景1: 应用问题回滚

```bash
# 回滚到上一个版本
kubectl rollout undo deployment/agent-service -n langgraph

# 查看回滚状态
kubectl rollout status deployment/agent-service -n langgraph
```

### 场景2: 完全回滚到单节点

```bash
# 1. 停止集群服务
kubectl scale deployment agent-service -n langgraph --replicas=0

# 2. 备份集群数据
kubectl exec postgres-0 -n langgraph -- pg_dump -U postgres personnel_db > cluster_backup.sql

# 3. 恢复到单节点
psql -U postgres -d personnel_db < cluster_backup.sql

# 4. 启动单节点服务
cd packages/agent-service
bun run dev
```

### 场景3: 数据回滚

```bash
# 恢复到迁移前的备份
kubectl exec -i postgres-0 -n langgraph -- psql -U postgres -d personnel_db < backup_20260203.sql
```

## 常见问题

### Q1: 迁移过程中服务中断多久？

A: 使用灰度发布可以实现零停机迁移。完全切换通常需要 5-10 分钟。

### Q2: 数据迁移失败怎么办？

A: 使用备份恢复到迁移前状态，检查错误日志后重新迁移。

### Q3: 如何验证数据完整性？

A: 对比迁移前后的数据量和关键记录:

```sql
-- 检查会话数
SELECT COUNT(*) FROM bun_sessions;

-- 检查消息数
SELECT COUNT(*) FROM bun_messages;

-- 检查检查点数
SELECT COUNT(*) FROM checkpoints;
```

### Q4: 性能下降怎么办？

A: 检查以下方面:
- 数据库连接池配置
- Pod 资源限制
- 网络延迟
- 存储 I/O 性能

### Q5: 如何处理会话迁移？

A: 会话数据已存储在数据库中，迁移后自动可用。无需特殊处理。

## 迁移检查清单

### 迁移前

- [ ] 备份数据库
- [ ] 备份向量数据
- [ ] 备份配置文件
- [ ] 准备镜像仓库
- [ ] 准备 Kubernetes 集群
- [ ] 测试镜像构建

### 迁移中

- [ ] 部署 PostgreSQL
- [ ] 恢复数据库
- [ ] 部署向量存储
- [ ] 恢复向量数据
- [ ] 部署 Agent Service
- [ ] 配置 Ingress

### 迁移后

- [ ] 健康检查通过
- [ ] 功能测试通过
- [ ] 压力测试通过
- [ ] 监控配置完成
- [ ] 告警配置完成
- [ ] 文档更新完成

## 最佳实践

### 1. 分阶段迁移

- 先迁移测试环境
- 验证无误后迁移生产环境
- 使用灰度发布降低风险

### 2. 保留回滚窗口

- 保留单节点环境 1-2 周
- 保留完整备份 1 个月
- 监控新环境稳定性

### 3. 文档记录

- 记录迁移过程
- 记录遇到的问题和解决方案
- 更新运维文档

### 4. 团队培训

- Kubernetes 基础知识
- kubectl 命令使用
- 故障排查流程
- 监控和告警使用

## 相关文档

- [集群部署指南](./CLUSTER_DEPLOYMENT.md)
- [数据库设计](./DATABASE_DESIGN.md)
- [配置说明](./CONFIGURATION.md)
- [故障排查指南](./TROUBLESHOOTING.md)

## 支持

如遇到问题，请参考:
- [GitHub Issues](https://github.com/your-org/bun-langgraph/issues)
- [文档中心](./docs/)
- [常见问题](./FAQ.md)
