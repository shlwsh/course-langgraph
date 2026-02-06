# 系统健康检查功能使用指南

## 功能概述

系统健康检查功能用于监控和验证系统各个组件的运行状态，包括：

### AI 模型服务
- **大语言模型 (LLM)** - DeepSeek-V3 模型连接状态
- **嵌入模型 (Embedding)** - Ollama BGE-M3 模型连接状态
- **重排序模型 (Reranker)** - Ollama BGE-Reranker-V2-M3 模型连接状态

### 数据存储
- **向量数据库 (LanceDB)** - 向量存储服务连接状态
- **PostgreSQL 数据库** - 关系型数据库连接状态

### 工具和服务
- **DB Tool 工具** - 数据库查询工具可用性
- **MCP Personnel 服务** - 人员管理 MCP 服务状态

## 使用方式

### 1. 启动时自动检查

系统启动时会自动执行健康检查，并在控制台输出检查结果：

```bash
bun run dev:api
```

启动日志示例：
```
[INFO] ========================================
[INFO] 开始系统健康检查
[INFO] ========================================
[INFO] ✓ 大语言模型 (LLM) 健康检查通过 { duration: "970ms" }
[INFO] ✓ 嵌入模型 (Embedding) 健康检查通过 { duration: "231ms" }
[INFO] ✓ 重排序模型 (Reranker) 健康检查通过 { duration: "230ms" }
[INFO] ✓ 向量数据库 (LanceDB) 健康检查通过 { duration: "93ms" }
[ERROR] ✗ PostgreSQL 数据库 健康检查失败 { error: "数据库不存在" }
[INFO] ========================================
```

### 2. Web 界面查看

访问健康检查页面：`http://localhost:5173/health`

页面功能：
- 查看所有服务的健康状态
- 显示详细的错误信息和配置参数
- 手动触发重新检查
- 实时显示检查耗时

### 3. API 接口调用

#### 获取健康状态

```bash
GET /api/health
```

响应示例：
```json
{
  "status": "success",
  "data": {
    "summary": {
      "total": 5,
      "healthy": 4,
      "unhealthy": 1,
      "disabled": 0
    },
    "results": [
      {
        "service": "大语言模型 (LLM)",
        "status": "healthy",
        "message": "连接正常",
        "duration": 970,
        "details": {
          "model": "deepseek-v3",
          "baseUrl": "https://dashscope.aliyuncs.com/compatible-mode/v1"
        }
      }
    ],
    "timestamp": "2026-02-02T14:28:44.104Z"
  }
}
```

#### 手动触发检查

```bash
POST /api/health/check
```

## 状态说明

### 健康 (Healthy)
- 图标：✓ 绿色对勾
- 说明：服务连接正常，功能可用
- 颜色：绿色 (#22c55e)

### 异常 (Unhealthy)
- 图标：✗ 红色叉号
- 说明：服务连接失败或功能异常
- 颜色：红色 (#ef4444)
- 会显示详细的错误信息

### 已禁用 (Disabled)
- 图标：○ 灰色圆圈
- 说明：服务已在配置中禁用
- 颜色：灰色 (#9ca3af)

## 故障排查

### 大语言模型连接失败

检查项：
1. `DASHSCOPE_API_KEY` 是否正确配置
2. `DASHSCOPE_BASE_URL` 是否可访问
3. 网络连接是否正常

### 嵌入模型连接失败

检查项：
1. Ollama 服务是否启动：`ollama serve`
2. 模型是否已下载：`ollama pull qllama/bge-m3:f16`
3. `OLLAMA_BASE_URL` 配置是否正确（默认 http://localhost:11434）

### 重排序模型连接失败

检查项：
1. Ollama 服务是否启动
2. 模型是否已下载：`ollama pull qllama/bge-reranker-v2-m3:latest`
3. 如不需要重排序功能，可设置 `ENABLE_RERANKER=false`

### 向量数据库连接失败

检查项：
1. LanceDB 数据目录是否有写入权限
2. 磁盘空间是否充足
3. 数据文件是否损坏

### PostgreSQL 数据库连接失败

检查项：
1. PostgreSQL 服务是否启动
2. 数据库是否已创建：`createdb personnel_db`
3. 连接配置是否正确
   - 使用 DATABASE_URL：`postgres://user:password@host:port/database`
   - 或使用单独配置：DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
4. 用户权限是否正确

### DB Tool 工具连接失败

检查项：
1. 工具是否已编译：`cd tools/db-tool && cargo build --release`
2. `DB_TOOL_PATH` 配置是否正确
3. 工具文件是否有执行权限
4. 工具依赖的数据库连接是否正常

### MCP Personnel 服务连接失败

检查项：
1. 服务是否已编译：`cd mcp-server-personnel && cargo build --release`
2. `MCP_PERSONNEL_PATH` 和 `MCP_PERSONNEL_URL` 配置是否正确
3. 服务是否正在运行：`bun run dev:mcp`
4. 端口 3001 是否被占用
5. 服务依赖的数据库连接是否正常

## 配置说明

健康检查相关的环境变量：

```bash
# 大语言模型
DASHSCOPE_API_KEY=your_api_key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
DASHSCOPE_MODEL=deepseek-v3

# 嵌入模型
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=qllama/bge-m3:f16
OLLAMA_BASE_URL=http://localhost:11434

# 重排序模型
ENABLE_RERANKER=true
RERANKER_MODEL=qllama/bge-reranker-v2-m3:latest

# 数据库配置（两种方式任选其一）
# 方式1: 使用 DATABASE_URL (推荐)
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db

# 方式2: 使用单独的配置项 (DATABASE_URL 优先)
DB_HOST=localhost
DB_PORT=5432
DB_NAME=personnel_db
DB_USER=postgres
DB_PASSWORD=postgres

# 工具和服务配置
DB_TOOL_PATH=../../tools/db-tool/target/release/db-tool
MCP_PERSONNEL_PATH=../../mcp-server-personnel/target/release/mcp-server-personnel
MCP_PERSONNEL_URL=http://localhost:3001
```

**注意**：
- 如果同时配置了 `DATABASE_URL` 和单独的配置项，系统会优先使用 `DATABASE_URL`
- 默认数据库名称为 `personnel_db`，请确保数据库已创建
- 工具路径为相对于 API 项目的路径，请根据实际情况调整
- 如果不使用某个工具或服务，可以不配置对应的环境变量，健康检查会显示为"已禁用"

## 注意事项

1. **不中断启动**：健康检查失败不会阻止系统启动，只会输出警告信息
2. **超时设置**：各项检查都有超时限制，避免长时间等待
3. **重试机制**：部分检查支持自动重试，提高检查成功率
4. **性能影响**：健康检查会调用实际的服务接口，可能会有一定的性能开销

## 最佳实践

1. **定期检查**：建议在系统启动后和部署更新后进行健康检查
2. **监控告警**：可以将健康检查结果接入监控系统，设置告警规则
3. **日志分析**：关注健康检查的日志输出，及时发现潜在问题
4. **配置验证**：在生产环境部署前，确保所有服务都通过健康检查
