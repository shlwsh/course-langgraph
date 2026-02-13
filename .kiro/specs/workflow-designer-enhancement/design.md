# 设计文档

## 概述

本文档描述工作流设计器优化增强功能的技术设计方案。该功能旨在提升现有 Vue Flow 工作流设计器的功能完整性和用户体验，使其与 Dify Workflow 的 DSL 规范保持兼容，并增强状态管理、节点交互、验证系统等核心功能。

### 设计目标

1. **DSL 规范兼容**: 完全兼容 Dify Workflow DSL 规范，支持 30+ 种节点类型
2. **状态管理优化**: 采用模块化 Slice 架构，提升代码可维护性
3. **交互体验增强**: 实现辅助线对齐、智能连接验证等交互功能
4. **稳定性保障**: 完善验证系统、错误处理和历史记录功能
5. **性能优化**: 使用防抖、懒加载等技术提升性能

### 技术栈

- **前端框架**: Vue 3 + TypeScript
- **图形引擎**: Vue Flow 1.x
- **状态管理**: Pinia (替代 Zustand，更适合 Vue 生态)
- **不可变更新**: Immer
- **UI 组件**: Element Plus
- **构建工具**: Vite

## 架构设计

### 整体架构

```

```

┌─────────────────────────────────────────────────────────┐
│ WorkflowDesigner.vue │
│ (主组件容器) │
├─────────────────────────────────────────────────────────┤
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ │
│ │ Toolbar │ │ NodePanel │ │ ConfigPanel │ │
│ │ (工具栏) │ │ (节点面板) │ │ (配置面板) │ │
│ └──────────────┘ └──────────────┘ └──────────────┘ │
│ ┌─────────────────────────────────────────────────┐ │
│ │ VueFlow Canvas (画布) │ │
│ │ ┌──────────┐ ┌──────────┐ ┌──────────┐ │ │
│ │ │CustomNode│ │CustomNode│ │CustomNode│ │ │
│ │ └──────────┘ └──────────┘ └──────────┘ │ │
│ └─────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
│
▼
┌─────────────────────────────────────────────────────────┐
│ Pinia Store (状态管理) │
├─────────────────────────────────────────────────────────┤
│ • workflowStore - 工作流主状态 │
│ • nodeStore - 节点管理 │
│ • edgeStore - 边管理 │
│ • historyStore - 历史记录 │
│ • variableStore - 变量管理 │
│ • validationStore - 验证状态 │
└─────────────────────────────────────────────────────────┘
│
▼
┌─────────────────────────────────────────────────────────┐
│ Utils & Services │
├─────────────────────────────────────────────────────────┤
│ • DSL Parser/Serializer - DSL 解析和序列化 │
│ • Validator - 验证器 │
│ • Cycle Detector - 循环检测 │
│ • Variable Resolver - 变量解析 │
│ • Draft Manager - 草稿管理 │
└─────────────────────────────────────────────────────────┘

```

### 模块划分

#### 1. 组件层 (Components)
```

- **WorkflowDesigner.vue**: 主容器组件，协调各子组件
- **CustomNode.vue**: 自定义节点组件，支持所有节点类型
- **NodeConfigPanel/**: 节点配置面板组件目录
  - InputNodeConfig.vue
  - LLMNodeConfig.vue
  - IfElseNodeConfig.vue
  - ... (其他节点类型配置组件)
- **VariableSelector.vue**: 变量选择器组件
- **HelpLine.vue**: 辅助对齐线组件

#### 2. 状态管理层 (Stores)

使用 Pinia 实现模块化状态管理：

```typescript
// stores/workflow/index.ts
export const useWorkflowStore = defineStore("workflow", {
  state: () => ({
    nodes: [] as WorkflowNode[],
    edges: [] as WorkflowEdge[],
    viewport: { x: 0, y: 0, zoom: 1 },
    selectedNodeId: null as string | null,
    isRunning: false,
    runningData: null as WorkflowRunningData | null,
  }),
  actions: {
    // 工作流操作方法
  },
});
```

#### 3. 工具层 (Utils)

- **workflow-dsl-parser.ts**: DSL 解析器
- **workflow-dsl-serializer.ts**: DSL 序列化器
- **workflow-validator-enhanced.ts**: 增强验证器
- **cycle-detector.ts**: 循环依赖检测
- **variable-resolver.ts**: 变量解析和引用
- **draft-manager.ts**: 草稿自动保存

## 组件和接口

### DSL 类型扩展

基于 Dify DSL 规范扩展现有类型定义：

```typescript
// types/workflow-dsl-enhanced.ts

/**
 * 节点类型枚举 (扩展)
 */
export enum BlockEnum {
  // 基础节点
  Start = "start",
  End = "end",
  Answer = "answer",
  Input = "input",
  Output = "output",

  // AI 节点
  LLM = "llm",
  Agent = "agent",
  ParameterExtractor = "parameter-extractor",

  // 逻辑节点
  IfElse = "if-else",
  QuestionClassifier = "question-classifier",
  Condition = "condition",

  // 数据处理
  Code = "code",
  Script = "script",
  TemplateTransform = "template-transform",
  Transform = "transform",
  VariableAssigner = "variable-assigner",
  VariableAggregator = "variable-aggregator",

  // 外部集成
  HttpRequest = "http-request",
  Api = "api",
  Tool = "tool",
  KnowledgeRetrieval = "knowledge-retrieval",

  // 流程控制
  Iteration = "iteration",
  Loop = "loop",
  Parallel = "parallel",

  // 数据库
  Database = "database",

  // 技能
  Skill = "skill",
}
```

/\*\*

- 通用节点数据类型
  \*/
  export interface CommonNodeType<T = any> {
  // 基础信息
  title: string
  desc?: string
  type: BlockEnum

// 错误处理
error_strategy?: ErrorHandleTypeEnum
retry_config?: RetryConfig
default_value?: DefaultValueForm[]

// 运行时状态 (前端使用，不持久化)
\_runningStatus?: NodeRunningStatus
\_connectedSourceHandleIds?: string[]
\_connectedTargetHandleIds?: string[]
\_isSingleRun?: boolean
\_isCandidate?: boolean

// 嵌套信息
isInIteration?: boolean
iteration_id?: string
isInLoop?: boolean
loop_id?: string

// 节点特定数据
[key: string]: any
}

/\*\*

- 错误处理策略
  \*/
  export enum ErrorHandleTypeEnum {
  Terminated = 'terminated',
  ContinueOnError = 'continue-on-error',
  FailBranch = 'fail-branch',
  DefaultValue = 'default-value'
  }

/\*\*

- 重试配置
  \*/
  export interface RetryConfig {
  enabled: boolean
  max_retries: number
  retry_interval: number
  retry_on_errors?: string[]
  }

/\*\*

- 变量类型
  \*/
  export enum VarType {
  String = 'string',
  Number = 'number',
  Integer = 'integer',
  Boolean = 'boolean',
  Object = 'object',
  Array = 'array',
  ArrayString = 'array[string]',
  ArrayNumber = 'array[number]',
  ArrayObject = 'array[object]',
  ArrayFile = 'array[file]',
  File = 'file',
  Secret = 'secret',
  Any = 'any'
  }

/\*\*

- 变量选择器 (数组格式)
  \*/
  export type ValueSelector = string[]

/\*\*

- 变量定义
  \*/
  export interface Variable {
  variable: string
  value_type: VarType
  value?: any
  description?: string
  }

````

### 状态管理接口

```typescript
// stores/workflow/types.ts

/**
 * 工作流状态
 */
export interface WorkflowState {
  // 基础数据
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  viewport: Viewport

  // 选择状态
  selectedNodeId: string | null
  selectedEdgeId: string | null

  // 运行状态
  isRunning: boolean
  runningData: WorkflowRunningData | null

  // 编辑状态
  isDirty: boolean
  isReadOnly: boolean
}
````

/\*\*

- 历史记录状态
  \*/
  export interface HistoryState {
  past: HistorySnapshot[]
  future: HistorySnapshot[]
  currentIndex: number
  maxSize: number
  }

/\*\*

- 历史快照
  \*/
  export interface HistorySnapshot {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  timestamp: number
  action: HistoryAction
  }

/\*\*

- 历史操作类型
  \*/
  export enum HistoryAction {
  NodeAdd = 'node_add',
  NodeDelete = 'node_delete',
  NodeChange = 'node_change',
  NodeMove = 'node_move',
  EdgeAdd = 'edge_add',
  EdgeDelete = 'edge_delete',
  Paste = 'paste'
  }

/\*\*

- 变量状态
  \*/
  export interface VariableState {
  environmentVariables: Variable[]
  conversationVariables: Variable[]
  systemVariables: Variable[]
  }

````

## 数据模型

### 节点配置模型

#### LLM 节点配置

```typescript
export interface LLMNodeConfig {
  model: {
    provider: string
    name: string
    mode: 'chat' | 'completion'
    completion_params: {
      temperature?: number
      max_tokens?: number
      top_p?: number
      frequency_penalty?: number
      presence_penalty?: number
    }
  }
  prompt_template: Array<{
    role: 'system' | 'user' | 'assistant'
    text: string
  }>
  memory?: {
    role_prefix?: {
      user: string
      assistant: string
    }
    window?: {
      enabled: boolean
      size: number
    }
  }
  context?: {
    enabled: boolean
    variable_selector: ValueSelector[]
  }
  vision?: {
    enabled: boolean
    configs?: {
      variable_selector: ValueSelector[]
      detail: 'low' | 'high' | 'auto'
    }
  }
}
````

#### IfElse 节点配置

```typescript
export interface IfElseNodeConfig {
  logical_operator: "and" | "or";
  conditions: Array<{
    id: string;
    variable_selector: ValueSelector;
    comparison_operator: ComparisonOperator;
    value: any;
  }>;
  cases: Array<{
    case_id: string;
    logical_operator: "and" | "or";
    conditions: any[];
  }>;
}

export type ComparisonOperator =
  | "is"
  | "is not"
  | "contains"
  | "not contains"
  | "start with"
  | "end with"
  | "is empty"
  | "is not empty"
  | "="
  | "≠"
  | ">"
  | "<"
  | "≥"
  | "≤";
```

#### Iteration 节点配置

```typescript
export interface IterationNodeConfig {
  iterator_selector: ValueSelector;
  output_selector: ValueSelector;
  output_type: "string" | "array";
  is_parallel: boolean;
  parallel_nums: number;
  error_handle_mode: "terminated" | "continue" | "remove_abnormal_output";
  _children?: Array<{
    nodeId: string;
    nodeType: string;
  }>;
}
```

### 变量引用模型

```typescript
/**
 * 变量引用解析器
 */
export class VariableReferenceParser {
  /**
   * 解析文本中的变量引用
   * @param text 包含变量引用的文本
   * @returns 解析后的变量引用列表
   */
  static parse(text: string): VariableReference[] {
    const regex = /\{\{#([^#]+)#\}\}/g;
    const references: VariableReference[] = [];
    let match;

    while ((match = regex.exec(text)) !== null) {
      const path = match[1].split(".");
      references.push({
        raw: match[0],
        selector: path,
        start: match.index,
        end: match.index + match[0].length,
      });
    }

    return references;
  }

  /**
   * 替换文本中的变量引用
   * @param text 原始文本
   * @param values 变量值映射
   * @returns 替换后的文本
   */
  static replace(text: string, values: Map<string, any>): string {
    return text.replace(/\{\{#([^#]+)#\}\}/g, (match, path) => {
      const value = values.get(path);
      return value !== undefined ? String(value) : match;
    });
  }
}
```

## 核心功能设计

### 1. DSL 解析和序列化

#### DSL 解析器

```typescript
/**
 * DSL 解析器
 * 负责将 Dify DSL JSON 转换为 VueFlow 可用的节点和边
 */
export class WorkflowDSLParser {
  /**
   * 解析工作流 DSL
   */
  static parse(dsl: WorkflowDSL): ParseResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationError[] = [];

    // 1. 验证 DSL 结构
    const validation = validateWorkflowDSL(dsl);
    if (!validation.valid) {
      return { success: false, errors: validation.errors };
    }

    // 2. 转换节点
    const nodes = this.parseNodes(dsl.nodes, errors);

    // 3. 转换边
    const edges = this.parseEdges(dsl.edges, nodes, errors);

    // 4. 预处理（处理 Iteration/Loop 子节点）
    const { nodes: processedNodes, edges: processedEdges } = this.preprocess(
      nodes,
      edges,
    );

    return {
      success: errors.length === 0,
      nodes: processedNodes,
      edges: processedEdges,
      errors,
      warnings,
    };
  }

  /**
   * 预处理节点和边
   * 处理 Iteration 和 Loop 节点的子节点创建
   */
  private static preprocess(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
    const newNodes = [...nodes];
    const newEdges = [...edges];

    // 查找 Iteration 和 Loop 节点
    const iterationNodes = nodes.filter((n) => n.type === "iteration");
    const loopNodes = nodes.filter((n) => n.type === "loop");

    // 为每个 Iteration 节点创建 IterationStart 子节点
    for (const iterNode of iterationNodes) {
      const startNode = this.createIterationStartNode(iterNode);
      newNodes.push(startNode);

      // 创建连接边
      newEdges.push({
        id: `${iterNode.id}-start`,
        source: iterNode.id,
        target: startNode.id,
        type: "default",
      });
    }

    // 为每个 Loop 节点创建 LoopStart 子节点
    for (const loopNode of loopNodes) {
      const startNode = this.createLoopStartNode(loopNode);
      newNodes.push(startNode);

      newEdges.push({
        id: `${loopNode.id}-start`,
        source: loopNode.id,
        target: startNode.id,
        type: "default",
      });
    }

    return { nodes: newNodes, edges: newEdges };
  }
}
```

#### DSL 序列化器

```typescript
/**
 * DSL 序列化器
 * 负责将 VueFlow 节点和边转换为 Dify DSL JSON
 */
export class WorkflowDSLSerializer {
  /**
   * 序列化工作流为 DSL
   */
  static serialize(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
    variables?: Record<string, any>,
  ): WorkflowDSL {
    // 过滤掉自动生成的子节点（IterationStart, LoopStart）
    const mainNodes = nodes.filter(
      (n) =>
        !n.data.isAutoGenerated &&
        n.type !== "iteration-start" &&
        n.type !== "loop-start",
    );

    // 转换节点为 DSL 格式
    const dslNodes = mainNodes.map((node) => ({
      id: node.id,
      type: node.type,
      label: node.data.label,
      position: node.position,
      config: node.data.config,
      // 保留嵌套信息
      isInIteration: node.data.isInIteration,
      iteration_id: node.data.iteration_id,
      isInLoop: node.data.isInLoop,
      loop_id: node.data.loop_id,
    }));

    // 转换边为 DSL 格式
    const dslEdges = edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      type: edge.type || "data",
      label: edge.label,
    }));

    return {
      version: "1.0",
      source: "workflow",
      variables: variables || {},
      nodes: dslNodes,
      edges: dslEdges,
    };
  }
}
```

### 2. 循环检测系统

```typescript
/**
 * 循环检测器
 * 使用 DFS 和颜色标记算法检测有向图中的环
 */
export class CycleDetector {
  private static readonly WHITE = "WHITE"; // 未访问
  private static readonly GRAY = "GRAY"; // 访问中
  private static readonly BLACK = "BLACK"; // 已完成

  /**
   * 检测工作流中的循环依赖
   * @returns 循环路径数组，如果没有循环则返回空数组
   */
  static detect(nodes: WorkflowNode[], edges: WorkflowEdge[]): string[][] {
    // 构建邻接表
    const adjacencyList = this.buildAdjacencyList(nodes, edges);

    const cycles: string[][] = [];
    const colors = new Map<string, string>();
    const path: string[] = [];

    // 初始化所有节点为白色
    for (const node of nodes) {
      colors.set(node.id, this.WHITE);
    }

    // DFS 遍历
    for (const node of nodes) {
      if (colors.get(node.id) === this.WHITE) {
        this.dfs(node.id, adjacencyList, colors, path, cycles);
      }
    }

    return cycles;
  }

  private static dfs(
    nodeId: string,
    adjacencyList: Map<string, string[]>,
    colors: Map<string, string>,
    path: string[],
    cycles: string[][],
  ): void {
    colors.set(nodeId, this.GRAY);
    path.push(nodeId);

    const neighbors = adjacencyList.get(nodeId) || [];
    for (const neighbor of neighbors) {
      const color = colors.get(neighbor);

      if (color === this.WHITE) {
        this.dfs(neighbor, adjacencyList, colors, path, cycles);
      } else if (color === this.GRAY) {
        // 发现环
        const cycleStart = path.indexOf(neighbor);
        const cycle = [...path.slice(cycleStart), neighbor];
        cycles.push(cycle);
      }
    }

    colors.set(nodeId, this.BLACK);
    path.pop();
  }

  private static buildAdjacencyList(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): Map<string, string[]> {
    const adjacencyList = new Map<string, string[]>();

    for (const node of nodes) {
      adjacencyList.set(node.id, []);
    }

    for (const edge of edges) {
      const neighbors = adjacencyList.get(edge.source) || [];
      neighbors.push(edge.target);
      adjacencyList.set(edge.source, neighbors);
    }

    return adjacencyList;
  }
}
```

### 3. 连接验证系统

```typescript
/**
 * 连接验证器
 * 验证节点连接的合法性
 */
export class ConnectionValidator {
  /**
   * 验证连接是否有效
   */
  static validate(
    sourceNode: WorkflowNode,
    targetNode: WorkflowNode,
    sourceHandle?: string,
    targetHandle?: string,
    existingEdges?: WorkflowEdge[],
  ): ValidationResult {
    const errors: ValidationError[] = [];

    // 1. 检查输出节点不能有出边
    if (sourceNode.type === "output" || sourceNode.type === "end") {
      errors.push({
        type: "error",
        code: "OUTPUT_NO_OUTGOING",
        message: "输出节点不能有出边",
        nodeId: sourceNode.id,
      });
    }

    // 2. 检查输入节点不能有入边
    if (targetNode.type === "input" || targetNode.type === "start") {
      errors.push({
        type: "error",
        code: "INPUT_NO_INCOMING",
        message: "输入节点不能有入边",
        nodeId: targetNode.id,
      });
    }

    // 3. 检查端口类型兼容性
    if (sourceHandle && targetHandle) {
      const sourcePort = sourceNode.data.outputs?.find(
        (p) => p.id === sourceHandle,
      );
      const targetPort = targetNode.data.inputs?.find(
        (p) => p.id === targetHandle,
      );

      if (sourcePort && targetPort) {
        if (!this.isTypeCompatible(sourcePort.type, targetPort.type)) {
          errors.push({
            type: "error",
            code: "TYPE_MISMATCH",
            message: `端口类型不匹配: ${sourcePort.type} -> ${targetPort.type}`,
            nodeId: sourceNode.id,
          });
        }
      }
    }

    // 4. 检查是否会形成循环
    if (existingEdges) {
      const tempEdges = [
        ...existingEdges,
        {
          id: "temp",
          source: sourceNode.id,
          target: targetNode.id,
        },
      ];

      const allNodes = this.getAllNodes(sourceNode, targetNode, existingEdges);
      const cycles = CycleDetector.detect(allNodes, tempEdges);

      if (cycles.length > 0) {
        errors.push({
          type: "error",
          code: "CIRCULAR_DEPENDENCY",
          message: "此连接会形成循环依赖",
          suggestion: "移除循环中的某条连接，或使用循环节点",
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings: [],
    };
  }

  /**
   * 检查类型兼容性
   */
  private static isTypeCompatible(
    sourceType: string,
    targetType: string,
  ): boolean {
    // any 类型可以连接到任何类型
    if (sourceType === "any" || targetType === "any") {
      return true;
    }

    // 相同类型可以连接
    if (sourceType === targetType) {
      return true;
    }

    // 数字可以转换为字符串
    if (sourceType === "number" && targetType === "string") {
      return true;
    }

    // 数组类型兼容性
    if (sourceType.startsWith("array") && targetType === "array") {
      return true;
    }

    return false;
  }
}
```

### 4. 辅助线对齐系统

```typescript
/**
 * 辅助线管理器
 * 在拖拽节点时显示对齐辅助线
 */
export class HelpLineManager {
  private static readonly THRESHOLD = 5; // 对齐容差（像素）
  private static readonly ENTRY_NODE_OFFSET = { x: 0, y: 21 }; // 入口节点偏移

  /**
   * 计算辅助线
   * @param draggingNode 正在拖拽的节点
   * @param otherNodes 其他节点
   * @returns 辅助线数组
   */
  static calculateHelpLines(
    draggingNode: WorkflowNode,
    otherNodes: WorkflowNode[],
  ): HelpLine[] {
    const helpLines: HelpLine[] = [];
    const draggingRect = this.getNodeRect(draggingNode);

    for (const otherNode of otherNodes) {
      if (otherNode.id === draggingNode.id) continue;

      const otherRect = this.getNodeRect(otherNode);

      // 检查水平对齐（Y 轴）
      const horizontalLines = this.checkHorizontalAlignment(
        draggingRect,
        otherRect,
      );
      helpLines.push(...horizontalLines);

      // 检查垂直对齐（X 轴）
      const verticalLines = this.checkVerticalAlignment(
        draggingRect,
        otherRect,
      );
      helpLines.push(...verticalLines);
    }

    return helpLines;
  }

  /**
   * 检查水平对齐
   */
  private static checkHorizontalAlignment(
    draggingRect: Rect,
    otherRect: Rect,
  ): HelpLine[] {
    const lines: HelpLine[] = [];

    // 顶部对齐
    if (Math.abs(draggingRect.top - otherRect.top) < this.THRESHOLD) {
      lines.push({
        type: "horizontal",
        position: otherRect.top,
        start: Math.min(draggingRect.left, otherRect.left),
        end: Math.max(draggingRect.right, otherRect.right),
      });
    }

    // 中心对齐
    if (Math.abs(draggingRect.centerY - otherRect.centerY) < this.THRESHOLD) {
      lines.push({
        type: "horizontal",
        position: otherRect.centerY,
        start: Math.min(draggingRect.left, otherRect.left),
        end: Math.max(draggingRect.right, otherRect.right),
      });
    }

    // 底部对齐
    if (Math.abs(draggingRect.bottom - otherRect.bottom) < this.THRESHOLD) {
      lines.push({
        type: "horizontal",
        position: otherRect.bottom,
        start: Math.min(draggingRect.left, otherRect.left),
        end: Math.max(draggingRect.right, otherRect.right),
      });
    }

    return lines;
  }

  /**
   * 检查垂直对齐
   */
  private static checkVerticalAlignment(
    draggingRect: Rect,
    otherRect: Rect,
  ): HelpLine[] {
    const lines: HelpLine[] = [];

    // 左边对齐
    if (Math.abs(draggingRect.left - otherRect.left) < this.THRESHOLD) {
      lines.push({
        type: "vertical",
        position: otherRect.left,
        start: Math.min(draggingRect.top, otherRect.top),
        end: Math.max(draggingRect.bottom, otherRect.bottom),
      });
    }

    // 中心对齐
    if (Math.abs(draggingRect.centerX - otherRect.centerX) < this.THRESHOLD) {
      lines.push({
        type: "vertical",
        position: otherRect.centerX,
        start: Math.min(draggingRect.top, otherRect.top),
        end: Math.max(draggingRect.bottom, otherRect.bottom),
      });
    }

    // 右边对齐
    if (Math.abs(draggingRect.right - otherRect.right) < this.THRESHOLD) {
      lines.push({
        type: "vertical",
        position: otherRect.right,
        start: Math.min(draggingRect.top, otherRect.top),
        end: Math.max(draggingRect.bottom, otherRect.bottom),
      });
    }

    return lines;
  }

  /**
   * 获取节点矩形
   */
  private static getNodeRect(node: WorkflowNode): Rect {
    const width = node.width || 200;
    const height = node.height || 100;

    // 如果是入口节点，补偿偏移量
    const offset = this.isEntryNode(node)
      ? this.ENTRY_NODE_OFFSET
      : { x: 0, y: 0 };

    return {
      left: node.position.x + offset.x,
      top: node.position.y + offset.y,
      right: node.position.x + width + offset.x,
      bottom: node.position.y + height + offset.y,
      centerX: node.position.x + width / 2 + offset.x,
      centerY: node.position.y + height / 2 + offset.y,
    };
  }

  private static isEntryNode(node: WorkflowNode): boolean {
    return ["start", "input", "trigger-webhook", "trigger-schedule"].includes(
      node.type,
    );
  }
}

interface HelpLine {
  type: "horizontal" | "vertical";
  position: number;
  start: number;
  end: number;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  centerX: number;
  centerY: number;
}
```

### 5. 历史记录系统

```typescript
/**
 * 历史记录管理器
 * 使用 Pinia 和 Immer 实现撤销/重做功能
 */
export const useHistoryStore = defineStore("history", {
  state: (): HistoryState => ({
    past: [],
    future: [],
    currentIndex: -1,
    maxSize: 50,
  }),

  getters: {
    canUndo: (state) => state.currentIndex > 0,
    canRedo: (state) => state.currentIndex < state.past.length - 1,
  },

  actions: {
    /**
     * 保存历史快照（防抖 500ms）
     */
    saveSnapshot: debounce(function (
      this: any,
      nodes: WorkflowNode[],
      edges: WorkflowEdge[],
      action: HistoryAction,
    ) {
      // 删除当前索引之后的历史
      this.past = this.past.slice(0, this.currentIndex + 1);
      this.future = [];

      // 深度克隆数据
      const snapshot: HistorySnapshot = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        edges: JSON.parse(JSON.stringify(edges)),
        timestamp: Date.now(),
        action,
      };

      // 检查是否与上一个快照相同（避免重复）
      if (this.past.length > 0) {
        const lastSnapshot = this.past[this.past.length - 1];
        if (
          isEqual(lastSnapshot.nodes, snapshot.nodes) &&
          isEqual(lastSnapshot.edges, snapshot.edges)
        ) {
          return;
        }
      }

      // 添加新快照
      this.past.push(snapshot);
      this.currentIndex = this.past.length - 1;

      // 限制历史记录数量
      if (this.past.length > this.maxSize) {
        this.past.shift();
        this.currentIndex--;
      }

      console.log("历史快照已保存", {
        action,
        index: this.currentIndex,
        total: this.past.length,
      });
    }, 500),

    /**
     * 撤销
     */
    undo() {
      if (!this.canUndo) return null;

      this.currentIndex--;
      const snapshot = this.past[this.currentIndex];

      console.log("执行撤销", {
        action: snapshot.action,
        index: this.currentIndex,
      });

      return {
        nodes: JSON.parse(JSON.stringify(snapshot.nodes)),
        edges: JSON.parse(JSON.stringify(snapshot.edges)),
      };
    },

    /**
     * 重做
     */
    redo() {
      if (!this.canRedo) return null;

      this.currentIndex++;
      const snapshot = this.past[this.currentIndex];

      console.log("执行重做", {
        action: snapshot.action,
        index: this.currentIndex,
      });

      return {
        nodes: JSON.parse(JSON.stringify(snapshot.nodes)),
        edges: JSON.parse(JSON.stringify(snapshot.edges)),
      };
    },

    /**
     * 清空历史
     */
    clear() {
      this.past = [];
      this.future = [];
      this.currentIndex = -1;
    },
  },
});
```

### 6. 草稿同步系统

```typescript
/**
 * 草稿管理器
 * 自动保存工作流草稿到 localStorage
 */
export class DraftManager {
  private static readonly DRAFT_KEY_PREFIX = "workflow_draft_";
  private static readonly EXPIRY_MS = 24 * 60 * 60 * 1000; // 24小时

  /**
   * 保存草稿（防抖 500ms）
   */
  static saveDraft = debounce((skillId: string, workflow: WorkflowDSL) => {
    try {
      const key = `${this.DRAFT_KEY_PREFIX}${skillId}`;
      const draft = {
        content: workflow,
        timestamp: Date.now(),
      };

      localStorage.setItem(key, JSON.stringify(draft));

      console.log("草稿已保存", {
        skillId,
        nodesCount: workflow.nodes.length,
        edgesCount: workflow.edges.length,
      });
    } catch (error: any) {
      console.error("保存草稿失败", error);
    }
  }, 500);

  /**
   * 加载草稿
   */
  static loadDraft(skillId: string): WorkflowDSL | null {
    try {
      const key = `${this.DRAFT_KEY_PREFIX}${skillId}`;
      const draftStr = localStorage.getItem(key);

      if (!draftStr) {
        return null;
      }

      const draft = JSON.parse(draftStr);

      // 检查是否过期
      if (Date.now() - draft.timestamp > this.EXPIRY_MS) {
        console.log("草稿已过期，自动删除", { skillId });
        localStorage.removeItem(key);
        return null;
      }

      console.log("草稿已加载", {
        skillId,
        age: Math.floor((Date.now() - draft.timestamp) / 1000 / 60) + "分钟",
      });

      return draft.content;
    } catch (error: any) {
      console.error("加载草稿失败", error);
      return null;
    }
  }

  /**
   * 清除草稿
   */
  static clearDraft(skillId: string): void {
    try {
      const key = `${this.DRAFT_KEY_PREFIX}${skillId}`;
      localStorage.removeItem(key);
      console.log("草稿已清除", { skillId });
    } catch (error: any) {
      console.error("清除草稿失败", error);
    }
  }

  /**
   * 清理所有过期草稿
   */
  static cleanupExpiredDrafts(): void {
    try {
      const now = Date.now();
      const keysToRemove: string[] = [];

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);

        if (key && key.startsWith(this.DRAFT_KEY_PREFIX)) {
          try {
            const draftStr = localStorage.getItem(key);
            if (draftStr) {
              const draft = JSON.parse(draftStr);

              if (now - draft.timestamp > this.EXPIRY_MS) {
                keysToRemove.push(key);
              }
            }
          } catch {
            keysToRemove.push(key);
          }
        }
      }

      keysToRemove.forEach((key) => localStorage.removeItem(key));

      if (keysToRemove.length > 0) {
        console.log("已清理过期草稿", { count: keysToRemove.length });
      }
    } catch (error: any) {
      console.error("清理过期草稿失败", error);
    }
  }
}
```

## 错误处理

### 错误处理策略

```typescript
/**
 * 错误处理配置
 */
export interface ErrorHandlingConfig {
  strategy: ErrorHandleTypeEnum;
  retryConfig?: RetryConfig;
  defaultValue?: any;
  failBranch?: string; // 失败分支节点 ID
}

/**
 * 错误处理器
 */
export class ErrorHandler {
  /**
   * 处理节点执行错误
   */
  static async handleNodeError(
    node: WorkflowNode,
    error: Error,
    config: ErrorHandlingConfig,
  ): Promise<ErrorHandlingResult> {
    console.error("节点执行失败", {
      nodeId: node.id,
      nodeType: node.type,
      error: error.message,
      strategy: config.strategy,
    });

    switch (config.strategy) {
      case ErrorHandleTypeEnum.Terminated:
        return {
          action: "terminate",
          message: `节点 ${node.data.label} 执行失败: ${error.message}`,
        };

      case ErrorHandleTypeEnum.ContinueOnError:
        return {
          action: "continue",
          output: null,
          message: `节点 ${node.data.label} 执行失败，继续执行`,
        };

      case ErrorHandleTypeEnum.FailBranch:
        return {
          action: "branch",
          branchNodeId: config.failBranch,
          message: `节点 ${node.data.label} 执行失败，转到失败分支`,
        };

      case ErrorHandleTypeEnum.DefaultValue:
        return {
          action: "default",
          output: config.defaultValue,
          message: `节点 ${node.data.label} 执行失败，使用默认值`,
        };

      default:
        return {
          action: "terminate",
          message: `未知错误处理策略: ${config.strategy}`,
        };
    }
  }

  /**
   * 重试执行
   */
  static async retryExecution<T>(
    fn: () => Promise<T>,
    config: RetryConfig,
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= config.max_retries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        lastError = error;

        // 检查是否应该重试此错误
        if (
          config.retry_on_errors &&
          !config.retry_on_errors.includes(error.code)
        ) {
          throw error;
        }

        if (attempt < config.max_retries) {
          const delay = config.retry_interval * Math.pow(2, attempt);
          console.log("重试执行", {
            attempt: attempt + 1,
            maxRetries: config.max_retries,
            delay,
          });
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError;
  }
}
```

## 测试策略

### 单元测试和属性测试的平衡

本项目采用双重测试策略：

- **单元测试**: 用于验证特定示例、边界情况和错误条件
- **属性测试**: 用于验证通用属性在所有输入下的正确性

两者互补，共同保证代码质量。

### 属性测试配置

使用 `fast-check` 库进行属性测试：

```typescript
import fc from "fast-check";

// 每个属性测试至少运行 100 次
const TEST_RUNS = 100;

describe("WorkflowDSL 序列化", () => {
  it("属性: DSL 序列化后反序列化应保持一致", () => {
    fc.assert(
      fc.property(workflowArbitrary(), (workflow) => {
        // 序列化
        const serialized = WorkflowDSLSerializer.serialize(
          workflow.nodes,
          workflow.edges,
        );

        // 反序列化
        const parsed = WorkflowDSLParser.parse(serialized);

        // 验证一致性
        expect(parsed.success).toBe(true);
        expect(parsed.nodes).toHaveLength(workflow.nodes.length);
        expect(parsed.edges).toHaveLength(workflow.edges.length);
      }),
      { numRuns: TEST_RUNS },
    );
  });
});
```

## 正确性属性

_属性是一种特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。_

基于需求验收标准的测试性分析，以下是核心正确性属性：

### 属性 1: DSL 序列化往返一致性

*对于任何*有效的工作流数据，序列化为 DSL 后再反序列化，应该产生等价的工作流结构

**验证需求**: 1.6, 1.7

### 属性 2: 节点类型完整性

*对于任何*Dify DSL 规范中定义的节点类型，系统应该能够正确识别、解析和处理

**验证需求**: 1.1

### 属性 3: 变量引用格式互转

*对于任何*变量引用，ValueSelector 数组格式和 VariableReference 文本格式应该能够互相转换且保持语义一致

**验证需求**: 1.3, 3.1, 3.2

### 属性 4: 连接验证一致性

*对于任何*节点连接，如果连接验证器判定为无效，则该连接不应该被添加到工作流中

**验证需求**: 5.2, 6.1-6.8

### 属性 5: 循环检测正确性

*对于任何*包含循环的节点连接图，循环检测器应该能够识别出所有循环路径

**验证需求**: 5.3, 6.3

### 属性 6: 历史记录往返一致性

*对于任何*工作流状态，执行操作、撤销、重做后，应该恢复到原始状态

**验证需求**: 7.2, 7.3

### 属性 7: 工作流初始化幂等性

*对于任何*有效的 DSL 数据，多次初始化应该产生相同的节点和边结构

**验证需求**: 8.1-8.8

### 属性 8: 节点验证完整性

*对于任何*节点配置，如果缺少必填字段，验证器应该能够检测并报告错误

**验证需求**: 11.1-11.8

### 属性 9: 视口状态持久化往返

*对于任何*视口状态（zoom, x, y），保存到 localStorage 后再加载，应该恢复到相同的状态

**验证需求**: 13.1-13.6

### 属性 10: 变量选择器解析正确性

*对于任何*符合格式的 ValueSelector 数组，解析后应该能够正确定位到对应的节点和变量

**验证需求**: 3.1, 3.7

### 属性 11: 嵌套节点关系保持

*对于任何*包含 Iteration 或 Loop 节点的工作流，预处理后应该正确建立父子关系

**验证需求**: 1.8, 8.3, 8.4

### 属性 12: 类型兼容性传递性

*对于任何*三个端口 A、B、C，如果 A 兼容 B 且 B 兼容 C，则 A 应该兼容 C

**验证需求**: 6.2

## 性能优化

### 防抖和节流

```typescript
// 防抖：延迟执行，多次调用只执行最后一次
export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  delay: number,
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (this: any, ...args: Parameters<T>) {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }

    timeoutId = setTimeout(() => {
      fn.apply(this, args);
    }, delay);
  };
}

// 节流：限制执行频率，固定时间内只执行一次
export function throttle<T extends (...args: any[]) => any>(
  fn: T,
  delay: number,
): (...args: Parameters<T>) => void {
  let lastCall = 0;

  return function (this: any, ...args: Parameters<T>) {
    const now = Date.now();

    if (now - lastCall >= delay) {
      lastCall = now;
      fn.apply(this, args);
    }
  };
}
```

### 使用场景

- **防抖**: 草稿保存、历史记录保存、视口状态保存
- **节流**: 拖拽事件处理、滚动事件处理

### 懒加载

```typescript
// 动态导入节点配置组件
const nodeConfigComponents = {
  input: () => import("./workflow-nodes/InputNodeConfig.vue"),
  llm: () => import("./workflow-nodes/LLMNodeConfig.vue"),
  "if-else": () => import("./workflow-nodes/IfElseNodeConfig.vue"),
  // ... 其他节点类型
};

// 按需加载
const loadNodeConfig = async (nodeType: string) => {
  const loader = nodeConfigComponents[nodeType];
  if (loader) {
    return await loader();
  }
  return null;
};
```

## 安全性考虑

### 1. XSS 防护

```typescript
/**
 * 清理用户输入，防止 XSS 攻击
 */
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}
```

### 2. 代码注入防护

对于 Script 和 Code 节点，需要在沙箱环境中执行：

```typescript
/**
 * 在沙箱中执行代码
 */
export async function executeInSandbox(
  code: string,
  context: Record<string, any>,
): Promise<any> {
  // 使用 Web Worker 或 VM2 等沙箱技术
  // 限制访问敏感 API
  // 设置执行超时
}
```

### 3. 数据验证

所有用户输入和外部数据都必须经过验证：

```typescript
/**
 * 验证节点配置
 */
export function validateNodeConfig(
  nodeType: string,
  config: any,
): ValidationResult {
  const schema = getNodeConfigSchema(nodeType);
  return validateAgainstSchema(config, schema);
}
```

## 可访问性

### 键盘导航

- Tab: 在节点间导航
- Enter: 选中节点
- Delete: 删除选中节点
- Ctrl+Z: 撤销
- Ctrl+Y: 重做
- Ctrl+C: 复制
- Ctrl+V: 粘贴
- Escape: 取消操作/关闭面板

### 屏幕阅读器支持

```vue
<template>
  <div role="application" aria-label="工作流设计器">
    <div
      v-for="node in nodes"
      :key="node.id"
      role="button"
      :aria-label="`${node.data.label} 节点`"
      :aria-describedby="`node-desc-${node.id}`"
      tabindex="0"
    >
      <!-- 节点内容 -->
      <span :id="`node-desc-${node.id}`" class="sr-only">
        {{ getNodeDescription(node) }}
      </span>
    </div>
  </div>
</template>
```

## 国际化

虽然当前项目使用中文，但设计应支持未来的国际化需求：

```typescript
// i18n/zh-CN.ts
export default {
  workflow: {
    nodes: {
      input: "输入节点",
      output: "输出节点",
      llm: "LLM 节点",
      // ...
    },
    errors: {
      cyclicDependency: "检测到循环依赖",
      invalidConnection: "无效的连接",
      // ...
    },
  },
};
```

## 部署和维护

### 构建优化

```typescript
// vite.config.ts
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vue-flow": ["@vue-flow/core"],
          "element-plus": ["element-plus"],
          "workflow-core": [
            "./src/stores/workflow",
            "./src/utils/workflow-validator",
          ],
        },
      },
    },
  },
});
```

### 监控和日志

```typescript
/**
 * 工作流操作日志
 */
export function logWorkflowOperation(
  operation: string,
  details: Record<string, any>,
): void {
  console.log(`[Workflow] ${operation}`, {
    timestamp: new Date().toISOString(),
    ...details,
  });

  // 可选：发送到监控服务
  if (import.meta.env.PROD) {
    sendToMonitoring({
      type: "workflow_operation",
      operation,
      details,
    });
  }
}
```

## 未来扩展

### 1. 协作编辑

支持多人同时编辑工作流：

- WebSocket 实时同步
- 操作冲突解决
- 用户光标显示

### 2. 版本控制

支持工作流版本管理：

- 版本历史查看
- 版本对比
- 版本回滚

### 3. 模板市场

支持工作流模板分享：

- 模板上传
- 模板搜索
- 模板导入

### 4. AI 辅助设计

使用 AI 辅助工作流设计：

- 自然语言生成工作流
- 工作流优化建议
- 错误自动修复

## 总结

本设计文档详细描述了工作流设计器优化增强功能的技术方案，包括：

1. **架构设计**: 采用模块化 Pinia Store 架构，清晰分离关注点
2. **DSL 兼容**: 完全兼容 Dify Workflow DSL 规范，支持 30+ 种节点类型
3. **核心功能**: 实现 DSL 解析/序列化、循环检测、连接验证、辅助线对齐等核心功能
4. **状态管理**: 使用 Pinia 和 Immer 实现可靠的状态管理和历史记录
5. **错误处理**: 支持多种错误处理策略和重试机制
6. **性能优化**: 使用防抖、节流、懒加载等技术提升性能
7. **测试策略**: 采用单元测试和属性测试相结合的双重测试策略
8. **安全性**: 考虑 XSS 防护、代码注入防护等安全问题
9. **可访问性**: 支持键盘导航和屏幕阅读器

该设计方案在保持与现有代码兼容的同时，大幅提升了工作流设计器的功能完整性、稳定性和用户体验。
