# TypeScript LSP 配置 - 使用指南

## 🎉 配置已完成

TypeScript Language Server Protocol (LSP) 已为本项目完全配置。所有功能已启用并通过验证。

## 快速验证

运行验证脚本确认配置正常：

```bash
bun run verify:lsp
```

## 在 VSCode 中使用

### 1. 首次设置（一次性）

1. **安装推荐扩展**
   - 打开项目后，VSCode 右下角会提示安装推荐扩展
   - 点击"安装所有"或"显示推荐"
   - 必装扩展：Vue.volar, Bun, TypeScript Vue Plugin

2. **选择 TypeScript 版本**
   - 打开任意 `.ts` 文件
   - 点击右下角的 TypeScript 版本号
   - 选择"使用工作区版本 (5.9.3)"

3. **（可选）启用 Volar Takeover Mode**
   - `Ctrl+Shift+P` → `Extensions: Show Built-in Extensions`
   - 找到 "TypeScript and JavaScript Language Features"
   - 点击"禁用（工作区）"
   - 重新加载窗口
   - 这会让 Volar 接管所有 TypeScript 处理，提高性能

### 2. 测试 LSP 功能

打开 `packages/agent-service/src/main.ts` 并测试：

- **类型提示**：鼠标悬停在变量上查看类型
- **跳转定义**：按 `F12` 跳转到定义
- **查找引用**：按 `Shift+F12` 查找所有引用
- **快速修复**：按 `Ctrl+.` 查看修复建议
- **重命名**：按 `F2` 重命名符号

### 3. 运行类型检查

**使用 VSCode 任务**（推荐）：
- 按 `Ctrl+Shift+B` 运行默认构建任务
- 或 `Ctrl+Shift+P` → `Tasks: Run Task` 选择特定任务

**使用命令行**：
```bash
# 检查所有包
bun run typecheck

# 仅检查 API 包
bun run typecheck:api

# 仅检查 Web 包
bun run typecheck:web
```

### 4. 调试代码

1. 在代码中设置断点（点击行号左侧）
2. 按 `F5` 开始调试
3. 选择调试配置：
   - **Debug API Server** - 调试 API 服务器（带热重载）
   - **Debug Current File** - 调试当前文件
   - **Debug Knowledge Test** - 调试知识库测试
   - **Debug Preprocessing Test** - 调试预处理测试

## 常用快捷键

| 功能 | 快捷键 |
|------|--------|
| 跳转到定义 | `F12` |
| 跳转到实现 | `Ctrl+F12` |
| 查找所有引用 | `Shift+F12` |
| 查看定义（Peek） | `Alt+F12` |
| 重命名符号 | `F2` |
| 快速修复 | `Ctrl+.` |
| 触发建议 | `Ctrl+Space` |
| 参数提示 | `Ctrl+Shift+Space` |
| 格式化文档 | `Alt+Shift+F` |
| 开始调试 | `F5` |
| 运行构建任务 | `Ctrl+Shift+B` |
| 打开问题面板 | `Ctrl+Shift+M` |
| 重启 TS Server | `Ctrl+Shift+P` → TypeScript: Restart TS Server |

## 路径别名

### API 包 (`packages/agent-service`)

```typescript
import { config } from '@/config';           // src/config
import { llm } from '@config/model';         // src/config/model
import { graph } from '@agents/graph';       // src/agents/graph
import { searchService } from '@knowledge/search-service';  // src/knowledge/search-service
import { skillLoader } from '@skills/loader';  // src/skills/loader
```

### Web 包 (`packages/web`)

```typescript
import { router } from '@/router';           // src/router
import ChatMessage from '@/components/ChatMessage.vue';  // src/components/ChatMessage.vue
```

## 内联类型提示

LSP 会自动显示：
- ✅ 参数名称和类型
- ✅ 变量类型
- ✅ 函数返回类型
- ✅ 属性类型
- ✅ 枚举值

如果觉得提示太多，可以在设置中调整：
`Ctrl+,` → 搜索 "inlay hints" → 调整各项设置

## 自动功能

已启用的自动功能：
- ✅ 保存时自动格式化
- ✅ 保存时自动组织导入
- ✅ 保存时自动修复问题
- ✅ 文件移动时自动更新导入
- ✅ 自动导入建议

## 故障排查

### LSP 无响应或卡顿

```
Ctrl+Shift+P → TypeScript: Restart TS Server
```

### 路径别名无法识别

1. 检查 `tsconfig.json` 中的 `paths` 配置
2. 确认 `baseUrl` 设置正确
3. 重启 TypeScript 服务器

### Vue 文件类型错误

1. 确认已安装 Volar 扩展
2. 禁用 Vetur 扩展（如果安装了）
3. 考虑启用 Volar Takeover Mode

### 类型检查太慢

1. 确认已排除 `node_modules`（已配置）
2. 启用 `skipLibCheck`（已配置）
3. 考虑使用项目引用（已配置）

## 可用的 VSCode 任务

按 `Ctrl+Shift+P` → `Tasks: Run Task` 选择：

- **TypeScript: 检查 API** - 检查 API 包类型
- **TypeScript: 检查 Web** - 检查 Web 包类型
- **TypeScript: 检查全部** - 检查所有包（默认）
- **Bun: 启动 API 服务** - 启动 API 开发服务器
- **Bun: 启动 Web 服务** - 启动 Web 开发服务器
- **Bun: 启动所有服务** - 启动所有服务
- **Bun: 清理端口** - 清理被占用的端口

## 文档资源

- **[完整配置指南](./TYPESCRIPT_LSP_GUIDE.md)** - 详细配置说明和故障排查
- **[快速参考](./TYPESCRIPT_LSP_QUICK_REF.md)** - 快捷键和命令速查
- **[配置总结](./TYPESCRIPT_LSP_SETUP_SUMMARY.md)** - 配置完成状态和验证

## 命令速查

```bash
# 验证 LSP 配置
bun run verify:lsp

# 类型检查
bun run typecheck          # 检查所有包
bun run typecheck:api      # 仅检查 API
bun run typecheck:web      # 仅检查 Web

# 开发
bun run dev                # 启动所有服务
bun run dev:api            # 仅启动 API
bun run dev:web            # 仅启动 Web

# 清理
bun run clean              # 清理端口
```

## 配置文件位置

- `.vscode/settings.json` - VSCode 设置
- `.vscode/extensions.json` - 推荐扩展
- `.vscode/launch.json` - 调试配置
- `.vscode/tasks.json` - 构建任务
- `tsconfig.json` - 根 TypeScript 配置
- `packages/agent-service/tsconfig.json` - API 包配置
- `packages/web/tsconfig.json` - Web 包配置

## 技术栈

- **TypeScript**: 5.9.3
- **Vue TypeScript**: 2.0.0
- **Bun**: 1.3.5
- **Vue**: 3.4.0
- **Vite**: 5.1.0

## 支持

遇到问题？查看：
1. [故障排查指南](./TYPESCRIPT_LSP_GUIDE.md#故障排查)
2. [TypeScript 官方文档](https://www.typescriptlang.org/docs/)
3. [VSCode TypeScript 文档](https://code.visualstudio.com/docs/languages/typescript)

---

**配置完成**: 2026-02-02
**验证状态**: ✅ 所有检查通过
