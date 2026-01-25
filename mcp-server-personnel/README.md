# MCP Personnel Server (人事管理 MCP 服务)

这是一个基于 [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) 标准实现的人事管理服务。它提供了一个标准化的接口，允许 AI 智能体查询和识别人事信息，并具备自动化的数据同步和初始化能力。

## 1. 技术实现方案

本服务采用 Rust 语言开发，充分利用其内存安全和高性能的特性。

*   **传输层 (Transport)**: 使用 `Axum` Web 框架。支持 MCP 标准的 HTTP + SSE (Server-Sent Events) 传输方式。
    *   `POST /messages`: 接收 JSON-RPC 消息。
    *   `GET /sse`: 提供长连接流，维持 MCP 协议所需的连接状态。
*   **协议层 (Protocol)**: 手动实现了 MCP 协议的核心分发逻辑。
    *   实现了 `tools/list`: 暴露可用工具列表给智能体。
    *   实现了 `tools/call`: 处理具体的方法调用请求。
*   **持久层 (Persistence)**: 使用 `SQLx` 进行异步数据库操作（PostgreSQL）。
*   **自检机制 (Health Check)**: 集成了 CLI 级别的自检功能，方便上层系统在启动时验证服务可用性。

## 2. 技术架构

```mermaid
graph TD
    User([智能体/上层系统]) -->|HTTP POST| Messages[Message Handler]
    User -->|SSE GET| SSE[SSE Keep-alive]
    Messages -->|JSON-RPC| Dispatcher{协议分发器}
    Dispatcher -->|List Tools| ToolsList[tools/list]
    Dispatcher -->|Call Tool| ToolExec[tools/call: query_employees]
    ToolExec -->|SQL| DB[(PostgreSQL)]
    Sync[Data Sync Module] -->|Auto Migrate| DB
```

### 核心模块说明：
*   **`main.rs`**: 负责 Axum 服务启动、路由分发、MCP 协议的基础解析以及自检逻辑。
*   **`sync.rs`**: 自动同步模块。在服务启动时检查并创建必要的数据库表（`employees`, `departments`），并自动注入初始种子数据。
*   **`db.rs`**: 封装底层数据库查询，提供人事搜索的业务逻辑。

## 3. 启动与部署步骤

### 3.1 环境要求
*   Rust (1.75+)
*   PostgreSQL (14+)

### 3.2 环境变量配置
在项目根目录或当前目录创建 `.env` 文件：

```env
DATABASE_URL=postgres://user:password@localhost:5432/personnel_db
PORT=3001
SYNC_ENABLED=true # 是否在启动时自动同步表结构和种子数据
```

### 3.3 编译与运行

**开发模式:**
```bash
cargo run
```

**发布模式 (生产环境推荐):**
```bash
cargo build --release
./target/release/mcp-server-personnel
```

### 3.4 启动校验
系统支持简单的自检命令：
```bash
./target/release/mcp-server-personnel --check
```
返回 `success: true` 即表示数据库连接和程序状态正常。

## 4. 使用说明

### 4.1 暴露的工具 (Tools)

#### `query_employees`
搜索职员信息。
*   **参数**: `query` (可选) - 搜索关键字，可匹配姓名或部门。
*   **返回**: 职员记录列表。

### 4.2 接入方式
上层系统可以通过向 `http://localhost:3001/messages` 发送 JSON-RPC 请求来调用工具：

```json
{
  "jsonrpc": "2.0",
  "method": "tools/call",
  "params": {
    "name": "query_employees",
    "arguments": {
      "query": "Engineering"
    }
  },
  "id": 1
}
```
