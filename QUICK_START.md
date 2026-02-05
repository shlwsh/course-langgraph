# 快速开始指南

## 5分钟快速验证

### 1. 启动服务

```bash
# 确保在项目根目录
cd E:\work\trae\claudecode\bun-langgraph

# 启动所有服务
bun run dev
```

等待服务启动完成，看到以下输出：
```
✓ 知识库服务已启动 (8912)
✓ 文件服务已启动 (8914)
✓ API 服务已启动 (8910)
✓ 前端服务已启动 (8911)
```

### 2. 验证服务健康

```bash
# 运行健康检查
curl http://localhost:8912/health
curl http://localhost:8914/health
```

预期输出：
```json
{"status":"healthy","service":"knowledge-service"}
{"status":"healthy","database":true}
```

### 3. 运行验证测试

```bash
# 运行完整功能验证
bun run verify-file-upload.ts
```

预期结果：
```
✅ 所有测试通过！
通过率: 100.0%
```

---

## 常用操作

### 数据库管理 ⭐ 新增

```bash
# 备份数据库（自动清理旧备份）
bun run backup

# 恢复数据库（自动使用最新备份）
bun run restore

# 或使用平台特定脚本
cd database
./restore.sh           # macOS/Linux
restore.bat            # Windows CMD
.\restore.ps1          # Windows PowerShell
```

**配置说明**：
- 数据库连接信息从项目根目录的 `.env` 文件读取
- 支持 `DATABASE_URL` 或单独的环境变量配置
- 备份文件存储在 `database` 目录
- 恢复时自动使用最新的 `.dump` 文件

### 上传文件

```bash
# 使用 curl 上传文件
curl -X POST http://localhost:8912/api/datasets/{dataset_id}/documents \
  -F "files=@/path/to/file.pdf"
```

### 查询文档状态

```bash
# 查询文档处理状态
curl http://localhost:8912/api/documents/{document_id}
```

### 下载文件

```bash
# 下载文件
curl http://localhost:8914/files/{file_id} -o downloaded_file.pdf
```

### 查看文件元数据

```bash
# 获取文件元数据
curl http://localhost:8914/files/{file_id}/metadata
```

---

## 常见问题

### Q1: 服务启动失败，端口被占用？

**解决方案**：
```bash
# 清理端口
bun run clean

# 或手动清理
netstat -ano | findstr ":8912 :8914"
taskkill /PID <PID> /F
```

### Q2: 数据库连接失败？

**解决方案**：
```bash
# 检查 PostgreSQL 是否运行
psql -U postgres -c "SELECT 1"

# 检查 .env 配置
cat .env | grep DATABASE_URL

# 恢复数据库（如果数据丢失）
bun run restore
```

### Q3: 如何恢复数据库备份？ ⭐ 新增

**解决方案**：
```bash
# 使用最新备份恢复
bun run restore

# 查看可用的备份文件
ls -lh database/*.dump

# 手动指定备份文件恢复（如需要）
cd database
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -v personnel_db_backup_YYYYMMDD_HHMMSS.dump
```

### Q4: 文件上传后找不到？

**解决方案**：
```bash
# 检查文件存储目录
ls -la packages/file-service/data/uploads

# 查询数据库
psql -U postgres -d personnel_db -c "SELECT * FROM files ORDER BY created_at DESC LIMIT 5;"
```

### Q5: 如何查看日志？

**解决方案**：
```bash
# 查看知识库服务日志
tail -f packages/knowledge-service/logs/*.log

# 查看文件服务日志
tail -f packages/file-service/logs/*.log
```

---

## 测试数据

### 创建测试知识库

```bash
curl -X POST http://localhost:8912/api/datasets \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试知识库",
    "description": "用于测试的知识库",
    "userId": "00000000-0000-0000-0000-000000000000"
  }'
```

### 上传测试文件

```bash
# 上传 DOCX 文件
curl -X POST http://localhost:8912/api/datasets/{dataset_id}/documents \
  -F "files=@E:\tmp\testfiles\技术基座白皮书简化框架.docx"

# 上传 Markdown 文件
curl -X POST http://localhost:8912/api/datasets/{dataset_id}/documents \
  -F "files=@E:\tmp\testfiles\技术基座白皮书完整版.md"
```

---

## 性能基准

### 预期性能指标

| 操作 | 小文件 (< 1MB) | 中文件 (1-10MB) | 大文件 (10-50MB) |
|------|----------------|-----------------|------------------|
| 上传响应 | < 100ms | < 200ms | < 500ms |
| 文档处理 | < 1s | < 5s | < 30s |
| 文件下载 | < 50ms | < 100ms | < 500ms |

### 并发能力

- **推荐并发**: 10-20 个请求/秒
- **最大并发**: 50 个请求/秒
- **数据库连接池**: 20 个连接

---

## 监控命令

### 实时监控

```bash
# 监控服务状态
watch -n 5 'curl -s http://localhost:8912/health && curl -s http://localhost:8914/health'

# 监控数据库连接
watch -n 5 'psql -U postgres -d personnel_db -c "SELECT count(*) FROM pg_stat_activity;"'

# 监控磁盘使用
watch -n 60 'df -h | grep -E "uploads|data"'
```

### 统计查询

```bash
# 查询今日上传文件数
psql -U postgres -d personnel_db -c "
  SELECT COUNT(*) as today_uploads
  FROM files
  WHERE created_at::date = CURRENT_DATE;
"

# 查询文档处理状态分布
psql -U postgres -d personnel_db -c "
  SELECT processing_status, COUNT(*) as count
  FROM knowledge_documents
  GROUP BY processing_status;
"

# 查询存储空间使用
psql -U postgres -d personnel_db -c "
  SELECT
    COUNT(*) as file_count,
    pg_size_pretty(SUM(size)) as total_size
  FROM files
  WHERE is_deleted = false;
"
```

---

## 开发技巧

### 快速重启服务

```bash
# 重启知识库服务
cd packages/knowledge-service
bun run start

# 重启文件服务
cd packages/file-service
bun run start
```

### 清理测试数据

```bash
# 清理测试文档
psql -U postgres -d personnel_db -c "
  DELETE FROM knowledge_documents
  WHERE dataset_id IN (
    SELECT id FROM knowledge_datasets
    WHERE name LIKE '%测试%' OR name LIKE '%test%'
  );
"

# 清理测试文件
psql -U postgres -d personnel_db -c "
  DELETE FROM files
  WHERE created_at > NOW() - INTERVAL '1 hour';
"
```

### 重置数据库

```bash
# 警告：这将删除所有数据！
cd packages/knowledge-service
bun run migrate:down
bun run migrate:up

cd packages/file-service
bun run migrate:down
bun run migrate:up

# 或使用备份恢复到已知状态
bun run restore
```

---

## 有用的链接

- **数据库备份与恢复**: `database/README.md` ⭐ 新增
- **完整验证报告**: `FINAL_COMPLETE_REPORT.md`
- **部署指南**: `DEPLOYMENT_GUIDE.md`
- **代码修改清单**: `CODE_CHANGES.md`
- **执行摘要**: `EXECUTIVE_SUMMARY.md`

---

## 获取帮助

### 查看文档

```bash
# 查看所有验证报告
ls -lh *REPORT*.md *SUMMARY*.md

# 查看测试脚本
ls -lh verify-*.ts test-*.ts
```

### 运行测试

```bash
# 完整功能验证
bun run verify-file-upload.ts

# PageIndex 验证
bun run verify-pageindex.ts

# 基础上传测试
bun run test-new-upload.ts
```

### 联系支持

如遇到问题：
1. 查看日志文件
2. 运行健康检查
3. 查看验证报告
4. 提交 GitHub Issue

---

**文档版本**: 1.0
**更新时间**: 2026-02-05
**适用版本**: v10.20260205.001+
