# MCP 服务技术实现方案及架构说明

本文档详细说明了本项目集成的 MCP (Model Context Protocol) 服务的技术架构、实现方案以及集成方式。

## 1. 概述

[Model Context Protocol (MCP)](https://modelcontextprotocol.io/) 是一个开放的协议，旨在标准化 AI 助手与外部数据和工具的交互方式。本项目通过引入一个基于 Rust 开发的 MCP Server，为 Agent 提供了访问本地人员数据库 (`personnel_db`) 的能力。

### 核心目标
- **数据访问**：提供对 `employees` 表的高效查询（模糊搜索）。
- **协议标准**：遵循 MCP 协议标准，通过 JSON-RPC over HTTP/SSE 进行通信。
- **高性能**：利用 Rust 的异步运行时 (Tokio) 和 Web 框架 (Axum) 保证高性能和低资源占用。
- **解耦**：MCP Server 作为一个独立进程运行，与主 Agent 服务解耦，便于独立部署和维护。

## 2. 技术架构

系统整体采用 **Agent (Client) - MCP Server** 架构。

```mermaid
graph LR
    subgraph "Agent Service (Node/Bun)"
        A[Agent Core] -->|HTTP / SSE| B[MCP Client Skill]
        B -->|process.ts| C[Skill Adapter]
    end

    subgraph "MCP Server (Rust)"
        D[Axum Server] -->|JSON-RPC| E[MCP Handler]
        E -->|SQLx| F[PostgreSQL Pool]
    end

    subgraph "Database"
        F -->|TCP 5432| G[(personnel_db)]
    end

    C -.->|Host: 3001| D
```

### 2.1 技术栈选型

| 组件 | 技术 | 理由 |
|------|------|------|
| **语言** | Rust | 内存安全，高性能，适合构建底层服务基础设施。 |
| **Web 框架** | Axum | 基于 Tokio 的 ergonomic 模块化 Web 框架，生态成熟，性能极佳。 |
| **异步运行时** | Tokio | Rust 事实上的标准异步运行时。 |
| **MCP SDK** | rmcp (mcp-sdk) | 官方/社区提供的 Rust MCP 协议实现库。 |
| **ORM / DB** | SQLx | 异步纯 Rust SQL克，编译时检查 SQL 正确性，无需 DSL。 |
| **通信协议** | HTTP / SSE | 采用 Server-Sent Events 实现 MCP 服务端到客户端的单向消息推送（Keep-Alive），结合 POST 请求处理 RPC 调用。 |

## 3. 实现细节

### 3.1 目录结构 (`mcp-server-personnel/`)

```
mcp-server-personnel/
├── Cargo.toml          # Rust 项目依赖定义
├── .env                # 环境配置 (PORT, DATABASE_URL)
├── start.sh            # 启动脚本
└── src/
    ├── main.rs         # 入口文件：Axum 路由、状态初始化、HTTP 服务启动
    └── db.rs           # 数据访问层：SQLx 连接池与查询逻辑
```

### 3.2 关键流程

1.  **服务启动**：
    - 读取 `.env` 配置。
    - 初始化 PostgreSQL 连接池 (`PgPool`)。
    - 构建全局状态 `AppState` (包含 DB Pool)。
    - 启动 Axum Web Server，监听 3001 端口。

2.  **MCP 协议处理** (`src/main.rs`)：
    - **/sse (GET)**: 建立 SSE 连接，保持 Client 会话活跃。
    - **/messages (POST)**: 接收 JSON-RPC 请求。
        - 解析 `method` (如 `tools/call`, `tools/list`)。
        - 路由到对应的处理函数。

3.  **工具实现 (Tool: `query_employees`)**：
    - 接收参数 `query` (字符串)。
    - 在 `db.rs` 中执行 SQL: `SELECT ... FROM employees WHERE name ILIKE $1 OR department ILIKE $1`.
    - 结果序列化为 JSON 并按 MCP协议格式返回。

### 3.3 Agent 集成 (`skills/personnel-search/`)

Agent 端通过一个自定义 Skill 接入 MCP 服务：
- **定义 (`SKILL.md`)**: 声明技能 "Personnel Search"。
- **实现 (`scripts/process.ts`)**:
    - 使用 `fetch` 发送 HTTP POST 请求到 `http://localhost:3001/messages`。
    - 构造标准的 MCP JSON-RPC Payload。
    - 解析返回的 JSON 数据并格式化为 Markdown 表格，供 Agent 在聊天界面展示。

## 4. 部署与运行

### 前置条件
- 已安装 Rust (Cargo)。
- PostgreSQL 数据库运行中，且存在 `personnel_db` 库和 `employees` 表。
- 端口 3001 未被占用。

### 启动命令
```bash
# 根目录下运行
./mcp-server-personnel/start.sh
```

### 配置 (`.env`)
```ini
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db
PORT=3001
RUST_LOG=info
```

## 5. 扩展性
未来可以通过只需在 Rust 服务中增加新的 Tool 定义和对应的 SQL 逻辑，即可扩展更多数据访问能力，或者集成其他外部 API，完全不影响主 Agent 服务的代码。
