# 故障排查指南

本文档记录了系统常见问题的诊断和解决方案。

## 文件上传问题

### 问题：文件上传后损坏或哈希不匹配

**症状**：
- 前端显示上传成功，但服务端校验失败
- 文件哈希值不匹配
- 文件大小异常增长（约 81%）

**原因**：
API 代理层错误地使用 `.text()` 方法处理二进制文件（如 PDF），导致文件内容被破坏。

**解决方案**：
✅ 已在 `packages/agent-service/src/main.ts` 中修复（2026-02-05）

代理层现在会根据 `Content-Type` 选择正确的处理方式：
- `multipart/form-data`: 使用 `.blob()` 保持二进制完整性
- 其他类型: 使用 `.text()` 正常处理

**验证方法**：
```bash
bun run test-upload-fix.ts
```

**相关文档**：
- [文件上传修复报告](./FILE_UPLOAD_FIX_REPORT.md)

---

### 问题：上传大文件超时

**症状**：
- 上传大于 50MB 的文件时超时
- 前端显示网络错误

**原因**：
默认的请求超时时间不足以处理大文件。

**解决方案**：
1. 增加文件服务的超时配置：
```bash
# .env
FILE_SERVICE_TIMEOUT=60000  # 60秒
```

2. 考虑使用分块上传（待实现）

---

## 数据库连接问题

### 问题：数据库连接失败

**症状**：
- 服务启动时报错 "Unable to connect to database"
- 健康检查显示数据库不可用

**诊断步骤**：
1. 检查 PostgreSQL 是否运行：
```bash
psql -l
```

2. 验证连接字符串：
```bash
psql $DATABASE_URL
```

3. 检查数据库是否存在：
```bash
psql -l | grep personnel_db
```

**解决方案**：
1. 启动 PostgreSQL 服务
2. 创建数据库（如果不存在）：
```bash
createdb personnel_db
```

3. 运行数据库迁移：
```bash
cd packages/knowledge-service
bun run migrate:up
```

---

## 服务启动问题

### 问题：端口被占用

**症状**：
- 服务启动失败，提示端口已被占用
- 错误信息：`EADDRINUSE: address already in use`

**解决方案**：
```bash
# 清理所有端口
bun run clean

# 或手动清理特定端口（macOS/Linux）
lsof -ti:8910 | xargs kill -9

# Windows
netstat -ano | findstr "8910"
taskkill /PID <PID> /F
```

---

### 问题：外部工具未找到

**症状**：
- 启动时报错 "Tool not found"
- 健康检查显示工具不可用

**诊断步骤**：
1. 检查工具路径配置：
```bash
echo $DB_TOOL_PATH
echo $MCP_PERSONNEL_PATH
```

2. 验证工具是否存在：
```bash
ls -l tools/db-tool/target/release/db-tool
```

3. 测试工具是否可执行：
```bash
./tools/db-tool/target/release/db-tool check
```

**解决方案**：
1. 编译 Rust 工具：
```bash
cd tools/db-tool
cargo build --release
```

2. 更新 `.env` 配置：
```bash
DB_TOOL_PATH=./tools/db-tool/target/release/db-tool
```

---

## 知识库搜索问题

### 问题：搜索无结果

**症状**：
- 搜索返回空结果
- 明明上传了文档但搜索不到

**诊断步骤**：
1. 检查文档处理状态：
```sql
SELECT id, original_filename, processing_status
FROM knowledge_documents
WHERE dataset_id = 'your-dataset-id';
```

2. 验证分块是否创建：
```sql
SELECT COUNT(*) FROM document_chunks
WHERE document_id = 'your-document-id';
```

3. 检查向量嵌入：
```sql
SELECT COUNT(*) FROM document_embeddings
WHERE document_id = 'your-document-id';
```

4. 验证 Ollama 服务：
```bash
curl http://localhost:11434/api/tags
```

**解决方案**：
1. 如果文档状态为 `pending`，等待处理完成
2. 如果文档状态为 `failed`，重新处理：
```bash
curl -X POST http://localhost:8912/api/documents/{id}/reprocess
```

3. 如果 Ollama 服务不可用，启动服务：
```bash
ollama serve
```

4. 如果模型未安装，拉取模型：
```bash
ollama pull qllama/bge-m3:f16
ollama pull qllama/bge-reranker-v2-m3
```

---

### 问题：查询预处理太慢

**症状**：
- 搜索响应时间超过 5 秒
- 用户体验不佳

**解决方案**：
1. 禁用 LLM 模块（生产环境推荐）：
```bash
# .env
PREPROCESS_EXPANSION=false
PREPROCESS_REWRITE=false
```

2. 启用缓存：
```bash
PREPROCESS_CACHE_ENABLED=true
PREPROCESS_CACHE_TTL=3600
```

3. 减少扩展数量：
```bash
PREPROCESS_MAX_EXPANSIONS=2
```

---

## 性能问题

### 问题：内存占用过高

**症状**：
- 服务内存占用超过 2GB
- 系统响应变慢

**诊断步骤**：
1. 检查进程内存占用：
```bash
ps aux | grep bun
```

2. 检查数据库连接池：
```sql
SELECT count(*) FROM pg_stat_activity;
```

**解决方案**：
1. 调整数据库连接池大小：
```bash
# .env
DB_POOL_MAX=20
DB_POOL_MIN=5
```

2. 启用会话清理：
```bash
SESSION_TTL=1800000  # 30分钟
SESSION_CLEANUP_INTERVAL=300000  # 5分钟
```

3. 重启服务释放内存

---

## 监控和日志

### 查看实时日志

```bash
# API 服务日志
tail -f packages/agent-service/logs/app.log

# 知识库服务日志
tail -f packages/knowledge-service/logs/knowledge.log

# 文件服务日志
tail -f packages/file-service/logs/file-service.log
```

### 查看追踪日志

```bash
# 本地 JSONL 日志
tail -f logs/traces.jsonl | jq .

# 或访问监控仪表盘
open http://localhost:8910/monitor
```

### 查看系统指标

```bash
# Prometheus 格式指标
curl http://localhost:8910/api/metrics
```

---

## 常用诊断命令

### 健康检查

```bash
# 完整健康检查
curl http://localhost:8910/api/health | jq .

# 存活探针
curl http://localhost:8910/api/health/liveness

# 就绪探针
curl http://localhost:8910/api/health/readiness
```

### 服务状态

```bash
# 检查所有服务端口
lsof -i :8910 -i :8911 -i :8912 -i :8913 -i :8914

# 检查数据库连接
psql $DATABASE_URL -c "SELECT version();"

# 检查 Ollama 服务
curl http://localhost:11434/api/tags
```

### 数据库查询

```bash
# 查看知识库列表
psql $DATABASE_URL -c "SELECT id, name, document_count FROM knowledge_datasets;"

# 查看文档列表
psql $DATABASE_URL -c "SELECT id, original_filename, processing_status FROM knowledge_documents LIMIT 10;"

# 查看会话统计
psql $DATABASE_URL -c "SELECT COUNT(DISTINCT thread_id) FROM checkpoint_blobs;"
```

---

## 获取帮助

如果以上方法无法解决问题，请：

1. 查看详细日志文件
2. 检查 GitHub Issues: https://github.com/anthropics/claude-code/issues
3. 查阅相关文档：
   - [架构文档](../ARCHITECTURE.md)
   - [配置指南](./CONFIGURATION.md)
   - [知识库指南](./KNOWLEDGE_QUICK_START.md)
   - [文件上传修复报告](./FILE_UPLOAD_FIX_REPORT.md)

---

**最后更新**: 2026-02-05
