# 知识库服务重构方案

## 目标

将知识库相关功能从主 API 服务中拆分出来，形成独立的知识库服务，提高系统的模块化和可维护性。

## 当前结构问题

1. 知识库代码与主 API 服务耦合在一起
2. 难以独立部署和扩展知识库服务
3. 代码职责不清晰，维护困难

## 新的目录结构

```
bun-langgraph/
├── packages/
│   ├── api/                          # 主 API 服务（Agent、会话管理）
│   │   ├── src/
│   │   │   ├── agents/              # Agent 相关
│   │   │   ├── config/              # 配置
│   │   │   ├── monitor/             # 监控
│   │   │   ├── session/             # 会话管理
│   │   │   ├── skills/              # 技能系统
│   │   │   ├── tracing/             # 追踪
│   │   │   ├── utils/               # 工具函数
│   │   │   ├── version/             # 版本管理
│   │   │   └── main.ts              # 入口文件
│   │   └── package.json
│   │
│   ├── knowledge-service/            # 知识库服务（新建）
│   │   ├── src/
│   │   │   ├── api/                 # API 路由
│   │   │   │   ├── dataset.ts       # 数据集管理
│   │   │   │   ├── document.ts      # 文档管理
│   │   │   │   ├── search.ts        # 搜索接口
│   │   │   │   └── datasource.ts    # 数据源配置
│   │   │   ├── config/              # 配置
│   │   │   │   ├── database.ts      # 数据库配置
│   │   │   │   ├── model.ts         # 模型配置
│   │   │   │   └── index.ts
│   │   │   ├── core/                # 核心功能
│   │   │   │   ├── chunker.ts       # 文档分块
│   │   │   │   ├── embedding.ts     # 嵌入生成
│   │   │   │   ├── parser.ts        # 文档解析
│   │   │   │   ├── rerank.ts        # 重排序
│   │   │   │   └── vector-store.ts  # 向量存储
│   │   │   ├── preprocessing/       # 查询预处理
│   │   │   │   ├── query-preprocessor.ts
│   │   │   │   ├── normalization.ts
│   │   │   │   ├── expansion.ts
│   │   │   │   └── rewrite.ts
│   │   │   ├── repository/          # 数据访问层
│   │   │   │   ├── dataset.ts
│   │   │   │   ├── document.ts
│   │   │   │   └── chunk.ts
│   │   │   ├── service/             # 业务逻辑层
│   │   │   │   ├── dataset.ts
│   │   │   │   ├── document.ts
│   │   │   │   └── search.ts
│   │   │   ├── sync/                # 数据同步
│   │   │   │   ├── notion.ts
│   │   │   │   ├── web-crawler.ts
│   │   │   │   └── scheduler.ts
│   │   │   ├── utils/               # 工具函数
│   │   │   │   ├── logger.ts
│   │   │   │   ├── performance.ts
│   │   │   │   └── progress.ts
│   │   │   ├── types/               # 类型定义
│   │   │   │   └── index.ts
│   │   │   └── main.ts              # 入口文件
│   │   ├── data/                    # 数据目录
│   │   │   ├── lancedb/             # 向量数据库
│   │   │   └── uploads/             # 上传文件
│   │   ├── migrations/              # 数据库迁移
│   │   ├── scripts/                 # 脚本
│   │   ├── tests/                   # 测试
│   │   ├── .env.example
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── README.md
│   │
│   └── web/                          # 前端服务
│       └── ...
│
├── services/                         # 其他独立服务
│   ├── mcp-personnel/               # 人员管理 MCP 服务
│   └── ...
│
├── tools/                            # 工具
│   └── db-tool/
│
├── skills/                           # 技能定义
│
├── docs/                             # 文档
│
└── scripts/                          # 全局脚本
```

## 服务职责划分

### 主 API 服务 (packages/agent-service)
- Agent 对话管理
- 会话管理
- 技能系统
- 监控和追踪
- 版本管理
- 健康检查

### 知识库服务 (packages/knowledge-service)
- 数据集管理
- 文档上传和解析
- 文档分块
- 向量嵌入生成
- 向量搜索
- 查询预处理
- 重排序
- 数据源同步（Notion、Web爬虫）

## 服务间通信

### 方式1：HTTP API（推荐）
- 知识库服务提供 RESTful API
- 主 API 服务通过 HTTP 调用知识库服务
- 端口分配：
  - 主 API: 3000
  - 知识库服务: 3100

### 方式2：共享数据库
- 两个服务共享 PostgreSQL 和 LanceDB
- 通过数据库进行数据交互
- 适合读多写少的场景

## 迁移步骤

### 第一阶段：创建新服务结构
1. 创建 `packages/knowledge-service` 目录
2. 设置基础配置文件（package.json, tsconfig.json）
3. 创建目录结构

### 第二阶段：迁移核心代码
1. 迁移类型定义 (`types/`)
2. 迁移配置文件 (`config/`)
3. 迁移核心功能 (`core/`)
4. 迁移数据访问层 (`repository/`)
5. 迁移业务逻辑层 (`service/`)

### 第三阶段：创建 API 接口
1. 创建 API 路由 (`api/`)
2. 实现 RESTful 接口
3. 添加错误处理和日志

### 第四阶段：迁移数据和配置
1. 迁移数据库迁移脚本
2. 迁移数据文件（uploads, lancedb）
3. 更新环境变量配置

### 第五阶段：更新主 API 服务
1. 移除知识库相关代码
2. 添加知识库服务客户端
3. 更新路由，代理到知识库服务

### 第六阶段：测试和部署
1. 单元测试
2. 集成测试
3. 更新部署脚本
4. 更新文档

## API 接口设计

### 知识库服务 API (端口 3100)

#### 数据集管理
- `GET /api/datasets` - 获取数据集列表
- `POST /api/datasets` - 创建数据集
- `GET /api/datasets/:id` - 获取数据集详情
- `PUT /api/datasets/:id` - 更新数据集
- `DELETE /api/datasets/:id` - 删除数据集

#### 文档管理
- `GET /api/datasets/:id/documents` - 获取文档列表
- `POST /api/datasets/:id/documents` - 上传文档
- `GET /api/documents/:id` - 获取文档详情
- `DELETE /api/documents/:id` - 删除文档

#### 搜索
- `POST /api/search` - 搜索文档
- `POST /api/search/stream` - 流式搜索

#### 数据源配置
- `GET /api/datasets/:id/datasource` - 获取数据源配置
- `PUT /api/datasets/:id/datasource` - 更新数据源配置
- `POST /api/datasets/:id/sync` - 触发同步

## 配置文件

### 知识库服务环境变量 (.env)
```bash
# 服务配置
KNOWLEDGE_SERVICE_PORT=3100
KNOWLEDGE_SERVICE_HOST=localhost

# 数据库配置
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db

# 向量数据库
LANCEDB_PATH=./data/lancedb

# Ollama 配置
OLLAMA_BASE_URL=http://localhost:11434
EMBEDDING_MODEL=qllama/bge-m3:f16
RERANKER_MODEL=qllama/bge-reranker-v2-m3:latest
ENABLE_RERANKER=true

# 文件上传
UPLOAD_DIR=./data/uploads
MAX_FILE_SIZE=100MB

# 日志
LOG_LEVEL=info
LOG_DIR=./logs
```

### 主 API 服务配置更新
```bash
# 知识库服务地址
KNOWLEDGE_SERVICE_URL=http://localhost:3100
```

## 部署方案

### 开发环境
```bash
# 启动知识库服务
cd packages/knowledge-service
bun run dev

# 启动主 API 服务
cd packages/agent-service
bun run dev

# 启动前端服务
cd packages/web
bun run dev
```

### 生产环境
- 使用 Docker Compose 编排多个服务
- 使用 Nginx 作为反向代理
- 配置服务发现和负载均衡

## 优势

1. **模块化**：服务职责清晰，易于维护
2. **可扩展**：知识库服务可独立扩展
3. **独立部署**：可以独立更新和部署
4. **技术栈灵活**：可以使用不同的技术栈
5. **团队协作**：不同团队可以独立开发

## 注意事项

1. **数据一致性**：确保服务间数据一致
2. **错误处理**：处理服务间通信失败
3. **性能**：注意服务间调用的性能开销
4. **监控**：添加服务监控和告警
5. **文档**：保持 API 文档更新

## 时间估算

- 第一阶段：1-2 小时
- 第二阶段：4-6 小时
- 第三阶段：2-3 小时
- 第四阶段：1-2 小时
- 第五阶段：2-3 小时
- 第六阶段：2-3 小时

总计：12-19 小时

## 下一步

1. 确认重构方案
2. 创建新服务的基础结构
3. 逐步迁移代码
4. 测试和验证
5. 更新文档
