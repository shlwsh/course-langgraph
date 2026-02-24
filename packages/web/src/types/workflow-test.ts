/**
 * 工作流测试相关类型定义
 */

/**
 * 参数类型
 */
export type ParameterType =
  | "string"
  | "number"
  | "boolean"
  | "array"
  | "object";

/**
 * 参数定义
 */
export interface ParameterDefinition {
  /** 参数名称 */
  name: string;

  /** 参数类型 */
  type: ParameterType;

  /** 是否必填 */
  required: boolean;

  /** 参数描述 */
  description?: string;

  /** 默认值 */
  default?: any;
}

/**
 * 输入节点参数
 */
export interface InputNodeParameters {
  /** 节点 ID */
  nodeId: string;

  /** 节点标签 */
  nodeLabel: string;

  /** 参数列表 */
  parameters: ParameterDefinition[];
}

/**
 * 测试输入参数
 *
 * 格式：{ nodeId: { paramName: value } }
 */
export interface TestInputs {
  [nodeId: string]: {
    [paramName: string]: any;
  };
}

/**
 * 节点执行状态
 */
export type NodeExecutionStatus = "success" | "failed" | "skipped";

/**
 * 节点执行结果
 */
export interface NodeExecutionResult {
  /** 节点 ID */
  nodeId: string;

  /** 节点标签 */
  nodeLabel: string;

  /** 节点类型 */
  nodeType: string;

  /** 执行状态 */
  status: NodeExecutionStatus;

  /** 输出数据 */
  output: any;

  /** 错误信息 */
  error?: string;

  /** 执行耗时（毫秒） */
  duration: number;

  /** 时间戳 */
  timestamp: string;
}

/**
 * 执行日志级别
 */
export type LogLevel = "info" | "warn" | "error";

/**
 * 执行日志
 */
export interface ExecutionLog {
  /** 时间戳 */
  timestamp: string;

  /** 日志级别 */
  level: LogLevel;

  /** 日志消息 */
  message: string;

  /** 相关节点 ID */
  nodeId?: string;

  /** 相关节点标签 */
  nodeLabel?: string;
}

/**
 * 测试结果
 */
export interface TestResult {
  /** 是否成功 */
  success: boolean;

  /** 最终结果（output 节点的输出） */
  result: any;

  /** 所有节点的输出 */
  nodeOutputs: Record<string, NodeExecutionResult>;

  /** 执行日志 */
  logs: ExecutionLog[];

  /** 总耗时（毫秒） */
  duration: number;

  /** 错误信息 */
  error?: string;
}

/**
 * 测试工作流请求
 */
export interface TestWorkflowRequest {
  /** 工作流 DSL */
  workflow: any; // WorkflowDSL

  /** 输入参数 */
  inputs: TestInputs;

  /** 选项 */
  options?: {
    /** 超时时间（毫秒） */
    timeout?: number;

    /** 是否启用调试模式 */
    debug?: boolean;
  };
}

/**
 * 测试工作流响应
 */
export interface TestWorkflowResponse extends TestResult {}

/**
 * 测试状态
 */
export interface TestState {
  /** 对话框是否打开 */
  isDialogOpen: boolean;

  /** 是否正在执行 */
  isExecuting: boolean;

  /** 当前执行的节点 ID */
  executingNodeId: string | null;

  /** 已执行的节点 ID 列表 */
  executedNodeIds: string[];

  /** 执行失败的节点 ID 列表 */
  failedNodeIds: string[];

  /** 测试输入参数 */
  testInputs: TestInputs;

  /** 测试结果 */
  testResult: TestResult | null;

  /** 输入历史记录 */
  inputHistory: TestInputs[];
}
