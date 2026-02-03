# TypeScript LSP 快速参考

## 快捷键

### 导航
- `F12` - 跳转到定义
- `Ctrl+F12` - 跳转到实现
- `Shift+F12` - 查找所有引用
- `Alt+F12` - 查看定义（Peek）
- `Ctrl+Shift+O` - 跳转到文件中的符号
- `Ctrl+T` - 跳转到工作区中的符号

### 编辑
- `F2` - 重命名符号
- `Ctrl+.` - 快速修复
- `Ctrl+Space` - 触发建议
- `Ctrl+Shift+Space` - 触发参数提示
- `Alt+Shift+F` - 格式化文档
- `Ctrl+K Ctrl+F` - 格式化选中内容

### 调试
- `F5` - 开始调试
- `F9` - 切换断点
- `F10` - 单步跳过
- `F11` - 单步进入
- `Shift+F11` - 单步跳出
- `Shift+F5` - 停止调试

### 任务
- `Ctrl+Shift+B` - 运行构建任务
- `Ctrl+Shift+P` → `Tasks: Run Task` - 运行特定任务

### 问题面板
- `Ctrl+Shift+M` - 打开问题面板
- `F8` - 跳转到下一个错误
- `Shift+F8` - 跳转到上一个错误

## 常用命令

### TypeScript 服务器
```
Ctrl+Shift+P → TypeScript: Restart TS Server
Ctrl+Shift+P → TypeScript: Go to Source Definition
Ctrl+Shift+P → TypeScript: Select TypeScript Version
```

### 类型检查
```bash
# API 包
cd packages/agent-service && bunx tsc --noEmit

# Web 包
cd packages/web && bunx vue-tsc --noEmit
```

## 内联提示说明

### 参数名称提示
```typescript
// 显示为: doSomething(value: •value, options: •options)
doSomething(42, { flag: true });
```

### 类型提示
```typescript
// 显示为: const result: •string = ...
const result = getValue();
```

### 返回类型提示
```typescript
// 显示为: function getValue(): •string { ... }
function getValue() {
  return "hello";
}
```

## 路径别名

### API 包
```typescript
import { config } from '@/config';
import { llm } from '@config/model';
import { graph } from '@agents/graph';
import { searchService } from '@knowledge/search-service';
import { skillLoader } from '@skills/loader';
```

### Web 包
```typescript
import { router } from '@/router';
import ChatMessage from '@/components/ChatMessage.vue';
```

## 调试配置

### 调试 API 服务器
1. 打开 `packages/agent-service/src/main.ts`
2. 按 `F5` 选择 "Debug API Server"
3. 设置断点并开始调试

### 调试当前文件
1. 打开任意 TypeScript 文件
2. 按 `F5` 选择 "Debug Current File"
3. 文件将使用 Bun 运行时执行

### 调试测试文件
1. 选择对应的调试配置：
   - "Debug Knowledge Test"
   - "Debug Preprocessing Test"
2. 按 `F5` 开始调试

## 构建任务

### 类型检查
- `Ctrl+Shift+B` - 检查所有包（默认）
- 或选择特定任务：
  - "TypeScript: 检查 API"
  - "TypeScript: 检查 Web"

### 启动服务
- "Bun: 启动所有服务" - 启动 API + Web + MCP
- "Bun: 启动 API 服务" - 仅启动 API
- "Bun: 启动 Web 服务" - 仅启动 Web

### 清理
- "Bun: 清理端口" - 清理被占用的端口

## 常见问题

### Q: 自动导入不工作？
A: 检查 `typescript.suggest.autoImports` 是否启用，重启 TS Server

### Q: 路径别名无法识别？
A: 检查 `tsconfig.json` 中的 `paths` 和 `baseUrl` 配置

### Q: Vue 文件类型错误？
A: 确认已安装 Volar 扩展，禁用 Vetur

### Q: 性能慢？
A: 检查是否排除了 `node_modules`，考虑启用 Takeover Mode

### Q: 内联提示太多？
A: 在设置中调整 `typescript.inlayHints.*` 选项

## 推荐设置

### 最小化干扰
```json
{
  "typescript.inlayHints.parameterNames.enabled": "literals",
  "typescript.inlayHints.parameterTypes.enabled": false,
  "typescript.inlayHints.variableTypes.enabled": false
}
```

### 最大化信息
```json
{
  "typescript.inlayHints.parameterNames.enabled": "all",
  "typescript.inlayHints.parameterTypes.enabled": true,
  "typescript.inlayHints.variableTypes.enabled": true,
  "typescript.inlayHints.functionLikeReturnTypes.enabled": true
}
```

## 性能优化

### 排除不必要的文件
已配置排除：
- `node_modules`
- `dist`
- `.bun`
- `**/*.spec.ts`
- `**/*.test.ts`

### 使用项目引用
已配置 monorepo 项目引用，提高多包项目性能。

### 启用 skipLibCheck
已启用，跳过库文件类型检查以提高性能。

## 更多资源

- [完整配置指南](./TYPESCRIPT_LSP_GUIDE.md)
- [TypeScript 官方文档](https://www.typescriptlang.org/docs/)
- [VSCode TypeScript 文档](https://code.visualstudio.com/docs/languages/typescript)
