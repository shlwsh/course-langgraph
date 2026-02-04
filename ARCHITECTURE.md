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
        FileManager[文件管理器]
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
        LocalFS[本地文件系统]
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
        DocumentParser[文档解析器]
        Kreuzberg[Kreuzberg 智能提取]
        TesseractOCR[Tesseract OCR]
    end

    subgraph FileService [文件服务]
        FileAPI[/files API]
        FileManager2[文件管理器]
        MetadataService[元数据服务]
        SearchEngine[搜索引擎]
        PageIndexService[PageIndex 服务]
        ContentReader[内容读取器]
        LocalStorage[本地存储]
        DeduplicationService[去重服务]
    end

    UI --> Stream
    UI --> KnowledgeAPI
    UI --> FileAPI
    FileAPI --> FileManager2
    FileManager2 --> MetadataService
    FileManager2 --> LocalStorage
    FileManager2 --> DeduplicationService
    FileAPI --> SearchEngine
    FileAPI --> PageIndexService
    FileAPI --> ContentReader
    MetadataService --> DB
    PageIndexService --> DB
    SearchEngine --> DB
    LocalStorage --> LocalFS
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
    PageIndexSearch --> FileAPI
    VectorSearch --> VectorDB
    VectorSearch --> EmbeddingService
    KeywordSearch --> DB
    SearchService --> Reranker
    Reranker --> Ollama
    EmbeddingService --> Ollama
    KnowledgeAPI --> DocumentParser
    DocumentParser --> Kreuzberg
    DocumentParser --> TesseractOCR
    DocumentParser --> FileAPI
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

#### 文档解析和处理 ⭐ 新增
- **三级降级策略**：
  - **级别 1：快速文本提取（Kreuzberg）**
    - 适用于有文本层的 PDF、Word、Markdown 等
    - 处理速度：< 1 秒
    - 准确率：100%（直接提取原始文本）
  - **级别 2：Kreuzberg OCR**
    - 适用于扫描版 PDF（无文本层）
    - 处理速度：5-15 秒/页
    - 准确率：85-95%
    - 内置 OCR 引擎，无需额外配置
  - **级别 3：Tesseract OCR（PDF → 图片 → OCR）**
    - 适用于 Kreuzberg OCR 失败的文档
    - 使用 Poppler 将 PDF 转为图片，再进行 OCR
    - 处理速度：10-30 秒/页
    - 准确率：80-90%
    - 支持中英文混合识别
- **智能文档处理**：
  - 自动检测文档类型和结构
  - 智能提取文本内容
  - 保留文档格式和层级
  - 支持 PDF、DOCX、TXT、MD 等格式
- **文件分级存储** ⭐ 新增：
  - 存储结构：`{UPLOAD_DIR}/{userId}/{datasetId}/{date}/{documentId}/`
  - 原始文件：`original.{ext}`
  - Markdown 文件：`content.md`
  - 数据库 `filename` 字段存储相对路径
  - 便于文件管理和追溯
- **文件服务集成**：
  - 统一文件存储和管理
  - 基于 SHA-256 哈希的文件去重
  - 引用计数管理文件生命周期
  - PageIndex 结构化索引
  - 软删除和数据恢复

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

详细架构请参考 [检索系统架构文档](./docs/KNOWLEDGE_RETRIEVAL_ARCHITECTURE.md) 和 [查询预处理文档](./packages/agent-service/src/knowledge/preprocessing/README.md)。

### 2.8 文件服务 ⭐ 新增
独立的文件管理微服务，提供统一的文件存储、检索和 PageIndex 功能：

#### 核心功能
- **智能存储**：
  - 按用户/主题/日期组织文件
  - 基于 SHA-256 哈希的文件去重
  - 引用计数管理文件生命周期
  - 支持本地存储（可扩展到云存储）
- **强大搜索**：
  - 文件名模糊搜索（PostgreSQL pg_trgm）
  - 多条件过滤（类型、大小、日期等）
  - 分页排序
  - 全文搜索（计划中）
- **PageIndex 索引**：
  - 自动提取文档结构（标题、段落、章节）
  - 支持 Markdown 和纯文本
  - 层级路径和语义标签
  - 结构化搜索
- **文件管理**：
  - 流式上传下载
  - 软删除和硬删除
  - 元数据管理
  - 内容读取
- **高性能**：
  - 连接池管理
  - 自动重试机制
  - Range 请求支持（断点续传）
  - 异步处理

#### 集成方式
- **知识库服务集成**：
  - 文档上传时自动调用文件服务
  - PageIndex 搜索通过文件服务 API
  - 降级处理机制（文件服务不可用时）
- **前端集成**：
  - 文件管理页面
  - 拖拽上传
  - 文件预览
  - PageIndex 查看器
- **健康检查集成**：
  - 数据库连接状态
  - 存储后端状态
  - 服务可用性监控

详细信息请参考 [文件服务 README](./packages/file-service/README.md)、[文件服务 API 文档](./packages/file-service/docs/API.md) 和 [文件服务集成指南](./docs/FILE_SERVICE_INTEGRATION.md)。

### 2.9 配置模型 (Config)
`packages/agent-service/src/config` 负责全局状态管理：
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
├── agent-service/          # Agent 服务（主 API 服务）
│   ├── src/
│   │   ├── agents/         # Agent 逻辑：图定义 (graph.ts)、工具集成 (tools.ts)
│   │   ├── config/         # 配置管理：环境变量验证、LLM 实例分配、日志配置、健康检查
│   │   ├── monitor/        # 监控系统：分析器 (analyzer.ts)、API 路由、仪表盘界面
│   │   ├── tracing/        # 追踪系统：工厂模式、本地 JSONL 写入器、Langfuse 集成
│   │   ├── skills/         # 技能核心：动态加载器、YAML 解析器、脚本执行器
│   │   ├── routes/         # API 路由：会话、日志、监控、版本等
│   │   ├── version/        # 版本管理：版本 API、存储、历史记录
│   │   ├── utils/          # 通用工具：日志、辅助函数、工具验证器
│   │   ├── main.ts         # Hono 服务入口：路由挂载、静态资源托管、流式接口
│   │   └── session.ts      # 会话管理：内存存储、对话历史追溯、生命周期控制
│   ├── scripts/            # 运维脚本：健康检查、系统状态、数据库初始化
│   ├── data/               # 数据目录：LanceDB 向量库
│   ├── logs/               # 日志目录：应用日志、追踪日志
│   └── version-backups/    # 版本备份目录
│
├── knowledge-service/      # 知识库服务
│   ├── src/
│   │   ├── core/           # 核心功能
│   │   │   ├── api.ts                    # 知识库 API 路由
│   │   │   ├── datasource-api.ts         # 数据源 API 路由
│   │   │   ├── document-service.ts       # 文档管理服务
│   │   │   ├── embedding-service.ts      # 嵌入生成服务
│   │   │   ├── search-service.ts         # 搜索服务
│   │   │   ├── rerank-service.ts         # 重排序服务
│   │   │   ├── vector-search-service.ts  # 向量搜索服务
│   │   │   ├── lancedb-vector-store.ts   # LanceDB 向量存储
│   │   │   ├── repository.ts             # 数据库仓库
│   │   │   ├── chunker.ts                # 文档分块器
│   │   │   ├── parser.ts                 # 文档解析器
│   │   │   ├── parsers/                  # 各类文档解析器
│   │   │   │   ├── pdf-parser.ts         # PDF 解析（Kreuzberg）
│   │   │   │   └── docx-parser.ts        # DOCX 解析
│   │   │   ├── ocr-service.ts            # OCR 服务（三级降级）
│   │   │   ├── tesseract-ocr.ts          # Tesseract OCR 实现
│   │   │   ├── document-verification.ts  # 文档处理验证器
│   │   │   ├── preprocessing/            # 查询预处理模块 ⭐
│   │   │   │   ├── query-preprocessor.ts # 预处理主入口
│   │   │   │   ├── normalization-module.ts # 规范化模块
│   │   │   │   ├── spell-check-module.ts # 拼写检查模块
│   │   │   │   ├── entity-recognition-module.ts # 实体识别模块
│   │   │   │   ├── expansion-module.ts   # 查询扩展模块
│   │   │   │   ├── rewrite-module.ts     # 查询改写模块
│   │   │   │   ├── llm-service.ts        # LLM 服务
│   │   │   │   ├── config.ts             # 预处理配置
│   │   │   │   ├── types.ts              # 类型定义
│   │   │   │   └── data/                 # 数据文件
│   │   │   │       ├── stopwords-zh.txt  # 中文停用词
│   │   │   │       ├── stopwords-en.txt  # 英文停用词
│   │   │   │       └── synonyms.json     # 同义词词典
│   │   │   ├── sync/                     # 数据同步模块
│   │   │   │   ├── notion-service.ts     # Notion 同步
│   │   │   │   ├── web-crawler.ts        # 网页爬虫
│   │   │   │   └── scheduler.ts          # 定时任务
│   │   │   └── utils/                    # 工具函数
│   │   │       ├── knowledge-logger.ts   # 知识库日志
│   │   │       ├── performance.ts        # 性能监控
│   │   │       ├── progress-manager.ts   # 进度管理
│   │   │       └── context.ts            # 上下文管理
│   │   ├── config/         # 服务配置：数据库、日志、环境变量
│   │   └── main.ts         # 服务入口
│   ├── migrations/         # 数据库迁移脚本
│   ├── data/               # 数据目录
│   │   ├── uploads/        # 上传文件存储
│   │   └── lancedb/        # LanceDB 向量库
│   └── logs/               # 日志目录
│
└── web/                    # 前端 Vue 3 应用
    ├── src/
    │   ├── components/     # 核心组件
    │   │   ├── AgentFlowChart.vue    # Agent 流程图
    │   │   ├── ChatInput.vue         # 聊天输入框
    │   │   ├── ChatMessage.vue       # 消息展示
    │   │   ├── TraceNode.vue         # 追踪节点
    │   │   ├── TraceTimeline.vue     # 追踪时间线
    │   │   ├── UploadTimeline.vue    # 上传进度时间线
    │   │   ├── VersionDisplay.vue    # 版本显示
    │   │   └── WelcomeArea.vue       # 欢迎页面
    │   ├── views/          # 页面视图
    │   │   ├── ChatView.vue              # 聊天页面
    │   │   ├── KnowledgeBaseView.vue     # 知识库管理
    │   │   ├── KnowledgeSearchView.vue   # 知识库搜索
    │   │   ├── DocumentsView.vue         # 文档管理
    │   │   ├── DocumentPreviewView.vue   # 文档预览
    │   │   ├── DataSourceConfigView.vue  # 数据源配置
    │   │   ├── MonitorView.vue           # 监控面板
    │   │   ├── SearchView.vue            # 搜索页面
    │   │   ├── TraceDetailView.vue       # 追踪详情
    │   │   └── HealthCheckView.vue       # 健康检查
    │   ├── store/          # 状态管理
    │   ├── router/         # 路由配置
    │   ├── utils/          # 工具函数
    │   └── App.vue         # 根组件
    └── public/             # 静态资源

skills/                     # 插件式技能包
├── example-skill/          # 基础示例：演示 Skill.md 与脚本交互
├── log-viewer/             # 运维增强：实时系统日志片段读取
├── file-manager/           # 文件管理：文件操作技能
├── db-departments/         # 业务示例：调用外部 Rust 工具进行数据库管理
├── personnel-search/       # 人员搜索：MCP 服务调用示例
└── system-monitor/         # 系统监控：系统状态监控

tools/                      # 跨平台工具链
└── db-tool/                # Rust 实现：高性能 PostgreSQL 面向对象 CLI
    ├── src/
    │   ├── main.rs         # 主程序入口
    │   ├── db.rs           # 数据库连接
    │   └── departments.rs  # 部门管理
    └── target/release/     # 编译产物

mcp-server-personnel/       # MCP 服务：Rust + Axum 人员信息服务
├── src/
│   ├── main.rs             # 主程序入口
│   ├── db.rs               # 数据库连接
│   └── sync.rs             # 数据同步
└── target/release/         # 编译产物

scripts/                    # 自动化脚本
├── session-tool.ts         # 会话管理工具
├── git-auto-commit.ts      # Git 自动提交
├── commit-message-generator.ts # 提交信息生成
├── update-project.ts       # 项目更新
├── upgrade-version.ts      # 版本升级
├── adjust-version.ts       # 版本调整
└── cleanup-ports-*.sh/ps1  # 端口清理脚本

docs/                       # 文档目录
├── conventions/            # 开发规范
├── knowledge/              # 知识库相关文档
└── skills/                 # 技能系统文档

.kiro/                      # Kiro IDE 配置
├── steering/               # 项目规则和指导
└── settings/               # IDE 设置

sessions/                   # 会话历史存储
version-backups/            # 版本备份
```

---

## 5. 配置说明

环境变量 (`.env`)：

### 基础配置
| 变量                 | 说明               | 默认值                |
| -------------------- | ------------------ | --------------------- |
| `DATABASE_URL`       | 数据库连接字符串   | -                     |
| `DB_TOOL_PATH`       | db-tool 二进制路径 | -                     |
| `MCP_PERSONNEL_PATH` | MCP 服务二进制路径 | -                     |
| `MCP_PERSONNEL_URL`  | MCP 服务访问地址   | http://localhost:8913 |
| `API_PORT`           | API 端口           | 8910                  |
| `WEB_PORT`           | 前端端口           | 8911                  |
| `KNOWLEDGE_PORT`     | 知识库服务端口     | 8912                  |
| `MCP_PERSONNEL_PORT` | MCP 服务端口       | 8913                  |
| `SKILLS_ENABLED`     | 启用技能           | true                  |
| `SKILLS_DIR`         | 技能目录           | ../../skills          |
| `NODE_ENV`           | 运行环境           | development           |
| `TRACES_FILE_PATH`   | 追踪文件路径       | ./logs/traces.jsonl   |

### LLM 配置
| 变量                  | 说明                | 默认值                        |
| --------------------- | ------------------- | ---------------------------- |
| `DASHSCOPE_API_KEY`   | DashScope API 密钥  | -                            |
| `DASHSCOPE_BASE_URL`  | DashScope API 地址  | https://dashscope.aliyuncs.com/compatible-mode/v1 |
| `DASHSCOPE_MODEL`     | 使用的模型          | deepseek-v3                  |
| `LLM_TEMPERATURE`     | 温度参数            | 0.7                          |
| `REQUEST_TIMEOUT`     | 请求超时时间（毫秒）| 60000                        |

### 知识库检索系统配置
| 变量                  | 说明                | 默认值                        |
| --------------------- | ------------------- | ---------------------------- |
| `EMBEDDING_PROVIDER`  | Embedding 提供商   | ollama                       |
| `EMBEDDING_MODEL`     | Embedding 模型     | qllama/bge-m3:f16            |
| `OLLAMA_BASE_URL`     | Ollama 服务地址    | http://localhost:11434       |
| `ENABLE_VECTOR_SEARCH`| 启用向量搜索        | true                         |
| `LANCEDB_PATH`        | LanceDB 数据路径   | ./data/lancedb               |
| `LANCEDB_TABLE_NAME`  | LanceDB 表名       | knowledge_embeddings         |
| `ENABLE_RERANKER`     | 启用 Reranker       | true                         |
| `RERANKER_MODEL`      | Reranker 模型       | qllama/bge-reranker-v2-m3:latest |
| `RERANKER_TOP_K`      | Reranker 返回数量   | 10                           |

### 文档解析和 OCR 配置 ⭐ 新增
| 变量                  | 说明                | 默认值                        |
| --------------------- | ------------------- | ---------------------------- |
| `ENABLE_OCR`          | OCR 模式            | auto (auto/always/never)     |
| `ENABLE_KREUZBERG`    | 启用 Kreuzberg 解析 | true                         |
| `TESSDATA_PREFIX`     | Tesseract 数据路径  | /usr/share/tesseract-ocr/5/tessdata |
| `OCR_LANGUAGE`        | OCR 语言            | eng+chi_sim                  |
| `OCR_DPI`             | OCR DPI 设置        | 300                          |
| `OCR_IMAGE_FORMAT`    | PDF 转图片格式      | png (png/jpeg)               |

### 文件存储配置 ⭐ 新增
| 变量              | 说明                | 默认值                        |
| ----------------- | ------------------- | ---------------------------- |
| `UPLOAD_DIR`      | 上传目录            | ./packages/knowledge-service/data/uploads |
| `MAX_FILE_SIZE`   | 最大文件大小（字节）| 52428800 (50MB)              |

**文件存储结构**：
```
{UPLOAD_DIR}/
  └── {userId}/
      └── {datasetId}/
          └── {date}/
              └── {documentId}/
                  ├── original.{ext}  (原始文件)
                  └── content.md      (Markdown 文件)
```

### 文件服务配置 ⭐ 新增
| 变量                      | 说明                | 默认值                        |
| ------------------------- | ------------------- | ---------------------------- |
| `FILE_SERVICE_PORT`       | 文件服务端口        | 8914                         |
| `FILE_SERVICE_URL`        | 文件服务地址        | http://localhost:8914        |
| `FILE_SERVICE_FALLBACK`   | 降级模式            | false                        |
| `FILE_STORAGE_TYPE`       | 存储类型            | local                        |
| `FILE_STORAGE_BASE_PATH`  | 存储根路径          | ./data/uploads               |
| `FILE_STORAGE_MAX_SIZE`   | 最大文件大小（字节）| 104857600 (100MB)            |
| `FILE_ENABLE_PAGEINDEX`   | 启用 PageIndex      | true                         |
| `FILE_PAGEINDEX_SUPPORTED_TYPES` | 支持的文件类型 | text/plain,text/markdown     |

### 查询预处理配置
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

### 日志配置
| 变量                      | 说明                | 默认值                        |
| ------------------------- | ------------------- | ---------------------------- |
| `LOG_LEVEL`               | 日志级别            | DEBUG                        |
| `LOG_TO_FILE`             | 输出到文件          | true                         |
| `KNOWLEDGE_LOG_LEVEL`     | 知识库日志级别      | INFO                         |
| `KNOWLEDGE_LOG_DIR`       | 知识库日志目录      | ./logs                       |
| `KNOWLEDGE_LOG_FILE`      | 知识库日志文件      | knowledge-service.log        |
| `KNOWLEDGE_LOG_CONSOLE`   | 控制台输出          | true                         |
| `KNOWLEDGE_LOG_FILE_ENABLED` | 文件输出         | true                         |

### 文件上传配置
| 变量              | 说明                | 默认值                        |
| ----------------- | ------------------- | ---------------------------- |
| `UPLOAD_DIR`      | 上传目录（已废弃）  | 见文件存储配置               |
| `MAX_FILE_SIZE`   | 最大文件大小（已废弃）| 见文件存储配置              |

**注意**：文件上传配置已移至"文件存储配置"部分。

**注意**: 
- 查询预处理模块的 LLM 功能（扩展和改写）复用主系统的 DashScope 配置
- 所有服务共享根目录的 `.env` 文件
- LanceDB 版本已统一为 `0.23.0`（agent-service 和 knowledge-service）

---

## 6. 数据库设计

### 6.1 数据库概览

项目采用规范化的数据库设计，确保数据一致性和可维护性。

**数据库信息**:
- **数据库名称**: `personnel_db`
- **数据库类型**: PostgreSQL 14+
- **字符集**: UTF-8
- **时区**: Asia/Shanghai (UTC+8)

### 6.2 核心设计原则

1. **表名不可随意变更** ⚠️ - 所有表名一经确定，必须通过正式的迁移脚本进行修改
2. **结构同步冥等性** - 所有数据库变更必须通过迁移脚本执行，确保多环境一致性
3. **外键约束** - 使用外键保证数据完整性，级联删除相关数据
4. **索引优化** - 为常用查询字段建立索引
5. **时间戳** - 所有表必须包含 `created_at`，重要表包含 `updated_at`
6. **UUID 主键** - 核心业务表使用 UUID 作为主键
7. **JSONB 扩展** - 使用 JSONB 存储灵活的元数据和配置

### 6.3 模块划分

#### 知识库模块
- `knowledge_datasets` - 知识库数据集
- `knowledge_documents` - 文档信息
- `document_chunks` - 文档分块
- `document_embeddings` - 向量嵌入
- `page_index_entries` - 页面索引
- `sync_jobs` - 同步作业
- `hit_test_records` - 命中测试记录

#### 文件服务模块 ⭐ 新增
- `files` - 文件元数据表
- `file_references` - 文件引用计数表
- `page_index_entries` - PageIndex 条目表（与知识库共享）

#### Agent 模块
- `bun_agent_runs` - Agent 运行记录
- `bun_agent_checkpoints` - Agent 检查点
- `bun_sessions` - 会话管理
- `bun_messages` - 消息记录

#### 人员管理模块
- `employees` - 员工信息
- `departments` - 部门信息

#### 系统管理模块
- `schema_migrations` - 迁移记录

### 6.4 表关系图

```
knowledge_datasets (1) ──< (N) knowledge_documents
                                    │
                                    ├──< (N) document_chunks
                                    │         │
                                    │         ├──< (N) document_embeddings
                                    │         └──< (N) page_index_entries
                                    │
                                    └──< (N) page_index_entries

knowledge_datasets (1) ──< (N) sync_jobs
knowledge_datasets (1) ──< (N) hit_test_records

files (1) ──< (N) page_index_entries
files (1) ──< (N) file_references

bun_sessions (1) ──< (N) bun_messages

departments (1) ──< (N) departments (自引用)
```

### 6.5 命名规范

**表命名**:
- 知识库模块: `knowledge_*` 前缀
- 文档处理: `document_*` 前缀
- Agent 模块: `bun_agent_*` 前缀
- 会话模块: `bun_*` 前缀
- 系统模块: `sys_*` 前缀
- 业务模块: 无前缀

**字段命名**:
- 主键: `id` (UUID 或 SERIAL)
- 外键: `{表名}_id`
- 时间戳: `created_at`, `updated_at`, `processed_at`
- 状态: `{业务}_status`
- 配置: `{业务}_config`
- 元数据: `metadata`, `extracted_metadata`

**索引命名**:
- 主键: `{表名}_pkey`
- 唯一索引: `unique_{描述}`
- 普通索引: `idx_{表名}_{字段}`
- 外键: `fk_{字段名}`

### 6.6 迁移管理

**迁移文件位置**:
```
packages/agent-service/migrations/
packages/knowledge-service/migrations/
packages/file-service/migrations/
```

**迁移文件命名**:
```
{序号}_{操作}_{描述}.sql
```

**迁移执行规则**:
1. 禁止直接修改表结构 - 必须通过迁移脚本
2. 向后兼容 - 新迁移不能破坏现有功能
3. 测试验证 - 迁移前在测试环境验证
4. 备份数据 - 重要迁移前备份数据库
5. 原子操作 - 使用事务确保迁移原子性
6. 文档更新 - 迁移后更新设计文档

### 6.7 详细设计文档

完整的表结构定义、字段说明、索引设计、约束规则等详细信息，请参考：

📖 [数据库设计规范文档](./docs/DATABASE_DESIGN.md)

---

**文档结束**
