# E2E 测试框架搭建完成

## 概述

为 Skill 编辑器的"智能转换工作流"功能搭建了完整的 E2E 测试框架，使用 Playwright + TypeScript 实现自动化测试。

## 完成内容

### 1. 测试框架配置

- **测试工具**: Playwright 1.58.2
- **测试位置**: `packages/web/tests/e2e/`
- **配置文件**: `playwright.config.ts`
- **运行端口**: 8911（从 .env 文件读取 WEB_PORT）

### 2. 服务管理系统

创建了 `ServiceManager` 类，实现：

- 服务状态检测（6 个服务）
  - Agent 服务 (8910)
  - 前端服务 (8911) - 必需
  - 知识库服务 (8912) - 必需
  - MCP Personnel 服务 (8913)
  - 文件服务 (8914) - 必需
  - 向量存储服务 (8915)
- 健康检查（HTTP 请求验证）
- 端口清理（Windows 平台）
- 全局设置（`global-setup.ts`）

### 3. 辅助脚本

- `check-services.ts` - 检查服务状态
- `cleanup-ports.ts` - 清理占用端口
- `verify-setup.ts` - 验证测试环境

### 4. 测试用例

创建了 `skill-ai-convert.spec.ts`，包含 5 个测试用例：

1. **按钮显示测试** - 验证"智能转换工作流"按钮在 Markdown 工具栏中正确显示
2. **加载提示测试** - 验证点击按钮后显示加载提示
3. **按钮可用性测试** - 验证按钮可点击且样式正确
4. **错误处理测试** - 验证转换失败时的错误提示
5. **内容修改测试** - 验证转换成功后修改 SKILL.md 文件内容

### 5. 关键修复

#### 问题 1: 服务检测失败

- **原因**: Playwright 在 Node.js 环境运行，不支持 `Bun.spawnSync`
- **解决**: 使用 `execSync` 替代

#### 问题 2: Mock API 响应格式不正确

- **原因**: 前端期望 SSE 流式响应，测试用简单 JSON 格式
- **解决**: 修改 Mock 返回 SSE 格式的响应
  ```typescript
  const sseResponse = [
    "event: progress",
    'data: {"step":"初始化转换器","progress":10}',
    "",
    "event: result",
    `data: ${JSON.stringify(result)}`,
    "",
  ].join("\n");
  ```

#### 问题 3: 对话框选择器不稳定

- **原因**: Element Plus 对话框结构可能变化
- **解决**: 使用更宽松的选择器
  ```typescript
  page
    .locator(".el-message-box__title, .el-dialog__title")
    .filter({ hasText: /转换完成|AI 智能转换完成/ });
  ```

## 测试结果

✅ 所有 5 个测试用例通过

- 测试时间: 21.2 秒
- 使用 1 个 worker（串行执行）
- 失败时自动截图和 Trace

## 使用方法

### 运行所有测试

```bash
cd packages/web
bun run test:e2e
```

### 运行特定测试

```bash
bun run test:e2e skill-ai-convert.spec.ts
```

### UI 模式（推荐）

```bash
bun run test:e2e:ui
```

### 调试模式

```bash
bun run test:e2e:debug
```

### 查看报告

```bash
bun run test:e2e:report
```

## 测试覆盖

### 功能覆盖

- ✅ 按钮显示和样式
- ✅ 加载状态提示
- ✅ 按钮交互
- ✅ 错误处理
- ✅ 内容修改验证

### 场景覆盖

- ✅ 正常转换流程
- ✅ 转换失败处理
- ✅ 加载状态显示
- ✅ 文件修改标记

## 技术亮点

1. **服务依赖管理**: 自动检测和验证所有依赖服务
2. **智能 Mock**: 模拟 SSE 流式响应，贴近真实场景
3. **容错设计**: 使用宽松选择器，提高测试稳定性
4. **调试友好**: 失败时自动截图、录屏、Trace
5. **快速失败**: `maxFailures=1`，遇到失败立即停止

## 文件结构

```
packages/web/tests/e2e/
├── docs/
│   ├── service-management-guide.md
│   └── test-execution-guide.md
├── helpers/
│   ├── service-manager.ts
│   └── test-utils.ts
├── scripts/
│   ├── check-services.ts
│   ├── cleanup-ports.ts
│   └── verify-setup.ts
├── skill-ai-convert.spec.ts
└── global-setup.ts
```

## 后续优化

1. 增加更多测试场景（工作流验证、保存流程等）
2. 添加性能测试（转换速度、响应时间）
3. 集成到 CI/CD 流程
4. 增加测试覆盖率报告

## 相关文档

- [E2E 测试规则](../../.kiro/steering/testrules.md)
- [服务管理指南](./docs/service-management-guide.md)
- [测试执行指南](./docs/test-execution-guide.md)
- [Playwright 官方文档](https://playwright.dev/)
