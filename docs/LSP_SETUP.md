# LSP 配置指南

本项目已配置完整的 TypeScript 和 Rust LSP（Language Server Protocol）支持。

## 已安装的 LSP 功能

### TypeScript LSP

**配置文件：**
- `.vscode/settings.json` - VSCode TypeScript 配置
- `tsconfig.json` - 项目根级 TypeScript 配置
- `packages/*/tsconfig.json` - 各包的 TypeScript 配置

**功能特性：**
- ✅ 自动导入
- ✅ 路径别名支持（`@/*`, `@app/api/*`, `@app/web/*`）
- ✅ 类型推断和检查
- ✅ Inlay Hints（参数名、类型、返回值）
- ✅ Vue 3 单文件组件支持（通过 Volar）
- ✅ 自动整理导入
- ✅ 保存时格式化

**推荐扩展：**
- `vue.volar` - Vue 3 语言支持
- `vue.vscode-typescript-vue-plugin` - Vue TypeScript 插件
- `oven.bun-vscode` - Bun 运行时支持

### Rust LSP

**配置文件：**
- `.vscode/settings.json` - VSCode rust-analyzer 配置
- `Cargo.toml` - Workspace 配置
- `rust-toolchain.toml` - Rust 工具链版本锁定

**功能特性：**
- ✅ rust-analyzer 代码补全
- ✅ Clippy 检查（保存时）
- ✅ Inlay Hints（类型、参数、链式调用）
- ✅ 自动导入
- ✅ 代码lens（运行、调试、引用计数）
- ✅ 诊断和错误提示
- ✅ 悬停文档
- ✅ Workspace 多项目支持

**推荐扩展：**
- `rust-lang.rust-analyzer` - Rust 语言服务器
- `vadimcn.vscode-lldb` - Rust 调试器
- `tamasfe.even-better-toml` - TOML 文件支持
- `serayuzgur.crates` - Cargo.toml 依赖管理

## 快速开始

### 1. 安装推荐扩展

在 VSCode 中按 `Ctrl+Shift+P`，输入 "Extensions: Show Recommended Extensions"，安装所有推荐扩展。

### 2. TypeScript 类型检查

```bash
# 检查所有包
bun run typecheck

# 只检查 API
bun run typecheck:api

# 只检查 Web
bun run typecheck:web
```

或使用 VSCode 任务：`Ctrl+Shift+B` → 选择 "TypeScript: 检查全部"

### 3. Rust 检查

```bash
# 检查所有 Rust 项目
cargo check --workspace

# Clippy 检查
cargo clippy --workspace --all-targets

# 格式化检查
cargo fmt --all -- --check
```

或使用 VSCode 任务：`Ctrl+Shift+B` → 选择 "Rust: 检查所有项目"

### 4. 组合检查

使用 VSCode 任务：`Ctrl+Shift+B` → 选择 "全部检查：TypeScript + Rust"

## 调试配置

### TypeScript/Bun 调试

已配置以下调试配置（按 `F5` 或在调试面板选择）：

- **Debug API Server** - 调试 API 服务
- **Debug Current File** - 调试当前打开的 TS 文件
- **Debug Knowledge Test** - 调试知识库测试
- **Debug Preprocessing Test** - 调试查询预处理测试

### Rust 调试

已配置以下调试配置：

- **Debug MCP Server** - 调试 MCP 服务
- **Debug DB Tool** - 调试数据库工具
- **Debug Rust Tests** - 调试 Rust 测试

**注意：** Rust 调试需要安装 CodeLLDB 扩展（`vadimcn.vscode-lldb`）

## TypeScript 路径别名

### 根级别

```typescript
import { Config } from '@app/api/config';
import { Component } from '@app/web/components';
```

### Agent Service 包

```typescript
import { logger } from '@/config';
import { tools } from '@agents/tools';
import { KnowledgeService } from '@knowledge/service';
import { loadSkills } from '@skills/loader';
```

### Web 包

```typescript
import { api } from '@/api';
import { router } from '@/router';
```

## Rust Workspace 结构

项目包含以下 Rust 项目：

```
workspace (根目录)
├── mcp-server-personnel  - MCP 服务
└── tools/db-tool         - 数据库工具
```

**注意：** `pg-db-tool/src-tauri` 是 Tauri 项目，通常单独管理，未包含在 workspace 中。

## LSP 性能优化

### TypeScript

- 已启用 `skipLibCheck` 跳过库类型检查
- 使用 `bundler` 模块解析模式（适配 Bun）
- 各包独立 tsconfig 避免交叉引用

### Rust

- 已启用 Clippy 增量检查
- 使用 `cargo check` 而非 `cargo build` 加速反馈
- rust-analyzer 配置了合理的 inlay hints 避免过度显示

## 故障排查

### TypeScript LSP 不工作

1. 重启 TS 服务器：`Ctrl+Shift+P` → "TypeScript: Restart TS Server"
2. 检查工作区 TypeScript 版本：`Ctrl+Shift+P` → "TypeScript: Select TypeScript Version" → "Use Workspace Version"
3. 清理并重新安装依赖：`bun install`

### Rust LSP 不工作

1. 重启 rust-analyzer：`Ctrl+Shift+P` → "rust-analyzer: Restart server"
2. 检查 Rust 工具链：`rustup show`
3. 清理并重新构建：`cargo clean && cargo check --workspace`

### Inlay Hints 不显示

TypeScript: `Ctrl+Shift+P` → "Preferences: Open User Settings" → 搜索 "inlay hints" → 确保启用

Rust: 检查 `.vscode/settings.json` 中 `rust-analyzer.inlayHints.*` 配置

## 相关文档

- [TypeScript LSP 快速参考](./TYPESCRIPT_LSP_QUICK_REF.md)
- [TypeScript LSP 完整配置指南](./TYPESCRIPT_LSP_GUIDE.md)
- [项目开发规则](.kiro/steering/project-rules.md)
