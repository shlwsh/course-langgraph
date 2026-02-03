# TypeScript LSP 配置指南

本文档说明项目的 TypeScript Language Server Protocol (LSP) 配置。

## 已配置功能

### 1. TypeScript 语言服务器

**位置**: `.vscode/settings.json`

**核心功能**:
- ✅ 自动导入建议
- ✅ 路径智能提示
- ✅ 内联类型提示（参数名、参数类型、返回类型、变量类型）
- ✅ 文件移动时自动更新导入
- ✅ 代码保存时自动格式化和组织导入

**配置项**:
```json
{
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true,
  "typescript.suggest.autoImports": true,
  "typescript.inlayHints.parameterNames.enabled": "all",
  "typescript.inlayHints.parameterTypes.enabled": true,
  "typescript.inlayHints.variableTypes.enabled": true
}
```

### 2. Vue 3 支持

**扩展**: `vue.volar` + `vue.vscode-typescript-vue-plugin`

**功能**:
- ✅ Vue SFC 中的 TypeScript 支持
- ✅ 模板类型检查
- ✅ Props 类型提示
- ✅ 混合模式（Volar Takeover Mode）

### 3. 路径映射

**API 包** (`packages/agent-service/tsconfig.json`):
```json
{
  "paths": {
    "@/*": ["src/*"],
    "@config/*": ["src/config/*"],
    "@agents/*": ["src/agents/*"],
    "@knowledge/*": ["src/knowledge/*"],
    "@skills/*": ["src/skills/*"]
  }
}
```

**Web 包** (`packages/web/tsconfig.json`):
```json
{
  "paths": {
    "@/*": ["src/*"]
  }
}
```

### 4. 调试配置

**位置**: `.vscode/launch.json`

**可用调试配置**:
- `Debug API Server` - 调试 API 服务器（带热重载）
- `Debug Current File` - 调试当前打开的文件
- `Debug Knowledge Test` - 调试知识库测试
- `Debug Preprocessing Test` - 调试查询预处理测试

**使用方法**:
1. 按 `F5` 或点击调试面板的"开始调试"
2. 选择对应的调试配置
3. 设置断点并开始调试

### 5. 构建任务

**位置**: `.vscode/tasks.json`

**可用任务**:
- `TypeScript: 检查 API` - 检查 API 包的类型错误
- `TypeScript: 检查 Web` - 检查 Web 包的类型错误
- `TypeScript: 检查全部` - 检查所有包（默认构建任务）
- `Bun: 启动 API 服务` - 启动 API 开发服务器
- `Bun: 启动 Web 服务` - 启动 Web 开发服务器
- `Bun: 启动所有服务` - 启动所有服务
- `Bun: 清理端口` - 清理被占用的端口

**使用方法**:
- 按 `Ctrl+Shift+B` 运行默认构建任务
- 按 `Ctrl+Shift+P` → `Tasks: Run Task` 选择特定任务

### 6. 推荐扩展

**位置**: `.vscode/extensions.json`

**必装扩展**:
- `vue.volar` - Vue 3 语言支持
- `vue.vscode-typescript-vue-plugin` - Vue TypeScript 插件
- `oven.bun-vscode` - Bun 运行时支持
- `dbaeumer.vscode-eslint` - ESLint 支持
- `esbenp.prettier-vscode` - Prettier 格式化
- `mtxr.sqltools` + `mtxr.sqltools-driver-pg` - PostgreSQL 工具

**安装方法**:
打开 VSCode 后会自动提示安装推荐扩展。

## TypeScript 编译器选项

### API 包严格模式

```json
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noImplicitReturns": true,
  "noFallthroughCasesInSwitch": true,
  "noUncheckedIndexedAccess": true,
  "exactOptionalPropertyTypes": true
}
```

### Web 包严格模式

```json
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noFallthroughCasesInSwitch": true
}
```

## 使用技巧

### 1. 快速修复
- 按 `Ctrl+.` 或点击灯泡图标查看快速修复建议
- 自动添加缺失的导入
- 自动修复类型错误

### 2. 跳转到定义
- `F12` - 跳转到定义
- `Ctrl+F12` - 跳转到实现
- `Shift+F12` - 查找所有引用
- `Alt+F12` - 查看定义（Peek）

### 3. 重命名符号
- `F2` - 重命名符号（自动更新所有引用）

### 4. 类型检查
- 保存文件时自动检查
- 运行任务 `TypeScript: 检查全部` 进行完整检查
- 查看"问题"面板（`Ctrl+Shift+M`）查看所有错误

### 5. 内联提示
- 鼠标悬停在变量/函数上查看类型信息
- 内联显示参数名称和类型
- 可在设置中调整提示级别

## 命令行工具

### 类型检查
```bash
# 检查 API 包
cd packages/agent-service && bunx tsc --noEmit

# 检查 Web 包
cd packages/web && bunx vue-tsc --noEmit
```

### 启动 TypeScript 服务器
```bash
# TypeScript 服务器会在 VSCode 中自动启动
# 查看输出: 查看 → 输出 → TypeScript
```

## 故障排查

### LSP 无响应
1. 重启 TypeScript 服务器: `Ctrl+Shift+P` → `TypeScript: Restart TS Server`
2. 检查输出面板: 查看 → 输出 → TypeScript
3. 确认已安装 TypeScript: `bun pm ls typescript`

### 路径别名不工作
1. 检查 `tsconfig.json` 中的 `paths` 配置
2. 确认 `baseUrl` 设置正确
3. 重启 TypeScript 服务器

### Vue 文件类型错误
1. 确认已安装 Volar 扩展
2. 禁用 Vetur 扩展（如果安装了）
3. 启用 Volar Takeover Mode（推荐）

### 性能问题
1. 增加 `skipLibCheck: true`（已配置）
2. 排除不必要的文件（已配置 `node_modules`、`dist`）
3. 使用项目引用（已配置 monorepo）

## 版本信息

- TypeScript: `^5.9.3`
- Vue TypeScript: `^2.0.0`
- Bun: `^1.3.5`

## 相关文档

- [TypeScript 官方文档](https://www.typescriptlang.org/docs/)
- [Vue TypeScript 支持](https://vuejs.org/guide/typescript/overview.html)
- [Bun TypeScript 支持](https://bun.sh/docs/runtime/typescript)
- [VSCode TypeScript 配置](https://code.visualstudio.com/docs/languages/typescript)
