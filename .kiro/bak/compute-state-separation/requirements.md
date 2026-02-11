# 需求文档：计算状态分离

## 引言

本文档定义了将当前 LangGraph 多智能体系统从单体架构改造为支持集群化部署的计算与状态分离架构的需求。当前系统存在内存状态依赖、本地文件系统依赖等问题，无法实现水平扩展和高可用部署。本次改造将遵循 LangGraph 集群化部署的五大准则，实现计算节点的无状态化。

## 术语表

- **System**: 指整个 LangGraph 多智能体系统
- **Compute_Node**: 计算节点，运行 agent-service 的无状态服务实例
- **State_Store**: 状态存储层，包括 PostgreSQL、Redis 等持久化存储
- **Session**: 用户会话，包含多轮对话的消息历史
- **Checkpointer**: LangGraph 的状态持久化组件（AsyncPostgresSaver）
- **Skill**: 动态加载的工具/技能模块
- **Vector_Store**: 向量数据库，用于知识库检索
- **Tracer**: 追踪日志记录器
- **Thread_ID**: LangGraph 中的会话标识符
- **Distributed_Lock**: 分布式锁，用于并发控制

## 需求

### 需求 1：会话状态持久化

**用户故事**：作为系统架构师，我希望将会话状态从内存迁移到持久化存储，以便多个计算节点可以共享会话数据。

#### 验收标准

1. WHEN 用户创建新会话 THEN THE System SHALL 通过 LangGraph AsyncPostgresSaver 将会话状态持久化到 PostgreSQL
2. WHEN 计算节点重启 THEN THE System SHALL 从 PostgreSQL 恢复会话状态而不丢失数据
3. WHEN 用户请求被路由到不同计算节点 THEN THE System SHALL 从共享状态存储中读取会话历史
4. WHEN 会话消息更新 THEN THE System SHALL 通过 Checkpointer 自动保存状态快照
5. THE System SHALL 移除 session.ts 中的内存 Map 存储实现

### 需求 2：技能元数据缓存

**用户故事**：作为系统架构师，我希望将技能元数据缓存到 Redis，以便所有计算节点可以共享技能加载结果，避免重复扫描文件系统。

#### 验收标准

1. WHEN 系统启动 THEN THE System SHALL 扫描技能目录并将元数据缓存到 Redis
2. WHEN 计算节点需要技能列表 THEN THE System SHALL 从 Redis 读取缓存而非扫描文件系统
3. WHEN 技能文件更新 THEN THE System SHALL 提供 API 接口刷新 Redis 缓存
4. WHEN Redis 缓存未命中 THEN THE System SHALL 回退到文件系统扫描并更新缓存
5. THE System SHALL 为技能缓存设置合理的过期时间（默认 1 小时）

### 需求 3：追踪日志远程化

**用户故事**：作为系统架构师，我希望将追踪日志写入数据库或远程日志服务，以便集群环境下可以集中查看所有节点的日志。

#### 验收标准

1. WHEN 追踪事件发生 THEN THE System SHALL 将事件写入 PostgreSQL 追踪表而非本地文件
2. WHEN 查询追踪日志 THEN THE System SHALL 从数据库读取而非读取本地文件
3. THE System SHALL 保留 LocalFileTracer 作为开发环境的备选方案
4. WHEN 数据库写入失败 THEN THE System SHALL 记录错误但不阻塞主流程
5. THE System SHALL 为追踪表创建合适的索引以优化查询性能

### 需求 4：向量存储服务化

**用户故事**：作为系统架构师，我希望将 LanceDB 从本地文件存储迁移到独立的向量数据库服务，以便多个计算节点可以共享向量数据。

#### 验收标准

1. WHEN 系统初始化 THEN THE System SHALL 连接到独立部署的 LanceDB 服务而非本地文件路径
2. WHEN 多个计算节点同时访问向量数据 THEN THE System SHALL 通过网络协议访问共享的向量存储
3. THE System SHALL 支持通过环境变量配置 LanceDB 服务地址
4. WHEN LanceDB 服务不可用 THEN THE System SHALL 返回友好错误信息而不崩溃
5. THE System SHALL 移除对本地 `./data/lancedb` 目录的依赖

### 需求 5：LangGraph Checkpointer 集成

**用户故事**：作为开发者，我希望在 graph.compile() 中配置 AsyncPostgresSaver，以便 LangGraph 自动管理状态持久化和断点续传。

#### 验收标准

1. WHEN 编译状态图 THEN THE System SHALL 配置 AsyncPostgresSaver 作为 checkpointer
2. WHEN 图执行过程中 THEN THE System SHALL 在每个节点执行后自动保存状态快照
3. WHEN 图执行中断 THEN THE System SHALL 支持从最后一个检查点恢复执行
4. THE System SHALL 使用 thread_id 作为会话标识符传递给 Checkpointer
5. THE System SHALL 在 PostgreSQL 中创建 Checkpointer 所需的表结构

### 需求 6：幂等性节点设计

**用户故事**：作为系统架构师，我希望所有图节点都是幂等的，以便在重试或恢复场景下不会产生副作用。

#### 验收标准

1. WHEN 节点被重复执行 THEN THE System SHALL 产生相同的结果而不产生重复副作用
2. WHEN 节点执行外部操作（如 API 调用）THEN THE System SHALL 使用幂等性令牌或检查操作是否已完成
3. THE System SHALL 避免在节点中使用全局可变状态
4. WHEN 节点失败重试 THEN THE System SHALL 确保重试不会导致数据不一致
5. THE System SHALL 在设计文档中明确标注每个节点的幂等性保证

### 需求 7：分布式锁支持

**用户故事**：作为系统架构师，我希望对 thread_id 实现分布式锁，以便防止多个计算节点同时处理同一会话导致状态冲突。

#### 验收标准

1. WHEN 计算节点开始处理会话 THEN THE System SHALL 尝试获取该 thread_id 的分布式锁
2. WHEN 锁已被其他节点持有 THEN THE System SHALL 等待或返回错误而不强制执行
3. WHEN 节点处理完成 THEN THE System SHALL 释放分布式锁
4. WHEN 节点崩溃 THEN THE System SHALL 通过锁超时机制自动释放锁（默认 30 秒）
5. THE System SHALL 使用 Redis 实现分布式锁机制

### 需求 8：优雅停机机制

**用户故事**：作为运维工程师，我希望计算节点支持优雅停机，以便在滚动更新时不会中断正在处理的请求。

#### 验收标准

1. WHEN 收到 SIGTERM 信号 THEN THE System SHALL 停止接受新请求
2. WHILE 有请求正在处理 THEN THE System SHALL 等待所有请求完成
3. WHEN 等待超时（默认 30 秒）THEN THE System SHALL 强制关闭并记录未完成的请求
4. WHEN 关闭过程中 THEN THE System SHALL 释放所有持有的分布式锁
5. THE System SHALL 在关闭前将健康检查状态设置为不健康

### 需求 9：健康检查增强

**用户故事**：作为运维工程师，我希望健康检查接口能够验证所有外部依赖的连接状态，以便负载均衡器可以准确判断节点是否可用。

#### 验收标准

1. WHEN 调用健康检查接口 THEN THE System SHALL 验证 PostgreSQL 连接状态
2. WHEN 调用健康检查接口 THEN THE System SHALL 验证 Redis 连接状态
3. WHEN 调用健康检查接口 THEN THE System SHALL 验证 LanceDB 服务连接状态
4. WHEN 任何依赖不可用 THEN THE System SHALL 返回 503 状态码和详细错误信息
5. WHEN 节点处于优雅停机状态 THEN THE System SHALL 返回不健康状态

### 需求 10：配置管理标准化

**用户故事**：作为开发者，我希望所有外部依赖的连接信息都通过环境变量配置，以便在不同环境中灵活部署。

#### 验收标准

1. THE System SHALL 通过环境变量配置 PostgreSQL 连接信息（主机、端口、数据库、用户、密码）
2. THE System SHALL 通过环境变量配置 Redis 连接信息（主机、端口、密码、数据库索引）
3. THE System SHALL 通过环境变量配置 LanceDB 服务地址
4. THE System SHALL 为所有配置项提供合理的默认值
5. THE System SHALL 在启动时验证所有必需的配置项并输出清晰的错误信息

### 需求 11：会话清理策略

**用户故事**：作为系统架构师，我希望实现基于数据库的会话过期清理机制，以便自动清理长时间未活跃的会话数据。

#### 验收标准

1. WHEN 会话超过过期时间（默认 30 分钟）THEN THE System SHALL 标记会话为过期状态
2. THE System SHALL 提供定时任务定期清理过期会话数据
3. WHEN 清理会话 THEN THE System SHALL 同时清理相关的 Checkpointer 状态快照
4. THE System SHALL 支持通过环境变量配置会话过期时间
5. THE System SHALL 记录清理操作的统计信息（清理数量、执行时间）

### 需求 12：监控指标暴露

**用户故事**：作为运维工程师，我希望系统暴露关键的运行指标，以便监控集群的健康状况和性能。

#### 验收标准

1. THE System SHALL 暴露 Prometheus 格式的指标接口
2. WHEN 查询指标接口 THEN THE System SHALL 返回活跃会话数量
3. WHEN 查询指标接口 THEN THE System SHALL 返回请求处理延迟分布
4. WHEN 查询指标接口 THEN THE System SHALL 返回分布式锁等待时间
5. WHEN 查询指标接口 THEN THE System SHALL 返回外部依赖的连接池状态
