# 文件服务部署指南

## 部署方式

文件服务支持多种部署方式：

1. **本地开发部署**
2. **Docker 容器部署**
3. **Docker Compose 部署**
4. **生产环境部署**

---

## 1. 本地开发部署

### 前置要求

- Bun >= 1.0
- PostgreSQL >= 14
- Git

### 步骤

```bash
# 1. 克隆代码
git clone <repository-url>
cd packages/file-service

# 2. 安装依赖
bun install

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env 文件，配置数据库连接等

# 4. 运行数据库迁移
bun run migrate:up

# 5. 启动服务
bun run dev
```

服务将在 `http://localhost:8914` 启动。

---

## 2. Docker 容器部署

### 前置要求

- Docker >= 20.10

### 步骤

```bash
# 1. 构建镜像
cd packages/file-service
docker build -t file-service:latest .

# 2. 运行容器
docker run -d \
  --name file-service \
  -p 8914:8914 \
  -e DATABASE_URL=postgres://user:pass@host:5432/db \
  -e STORAGE_ROOT_PATH=/app/data/uploads \
  -v $(pwd)/data:/app/data \
  -v $(pwd)/logs:/app/logs \
  file-service:latest

# 3. 查看日志
docker logs -f file-service

# 4. 健康检查
curl http://localhost:8914/health
```

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| FILE_SERVICE_PORT | 服务端口 | 8914 |
| DATABASE_URL | 数据库连接 | 必需 |
| STORAGE_ROOT_PATH | 存储根目录 | ./data/uploads |
| MAX_FILE_SIZE | 最大文件大小 | 104857600 (100MB) |
| LOG_LEVEL | 日志级别 | INFO |
| LOG_DIR | 日志目录 | ./logs |

---

## 3. Docker Compose 部署

### 前置要求

- Docker >= 20.10
- Docker Compose >= 2.0

### 步骤

```bash
# 1. 进入项目目录
cd packages/file-service

# 2. 启动所有服务
docker-compose up -d

# 3. 查看服务状态
docker-compose ps

# 4. 查看日志
docker-compose logs -f file-service

# 5. 停止服务
docker-compose down
```

### docker-compose.yml 说明

该配置会启动两个服务：

1. **file-service**: 文件服务
2. **postgres**: PostgreSQL 数据库

数据持久化：
- PostgreSQL 数据: `postgres_data` volume
- 上传文件: `./data` 目录
- 日志文件: `./logs` 目录

---

## 4. 生产环境部署

### 架构建议

```
[负载均衡器]
    |
    v
[文件服务集群]
    |
    +-- [PostgreSQL 主从]
    +-- [共享存储 (NFS/S3)]
    +-- [日志收集]
```

### 部署步骤

#### 4.1 准备数据库

```bash
# 创建数据库
psql -U postgres -c "CREATE DATABASE personnel_db;"

# 运行迁移
DATABASE_URL=postgres://user:pass@host:5432/personnel_db \
  bun run migrate:up
```

#### 4.2 配置共享存储

**选项 1: NFS**

```bash
# 挂载 NFS
mount -t nfs nfs-server:/exports/file-service /mnt/file-service

# 配置环境变量
STORAGE_ROOT_PATH=/mnt/file-service/uploads
```

**选项 2: S3 (需要扩展 StorageBackend)**

```typescript
// 实现 S3StorageBackend
export class S3StorageBackend implements StorageBackend {
  // 实现 S3 存储逻辑
}
```

#### 4.3 部署服务

**使用 systemd**

创建 `/etc/systemd/system/file-service.service`:

```ini
[Unit]
Description=File Service
After=network.target postgresql.service

[Service]
Type=simple
User=fileservice
WorkingDirectory=/opt/file-service
Environment="DATABASE_URL=postgres://..."
Environment="STORAGE_ROOT_PATH=/mnt/file-service/uploads"
ExecStart=/usr/local/bin/bun run start
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

启动服务：

```bash
sudo systemctl daemon-reload
sudo systemctl enable file-service
sudo systemctl start file-service
sudo systemctl status file-service
```

#### 4.4 配置 Nginx 反向代理

```nginx
upstream file_service {
    server 127.0.0.1:8914;
    # 添加更多实例实现负载均衡
    # server 127.0.0.1:8915;
    # server 127.0.0.1:8916;
}

server {
    listen 80;
    server_name files.example.com;

    # 文件上传大小限制
    client_max_body_size 100M;

    location / {
        proxy_pass http://file_service;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 超时设置
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # 健康检查
    location /health {
        proxy_pass http://file_service/health;
        access_log off;
    }
}
```

#### 4.5 配置 HTTPS

```bash
# 使用 Let's Encrypt
sudo certbot --nginx -d files.example.com
```

---

## 监控和维护

### 健康检查

```bash
# 手动检查
curl http://localhost:8914/health

# 使用脚本
bun run health

# 定时检查 (crontab)
*/5 * * * * /opt/file-service/scripts/health-check.sh
```

### 日志管理

日志位置：`./logs/file-service.log`

**日志轮转配置** (`/etc/logrotate.d/file-service`):

```
/opt/file-service/logs/*.log {
    daily
    rotate 30
    compress
    delaycompress
    notifempty
    create 0644 fileservice fileservice
    sharedscripts
    postrotate
        systemctl reload file-service
    endscript
}
```

### 数据库备份

```bash
# 备份脚本
#!/bin/bash
BACKUP_DIR=/backup/file-service
DATE=$(date +%Y%m%d_%H%M%S)

# 备份数据库
pg_dump -U postgres personnel_db | gzip > $BACKUP_DIR/db_$DATE.sql.gz

# 备份文件
tar -czf $BACKUP_DIR/files_$DATE.tar.gz /mnt/file-service/uploads

# 保留最近30天的备份
find $BACKUP_DIR -name "*.gz" -mtime +30 -delete
```

### 性能监控

**关键指标**：

- API 响应时间
- 数据库连接池使用率
- 磁盘空间使用
- 文件上传/下载速率
- 错误率

**监控工具**：

- Prometheus + Grafana
- ELK Stack (日志分析)
- APM 工具 (如 New Relic)

---

## 故障排查

### 常见问题

#### 1. 数据库连接失败

```bash
# 检查数据库连接
psql $DATABASE_URL -c "SELECT 1"

# 检查连接池配置
# 确保 max connections 足够
```

#### 2. 文件上传失败

```bash
# 检查磁盘空间
df -h

# 检查目录权限
ls -la /path/to/uploads

# 检查文件大小限制
echo $MAX_FILE_SIZE
```

#### 3. 服务无响应

```bash
# 检查进程
ps aux | grep bun

# 检查端口
netstat -tlnp | grep 8914

# 查看日志
tail -f logs/file-service.log
```

#### 4. 内存泄漏

```bash
# 监控内存使用
top -p $(pgrep -f file-service)

# 重启服务
systemctl restart file-service
```

---

## 安全建议

### 1. 数据库安全

- 使用强密码
- 限制数据库访问 IP
- 启用 SSL 连接
- 定期更新 PostgreSQL

### 2. 文件存储安全

- 限制上传文件类型
- 扫描恶意文件
- 加密敏感文件
- 定期备份

### 3. API 安全

- 添加认证机制 (JWT)
- 实施速率限制
- 启用 HTTPS
- 输入验证和清理

### 4. 网络安全

- 使用防火墙
- 配置 CORS
- 启用 DDoS 防护
- 定期安全审计

---

## 扩展性

### 水平扩展

1. **无状态设计**: 服务本身无状态，可以轻松扩展
2. **共享存储**: 使用 NFS 或 S3 实现文件共享
3. **数据库读写分离**: 使用主从复制
4. **负载均衡**: Nginx/HAProxy

### 垂直扩展

1. **增加 CPU/内存**: 提升单实例性能
2. **SSD 存储**: 提升 I/O 性能
3. **数据库优化**: 索引、查询优化

---

## 升级指南

### 滚动升级

```bash
# 1. 备份数据
./scripts/backup.sh

# 2. 拉取新代码
git pull origin main

# 3. 安装依赖
bun install

# 4. 运行迁移
bun run migrate:up

# 5. 重启服务
systemctl restart file-service

# 6. 验证
curl http://localhost:8914/health
```

### 零停机升级

使用蓝绿部署或金丝雀发布策略。

---

## 支持

如有问题，请：

1. 查看日志: `logs/file-service.log`
2. 运行健康检查: `bun run health`
3. 查看文档: `docs/`
4. 提交 Issue

---

## 附录

### A. 环境变量完整列表

```env
# 服务配置
FILE_SERVICE_PORT=8914

# 数据库配置
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db

# 存储配置
STORAGE_TYPE=local
STORAGE_ROOT_PATH=./data/uploads
MAX_FILE_SIZE=104857600

# 日志配置
LOG_LEVEL=INFO
LOG_DIR=./logs
LOG_FILE=file-service.log
```

### B. 端口列表

| 端口 | 服务 |
|------|------|
| 8914 | 文件服务 API |
| 5432 | PostgreSQL |

### C. 目录结构

```
/opt/file-service/
├── src/              # 源代码
├── data/             # 数据目录
│   └── uploads/      # 上传文件
├── logs/             # 日志文件
├── scripts/          # 运维脚本
├── migrations/       # 数据库迁移
└── .env              # 环境变量
```
