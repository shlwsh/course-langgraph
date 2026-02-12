/**
 * 工作流类型定义
 */

/**
 * 工作流 DSL 定义
 */
export interface WorkflowDSL {
  version: string;
  source: string;
  variables?: Record<string, any>;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

/**
 * 工作流节点
 */
export interface WorkflowNode {
  id: string;
  type: NodeType;
  label: string;
  position: {
    x: number;
    y: number;
  };
  config: NodeConfig;
}

/**
 * 节点类型
 */
export type NodeType =
  | "input"
  | "output"
  | "transform"
  | "condition"
  | "loop"
  | "parallel"
  | "api"
  | "skill"
  | "script"
  | "database";

/**
 * 节点配置（根据类型不同）
 */
export type NodeConfig =
  | InputNodeConfig
  | OutputNodeConfig
  | TransformNodeConfig
  | ConditionNodeConfig
  | LoopNodeConfig
  | ParallelNodeConfig
  | ApiNodeConfig
  | SkillNodeConfig
  | ScriptNodeConfig
  | DatabaseNodeConfig;

/**
 * 输入节点配置
 */
export interface InputNodeConfig {
  parameters: Array<{
    name: string;
    type: string;
    description: string;
    required: boolean;
    default?: any;
  }>;
}

/**
 * 输出节点配置
 */
export interface OutputNodeConfig {
  returnType: string;
  returnDescription: string;
}

/**
 * 转换节点配置
 */
export interface TransformNodeConfig {
  operation: "custom" | "map" | "filter" | "reduce";
  expression: string;
  description?: string;
}

/**
 * 条件节点配置
 */
export interface ConditionNodeConfig {
  expression: string;
  trueLabel?: string;
  falseLabel?: string;
}

/**
 * 循环节点配置
 */
export interface LoopNodeConfig {
  iterator: string;
  source: string;
  maxIterations?: number;
}

/**
 * 并行节点配置
 */
export interface ParallelNodeConfig {
  errorStrategy: "all" | "allSettled" | "race";
  timeout?: number;
}

/**
 * API 节点配置
 */
export interface ApiNodeConfig {
  url: string;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  headers?: Record<string, string>;
  body?: any;
  timeout?: number;
}

/**
 * Skill 节点配置
 */
export interface SkillNodeConfig {
  skillId: string;
  parameters: Record<string, any>;
  timeout?: number;
  errorHandling?: "continue" | "stop" | "retry";
}

/**
 * 脚本节点配置
 */
export interface ScriptNodeConfig {
  language: "javascript" | "typescript";
  code: string;
}

/**
 * 数据库节点配置
 */
export interface DatabaseNodeConfig {
  connection: string;
  query: string;
  parameters?: any[];
}

/**
 * 工作流连接
 */
export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  type?: "data" | "control" | "true" | "false";
  label?: string;
}

/**
 * 执行上下文
 */
export interface ExecutionContext {
  variables: Record<string, any>;
  nodeOutputs: Map<string, any>;
  input: any;
}

/**
 * 工作流执行结果
 */
export interface WorkflowResult {
  success: boolean;
  output: any;
  error?: string;
  logs?: Array<{
    timestamp: number;
    level: "info" | "warn" | "error" | "debug";
    message: string;
    data?: any;
  }>;
}
