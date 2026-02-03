# 向量存储服务使用指南

## 快速开始

### 1. 配置环境变量

复制示例配置文件：
```bash
cp .env.example .env
```

编辑 `.env` 文件，选择后端类型：

**使用 LanceDB（推荐）：**
```bash
VECTOR_STORE_BACKEND=lancedb
LANCEDB_PATH=./data/lancedb
LANCEDB_TABLE_NAME=knowledge_embeddings
VECTOR_DIMENSION=1024
```

**使用 Weaviate：**
```bash
VECTOR_STORE_BACKEND=weaviate
WEAVIATE_URL=http://localhost:8080
WEAVIATE_CLASS_NAME=KnowledgeVector
```

### 2. 编译服务

```bash
cargo build --release
```

### 3. 启动服务

```bash
cargo run --release
```

或使用编译好的二进制文件：
```bash
./target/release/vector-store-service
```

服务将在 `h