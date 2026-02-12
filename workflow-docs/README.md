# Dify Workflow 设计器文档

## 📚 文档目录

本目录包含 Dify Workflow 设计器的完整技术文档，涵盖架构设计、DSL 规范、开发指南等内容。

### 核心文档

1. **[总体概述](./01-workflow-overview.md)**
   - 项目简介和核心特性
   - 架构设计概览
   - 工作流类型和执行模型
   - 关键设计模式
   - 目录结构说明

2. **[技术架构详解](./02-technical-architecture.md)**
   - 后端分层架构 (DDD + Clean Architecture)
   - Graph Engine 核心组件
   - 节点系统实现
   - 运行时状态管理
   - 事件系统
   - 前端架构 (React Flow + Zustand)
   - 数据模型和 API 接口

3. **[DSL 规范](./03-dsl-specification.md)**
   - JSON 格式的工作流定义
   - 节点类型完整规范
   - 边和连接规则
   - 变量系统详解
   - 错误处理配置
   - 完整示例和最佳实践

## 🎯 快速开始

### 理解工作流系统

如果你是第一次接触 Dify Workflow，建议按以下顺序阅读：

1. 先阅读 [总体概述](./01-workflow-overview.md) 了解整体架构
2. 查看 [DSL 规范](./03-dsl-specification.md) 中的示例理解工作流定义
3. 深入 [技术架构详解](./02-technical-architecture.md) 了解实现细节

### 开发工作流应用

如果你想开发基于 Workflow 的应用：

1. 了解 [DSL 规范](./03-dsl-specification.md) 中的节点类型
2. 参考完整示例构建你的工作流
3. 使用 API 接口进行集成

### 扩展工作流功能

如果你想扩展 Workflow 功能（如添加新节点类型）：

1. 阅读 [技术架构详解](./02-technical-architecture.md) 中的节点系统部分
2. 参考现有节点实现
3. 遵循 DDD 和 Clean Architecture 原则

## 🏗️ 架构概览

### 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (Next.js + React)                │
│  React Flow Editor │ Zustand State │ TanStack Query         │
└─────────────────────────────────────────────────────────────┘
                              │ HTTP/SSE
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   Backend (Flask + Python)                   │
│  ┌───────────────────────────────────────────────────────┐  │
│  │           Graph Engine (Queue-Based)                  │  │
│  │  Worker Pool │ State Manager │ Event Manager         │  │
│  └───────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────┐  │
│  │              Node Implementations                      │  │
│  │  LLM │ Agent │ Code │ HTTP │ Iteration │ Loop │ ...  │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Storage (PostgreSQL + Redis)                    │
└─────────────────────────────────────────────────────────────┘
```

### 核心特性

- ✅ **可视化编排**: 基于 React Flow 的拖拽式编辑器
- ✅ **25+ 节点类型**: LLM, Agent, Code, HTTP, Iteration, Loop 等
- ✅ **队列驱动执行**: 支持并行执行和动态调度
- ✅ **实时事件流**: Server-Sent Events (SSE) 实时推送
- ✅ **变量系统**: 全局变量池，支持环境变量和会话变量
- ✅ **错误处理**: 重试机制、失败分支、默认值
- ✅ **可扩展**: Layer 系统、自定义节点、插件支持

## 📖 技术栈

### 后端

| 技术 | 版本 | 用途 |
|------|------|------|
| Python | 3.10+ | 主要编程语言 |
| Flask | 2.x | Web 框架 |
| SQLAlchemy | 2.x | ORM |
| Celery | 5.x | 异步任务队列 |
| Redis | 7.x | 缓存和消息队列 |
| PostgreSQL | 14+ | 主数据库 |

### 前端

| 技术 | 版本 | 用途 |
|------|------|------|
| Next.js | 14+ | React 框架 |
| React | 18+ | UI 库 |
| TypeScript | 5+ | 类型系统 |
| Zustand | 4.x | 状态管理 |
| TanStack Query | 5.x | 数据获取 |
| React Flow | 11.x | 图形编辑器 |
| Tailwind CSS | 3.x | CSS 框架 |

## 🔑 核心概念

### 工作流类型

1. **Workflow (工作流模式)**
   - 单次执行的任务流
   - 无会话上下文
   - 适用于批处理、数据处理

2. **Chat (对话模式)**
   - 支持多轮对话
   - 维护会话上下文
   - 适用于聊天机器人、客服助手

3. **RAG Pipeline (检索增强生成)**
   - 专门用于知识库检索
   - 支持文档索引和检索
   - 集成向量数据库

### 执行模型

```
Ready Queue → Worker Pool → Execution → Event Queue → Response
     ↑                                        │
     └────────── Edge Processor ──────────────┘
```

1. 初始化: 创建 Graph 和 Runtime State
2. 入队: 将起始节点加入 Ready Queue
3. 调度: Worker Pool 从队列获取就绪节点
4. 执行: Worker 执行节点逻辑
5. 事件发布: 发布执行事件
6. 边处理: 确定下一批节点
7. 循环: 重复直到所有节点完成

### 变量系统

- **变量选择器**: `["node_id", "variable_name"]`
- **变量引用**: `{{#node_id.variable_name#}}`
- **变量类型**: string, number, object, array, file 等
- **特殊变量**: 环境变量、会话变量、系统变量

## 📝 DSL 示例

### 简单问答工作流

```json
{
  "nodes": [
    {
      "id": "start",
      "type": "start",
      "data": {
        "title": "开始",
        "variables": [
          {
            "variable": "query",
            "type": "text-input",
            "label": "用户问题"
          }
        ]
      }
    },
    {
      "id": "llm-1",
      "type": "llm",
      "data": {
        "title": "LLM",
        "model": {
          "provider": "openai",
          "name": "gpt-4"
        },
        "prompt_template": [
          {
            "role": "user",
            "text": "{{#start.query#}}"
          }
        ]
      }
    },
    {
      "id": "answer",
      "type": "answer",
      "data": {
        "title": "回答",
        "answer": "{{#llm-1.text#}}"
      }
    }
  ],
  "edges": [
    {
      "source": "start",
      "target": "llm-1"
    },
    {
      "source": "llm-1",
      "target": "answer"
    }
  ]
}
```

## 🛠️ 开发指南

### 后端开发

```bash
# 安装依赖
cd api
uv sync

# 运行开发服务器
uv run flask run

# 运行测试
uv run pytest
```

### 前端开发

```bash
# 安装依赖
cd web
pnpm install

# 运行开发服务器
pnpm dev

# 构建
pnpm build
```

## 🔍 调试工具

### 后端调试

- **DebugLoggingLayer**: 启用详细日志
- **单节点运行**: 测试单个节点
- **变量检查器**: 查看变量池状态

### 前端调试

- **React DevTools**: 检查组件状态
- **React Flow DevTools**: 调试图形编辑器
- **Network 面板**: 查看 API 请求和 SSE 事件

## 📊 性能优化

### 后端优化

- Worker Pool 动态伸缩
- Redis 缓存工作流定义
- 数据库连接池
- 异步任务队列

### 前端优化

- React Flow 虚拟化渲染
- 节点懒加载
- 防抖和节流
- Memo 和 useMemo

## 🔒 安全性

- JWT Token 认证
- 租户隔离
- 敏感变量加密
- 代码沙箱执行
- 资源限制和超时控制

## 📈 可观测性

- 结构化日志
- OpenTelemetry 集成
- 执行追踪
- 性能指标监控

## 🤝 贡献指南

欢迎贡献！请遵循以下原则：

1. 遵循 DDD 和 Clean Architecture
2. 编写单元测试
3. 更新相关文档
4. 提交 Pull Request

## 📄 许可证

本项目采用 Apache 2.0 许可证。

## 🔗 相关链接

- [Dify 官网](https://dify.ai)
- [GitHub 仓库](https://github.com/langgenius/dify)
- [在线文档](https://docs.dify.ai)
- [社区论坛](https://community.dify.ai)

## 📮 联系方式

- 问题反馈: [GitHub Issues](https://github.com/langgenius/dify/issues)
- 功能建议: [GitHub Discussions](https://github.com/langgenius/dify/discussions)
- 邮件: hello@dify.ai

---

最后更新: 2024-02
