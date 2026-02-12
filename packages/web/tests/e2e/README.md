# Playwright E2E 测试

## 快速开始

### 1. 验证测试环境

```bash
bun run test:verify-setup
```

这会检查：

- Playwright 是否安装
- Bun 类型定义是否安装
- 测试文件是否存在
- 配置文件是否正确
- 服务状态是否正常

### 2. 检查服务状态

```bash
bun run test:check-services
```

### 3. 运行测试

```bash
# 标准模式
bun run test:e2e

# UI 模式（推荐）
bun run test:e2e:ui

# 调试模式
bun run test:e2e:debug

# 查看报告
bun run test:e2e:report
```

### 4. 清理端口（如需要）

```bash
bun run test:cleanup-ports
```

## 测试文件

- `skill-editor.spec.ts` - 技能编辑器基础功能测试（约 20 个用例）
- `skill-editor-workflow.spec.ts` - 工作流编辑器测试（约 15 个用例）
- `skill-management.spec.ts` - 技能管理页面测试（约 15 个用例）

## 必需服务

测试需要以下服务运行：

- Agent 服务 (8910) - 必需
- 前端服务 (8911) - 必需
- 知识库服务 (8912) - 必需
- 文件服务 (8914) - 必需
- MCP Personnel 服务 (8913) - 可选
- 向量存储服务 (8915) - 可选

## 常用命令

```bash
# 完整流程
bun run test:verify-setup    # 验证环境
bun run test:check-services  # 检查服务
bun run test:e2e:ui          # 运行测试（UI 模式）

# 问题排查
bun run test:cleanup-ports   # 清理端口
start-all.bat                # 重启所有服务
```

## 详细文档

- [服务管理指南](./docs/service-management-guide.md) - 服务检查、端口清理、问题排查
- [测试执行指南](./docs/test-execution-guide.md) - 测试执行流程、配置说明
- [技能管理测试指南](./docs/skill-management-test-guide.md) - 测试用例实现原理

## 测试规范

本项目遵循以下测试规范：

1. 使用 Playwright + TypeScript
2. 测试文件放在 `tests/e2e/` 目录
3. 使用语义化选择器（getByRole, getByLabel, getByText）
4. 每个测试包含清晰的标题和完整的断言
5. 失败时自动截图和 trace
6. 测试前自动检查服务状态

## 项目结构

```
tests/e2e/
├── docs/                          # 文档
│   ├── service-management-guide.md
│   ├── test-execution-guide.md
│   └── skill-management-test-guide.md
├── helpers/                       # 辅助工具
│   ├── service-manager.ts         # 服务管理器
│   └── test-utils.ts              # 测试工具函数
├── scripts/                       # 脚本
│   ├── check-services.ts          # 检查服务状态
│   ├── cleanup-ports.ts           # 清理端口
│   └── verify-setup.ts            # 验证测试环境
├── skill-editor.spec.ts           # 技能编辑器测试
├── skill-editor-workflow.spec.ts  # 工作流编辑器测试
├── skill-management.spec.ts       # 技能管理测试
└── README.md                      # 本文件
```
