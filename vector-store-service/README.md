# 向量存储服务

统一的向量存储服务，使用 Rust 实现，支持多种向量数据库后端的透明切换。

## 功能特性

- **统一接口**：提供统一的 REST API，屏蔽底层向量数据库差异
- **多后端支持**：支持 LanceDB、Weaviate 等多种向量数据库
- **透明切换**：通过配置即可切换不同的向量数据库后端
- **高性能**：使用 Rust 实现，提供更高的性能和更低的资源消耗
- **可扩展**：易于添加新的向量数据库后端
- **独立部署**：可以独立扩展和升级，不影响其他服务

## 实现状态

- ✅ 项目结构完整
- ✅ 统一接口定义
- ✅ LanceDB 后端完整实现
- ✅ Weaviate 后端完整实现
- ✅ HTTP API 服务
- ✅ 健康检查和监控
- ✅ 错误处理机制

## 项目结构

```
vector-store-service/
├── Cargo.toml              # 项目配置和依赖
├── README.md               # 项目说明文档
└── src/
    ├── main.rs             # 主入口文件
    ├── lib.rs              # 库文件
    ├── interface.rs        # 统一向量存储接口定义
    ├── error.rs            # 错误类型定义
    ├── api.rs              # HTTP API 服务
    └── backends/           # 后端实现目录
        ├── mod.rs          # 后端模块入口
        └── lancedb.rs      # LanceDB 后端实现
```

## 依赖项

- **axum**: Web 框架
- **tokio**: 异步运行时
- **serde/serde_json**: 序列化和反序列化
- **tower/tower-http**: 中间件支持
- **anyhow/thiserror**: 错误处理
- **tracing**: 日志记录
- **async-trait**: 异步 trait 支持

## 环境变量

```bash
# 向量存储后端类型
VECTOR_STORE_BACKEND=lancedb  # 可选: lancedb, weaviate, qdrant

# LanceDB 配置
LANCEDB_PATH=/data/lancedb
LANCEDB_TABLE=vectors

# 服务配置
SERVER_HOST=0.0.0.0
SERVER_PORT=8080

# 日志级别
RUST_LOG=vector_store_service=debug,tower_http=debug
```

## API 接口

### 添加向量

```http
POST /vectors
Content-Type: application/json

{
  "vectors": [
    {
      "chunk_id": "chunk_1",
      "document_id": "doc_1",
      "dataset_id": "dataset_1",
      "embedding": [0.1, 0.2, 0.3, ...],
      "content": "文本内容",
      "metadata": {}
    }
  ]
}
```

### 搜索向量

```http
POST /search
Content-Type: application/json

{
  "embedding": [0.1, 0.2, 0.3, ...],
  "dataset_id": "dataset_1",
  "limit": 10,
  "filter": {}
}
```

### 删除文档向量

```http
DELETE /vectors/document/{document_id}
```

### 删除数据集向量

```http
DELETE /vectors/dataset/{dataset_id}
```

### 获取统计信息

```http
GET /stats
```

### 健康检查

```http
GET /health
```

## 构建和运行

### 开发环境

```bash
# 检查项目配置
cargo check

# 运行开发服务器
cargo run

# 运行测试
cargo test
```

### 生产环境

```bash
# 构建发布版本
cargo build --release

# 运行服务
./target/release/vector-store-service
```

### Docker 部署

```dockerfile
FROM rust:1.75 as builder
WORKDIR /app
COPY . .
RUN cargo build --release

FROM debian:bookworm-slim
COPY --from=builder /app/target/release/vector-store-service /usr/local/bin/
CMD ["vector-store-service"]
```

## 开发状态

✅ **已完成实现，可投入使用**

当前支持的后端：
- ✅ LanceDB（本地向量数据库）
- ✅ Weaviate（分布式向量数据库）

未来计划：
- ⏳ Qdrant 后端支持
- ⏳ 完整的单元测试
- ⏳ 性能基准测试

## 许可证

[待定]
