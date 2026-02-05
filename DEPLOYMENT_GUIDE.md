# 生产环境部署指南

## 前置条件

### 系统要求
- **操作系统**: Windows/Linux/macOS
- **Node.js**: Bun v1.3.5+
- **数据库**: PostgreSQL 14+
- **内存**: 最低 4GB，推荐 8GB+
- **磁盘**: 最低 20GB 可用空间

### 依赖服务
- PostgreSQL 数据库
- Ollama (可选，用于向量嵌入)

---

## 部署步骤

### 1. 环境准备

```bash
# 克隆代码库
git clone <repository-url>
cd bun-langgraph

# 安装依赖
bun install

# 复制环境配置
cp .env.example .env
```

### 2. 配置环境变量

编辑 `.env` 文件，配置以下关键参数：

```bash
# 数据库配置
DATABASE_URL=postgres://user:password@localhost:5432/personnel_db

# 服务端口
API_PORT=8910
WEB_PORT=8911
KNOWLEDGE_PORT=8912
MCP_PERSONNEL_PORT=8913
FILE_SERVICE_PORT=8914

# 文件存储
UPLOAD_DIR=./packages/knowledge-service/data/uploads
STORAGE_ROOT_PATH=./packages/file-service/data/uploads

# 文件大小限制 (50MB)
MAX_FILE_SIZE=52428800

# 日志配置
LOG_LEVEL=INFO
LOG_TO_FILE=true
```

### 3. 数据库初始化

```bash
# 创建数据库
psql -U postgres -c "CREATE DATABASE personnel_db;"

# 运行知识库服务迁移
cd packages/knowledge-service
bun run migrate:up

# 运行文件服务迁移
cd ../file-service
bun run migrate:up
```

### 4. 验证数据库表

```bash
# 检查知识库表
psql -U postgres -d personnel_db -c "\dt knowledge_*"

# 检查文件服务表
psql -U postgres -d personnel_db -c "\dt files*"
psql -U postgres -d personnel_db -c "\dt page_index_entries"
```

预期输出：
```
knowledge_datasets
knowledge_documents
document_chunks
document_embeddings
page_index_entries
files
file_references
```

### 5. 启动服务

#### 方式一：使用统一启动脚本（推荐）

```bash
# 启动所有服务
bun run dev
```

#### 方式二：分别启动各服务

```bash
# 终端 1: 启动知识库服务
cd packages/knowledge-service
bun run start

# 终端 2: 启动文件服务
cd packages/file-service
bun run start

# 终端 3: 启动 API 服务
cd packages/agent-service
bun run start

# 终端 4: 启动前端服务
cd packages/web
bun run dev
```

### 6. 健康检查

```bash
# 检查知识库服务
curl http://localhost:8912/health
# 预期: {"status":"healthy","service":"knowledge-service"}

# 检查文件服务
curl http://localhost:8914/health
# 预期: {"status":"healthy","database":true}

# 检查 API 服务
curl http://localhost:8910/health
# 预期: {"status":"ok"}
```

---

## 生产环境配置

### 1. 性能优化

```bash
# .env 配置
NODE_ENV=production

# 数据库连接池
DB_POOL_MIN=5
DB_POOL_MAX=20
DB_IDLE_TIMEOUT=30000
DB_CONNECTION_TIMEOUT=5000

# 日志级别
LOG_LEVEL=WARN
LOG_TO_FILE=true
```

### 2. 安全配置

```bash
# 启用 HTTPS
# 使用 Nginx 或 Caddy 作为反向代理

# 限制文件大小
MAX_FILE_SIZE=52428800  # 50MB

# 启用 CORS 白名单
ALLOWED_ORIGINS=https://yourdomain.com

# 数据库连接使用 SSL
DATABASE_URL=postgres://user:password@host:5432/db?sslmode=require
```

### 3. 监控配置

```bash
# 启用 Langfuse 监控（可选）
NODE_ENV=production
TRACER_TYPE=langfuse
LANGFUSE_PUBLIC_KEY=pk-xxx
LANGFUSE_SECRET_KEY=sk-xxx
LANGFUSE_HOST=https://cloud.langfuse.com
```

---

## 使用 Docker 部署

### 1. 构建镜像

```bash
# 构建文件服务镜像
cd packages/file-service
docker build -t file-service:latest .

# 构建知识库服务镜像
cd packages/knowledge-service
docker build -t knowledge-service:latest .
```

### 2. 使用 Docker Compose

创建 `docker-compose.yml`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:14
    environment:
      POSTGRES_DB: personnel_db
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  file-service:
    image: file-service:latest
    environment:
      DATABASE_URL: postgres://postgres:postgres@postgres:5432/personnel_db
      FILE_SERVICE_PORT: 8914
    volumes:
      - file_uploads:/app/data/uploads
    ports:
      - "8914:8914"
    depends_on:
      - postgres

  knowledge-service:
    image: knowledge-service:latest
    environment:
      DATABASE_URL: postgres://postgres:postgres@postgres:5432/personnel_db
      KNOWLEDGE_PORT: 8912
      FILE_SERVICE_URL: http://file-service:8914
    volumes:
      - knowledge_uploads:/app/data/uploads
    ports:
      - "8912:8912"
    depends_on:
      - postgres
      - file-service

volumes:
  postgres_data:
  file_uploads:
  knowledge_uploads:
```

启动服务：

```bash
docker-compose up -d
```

---

## 故障排查

### 问题 1: 端口被占用

**错误信息**:
```
error: Failed to start server. Is port 8914 in use?
```

**解决方案**:
```bash
# Windows
netstat -ano | findstr ":8914"
taskkill /PID <PID> /F

# Linux/macOS
lsof -i :8914
kill -9 <PID>

# 或使用清理脚本
bun run clean
```

### 问题 2: 数据库连接失败

**错误信息**:
```
SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string
```

**解决方案**:
```bash
# 检查 DATABASE_URL 格式
DATABASE_URL=postgres://user:password@localhost:5432/dbname

# 确保密码是字符串，不要有特殊字符
# 如果密码包含特殊字符，需要 URL 编码
```

### 问题 3: 文件上传失败

**错误信息**:
```
文件上传失败，请稍后重试
```

**排查步骤**:
```bash
# 1. 检查存储目录权限
ls -la packages/file-service/data/uploads

# 2. 检查磁盘空间
df -h

# 3. 检查文件大小限制
# 确保 MAX_FILE_SIZE 配置正确

# 4. 查看服务日志
tail -f packages/file-service/logs/*.log
```

### 问题 4: PageIndex 创建失败

**错误信息**:
```
null value in column "node_type" violates not-null constraint
```

**解决方案**:
```bash
# 确保使用最新的代码
git pull origin main

# 重新运行数据库迁移
cd packages/knowledge-service
bun run migrate:down
bun run migrate:up
```

---

## 性能调优

### 1. 数据库优化

```sql
-- 创建索引
CREATE INDEX CONCURRENTLY idx_files_content_hash ON files(content_hash);
CREATE INDEX CONCURRENTLY idx_files_created_at ON files(created_at);
CREATE INDEX CONCURRENTLY idx_documents_status ON knowledge_documents(processing_status);

-- 定期清理
VACUUM ANALYZE files;
VACUUM ANALYZE knowledge_documents;
```

### 2. 文件存储优化

```bash
# 定期清理已删除的文件
cd packages/file-service
bun run scripts/cleanup-deleted-files.ts

# 压缩旧文件
find data/uploads -type f -mtime +30 -exec gzip {} \;
```

### 3. 日志轮转

```bash
# 使用 logrotate (Linux)
cat > /etc/logrotate.d/bun-langgraph << EOF
/path/to/bun-langgraph/packages/*/logs/*.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
}
EOF
```

---

## 备份与恢复

### 数据库备份

```bash
# 每日备份
pg_dump -U postgres personnel_db > backup_$(date +%Y%m%d).sql

# 压缩备份
gzip backup_$(date +%Y%m%d).sql
```

### 文件备份

```bash
# 备份上传文件
tar -czf uploads_backup_$(date +%Y%m%d).tar.gz \
  packages/file-service/data/uploads \
  packages/knowledge-service/data/uploads
```

### 恢复

```bash
# 恢复数据库
psql -U postgres personnel_db < backup_20260205.sql

# 恢复文件
tar -xzf uploads_backup_20260205.tar.gz
```

---

## 监控指标

### 关键指标

1. **文件上传成功率**: > 95%
2. **文档处理成功率**: > 90%
3. **平均响应时间**: < 500ms
4. **数据库连接池使用率**: < 80%
5. **磁盘使用率**: < 80%

### 监控脚本

```bash
#!/bin/bash
# monitor.sh

# 检查服务状态
curl -f http://localhost:8912/health || echo "知识库服务异常"
curl -f http://localhost:8914/health || echo "文件服务异常"

# 检查磁盘空间
df -h | grep -E "80%|90%|100%" && echo "磁盘空间不足"

# 检查数据库连接
psql -U postgres -d personnel_db -c "SELECT count(*) FROM pg_stat_activity;" || echo "数据库连接异常"
```

---

## 安全检查清单

- [ ] 数据库使用强密码
- [ ] 启用数据库 SSL 连接
- [ ] 配置防火墙规则
- [ ] 限制文件上传大小
- [ ] 启用 CORS 白名单
- [ ] 定期更新依赖包
- [ ] 启用日志审计
- [ ] 配置备份策略
- [ ] 设置监控告警
- [ ] 准备应急预案

---

## 联系支持

如遇到问题，请：

1. 查看日志文件: `packages/*/logs/*.log`
2. 运行健康检查: `bun run health`
3. 查看验证报告: `FINAL_COMPLETE_REPORT.md`
4. 提交 Issue: [GitHub Issues](https://github.com/your-repo/issues)

---

**文档版本**: 1.0
**更新时间**: 2026-02-05
**适用版本**: v10.20260205.001+
