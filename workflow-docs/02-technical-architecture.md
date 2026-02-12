# Dify Workflow 技术架构详解

## 1. 后端架构

### 1.1 分层架构

Dify Workflow 后端遵循 Domain-Driven Design (DDD) 和 Clean Architecture 原则，采用严格的分层结构：

```
┌─────────────────────────────────────────────────────────┐
│                   Presentation Layer                     │
│              (Controllers / API Endpoints)               │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│                   Application Layer                      │
│                  (Services / Use Cases)                  │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│                     Domain Layer                         │
│         (Entities / Value Objects / Domain Logic)        │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│                  Infrastructure Layer                    │
│          (Database / Redis / External Services)          │
└─────────────────────────────────────────────────────────┘
```

### 1.2 核心模块

#### 1.2.1 Graph Engine (图执行引擎)
位置: `api/core/workflow/graph_engine/`

**职责**:
- 编排工作流执行
- 管理节点生命周期
- 处理并发和调度
- 事件发布和传播

**核心组件**:

```python
# GraphEngine 主类
class GraphEngine:
    def __init__(
        self,
        workflow_id: str,
        graph: Graph,
        graph_runtime_state: GraphRuntimeState,
        command_channel: CommandChannel,
        config: GraphEngineConfig,
    ):
        # 核心子系统
        self._ready_queue = ReadyQueue()           # 就绪队列
        self._state_manager = GraphStateManager()  # 状态管理器
        self._event_manager = EventManager()       # 事件管理器
        self._error_handler = ErrorHandler()       # 错误处理器
        self._edge_processor = EdgeProcessor()     # 边处理器
        self._command_processor = CommandProcessor()  # 命令处理器
        self._worker_pool = WorkerPool()           # 工作池
```

**子系统详解**:

1. **WorkerPool (工作池)**
   - 动态伸缩的线程池
   - 配置: min_workers, max_workers, scale_up_threshold
   - 负责并行执行节点

2. **GraphStateManager (状态管理器)**
   - 统一管理节点状态转换
   - 维护节点依赖关系
   - 控制队列操作

3. **EventManager (事件管理器)**
   - 收集和发布执行事件
   - 通知 Layer 钩子
   - 支持事件过滤和订阅

4. **EdgeProcessor (边处理器)**
   - 处理节点出边
   - 条件分支路由
   - 确定下一批就绪节点

5. **CommandProcessor (命令处理器)**
   - 处理外部控制命令
   - 支持 Abort, Pause, UpdateVariables
   - 通过 CommandChannel 通信


#### 1.2.2 Graph (图结构)
位置: `api/core/workflow/graph/`

**核心类**:

```python
@final
class Graph:
    """工作流图结构定义"""
    nodes: dict[str, Node]              # 节点映射
    edges: dict[str, Edge]              # 边映射
    in_edges: dict[str, list[str]]     # 入边索引
    out_edges: dict[str, list[str]]    # 出边索引
    root_node: Node                     # 根节点
    
    @classmethod
    def from_config(
        cls,
        config: dict,
        node_factory: NodeFactory
    ) -> Graph:
        """从配置构建图"""
        pass
```

**Edge (边) 定义**:

```python
@dataclass
class Edge:
    id: str                    # 边 ID
    tail: str                  # 源节点 ID
    head: str                  # 目标节点 ID
    source_handle: str         # 源句柄 (用于条件分支)
    state: NodeState           # 边状态 (Unknown/Taken/Skipped)
```

**图验证器**:
- 检测循环依赖
- 验证节点连接合法性
- 确保有且仅有一个根节点
- 验证条件分支完整性


#### 1.2.3 Nodes (节点实现)
位置: `api/core/workflow/nodes/`

**节点分类**:

| 分类 | 节点类型 | 说明 |
|------|---------|------|
| **基础节点** | Start, End, Answer | 工作流入口和出口 |
| **AI 节点** | LLM, Agent, Parameter Extractor | AI 模型调用 |
| **逻辑节点** | If-Else, Question Classifier | 条件判断和分类 |
| **数据处理** | Code, Template Transform, Variable Assigner | 数据转换和处理 |
| **外部集成** | HTTP Request, Tool, Knowledge Retrieval | 外部服务调用 |
| **流程控制** | Iteration, Loop | 循环和迭代 |
| **触发器** | Webhook, Schedule, Plugin | 工作流触发 |

**节点基类**:

```python
class BaseNode(ABC):
    """所有节点的抽象基类"""
    
    @classmethod
    @abstractmethod
    def get_default_config(cls) -> dict:
        """获取默认配置"""
        pass
    
    @abstractmethod
    def _run(self) -> NodeRunResult:
        """执行节点逻辑"""
        pass
    
    def run(self) -> Generator[GraphNodeEventBase, None, None]:
        """运行节点并发布事件"""
        yield NodeRunStartedEvent(...)
        try:
            result = self._run()
            yield NodeRunSucceededEvent(...)
        except Exception as e:
            yield NodeRunFailedEvent(...)
```

**节点执行类型**:

```python
class NodeExecutionType(StrEnum):
    EXECUTABLE = "executable"    # 常规可执行节点
    RESPONSE = "response"        # 响应节点 (Answer, End)
    BRANCH = "branch"            # 分支节点 (If-Else)
    CONTAINER = "container"      # 容器节点 (Iteration, Loop)
    ROOT = "root"                # 根节点 (Start, Trigger)
```


#### 1.2.4 Runtime (运行时)
位置: `api/core/workflow/runtime/`

**GraphRuntimeState (图运行时状态)**:

```python
class GraphRuntimeState:
    """工作流运行时状态"""
    
    # 核心组件
    variable_pool: VariablePool           # 变量池
    ready_queue: ReadyQueue               # 就绪队列
    graph_execution: GraphExecution       # 执行状态
    response_coordinator: ResponseStreamCoordinator  # 响应协调器
    
    # 控制信号
    stop_event: threading.Event           # 停止信号
    
    def configure(self, graph: Graph):
        """配置运行时状态"""
        pass
```

**VariablePool (变量池)**:

```python
class VariablePool:
    """集中式变量存储"""
    
    # 变量字典: {node_id: {var_name: Variable}}
    variable_dictionary: defaultdict[str, dict[str, Variable]]
    
    # 特殊变量
    user_inputs: Mapping[str, Any]              # 用户输入
    system_variables: SystemVariable            # 系统变量
    environment_variables: Sequence[Variable]   # 环境变量
    conversation_variables: Sequence[Variable]  # 会话变量
    rag_pipeline_variables: list[RAGPipelineVariableInput]  # RAG 变量
    
    def add(self, selector: Sequence[str], value: Any):
        """添加变量: selector = [node_id, var_name]"""
        pass
    
    def get(self, selector: Sequence[str]) -> Segment | None:
        """获取变量"""
        pass
    
    def remove(self, selector: Sequence[str]):
        """删除变量"""
        pass
```

**变量选择器 (ValueSelector)**:
- 格式: `["node_id", "variable_name"]` 或 `["node_id", "variable_name", "attr"]`
- 支持嵌套属性访问
- 支持文件属性访问 (url, name, size 等)


#### 1.2.5 Events (事件系统)
位置: `api/core/workflow/graph_events/`

**事件层次结构**:

```
BaseGraphEvent (基础事件)
├── GraphEngineEvent (引擎事件)
│   ├── GraphRunStartedEvent
│   ├── GraphRunSucceededEvent
│   ├── GraphRunFailedEvent
│   ├── GraphRunPausedEvent
│   └── GraphRunAbortedEvent
│
└── GraphNodeEventBase (节点事件)
    ├── NodeRunStartedEvent
    ├── NodeRunSucceededEvent
    ├── NodeRunFailedEvent
    ├── NodeRunStreamChunkEvent
    ├── NodeRunRetryEvent
    ├── NodeRunIterationStartedEvent
    ├── NodeRunIterationNextEvent
    ├── NodeRunLoopStartedEvent
    └── NodeRunLoopNextEvent
```

**事件字段**:

```python
@dataclass
class NodeRunStartedEvent(GraphNodeEventBase):
    node_id: str
    node_type: NodeType
    node_data: dict
    predecessor_node_id: str | None
    inputs: dict | None
    created_at: float
    
@dataclass
class NodeRunSucceededEvent(GraphNodeEventBase):
    node_id: str
    node_type: NodeType
    outputs: dict | None
    execution_metadata: dict | None
    elapsed_time: float
    finished_at: float
```

**事件流转**:
1. 节点执行 → 生成事件
2. EventManager 收集事件
3. 通知 Layer 钩子
4. 发送到前端 (SSE)


### 1.3 执行流程详解

#### 1.3.1 初始化阶段

```python
# 1. 创建 Graph
graph = Graph.from_config(
    config=workflow_config,
    node_factory=DifyNodeFactory()
)

# 2. 创建 Runtime State
runtime_state = GraphRuntimeState(
    variable_pool=VariablePool(...),
    ready_queue=ReadyQueue(),
    graph_execution=GraphExecution(),
    response_coordinator=ResponseStreamCoordinator()
)

# 3. 创建 Engine
engine = GraphEngine(
    workflow_id=workflow_id,
    graph=graph,
    graph_runtime_state=runtime_state,
    command_channel=InMemoryChannel(),
    config=GraphEngineConfig(...)
)

# 4. 添加 Layers
engine.layer(DebugLoggingLayer())
engine.layer(ExecutionLimitsLayer(max_nodes=100))
```

#### 1.3.2 执行阶段

```
┌─────────────────────────────────────────────────────────┐
│ 1. 初始化                                                │
│    - 将根节点加入 Ready Queue                            │
│    - 发布 GraphRunStartedEvent                          │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│ 2. 调度循环                                              │
│    while not ready_queue.empty():                       │
│        node = ready_queue.get()                         │
│        worker_pool.submit(node)                         │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│ 3. 节点执行 (Worker)                                     │
│    - 发布 NodeRunStartedEvent                           │
│    - 执行 node._run()                                   │
│    - 发布 NodeRunSucceededEvent / NodeRunFailedEvent   │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│ 4. 边处理                                                │
│    - EdgeProcessor 处理出边                             │
│    - 评估条件分支                                        │
│    - 将就绪节点加入 Ready Queue                          │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│ 5. 完成检查                                              │
│    - 所有节点完成?                                       │
│    - 发布 GraphRunSucceededEvent / GraphRunFailedEvent │
└─────────────────────────────────────────────────────────┘
```


#### 1.3.3 并行执行机制

**Worker Pool 动态伸缩**:

```python
class WorkerPool:
    def __init__(self, min_workers=2, max_workers=10):
        self.min_workers = min_workers
        self.max_workers = max_workers
        self.active_workers = min_workers
        
    def scale_up(self):
        """队列积压时扩容"""
        if self.active_workers < self.max_workers:
            self.active_workers += 1
            
    def scale_down(self):
        """空闲时缩容"""
        if self.active_workers > self.min_workers:
            self.active_workers -= 1
```

**并行执行条件**:
1. 节点无依赖关系
2. 所有前置节点已完成
3. Worker Pool 有空闲线程

**示例**:
```
     Start
       │
    ┌──┴──┐
    │     │
  Node1  Node2  ← 并行执行
    │     │
    └──┬──┘
       │
      End
```

### 1.4 命令通道 (Command Channel)

#### 1.4.1 接口定义

```python
class CommandChannel(Protocol):
    """命令通道协议"""
    
    def send_command(self, command: Command):
        """发送命令"""
        pass
    
    def receive_command(self, timeout: float = None) -> Command | None:
        """接收命令"""
        pass
```

#### 1.4.2 实现类型

**InMemoryChannel (内存通道)**:
- 单进程内通信
- 使用 queue.Queue
- 适用于开发和测试

**RedisChannel (Redis 通道)**:
- 跨进程通信
- 使用 Redis Pub/Sub
- 适用于生产环境

#### 1.4.3 命令类型

```python
@dataclass
class AbortCommand:
    """中止命令"""
    reason: str
    
@dataclass
class PauseCommand:
    """暂停命令"""
    reason: PauseReason
    
@dataclass
class UpdateVariablesCommand:
    """更新变量命令"""
    variables: dict[str, Any]
```


### 1.5 Layer 系统

#### 1.5.1 Layer 接口

```python
class GraphEngineLayer(ABC):
    """Layer 基类"""
    
    def on_graph_start(self, event: GraphRunStartedEvent):
        """图开始执行时调用"""
        pass
    
    def on_event(self, event: GraphNodeEventBase):
        """节点事件发生时调用"""
        pass
    
    def on_graph_end(self, event: GraphEngineEvent):
        """图执行结束时调用"""
        pass
```

#### 1.5.2 内置 Layers

**DebugLoggingLayer (调试日志)**:
```python
class DebugLoggingLayer(GraphEngineLayer):
    def __init__(
        self,
        level: str = "DEBUG",
        include_inputs: bool = True,
        include_outputs: bool = True,
        include_process_data: bool = False
    ):
        self.level = level
        self.include_inputs = include_inputs
        self.include_outputs = include_outputs
```

**ExecutionLimitsLayer (执行限制)**:
```python
class ExecutionLimitsLayer(GraphEngineLayer):
    def __init__(
        self,
        max_nodes: int = 100,
        max_execution_time: int = 300
    ):
        self.max_nodes = max_nodes
        self.max_execution_time = max_execution_time
```

**ObservabilityLayer (可观测性)**:
- 集成 OpenTelemetry
- 追踪执行链路
- 记录性能指标

### 1.6 错误处理

#### 1.6.1 错误策略

```python
class ErrorStrategy(StrEnum):
    FAIL_BRANCH = "fail-branch"        # 失败分支
    DEFAULT_VALUE = "default-value"    # 默认值
```

#### 1.6.2 重试机制

```python
@dataclass
class WorkflowRetryConfig:
    enabled: bool
    max_retries: int
    retry_interval: int  # 秒
    retry_on_errors: list[str]  # 错误类型
```

#### 1.6.3 错误传播

```
Node Error → ErrorHandler → 
    ├─ Fail Branch (if configured)
    ├─ Default Value (if configured)
    └─ Propagate to Graph (terminate)
```

## 2. 前端架构

### 2.1 技术栈

- **框架**: Next.js 14 (App Router)
- **UI 库**: React 18
- **状态管理**: Zustand
- **数据获取**: TanStack Query
- **图形编辑**: React Flow
- **样式**: Tailwind CSS
- **类型**: TypeScript 5

### 2.2 目录结构

```
web/app/components/workflow/
├── index.tsx                    # 主入口
├── types.ts                     # 类型定义
├── store.ts                     # Zustand Store
├── hooks/                       # React Hooks
│   ├── use-workflow.ts
│   ├── use-workflow-run.ts
│   └── use-available-blocks.ts
├── nodes/                       # 节点组件
│   ├── _base/                  # 基础组件
│   ├── start/
│   ├── llm/
│   ├── if-else/
│   └── ...
├── panel/                       # 侧边面板
│   ├── chat-variable-panel/
│   ├── env-panel/
│   └── debug-and-preview/
└── run/                         # 执行相关
    ├── index.tsx
    └── tracing.tsx
```


### 2.3 状态管理

#### 2.3.1 Zustand Store 结构

```typescript
interface WorkflowStore {
  // 图数据
  nodes: Node[]
  edges: Edge[]
  viewport: Viewport
  
  // 执行状态
  workflowRunningData: WorkflowRunningData | null
  historyWorkflowData: HistoryWorkflowData | null
  
  // 变量
  environmentVariables: EnvironmentVariable[]
  conversationVariables: ConversationVariable[]
  
  // 操作方法
  setNodes: (nodes: Node[]) => void
  setEdges: (edges: Edge[]) => void
  handleRun: () => Promise<void>
  handleStopRun: () => Promise<void>
  syncWorkflowDraft: () => Promise<void>
}
```

#### 2.3.2 React Query 使用

```typescript
// 获取工作流草稿
const { data: workflowDraft } = useQuery({
  queryKey: ['workflow-draft', appId],
  queryFn: () => fetchWorkflowDraft(`/apps/${appId}/workflows/draft`)
})

// 同步工作流
const syncMutation = useMutation({
  mutationFn: (params) => syncWorkflowDraft({
    url: `/apps/${appId}/workflows/draft`,
    params
  })
})
```

### 2.4 React Flow 集成

#### 2.4.1 自定义节点

```typescript
// 节点类型映射
const nodeTypes = {
  'start': StartNode,
  'llm': LLMNode,
  'if-else': IfElseNode,
  'code': CodeNode,
  // ...
}

// 节点组件
const LLMNode: FC<NodeProps<LLMNodeType>> = ({ id, data }) => {
  return (
    <div className="workflow-node">
      <Handle type="target" position={Position.Left} />
      <div className="node-content">
        {/* 节点内容 */}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  )
}
```

#### 2.4.2 自定义边

```typescript
const edgeTypes = {
  'custom': CustomEdge
}

const CustomEdge: FC<EdgeProps> = ({ 
  id, 
  sourceX, 
  sourceY, 
  targetX, 
  targetY,
  data 
}) => {
  const edgePath = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY
  })
  
  return (
    <g>
      <path d={edgePath} className="edge-path" />
      {data._waitingRun && <circle className="edge-animation" />}
    </g>
  )
}
```

### 2.5 实时通信

#### 2.5.1 SSE (Server-Sent Events)

```typescript
const useWorkflowRun = () => {
  const [eventSource, setEventSource] = useState<EventSource | null>(null)
  
  const handleRun = async () => {
    const response = await fetch('/workflows/run', {
      method: 'POST',
      body: JSON.stringify(inputs)
    })
    
    const { task_id } = await response.json()
    
    // 建立 SSE 连接
    const es = new EventSource(`/workflows/tasks/${task_id}/stream`)
    
    es.addEventListener('node_started', (e) => {
      const event = JSON.parse(e.data)
      updateNodeStatus(event.node_id, 'running')
    })
    
    es.addEventListener('node_finished', (e) => {
      const event = JSON.parse(e.data)
      updateNodeStatus(event.node_id, 'succeeded')
    })
    
    setEventSource(es)
  }
  
  return { handleRun }
}
```

#### 2.5.2 事件处理

```typescript
// 事件类型
type WorkflowEvent = 
  | NodeRunStartedEvent
  | NodeRunSucceededEvent
  | NodeRunFailedEvent
  | GraphRunCompletedEvent

// 事件处理器
const handleWorkflowEvent = (event: WorkflowEvent) => {
  switch (event.type) {
    case 'node_started':
      updateNodeRunningStatus(event.node_id, 'running')
      break
    case 'node_finished':
      updateNodeRunningStatus(event.node_id, 'succeeded')
      updateNodeOutputs(event.node_id, event.outputs)
      break
    case 'workflow_finished':
      setWorkflowStatus('succeeded')
      break
  }
}
```

## 3. 数据模型

### 3.1 数据库模型

#### 3.1.1 Workflow 表

```python
class Workflow(Base):
    id = Column(StringUUID, primary_key=True)
    tenant_id = Column(StringUUID, nullable=False)
    app_id = Column(StringUUID, nullable=False)
    type = Column(String(255), nullable=False)  # workflow/chat/rag-pipeline
    version = Column(String(255), nullable=False)
    graph = Column(LongText)  # JSON 格式的图定义
    features = Column(LongText)  # JSON 格式的特性配置
    created_by = Column(StringUUID, nullable=False)
    created_at = Column(DateTime, default=naive_utc_now)
    updated_by = Column(StringUUID)
    updated_at = Column(DateTime, onupdate=naive_utc_now)
```

#### 3.1.2 WorkflowRun 表

```python
class WorkflowRun(Base):
    id = Column(StringUUID, primary_key=True)
    tenant_id = Column(StringUUID, nullable=False)
    app_id = Column(StringUUID, nullable=False)
    workflow_id = Column(StringUUID, nullable=False)
    status = Column(String(255), nullable=False)
    inputs = Column(LongText)
    outputs = Column(LongText)
    error = Column(Text)
    elapsed_time = Column(Float, default=0)
    total_tokens = Column(Integer, default=0)
    created_at = Column(DateTime, default=naive_utc_now)
    finished_at = Column(DateTime)
```

### 3.2 内存模型

#### 3.2.1 Node 数据结构

```typescript
interface Node<T = {}> {
  id: string
  type: BlockEnum
  position: { x: number, y: number }
  data: CommonNodeType<T>
}

interface CommonNodeType<T = {}> {
  title: string
  desc: string
  type: BlockEnum
  
  // 运行时状态
  _runningStatus?: NodeRunningStatus
  _connectedSourceHandleIds?: string[]
  _connectedTargetHandleIds?: string[]
  
  // 错误处理
  error_strategy?: ErrorHandleTypeEnum
  retry_config?: WorkflowRetryConfig
  default_value?: DefaultValueForm[]
  
  // 节点特定数据
  ...T
}
```

#### 3.2.2 Edge 数据结构

```typescript
interface Edge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: string
  type?: string
  data?: CommonEdgeType
}

interface CommonEdgeType {
  sourceType: BlockEnum
  targetType: BlockEnum
  _sourceRunningStatus?: NodeRunningStatus
  _targetRunningStatus?: NodeRunningStatus
  _waitingRun?: boolean
  isInIteration?: boolean
  iteration_id?: string
}
```

## 4. API 接口

### 4.1 工作流管理

```
GET    /apps/{app_id}/workflows/draft          # 获取草稿
POST   /apps/{app_id}/workflows/draft          # 同步草稿
GET    /apps/{app_id}/workflows/published      # 获取已发布版本
POST   /apps/{app_id}/workflows/publish        # 发布工作流
```

### 4.2 工作流执行

```
POST   /workflows/run                          # 运行工作流
GET    /workflows/tasks/{task_id}/stream       # SSE 事件流
POST   /workflows/tasks/{task_id}/stop         # 停止执行
```

### 4.3 节点调试

```
POST   /apps/{app_id}/workflows/draft/nodes/{node_id}/run  # 单节点运行
```

## 5. 性能优化

### 5.1 后端优化

- Worker Pool 动态伸缩
- Redis 缓存工作流定义
- 数据库连接池
- 异步任务队列 (Celery)

### 5.2 前端优化

- React Flow 虚拟化渲染
- 节点懒加载
- 防抖和节流
- Memo 和 useMemo 优化

## 6. 安全性

### 6.1 认证授权

- JWT Token 认证
- 租户隔离
- 权限验证

### 6.2 数据安全

- 敏感变量加密
- SQL 注入防护
- XSS 防护

### 6.3 执行安全

- 代码沙箱
- 资源限制
- 超时控制
