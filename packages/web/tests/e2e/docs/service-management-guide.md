# 服务管理和测试执行指南

## 概述

Playwright E2E 测试需要整个项目的所有服务都正常运行，而不仅仅是前端服务。本指南说明如何管理服务和运行测试。

## 必需服务列表

测试需要以下服务正常运行：

| 服务名称           | 端口 | 健康检查 URL                 | 是否必需 |
| ------------------ | ---- | ---------------------------- | -------- |
| Agent 服务         | 8910 | http://localhost:8910/health | ✅ 必需  |
| 前端服务           | 8911 | http://localhost:8911        | ✅ 必需  |
| 知识库服务         | 8912 | http://localhost:8912/health | ✅ 必需  |
| MCP Personnel 服务 | 8913 | http://localhost:8913        | ⚪ 可选  |
| 文件服务           | 8914 | http://localhost:8914/health | ✅ 必需  |
| 向量存储服务       | 8915 | http://localhost:8915/health | ⚪ 可选  |

## 快速开始

### 方式一：服务已运行（推荐）

如果所有服务已经在运行，直接执行测试：

```bash
cd packages/web

# 检查服务状态
bun run test:check-services

# 运行测试
bun run test:e2e
```

### 方式二：启动所有服务

如果服务未运行，先启动所有服务：

```bash
# 在项目根目录运行
start-all.bat

# 等待所有服务启动完成（约 10-15 秒）

# 然后运行测试
cd packages/web
bun run test:e2e
```

## 服务管理命令

### 1. 检查服务状态

```bash
cd packages/web
bun run test:check-services
```

**输出示例：**

```
🔍 检查服务状态...

✅ Agent 服务          [端口 8910] - 运行正常
✅ 前端服务            [端口 8911] - 运行正常
✅ 知识库服务          [端口 8912] - 运行正常
⚠️ MCP Personnel 服务  [端口 8913] - 未运行
✅ 文件服务            [端口 8914] - 运行正常
⚪ 向量存储服务        [端口 8915] - 未运行

📊 服务状态报告
============================================================

✅ Agent 服务 (端口 8910)
✅ 前端服务 (端口 8911)
✅ 知识库服务 (端口 8912)
❌ MCP Personnel 服务 (端口 8913)
   错误: 端口 8913 未被占用，服务未运行
✅ 文件服务 (端口 8914)
❌ 向量存储服务 (端口 8915)
   错误: 端口 8915 未被占用，服务未运行

============================================================
✅ 所有必需服务运行正常
============================================================
```

### 2. 清理端口

如果服务启动失败（端口被占用），可以清理所有端口：

```bash
cd packages/web
bun run test:cleanup-ports
```

**输出示例：**

```
🧹 清理服务端口...

⚠️  警告: 此操作将终止所有服务进程！

🔄 清理端口 8910...
   ⮡ 已终止进程 PID 12345
   ✅ 端口 8910 已清理

🔄 清理端口 8911...
   ⮡ 已终止进程 PID 12346
   ✅ 端口 8911 已清理

🔄 清理端口 8912...
   ⮡ 端口 8912 未被占用

...

✅ 端口清理完成

💡 提示: 现在可以重新启动服务
   运行: start-all.bat
```

**使用场景：**

- 服务启动失败，提示端口被占用
- 需要重启所有服务
- 测试环境清理

### 3. 运行测试

```bash
cd packages/web

# 标准模式
bun run test:e2e

# UI 模式（推荐用于开发）
bun run test:e2e:ui

# 调试模式
bun run test:e2e:debug
```

## 测试执行流程

### 自动服务检查

当你运行 `bun run test:e2e` 时，Playwright 会自动执行以下步骤：

```
1. 读取配置文件 (playwright.config.ts)
   ↓
2. 执行 globalSetup 钩子
   ├─ 检查所有服务状态
   ├─ 验证必需服务是否运行
   └─ 验证服务健康状态
   ↓
3. 如果服务检查通过
   ├─ 启动浏览器
   ├─ 执行测试用例
   └─ 生成测试报告
   ↓
4. 如果服务检查失败
   ├─ 显示错误信息
   ├─ 列出缺失/不健康的服务
   ├─ 提供解决方案
   └─ 终止测试
```

### 服务检查详情

**检查内容：**

1. **端口占用检查**：使用 `netstat` 检查端口是否被占用
2. **健康检查**：访问服务的健康检查 URL，验证服务响应
3. **必需服务验证**：确保所有标记为必需的服务都正常运行

**健康检查超时：**

- 单个服务：3 秒
- 所有服务：120 秒

## 常见问题和解决方案

### 问题 1：测试启动失败，提示服务未运行

**错误信息：**

```
❌ 服务检查失败！

未运行的必需服务:
  - Agent 服务
  - 知识库服务

💡 解决方案:
  1. 运行 start-all.bat 启动所有服务
  2. 或者手动启动缺失的服务
  3. 如需清理端口，可以运行清理脚本
```

**解决方案：**

**方案 1：启动所有服务**

```bash
# 在项目根目录
start-all.bat

# 等待服务启动完成
# 然后重新运行测试
cd packages/web
bun run test:e2e
```

**方案 2：手动启动缺失的服务**

```bash
# 启动 Agent 服务
cd packages/api
bun run dev

# 启动知识库服务
cd packages/knowledge-service
bun run dev
```

### 问题 2：服务运行中但健康检查失败

**错误信息：**

```
⚠️ Agent 服务 [端口 8910] - 运行中但不健康
   ⮡ 服务运行中但健康检查失败 (http://localhost:8910/health)
```

**可能原因：**

1. 服务正在启动中，尚未完全就绪
2. 服务出现错误，无法响应健康检查
3. 健康检查 URL 配置错误

**解决方案：**

**方案 1：等待服务完全启动**

```bash
# 等待 10-15 秒后重试
bun run test:check-services
```

**方案 2：检查服务日志**

```bash
# 查看服务控制台输出
# 检查是否有错误信息
```

**方案 3：重启服务**

```bash
# 清理端口
bun run test:cleanup-ports

# 重新启动服务
start-all.bat
```

### 问题 3：端口被占用，服务无法启动

**错误信息：**

```
Error: listen EACCES: permission denied ::1:8910
```

**解决方案：**

```bash
# 清理所有端口
cd packages/web
bun run test:cleanup-ports

# 重新启动服务
cd ../..
start-all.bat
```

### 问题 4：部分可选服务未运行

**情况说明：**

```
⚪ MCP Personnel 服务 [端口 8913] - 未运行
⚪ 向量存储服务 [端口 8915] - 未运行

✅ 所有必需服务运行正常
```

**说明：**

- 可选服务未运行不会阻止测试执行
- 如果测试需要这些服务，需要手动启动
- 大部分测试不依赖可选服务

## 服务管理最佳实践

### 1. 开发环境

**推荐做法：**

```bash
# 启动所有服务并保持运行
start-all.bat

# 在另一个终端运行测试
cd packages/web
bun run test:e2e:ui  # 使用 UI 模式方便调试
```

**优点：**

- 服务保持运行，测试启动更快
- 可以随时运行测试
- 方便调试和开发

### 2. CI/CD 环境

**推荐做法：**

```bash
# 清理环境
bun run test:cleanup-ports

# 启动服务
start-all.bat

# 等待服务就绪
sleep 15

# 运行测试
bun run test:e2e

# 清理环境
bun run test:cleanup-ports
```

### 3. 测试前检查

**养成好习惯：**

```bash
# 运行测试前先检查服务
bun run test:check-services

# 如果服务正常，再运行测试
bun run test:e2e
```

## 服务管理 API

如果需要在代码中使用服务管理功能：

```typescript
import { serviceManager } from "./tests/e2e/helpers/service-manager";

// 检查所有服务状态
const statusList = await serviceManager.checkAllServices();

// 验证必需服务
const validation = await serviceManager.validateRequiredServices();

if (!validation.valid) {
  console.error("服务未就绪:", validation.missingServices);
}

// 清理所有端口
await serviceManager.cleanupAllPorts();

// 等待服务就绪
const ready = await serviceManager.waitForAllRequiredServices();

// 生成状态报告
const report = await serviceManager.generateStatusReport();
console.log(report);
```

## 配置说明

### 服务配置

服务配置在 `service-manager.ts` 中定义：

```typescript
private services: ServiceConfig[] = [
  {
    name: 'Agent 服务',
    port: 8910,
    healthCheckUrl: 'http://localhost:8910/health',
    required: true,  // 是否为必需服务
  },
  // ... 其他服务
];
```

**修改服务配置：**

1. 打开 `packages/web/tests/e2e/helpers/service-manager.ts`
2. 修改 `services` 数组
3. 可以添加、删除或修改服务配置

### Playwright 配置

服务检查在 `playwright.config.ts` 的 `globalSetup` 中执行：

```typescript
globalSetup: async () => {
  // 检查所有服务状态
  const validation = await serviceManager.validateRequiredServices();

  if (!validation.valid) {
    // 显示错误并终止测试
    throw new Error("必需服务未就绪，无法运行测试");
  }
};
```

**禁用服务检查：**

如果需要临时禁用服务检查，可以注释掉 `globalSetup`：

```typescript
// globalSetup: async () => {
//   // ... 服务检查代码
// },
```

## 总结

**测试前检查清单：**

- [ ] 所有必需服务已启动
- [ ] 服务健康检查通过
- [ ] 端口没有冲突
- [ ] 数据库连接正常
- [ ] 环境变量配置正确

**快速命令参考：**

```bash
# 检查服务
bun run test:check-services

# 清理端口
bun run test:cleanup-ports

# 运行测试
bun run test:e2e

# UI 模式
bun run test:e2e:ui

# 查看报告
bun run test:e2e:report
```

**记住：**

- 测试需要所有必需服务运行
- 服务检查是自动的，无需手动操作
- 遇到问题先检查服务状态
- 清理端口可以解决大部分启动问题
