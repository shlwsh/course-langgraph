# 系统状态报告

## 检查时间
2026-02-01

## 系统状态总结

### ✅ 正常组件

1. **数据库连接** - 正常
2. **数据库表结构** - 所有必需的表都存在
   - knowledge_datasets
   - knowledge_documents
   - document_chunks
   - document_embeddings
   - page_index_entries
   - sync_jobs
   - hit_test_records

3. **数据库索引** - 27 个索引正常
4. **PostgreSQL 扩展** - 所有必需扩展已安装
   - uuid-ossp
   - pg_trgm
   - btree_gin

5. **LanceDB 向量库** - 存在且正常
   - 路径: packages/agent-service/data/lancedb
   - 表: knowledge_embeddings.lance

6. **知识库数据**
   - 知识库数量: 5
   - 文档总数: 2
   - 文档块: 16
   - PageIndex 条目: 16

### ⚠️ 需要注意的问题

1. **向量嵌入数量为 0**
   - 原因: 文档已处理但未生成向量
   - 影响: 向量搜索功能无法使用
   - 解决方案: 需要配置嵌入模型并重新处理文档

2. **环境变量配置**
   - 使用 DATABASE_URL 而非单独的 DB_* 变量
   - 这是正常的，检查脚本的警告可以忽略

## 文档上传卡死问题分析

### 可能原因

1. **嵌入模型未配置或无法访问**
   - 当前配置: EMBEDDING_PROVIDER=ollama
   - Ollama 服务地址: http://localhost:11434
   - 需要检查: Ollama 服务是否运行

2. **文档处理流程阻塞**
   - 解析阶段
   - 分块阶段
   - 向量化阶段（最可能）
   - 索引阶段

3. **数据库连接池耗尽**
   - 当前配置: max 20 connections
   - 需要检查: 是否有未释放的连接

### 诊断步骤

#### 1. 检查 Ollama 服务

```bash
# 检查 Ollama 是否运行
curl http://localhost:11434/api/tags

# 检查 bge-m3 模型是否存在
curl http://localhost:11434/api/show -d '{"name":"bge-m3"}'
```

#### 2. 检查 API 日志

```bash
# 查看最新日志
tail -f packages/agent-service/logs/app.log

# 查看错误日志
grep ERROR packages/agent-service/logs/app.log | tail -20
```

#### 3. 测试文档上传

```bash
# 使用 curl 测试上传
curl -X POST http://localhost:3000/api/datasets/{dataset-id}/documents \
  -F "files=@test.txt"
```

## 修复建议

### 1. 配置嵌入模型

#### 选项 A: 使用 Ollama (本地)

```bash
# 安装 Ollama
# macOS: brew install ollama

# 启动 Ollama 服务
ollama serve

# 拉取 bge-m3 模型
ollama pull bge-m3
```

#### 选项 B: 使用 DashScope (云端)

修改 .env:
```bash
EMBEDDING_PROVIDER=dashscope
EMBEDDING_MODEL=text-embedding-v3
# DASHSCOPE_API_KEY 已配置
```

### 2. 禁用向量搜索（临时方案）

如果暂时不需要向量搜索，可以禁用：

```bash
# 修改 .env
ENABLE_VECTOR_SEARCH=false
```

这样文档上传就不会尝试生成向量，可以正常完成。

### 3. 优化文档处理流程

#### 添加超时控制

在 document-service.ts 中添加超时：

```typescript
// 设置处理超时
const PROCESS_TIMEOUT = 60000; // 60秒

const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Processing timeout')), PROCESS_TIMEOUT);
});

await Promise.race([
    this.processDocument(documentId, datasetId, filePath, indexingConfig),
    timeoutPromise
]);
```

#### 添加错误恢复

```typescript
try {
    await this.processDocument(...);
} catch (error) {
    logger.error('Processing failed', { error });
    await this.repository.updateDocumentStatus(documentId, 'failed', error.message);
    progressManager.sendProgress(documentId, 'error', 'error', error.message);
}
```

### 4. 进度卡片优化（已完成）

✅ 收缩状态显示简要进度
✅ 展开状态显示详细信息
✅ 文件名截断显示
✅ 阶段状态图标

## 测试步骤

### 1. 启动必要服务

```bash
# 启动 PostgreSQL (如果未运行)
# macOS: brew services start postgresql

# 启动 Ollama (如果使用本地嵌入)
ollama serve

# 启动 API 服务
cd packages/agent-service
bun run dev

# 启动 Web 服务
cd packages/web
bun run dev
```

### 2. 测试文档上传

1. 访问 http://localhost:5173
2. 进入知识库
3. 上传一个小文件（如 test.txt）
4. 观察进度条
5. 检查是否卡死

### 3. 查看日志

```bash
# API 日志
tail -f packages/agent-service/logs/app.log

# 浏览器控制台
# 打开开发者工具查看网络请求和错误
```

## 快速修复方案

如果需要立即解决上传卡死问题，最快的方法是：

### 方案 1: 禁用向量搜索

```bash
# 修改 .env
ENABLE_VECTOR_SEARCH=false
```

重启 API 服务，文档上传应该可以正常完成。

### 方案 2: 使用 DashScope 嵌入

```bash
# 修改 .env
EMBEDDING_PROVIDER=dashscope
EMBEDDING_MODEL=text-embedding-v3
```

这样使用云端 API，不依赖本地 Ollama 服务。

## 相关脚本

### 系统状态检查
```bash
bun run packages/agent-service/scripts/check-system-status.ts
```

### 数据库初始化
```bash
bun run packages/agent-service/scripts/init-database.ts
```

### 数据库迁移
```bash
bun run packages/agent-service/scripts/migrate.ts
```

## 下一步行动

1. ✅ 数据库已初始化
2. ✅ 表结构已创建
3. ✅ 索引已建立
4. ⏳ 配置嵌入模型
5. ⏳ 测试文档上传
6. ⏳ 验证向量搜索
7. ⏳ 验证 Reranker

## 联系支持

如果问题持续存在，请提供：
1. API 日志文件
2. 浏览器控制台错误
3. 上传的文件类型和大小
4. 系统状态检查结果

---

**报告生成时间**: 2026-02-01  
**系统版本**: 1.2.1  
**数据库版本**: PostgreSQL (通过 DATABASE_URL 连接)
