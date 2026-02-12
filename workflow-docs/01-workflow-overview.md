# Dify Workflow 设计器 - 总体概述

## 1. 项目简介

Dify Workflow 是一个基于图形化界面的工作流编排系统，允许用户通过可视化方式构建复杂的 AI 应用工作流。系统采用前后端分离架构，支持节点编排、条件分支、循环迭代、并行执行等高级特性。

## 2. 核心特性

### 2.1 可视化编排
- 基于 React Flow 的拖拽式节点编辑器
- 实时预览和调试
- 节点连接和分支可视化
- 支持节点分组和注释

### 2.2 丰富的节点类型
系统支持 25+ 种节点类型，包括：
- **基础节点**: Start, End, Answer
- **AI 节点**: LLM, Agent, Parameter Extractor
- **逻辑节点**: If-Else, Question Classifier
- **数据处理**: Code, Template Transform, Variable Assigner
- **外部集成**: HTTP Request, Tool, Knowledge Retrieval
- **流程控制**: Iteration, Loop
- **触发器**: Webhook, Schedule, Plugin

### 2.3 高级执行特性
- 队列驱动的分布式执行引擎
- 并行节点执行
- 条件分支路由
- 循环和迭代支持
- 错误处理和重试机制
- 暂停/恢复/中止控制
- 实时事件流

### 2.4 变量系统
- 全局变量池管理
- 环境变量支持
- 会话变量（对话模式）
- RAG Pipeline 变量
- 系统变量（query, files, conversation_id 等）
- 变量作用域隔离

## 3. 架构设计

### 3.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (Web)                        │
│  ┌────────────────┐  ┌──────────────┐  ┌─────────────────┐ │
│  │ React Flow     │  │ Zustand      │  │ TanStack Query  │ │
│  │ Visual Editor  │  │ State Mgmt   │  │ Data Fetching   │ │
│  └────────────────┘  └──────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP/SSE
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      Backend API (Flask)                     │
│  ┌────────────────────────────────────────────────────────┐ │
│  │              Graph Engine (Queue-Based)                 │ │
│  │  ┌──────────┐  ┌──────────┐  ┌────────────────────┐  │ │
│  │  │ Worker   │  │ State    │  │ Event Manager      │  │ │
│  │  │ Pool     │  │ Manager  │  │                    │  │ │
│  │  └──────────┘  └──────────┘  └────────────────────┘  │ │
│  │  ┌──────────┐  ┌──────────┐  ┌────────────────────┐  │ │
│  │  │ Command  │  │ Edge     │  │ Response           │  │ │
│  │  │ Processor│  │ Processor│  │ Coordinator        │  │ │
│  │  └──────────┘  └──────────┘  └────────────────────┘  │ │
│  └────────────────────────────────────────────────────────┘ │
│  ┌────────────────────────────────────────────────────────┐ │
│  │                    Node Implementations                 │ │
│  │  LLM │ Agent │ Code │ HTTP │ Iteration │ Loop │ ...   │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Storage & Queue Layer                     │
│  ┌──────────────┐  ┌──────────────┐  ┌─────────────────┐  │
│  │ PostgreSQL   │  │ Redis        │  │ Celery          │  │
│  │ (Metadata)   │  │ (Queue/Cache)│  │ (Async Tasks)   │  │
│  └──────────────┘  └──────────────┘  └─────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 技术栈

#### 后端技术栈
- **框架**: Python 3.10+, Flask
- **ORM**: SQLAlchemy
- **异步任务**: Celery
- **缓存/队列**: Redis
- **数据库**: PostgreSQL (支持 pgvector)
- **架构模式**: Domain-Driven Design (DDD), Clean Architecture

#### 前端技术栈
- **框架**: Next.js 14+, React 18+
- **语言**: TypeScript 5+
- **状态管理**: Zustand
- **数据获取**: TanStack Query (React Query)
- **图形编辑**: React Flow
- **UI 组件**: Tailwind CSS, Headless UI
- **构建工具**: Vite

## 4. 工作流类型

### 4.1 Workflow (工作流模式)
- 单次执行的任务流
- 适用于批处理、数据处理等场景
- 无会话上下文

### 4.2 Chat (对话模式)
- 支持多轮对话
- 维护会话上下文
- 支持会话变量
- 适用于聊天机器人、客服助手等场景

### 4.3 RAG Pipeline (检索增强生成管道)
- 专门用于知识库检索和文档处理
- 支持文档索引和检索
- 集成向量数据库

## 5. 执行模型

### 5.1 队列驱动执行
```
Ready Queue → Worker Pool → Execution → Event Queue → Response
     ↑                                        │
     └────────── Edge Processor ──────────────┘
```

### 5.2 执行流程
1. **初始化**: 创建 Graph 和 Runtime State
2. **入队**: 将起始节点加入 Ready Queue
3. **调度**: Worker Pool 从队列获取就绪节点
4. **执行**: Worker 执行节点逻辑
5. **事件发布**: 发布执行事件（Started, Succeeded, Failed）
6. **边处理**: Edge Processor 处理出边，确定下一批节点
7. **循环**: 重复步骤 3-6 直到所有节点完成

### 5.3 状态管理
- **节点状态**: NotStart, Waiting, Running, Succeeded, Failed, Stopped
- **工作流状态**: Scheduled, Running, Paused, Succeeded, Failed, Stopped, PartiallySucceeded
- **边状态**: Unknown, Taken, Skipped

## 6. 关键设计模式

### 6.1 Command Channel Pattern
通过 Redis 或内存通道实现外部控制：
- AbortCommand: 中止执行
- PauseCommand: 暂停执行
- UpdateVariablesCommand: 更新变量

### 6.2 Layer System
可扩展的中间件系统：
- DebugLoggingLayer: 调试日志
- ExecutionLimitsLayer: 执行限制
- ObservabilityLayer: 可观测性

### 6.3 Event-Driven Architecture
所有节点执行发布事件：
- NodeRunStartedEvent
- NodeRunSucceededEvent
- NodeRunFailedEvent
- GraphRunStartedEvent
- GraphRunCompletedEvent

### 6.4 Variable Pool
集中式变量存储，支持命名空间隔离：
```python
pool.add(["node1", "output"], value)
result = pool.get(["node1", "output"])
```

## 7. 目录结构

### 7.1 后端目录
```
api/
├── core/workflow/              # 工作流核心
│   ├── graph_engine/          # 图执行引擎
│   ├── graph/                 # 图结构定义
│   ├── nodes/                 # 节点实现
│   ├── runtime/               # 运行时状态
│   ├── entities/              # 领域实体
│   └── graph_events/          # 事件系统
├── models/workflow.py         # 数据模型
├── services/workflow/         # 业务服务
└── controllers/console/app/workflow.py  # API 控制器
```

### 7.2 前端目录
```
web/
├── app/components/workflow/   # 工作流组件
│   ├── nodes/                # 节点组件
│   ├── hooks/                # React Hooks
│   ├── panel/                # 侧边面板
│   └── run/                  # 执行相关
├── types/workflow.ts         # 类型定义
└── service/workflow.ts       # API 服务
```

## 8. 数据流

### 8.1 编辑流程
```
用户操作 → React Flow → Zustand Store → API (Sync Draft) → PostgreSQL
```

### 8.2 执行流程
```
用户触发 → API (Run) → Graph Engine → Node Execution → Events (SSE) → Frontend Update
```

### 8.3 变量流转
```
User Input → Start Node → Variable Pool → Node Processing → Output Variables
```

## 9. 性能优化

### 9.1 并行执行
- Worker Pool 动态伸缩
- 无依赖节点并行执行
- 配置化的并发控制

### 9.2 事件流优化
- Server-Sent Events (SSE) 实时推送
- 事件批处理
- 选择性事件订阅

### 9.3 缓存策略
- Redis 缓存工作流定义
- 变量池内存缓存
- 节点输出缓存

## 10. 安全性

### 10.1 权限控制
- 租户隔离
- 用户权限验证
- API 访问控制

### 10.2 数据安全
- 敏感变量加密存储
- Secret 类型变量支持
- 文件上传安全检查

### 10.3 执行安全
- 代码沙箱执行
- 资源限制
- 超时控制

## 11. 可观测性

### 11.1 日志系统
- 结构化日志
- 分层日志级别
- 执行追踪

### 11.2 监控指标
- 节点执行时间
- 工作流成功率
- 资源使用情况

### 11.3 调试工具
- 单节点运行
- 变量检查器
- 执行历史回放

## 12. 扩展性

### 12.1 自定义节点
- 插件系统
- 节点注册机制
- 自定义节点开发指南

### 12.2 集成能力
- Webhook 触发器
- 定时任务触发器
- 外部工具集成

### 12.3 多租户支持
- 租户隔离
- 资源配额
- 独立配置

## 13. 相关文档

- [技术架构详解](./02-technical-architecture.md)
- [DSL 规范](./03-dsl-specification.md)
- [节点开发指南](./04-node-development.md)
- [API 接口文档](./05-api-reference.md)
- [前端开发指南](./06-frontend-guide.md)
- [部署运维指南](./07-deployment-guide.md)
