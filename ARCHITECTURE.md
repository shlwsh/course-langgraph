# 技术架构说明 (Technical Architecture)

本项目采用 Monorepo 架构，基于 Bun Workspaces 管理多模块。

---

## 1. 系统架构图

```mermaid
graph TD
    subgraph Client [前端展示层]
        UI[Chat UI]
        FlowChart[Agent 流程图]
        StatusPanel[状态面板]
    end

    subgraph API [后端接入层 - Hono]
        Chat[/api/chat]
        Stream[/api/chat/stream]
        Logs[/api/logs]
        Sessions[/api/sessions]
    end

    subgraph Engine [多智能体决策层]
        Graph[LangGraph StateGraph]
        Supervisor[Supervisor 调度员]
        ToolNode[ToolExecutor 执行器]
    end

    subgraph Skills [技能系统]
        Loader[SkillLoader]
        Parser[SkillParser]
        Executor[SkillExecutor]
    end

    subgraph Tools [外部工具库 - Rust/CLI]
        DBTool[db-tool CLI]
        MCP[mcp-server-personnel]
    end

    subgraph Storage [存储层]
        Session[Session 会话存储]
        Logger[日志系统]
        Traces[(traces.jsonl)]
        DB[(PostgreSQL)]
        VectorDB[(LanceDB)]
    end

    subgraph Knowledge [知识库检索系统]
        KnowledgeAPI[/api/knowledge]
        QueryPreprocessor[查询预处理器]
        Normalization[规范化模块]
        SpellCheck[拼写检查模块]
        EntityRecognition[实体识别模块]
        Expansion[查询扩展模块]
        Rewrite[查询改写模块]
        SearchService[搜索服务]
        VectorSearch[向量搜索]
        KeywordSearch[关键词搜索]
        PageIndexSearch[PageIndex 搜索]
        Reranker[Reranker 精排]
        EmbeddingService[Embedding 服务]
        Ollama[Ollama API]
    end

    UI --> Stream
    UI --> KnowledgeAPI
    KnowledgeAPI --> QueryPreprocessor
    QueryPreprocessor --> Normalization
    QueryPreprocessor --> SpellCheck
    QueryPreprocessor --> EntityRecognition
    QueryPreprocessor --> Expansion
    QueryPreprocessor --> Rewrite
    Expansion --> Ollama
    Rewrite --> Ollama
    QueryPreprocessor --> SearchService
    SearchService --> VectorSearch
    SearchService --> KeywordSearch
    SearchService --> PageIndexSearch
    VectorSearch --> VectorDB
    VectorSearch --> EmbeddingService
    KeywordSearch --> DB
    PageIndexSearch --> DB
    SearchService --> Reranker
    Reranker --> Ollama
    EmbeddingService --> Ollama
    Stream --> Graph
    Graph --> Tracer
    Tracer -->|Local| LocalTracer --> Traces
    Tracer -->|Prod| Langfuse --> LangfuseCloud[Langfuse Cloud]
    Traces --> MonitorAPI --> Dashboard
    Graph --> Supervisor
    Supervisor --> LogAnalyst
    LogAnalyst --> ToolNode
    ToolNode --> Skills
    Skills --> Loader --> Parser --> Executor
    Executor --> DBTool
    Executor -->|HTTP/RPC| MCP
    DBTool --> DB
    MCP --> DB
    Session --> Stream
    Logger --> Logs
    API -..->|Startup Check| DBTool
    API -..->|Startup Check| MCP
```

---

## 2. 核心模块

### 2.1 多智能体系统
采用 **Supervisor-Worker** 模式：
- **Supervisor**：意图识别与任务分发
- **ToolExecutor**：万能工具执行节点，处理日志、文件、数据库等所有技术任务

### 2.2 Skills 技能系统
动态加载外部技能模块：
- `loader.ts`：扫描技能目录
- `parser.ts`：解析 SKILL.md
- `executor.ts`：执行技能脚本

### 2.3 会话管理
`session.ts` 提供多轮对话支持：
- 内存 Map 存储
- 30 分钟自动过期
- 会话 ID 追踪
- **持久化方案**：通过脚本支持将会话历史与 AI 总结导出至 `sessions/` 目录，并支持从历史总结中恢复上下文。

### 2.4 流式输出与安全过滤
`/api/chat/stream` 端点支持基于 SSE 的实时传输：
- **节点状态事件** (`node_start`/`node_complete`)。
- **执行安全过滤**：自动识别并剥离 `ROUTE:` 打头的内部调度标签，确保用户界面只出现自然语言，防止 Agent 内部思考逻辑泄漏。
- **非流式补偿机制**：监听 `on_chain_end` 事件。对于工具执行器直接返回的预格式化 `AIMessage`（非 LLM 生成），系统会自动捕获并追加推送到 SSE 流，解决“结果不可见”问题。

### 2.5 监控与观测性 (Observability)
集成 **Langfuse** 和本地追踪：
- **Tracer Factory**：环境感知，开发环境使用文件，生产环境使用 Langfuse
- **LocalFileTracer**：高性能 JSONL 写入，记录全链路事件
- **TraceAnalyzer**：分析追踪日志，计算 Token、延迟和错误率
- **Monitor Dashboard**：内置仪表盘，实时展示系统各项指标

### 2.6 外部工具库与 MCP 服务
系统支持调用非 Node.js 编写的底层工具和遵循 MCP 标准的服务：
- **db-tool**: Rust CLI 工具，直接操作数据库。
- **mcp-server-personnel**: 基于 MCP 标准的人事服务，提供统一的职员查询接口。
- **自检规范**: 所有外部工具必须实现标准 `check` 接口。API 服务在启动时执行流水线效验：
    1. **二进制可用性**：检查文件路径及执行权限。
    2. **服务就绪性**：对网络型工具（如 MCP），执行带指数退避或固定重试的 HTTP 探测，确保上层 Agent 逻辑开始前，下游服务已完全就绪。
- **数据库同步策略**：MCP 服务在启动时会自动补全缺失的 Schema（如 `location` 字段或唯一索引），确保跨工具调用的 Schema 一致性。

### 2.7 知识库检索系统 ⭐ 新增
采用**三阶段处理架构**，为医疗级应用提供高精度检索：

#### 第零阶段：查询预处理 ⭐ 新增
- **规范化模块**：
  - 停用词过滤（中英文 350+ 词）
  - 词干化/词形还原
  - 大小写规范化
  - 语言自动检测
- **拼写检查模块**：
  - 编辑距离算法（Levenshtein）
  - 自动纠错建议
  - 自定义词典支持
- **实体识别模块**：
  - 日期、时间、数字识别
  - 人名、地名、组织名识别
  - 专业术语识别
  - 实体权重计算（1.1-2.0x）
- **查询扩展模块**：
  - 同义词扩展（基于词库）
  - LLM 驱动的查询变体生成
  - 智能排序和去重
- **查询改写模块**：
  - 查询质量评估
  - 意图识别（事实、定义、操作等）
  - LLM 智能改写
- **性能**：
  - 快速模式：50-150ms（推荐生产环境）
  - 完整模式：500-1000ms（包含 LLM）
  - 精度提升：+20-30%

#### 第一阶段：混合召回
- **向量搜索** (40%)：
  - Embedding: bge-m3 (Ollama, 1024维)
  - 存储: LanceDB
  - 相似度: 余弦距离
- **关键词搜索** (30%)：
  - 算法: PostgreSQL ts_rank
  - 模型: TF-IDF
- **PageIndex 搜索** (30%)：
  - 结构化内容搜索
  - 语义标签加权 (2x)
- **扩展查询召回** ⭐ 新增：
  - 使用预处理生成的扩展查询
  - 多路并行召回
  - 权重：0.2（辅助召回）

#### 第二阶段：Reranker 精排
- **模型**: bge-reranker-v2-m3 (Ollama 本地部署)
- **参数量**: 567.75M
- **量化**: Q8_0
- **精度提升**: +25-35%
- **响应时间**: 1-2s (50个候选并行评分)

#### 性能指标
- 查询预处理: 50-150ms (快速模式)
- 召回阶段: 150-300ms
- Reranker 阶段: 1000-2000ms
- 总响应时间: 1200-2500ms
- 总精度提升: +45-65% (预处理 20-30% + Reranker 25-35%)
- 支持规模: 100,000+ 文档

详细架构请参考 [检索系统架构文档](./docs/KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md) 和 [查询预处理文档](./packages/api/src/knowledge/preprocessing/README.md)。

### 2.8 配置模型 (Config)
`packages/api/src/config` 负责全局状态管理：
- **index.ts**：基于 `zod` 的环境变量解析与验证，确保服务启动时配置合法。
- **model.ts**：LLM 模型（如 ChatOpenAI/DashScope）的单例实例化与配置。
- **logger.ts**：系统日志配置，支持文件持久化。

---

## 3. 事件流格式

```typescript
// 节点开始
{ type: 'node_start', node: 'supervisor', timestamp: '...' }

// 节点完成
{ type: 'node_complete', node: 'supervisor', duration: 123 }

// 工具调用
{ type: 'tool_call', name: 'read_project_logs', args: '{}' }

// 消息更新
{ type: 'message', role: 'ai', content: '...' }

// 完成
{ type: 'done', totalDuration: 456, sessionId: '...' }
```

---

## 4. 目录结构

```
packages/
├── api/                    # 后端核心服务
│   └── src/
│       ├── agents/         # Agent 逻辑：图定义 (graph.ts)、工具集成 (tools.ts)
│       ├── config/         # 配置管理：环境变量验证、LLM 实例分配、日志配置
│       ├── monitor/        # 监控系统：分析器 (analyzer.ts)、API 路由、仪表盘界面
│       ├── tracing/        # 追踪系统：工厂模式、本地 JSONL 写入器、Langfuse 集成
│       ├── skills/         # 技能核心：动态加载器、YAML 解析器、脚本执行器
│       ├── utils/          # 通用工具：由于 TS 路径映射优化，部分已整合至各模块
│       ├── main.ts         # Hono 服务入口：路由挂载、静态资源托管、流式接口
│       └── session.ts      # 会话管理：内存存储、对话历史追溯、生命周期控制
└── web/                    # 前端可视化应用
    └── src/
        ├── components/     # 核心组件：AgentFlowChart (流程图)、StatusPanel (状态)
        └── App.vue         # 聚合界面：SSE 客户端、消息渲染、交互控制
├── skills/                 # 扩展技能包 (插件式)
│   ├── example-skill/     # 基础示例：演示 Skill.md 与脚本交互
│   ├── log-viewer/        # 运维增强：实时系统日志片段读取
│   └── db-departments/    # 业务示例：调用外部 Rust 工具进行数据库管理
└── tools/                  # 跨平台工具链
    └── db-tool/           # Rust 实现：高性能 PostgreSQL 面向对象 CLI
```

---

## 5. 配置说明

环境变量 (`.env`)：
| 变量                 | 说明               | 默认值                |
| -------------------- | ------------------ | --------------------- |
| `DATABASE_URL`       | 数据库连接字符串   | -                     |
| `DB_TOOL_PATH`       | db-tool 二进制路径 | -                     |
| `MCP_PERSONNEL_PATH` | MCP 服务二进制路径 | -                     |
| `MCP_PERSONNEL_URL`  | MCP 服务访问地址   | http://localhost:3001 |
| `API_PORT`           | API 端口           | 3000                  |
| `WEB_PORT`           | 前端端口           | 5173                  |
| `SKILLS_ENABLED`     | 启用技能           | true                  |
| `SKILLS_DIR`         | 技能目录           | ../../skills          |
| `NODE_ENV`           | 运行环境           | development           |
| `TRACES_FILE_PATH`   | 追踪文件路径       | ./logs/traces.jsonl   |

### 知识库检索系统配置 ⭐ 新增
| 变量                  | 说明                | 默认值                        |
| --------------------- | ------------------- | ---------------------------- |
| `EMBEDDING_PROVIDER`  | Embedding 提供商   | ollama                       |
| `EMBEDDING_MODEL`     | Embedding 模型     | bge-m3                       |
| `OLLAMA_BASE_URL`     | Ollama 服务地址    | http://localhost:11434       |
| `OPENAI_API_KEY`      | OpenAI API 密钥     | -                            |
| `ENABLE_VECTOR_SEARCH`| 启用向量搜索        | true                         |
| `LANCEDB_PATH`        | LanceDB 数据路径   | ./data/lancedb               |
| `ENABLE_RERANKER`     | 启用 Reranker       | true                         |
| `RERANKER_MODEL`      | Reranker 模型       | qllama/bge-reranker-v2-m3    |
| `RERANKER_TOP_K`      | Reranker 返回数量   | 10                           |

### 查询预处理配置 ⭐ 新增
| 变量                           | 说明                | 默认值 |
| ------------------------------ | ------------------- | ------ |
| `PREPROCESS_ENABLED`           | 启用预处理          | true   |
| `PREPROCESS_NORMALIZATION`     | 启用规范化          | true   |
| `PREPROCESS_EXPANSION`         | 启用查询扩展        | true   |
| `PREPROCESS_ENTITY_RECOGNITION`| 启用实体识别        | true   |
| `PREPROCESS_REWRITE`           | 启用查询改写        | false  |
| `PREPROCESS_SPELL_CHECK`       | 启用拼写检查        | true   |
| `PREPROCESS_MAX_EXPANSIONS`    | 最大扩展数量        | 3      |
| `PREPROCESS_ENTITY_WEIGHT_BOOST`| 实体权重提升倍数   | 1.5    |
| `PREPROCESS_CACHE_ENABLED`     | 启用缓存            | true   |
| `PREPROCESS_CACHE_TTL`         | 缓存过期时间（秒）  | 3600   |

**注意**: 查询预处理模块的 LLM 功能（扩展和改写）复用主系统的 DashScope 配置（`DASHSCOPE_API_KEY`、`DASHSCOPE_BASE_URL`、`DASHSCOPE_MODEL`），无需额外配置。
