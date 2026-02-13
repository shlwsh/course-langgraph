/**
 * Workflow 数据类型定义
 *
 * 注意：WorkflowData 已废弃，统一使用 WorkflowDSL
 * 为了向后兼容，WorkflowData 现在是 WorkflowDSL 的别名
 *
 * 本文件整合了基础 DSL 类型和增强 DSL 类型，提供统一的类型导出。
 */

import type { WorkflowDSL } from "./workflow-dsl";

// 导出所有基础 DSL 类型
export type {
    ApiNodeConfig,
    CompatibilityResult,
    CompatibilityStatus,
    ConditionNodeConfig,
    DatabaseNodeConfig,
    FixSuggestion,
    FormatError,
    FormatValidationResult,
    FormatWarning,
    InputNodeConfig,
    InputParameter,
    LoopNodeConfig,
    NodeConfig,
    OutputNodeConfig,
    ParallelNodeConfig,
    ScriptNodeConfig,
    SkillFrontmatter,
    SkillNodeConfig,
    TransformNodeConfig,
    WorkflowDSL,
    WorkflowDSLEdge,
    WorkflowDSLNode,
    WorkflowDSLVersion,
    WorkflowSource
} from "./workflow-dsl";

// 导出所有增强 DSL 类型
export {
    BlockEnum,
    ErrorHandleTypeEnum,
    NodeRunningStatus,
    VarType
} from "./workflow-dsl-enhanced";

export type {
    AgentNodeConfig,
    CodeNodeConfig,
    CommonNodeType,
    ComparisonOperator,
    DefaultValueForm,
    LoopNodeConfig as EnhancedLoopNodeConfig,
    HttpRequestNodeConfig,
    IfElseNodeConfig,
    IterationNodeConfig,
    KnowledgeRetrievalNodeConfig,
    LLMNodeConfig,
    NodeTracing,
    ParameterExtractorNodeConfig,
    QuestionClassifierNodeConfig,
    RetryConfig,
    TemplateTransformNodeConfig,
    ValueSelector,
    Variable,
    VariableAssignerNodeConfig,
    VariableReference,
    WorkflowRunningData
} from "./workflow-dsl-enhanced";

/**
 * Workflow 数据（已废弃，请使用 WorkflowDSL）
 * @deprecated 使用 WorkflowDSL 替代
 */
export type WorkflowData = WorkflowDSL;

/**
 * 端口定义
 */
export interface PortDefinition {
  id: string;
  name: string;
  type: "string" | "number" | "boolean" | "object" | "array" | "any";
  required: boolean;
}

/**
 * 参数 Schema 定义
 */
export interface ParameterSchema {
  type: "object";
  properties: Record<string, PropertySchema>;
  required?: string[];
  uiSchema?: Record<string, UISchema>;
}

/**
 * 属性 Schema
 */
export interface PropertySchema {
  type: "string" | "number" | "integer" | "boolean" | "array" | "object";
  title?: string;
  description?: string;
  default?: any;
  // 字符串类型的约束
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: "email" | "uri" | "date" | "date-time" | "uuid";
  // 数字类型的约束
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  // 数组类型的约束
  items?: PropertySchema;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  // 枚举值
  enum?: any[];
  // 对象类型的嵌套属性
  properties?: Record<string, PropertySchema>;
  // 条件 Schema
  oneOf?: PropertySchema[];
  anyOf?: PropertySchema[];
  allOf?: PropertySchema[];
}

/**
 * UI Schema
 */
export interface UISchema {
  "ui:widget"?:
    | "text"
    | "textarea"
    | "select"
    | "radio"
    | "checkbox"
    | "date"
    | "file"
    | "password";
  "ui:placeholder"?: string;
  "ui:help"?: string;
  "ui:disabled"?: boolean;
  "ui:readonly"?: boolean;
  "ui:options"?: {
    label?: string;
    inline?: boolean;
    rows?: number;
  };
}

/**
 * 节点数据（已废弃）
 * @deprecated WorkflowDSL 节点直接包含 label 和 config
 */
export interface WorkflowNodeData {
  label: string;
  config: Record<string, any>;
  inputs?: PortDefinition[];
  outputs?: PortDefinition[];
  paramSchema?: ParameterSchema;
}

/**
 * Workflow 节点（已废弃）
 * @deprecated 使用 WorkflowDSLNode 替代
 */
export interface WorkflowNode {
  id: string;
  type:
    | "input"
    | "output"
    | "condition"
    | "transform"
    | "api"
    | "loop"
    | "parallel";
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

/**
 * Workflow 边（已废弃）
 * @deprecated 使用 WorkflowDSLEdge 替代
 */
export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
  type?: "data" | "control" | "default";
}

/**
 * Workflow 转换结果
 */
export interface WorkflowConversionResult {
  metadata: string;
  script: string;
  issues?: ConversionIssue[];
}

/**
 * 转换问题
 */
export interface ConversionIssue {
  type: "warning" | "error";
  message: string;
  nodeId?: string;
}

/**
 * 工作流节点类型联合类型
 * 包含所有支持的节点类型
 */
export type WorkflowNodeType =
  | "input"
  | "output"
  | "condition"
  | "transform"
  | "api"
  | "loop"
  | "parallel"
  | "skill"
  | "script"
  | "database"
  | "llm"
  | "agent"
  | "if-else"
  | "code"
  | "http-request"
  | "knowledge-retrieval"
  | "iteration"
  | "template-transform"
  | "variable-assigner"
  | "parameter-extractor"
  | "question-classifier";

/**
 * 工作流边类型
 */
export type WorkflowEdgeType = "data" | "control" | "default";

/**
 * 工作流验证结果
 * 用于验证工作流的完整性和正确性
 */
export interface WorkflowValidationResult {
  /** 是否有效 */
  valid: boolean;
  /** 错误列表 */
  errors: ValidationError[];
  /** 警告列表 */
  warnings: ValidationError[];
}

/**
 * 验证错误
 */
export interface ValidationError {
  /** 错误类型 */
  type: "error" | "warning";
  /** 错误代码 */
  code: string;
  /** 错误消息 */
  message: string;
  /** 相关节点 ID */
  nodeId?: string;
  /** 相关边 ID */
  edgeId?: string;
  /** 修复建议 */
  suggestion?: string;
}

/**
 * 工作流执行上下文
 * 用于在工作流执行过程中传递数据
 */
export interface WorkflowExecutionContext {
  /** 工作流 ID */
  workflowId: string;
  /** 执行 ID */
  executionId: string;
  /** 输入参数 */
  inputs: Record<string, any>;
  /** 环境变量 */
  environmentVariables: Record<string, any>;
  /** 会话变量 */
  conversationVariables: Record<string, any>;
  /** 系统变量 */
  systemVariables: Record<string, any>;
  /** 节点输出缓存 */
  nodeOutputs: Map<string, any>;
  /** 执行状态 */
  status: "running" | "completed" | "failed" | "stopped";
  /** 开始时间 */
  startTime: number;
  /** 结束时间 */
  endTime?: number;
  /** 错误信息 */
  error?: string;
}

/**
 * 工作流执行结果
 */
export interface WorkflowExecutionResult {
  /** 执行 ID */
  executionId: string;
  /** 执行状态 */
  status: "completed" | "failed" | "stopped";
  /** 输出结果 */
  outputs: Record<string, any>;
  /** 执行时长（毫秒） */
  duration: number;
  /** 节点追踪信息 */
  traces: import("./workflow-dsl-enhanced").NodeTracing[];
  /** 错误信息 */
  error?: string;
}

/**
 * 工作流草稿数据
 * 用于自动保存和恢复工作流编辑状态
 */
export interface WorkflowDraft {
  /** 技能 ID */
  skillId: string;
  /** 工作流数据 */
  workflow: WorkflowDSL;
  /** 视口状态 */
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
  /** 选中的节点 ID */
  selectedNodeId?: string;
  /** 保存时间戳 */
  timestamp: number;
}

/**
 * 辅助线数据
 * 用于节点对齐辅助
 */
export interface HelpLine {
  /** 辅助线类型 */
  type: "horizontal" | "vertical";
  /** 位置（像素） */
  position: number;
  /** 对齐的节点 ID 列表 */
  nodeIds: string[];
}

/**
 * 历史快照
 * 用于撤销/重做功能
 */
export interface HistorySnapshot {
  /** 快照 ID */
  id: string;
  /** 节点列表 */
  nodes: import("./workflow-dsl").WorkflowDSLNode[];
  /** 边列表 */
  edges: import("./workflow-dsl").WorkflowDSLEdge[];
  /** 时间戳 */
  timestamp: number;
  /** 操作描述 */
  description?: string;
}

/**
 * 连接验证结果
 */
export interface ConnectionValidationResult {
  /** 是否有效 */
  valid: boolean;
  /** 错误消息 */
  error?: string;
  /** 警告消息 */
  warning?: string;
}

/**
 * 节点配置表单数据
 * 用于节点配置面板
 */
export interface NodeConfigFormData {
  /** 节点 ID */
  nodeId: string;
  /** 节点类型 */
  nodeType: WorkflowNodeType;
  /** 节点标签 */
  label: string;
  /** 节点配置 */
  config: import("./workflow-dsl").NodeConfig;
  /** 错误处理策略 */
  errorStrategy?: import("./workflow-dsl-enhanced").ErrorHandleTypeEnum;
  /** 重试配置 */
  retryConfig?: import("./workflow-dsl-enhanced").RetryConfig;
}

/**
 * 工作流统计信息
 */
export interface WorkflowStatistics {
  /** 节点总数 */
  totalNodes: number;
  /** 边总数 */
  totalEdges: number;
  /** 各类型节点数量 */
  nodesByType: Record<WorkflowNodeType, number>;
  /** 孤立节点数量 */
  isolatedNodes: number;
  /** 循环依赖数量 */
  cycles: number;
  /** 最大深度 */
  maxDepth: number;
}
