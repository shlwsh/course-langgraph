# TypeScript LSP 配置 - 快速开始

## 🎯 5 分钟快速配置

TypeScript LSP 已为本项目完全配置。按照以下步骤开始使用：

### 1️⃣ 验证配置（30 秒）

```bash
bun run verify:lsp
```

应该看到所有检查通过 ✅

### 2️⃣ 在 VSCode 中打开项目（1 分钟）

1. 打开 VSCode
2. 文件 → 打开文件夹 → 选择项目目录
3. 右下角会提示安装推荐扩展 → 点击"安装所有"

### 3️⃣ 选择 TypeScript 版本（30 秒）

1. 打开任意 `.ts` 文件（如 `packages/agent-service/src/main.ts`）
2. 点击右下角的 TypeScript 版本号
3. 选择"使用工作区版本 (5.9.3)"

### 4️⃣ 测试 LSP 功能（2 分钟）

打开 `packages/agent-service/src/main.ts` 并测试：

- **类型提示**：鼠标悬停在 `config` 变量上 → 应该看到类型信息
- **跳转定义**：按 `F12` 在 `config` 上 → 应该跳转到定义
- **查找引用**：按 `Shift+F12` → 应该看到所有引用
- **快速修复**：按 `Ctrl+.` → 应该看到修复建议
- **重命名**：按 `F2` 在任意变量上 → 输入新名称 → 所有引用自动更新

### 5️⃣ 运行类型检查（1 分钟）

```bash
# 检查所有包
bun run typecheck

# 或使用 VSCode 任务
# 按 Ctrl+Shift+B
```

---

## ✨ 核心功能

### 智能补全
- 自动导入建议
- 路径智能提示
- 参数提示

### 代码导航
- `F12` - 跳转到定义
- `Shift+F12` - 查找引用
- `F2` - 重命名符号

### 调试
- `F5` - 开始调试
- 4 个预配置的调试配置

### 自动化
- 保存时自动格式化
- 保存时自动组织导入
- 文件移动时自动更新导入

---

## 📚 路径别名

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

---

## 🔧 常用命令

```bash
# 验证 LSP 配置
bun run verify:lsp

# 类型检查
bun run typecheck          # 所有包
bun run typecheck:api      # 仅 API
bun run typecheck:web      # 仅 Web

# 开发
bun run dev                # 启动所有服务
```

---

## 📖 详细文档

- **[完整配置指南](./TYPESCRIPT_LSP_GUIDE.md)** - 详细说明和故障排查
- **[快速参考](./TYPESCRIPT_LSP_QUICK_REF.md)** - 快捷键速查
- **[使用指南](./TYPESCRIPT_LSP_USAGE.md)** - 日常使用技巧
- **[配置报告](./TYPESCRIPT_LSP_REPORT.md)** - 完整配置报告

---

## ❓ 常见问题

### LSP 无响应？
```
Ctrl+Shift+P → TypeScript: Restart TS Server
```

### 路径别名不工作？
1. 检查是否选择了工作区 TypeScript 版本
2. 重启 TypeScript 服务器

### Vue 文件类型错误？
1. 确认已安装 Volar 扩展
2. 禁用 Vetur 扩展（如果有）

---

## 🎉 配置完成

- ✅ TypeScript 5.9.3
- ✅ Vue TypeScript 2.0.0
- ✅ 14 项配置检查通过
- ✅ 完整文档和验证脚本

**开始享受现代 TypeScript 开发体验！**
