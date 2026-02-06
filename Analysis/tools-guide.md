# Tools 外部工具库指南

`tools/` 目录存放了本项目中使用的非 Node.js 编写的外部工具。这些工具通常通过命令行接口（CLI）被 Agent 的 Skills 模块调用。

---

## 1. db-tool (PostgreSQL 访问工具)

`db-tool` 是一个使用 **Rust** 编写的高性能数据库访问工具，基于 `sqlx` 驱动实现对 PostgreSQL 的 CRUD 操作。

### 1.1 核心功能
- **初始化**：自动创建所需的数据库表。
- **部门管理**：支持部门的查询（列表/单条）、创建、修改和删除。
- **统一输出**：所有命令均以 JSON 格式输出，便于 Node.js 进行解析。

### 1.2 目录结构
```
tools/db-tool/
├── Cargo.toml      # Rust 项目配置
├── .env            # 数据库连接配置
├── src/
│   ├── main.rs     # CLI 入口与逻辑路由
│   ├── db.rs       # 数据库连接池与初始化
│   └── departments.rs # 部门管理业务逻辑
└── target/         # 编译产物目录
```

### 1.3 开发与编译

**依赖环境**：
- [Rust & Cargo](https://rustup.rs/)
- PostgreSQL 数据库

**编译命令**：
```bash
cd tools/db-tool
cargo build --release
```
编译后的可执行文件位于 `target/release/db-tool`。

### 1.4 命令行操作示例

所有命令返回格式：
```json
{
  "success": true,
  "data": { ... },
  "error": null
}
```

**初始化数据库**：
```bash
./db-tool init
```

**查看部门列表**：
```bash
./db-tool departments list
```

**创建新部门**：
```bash
./db-tool departments create --name "研发中心" --code "RD001"
```

**删除部门**：
```bash
./db-tool departments delete --id 1
```

---

## 2. 工具集成方式

本项目的 Agent 并不直接调用这些二进制文件，而是遵循以下分层模型：

1. **二进制工具** (`tools/`)：负责执行重型逻辑、高性能计算或特定语言生态的功能。
2. **Skill 脚本** (`skills/`)：作为“胶囊代码”，通过 `child_process` 异步调用二进制工具，并解析其 JSON 输出。
3. **Agent Graph** (`packages/agent-service/`)：作为“调度大脑”，识别用户意图并决定调用哪个 Skill。

这种设计保证了 Agent 引擎的轻量性，同时也方便了跨语言工具链的集成。

---

## 3. 配置说明

`db-tool` 使用独立的 `.env` 文件进行配置：
```env
DATABASE_URL=postgres://user:password@localhost/dbname
```
> 注意：Skill 模块在调用时，会自动寻找可执行文件路径。推荐在部署前完成工具的 release 编译。
