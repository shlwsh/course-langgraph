/**
 * 工作流 DSL 增强类型定义
 *
 * 本文件扩展了工作流 DSL 的类型定义，使其与 Dify Workflow DSL 规范兼容。
 * 支持 30+ 种节点类型、完整的变量系统、错误处理配置等。
 */

/**
 * 节点类型枚举（扩展）
 * 包含所有 Dify DSL 支持的节点类型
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
  Assigner = "assigner",

  // 外部集成
  HttpRequest = "http-request",
  Api = "api",
  Tool = "tool",
  KnowledgeRetrieval = "knowledge-retrieval",
  KnowledgeBase = "knowledge-index",

  // 流程控制
  Iteration = "iteration",
  IterationStart = "iteration-start",
  Loop = "loop",
  LoopStart = "loop-start",
  LoopEnd = "loop-end",
  Parallel = "parallel",

  // 触发器
  TriggerSchedule = "trigger-schedule",
  TriggerWebhook = "trigger-webhook",
  TriggerPlugin = "trigger-plugin",

  // 数据库
  Database = "database",

  // 数据源
  DataSource = "datasource",
  DocExtractor = "document-extractor",
  ListFilter = "list-operator",

  // 技能
  Skill = "skill",
}

/**
 * 错误处理策略枚举
 */
export enum ErrorHandleTypeEnum {
  /** 终止执行 */
  Terminated = "terminated",
  /** 继续执行 */
  ContinueOnError = "continue-on-error",
  /** 失败分支 */
  FailBranch = "fail-branch",
  /** 使用默认值 */
  DefaultValue = "default-value",
}

/**
 * 节点运行状态枚举
 */
export enum NodeRunningStatus {
  /** 未开始 */
  NotStart = "not-start",
  /** 等待中 */
  Waiting = "waiting",
  /** 监听中（触发器） */
  Listening = "listening",
  /** 运行中 */
  Running = "running",
  /** 成功 */
  Succeeded = "succeeded",
  /** 失败 */
  Failed = "failed",
  /** 异常 */
  Exception = "exception",
  /** 重试中 */
  Retry = "retry",
  /** 已停止 */
  Stopped = "stopped",
}

/**
 * 变量类型枚举
 */
export enum VarType {
  String = "string",
  Number = "number",
  Integer = "integer",
  Boolean = "boolean",
  Object = "object",
  Array = "array",
  ArrayString = "array[string]",
  ArrayNumber = "array[number]",
  ArrayObject = "array[object]",
  ArrayFile = "array[file]",
  File = "file",
  Secret = "secret",
  Any = "any",
}

/**
 * 变量选择器（数组格式）
 * 用于引用节点的输出变量
 *
 * @example
 * ['start', 'query'] // 引用 start 节点的 query 变量
 * ['llm-1', 'text'] // 引用 llm-1 节点的 text 输出
 * ['code-1', 'result', 'data'] // 引用 code-1 节点的 result.data
 */
export type ValueSelector = string[];

/**
 * 重试配置
 */
export interface RetryConfig {
  /** 是否启用重试 */
  enabled: boolean;
  /** 最大重试次数 */
  max_retries: number;
  /** 重试间隔（毫秒） */
  retry_interval: number;
  /** 重试的错误类型 */
  retry_on_errors?: string[];
}

/**
 * 默认值表单
 */
export interface DefaultValueForm {
  /** 变量名 */
  variable: string;
  /** 默认值 */
  value: any;
}

/**
 * 变量定义
 */
export interface Variable {
  /** 变量名 */
  variable: string;
  /** 变量类型 */
  value_type: VarType;
  /** 变量值 */
  value?: any;
  /** 变量描述 */
  description?: string;
}

/**
 * 通用节点数据类型
 * 所有节点类型的基础接口
 */
export interface CommonNodeType<T = any> {
  // 基础信息
  /** 节点标题 */
  title: string;
  /** 节点描述 */
  desc?: string;
  /** 节点类型 */
  type: BlockEnum;

  // 错误处理
  /** 错误处理策略 */
  error_strategy?: ErrorHandleTypeEnum;
  /** 重试配置 */
  retry_config?: RetryConfig;
  /** 默认值配置 */
  default_value?: DefaultValueForm[];

  // 运行时状态（前端使用，不持久化）
  /** 运行状态 */
  _runningStatus?: NodeRunningStatus;
  /** 连接的源句柄 ID 列表 */
  _connectedSourceHandleIds?: string[];
  /** 连接的目标句柄 ID 列表 */
  _connectedTargetHandleIds?: string[];
  /** 是否单节点运行 */
  _isSingleRun?: boolean;
  /** 是否为候选节点 */
  _isCandidate?: boolean;

  // 嵌套信息
  /** 是否在迭代中 */
  isInIteration?: boolean;
  /** 迭代节点 ID */
  iteration_id?: string;
  /** 是否在循环中 */
  isInLoop?: boolean;
  /** 循环节点 ID */
  loop_id?: string;

  // 节点特定数据
  [key: string]: any;
}

/**
 * 比较运算符类型
 */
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

/**
 * LLM 节点配置
 */
export interface LLMNodeConfig {
  /** 模型配置 */
  model: {
    /** 模型提供商 */
    provider: string;
    /** 模型名称 */
    name: string;
    /** 模式 */
    mode: "chat" | "completion";
    /** 完成参数 */
    completion_params: {
      temperature?: number;
      max_tokens?: number;
      top_p?: number;
      frequency_penalty?: number;
      presence_penalty?: number;
    };
  };
  /** 提示词模板 */
  prompt_template: Array<{
    role: "system" | "user" | "assistant";
    text: string;
  }>;
  /** 记忆配置 */
  memory?: {
    role_prefix?: {
      user: string;
      assistant: string;
    };
    window?: {
      enabled: boolean;
      size: number;
    };
  };
  /** 上下文配置 */
  context?: {
    enabled: boolean;
    variable_selector: ValueSelector[];
  };
  /** 视觉配置 */
  vision?: {
    enabled: boolean;
    configs?: {
      variable_selector: ValueSelector[];
      detail: "low" | "high" | "auto";
    };
  };
}

/**
 * Agent 节点配置
 */
export interface AgentNodeConfig {
  /** Agent 策略 */
  strategy: "function_call" | "react";
  /** 工具列表 */
  tools: string[];
  /** 最大迭代次数 */
  max_iterations?: number;
  /** 模型配置 */
  model: LLMNodeConfig["model"];
  /** 提示词 */
  prompt?: string;
}

/**
 * IfElse 节点配置
 */
export interface IfElseNodeConfig {
  /** 逻辑运算符 */
  logical_operator: "and" | "or";
  /** 条件列表 */
  conditions: Array<{
    id: string;
    variable_selector: ValueSelector;
    comparison_operator: ComparisonOperator;
    value: any;
  }>;
  /** 分支情况 */
  cases: Array<{
    case_id: string;
    logical_operator: "and" | "or";
    conditions: any[];
  }>;
}

/**
 * Code 节点配置
 */
export interface CodeNodeConfig {
  /** 输入变量映射 */
  variables: Array<{
    variable: string;
    value_selector: ValueSelector;
  }>;
  /** 代码语言 */
  code_language: "python3" | "javascript";
  /** 代码内容 */
  code: string;
  /** 输出定义 */
  outputs: Record<
    string,
    {
      type: string;
      children: any;
    }
  >;
}

/**
 * HttpRequest 节点配置
 */
export interface HttpRequestNodeConfig {
  /** HTTP 方法 */
  method: "get" | "post" | "put" | "delete" | "patch" | "head";
  /** 请求 URL */
  url: string;
  /** 认证配置 */
  authorization?: {
    type: "no-auth" | "api-key" | "bearer";
    config?: {
      type?: string;
      api_key?: string;
    };
  };
  /** 请求头 */
  headers?: string;
  /** 查询参数 */
  params?: string;
  /** 请求体 */
  body?: {
    type: "none" | "form-data" | "x-www-form-urlencoded" | "raw-text" | "json";
    data: string;
  };
  /** 超时配置 */
  timeout?: {
    connect: number;
    read: number;
    write: number;
  };
}

/**
 * KnowledgeRetrieval 节点配置
 */
export interface KnowledgeRetrievalNodeConfig {
  /** 查询变量选择器 */
  query_variable_selector: ValueSelector;
  /** 数据集 ID 列表 */
  dataset_ids: string[];
  /** 检索模式 */
  retrieval_mode: "single" | "multiple";
  /** 多路检索配置 */
  multiple_retrieval_config?: {
    top_k: number;
    score_threshold: number;
    reranking_model?: {
      provider: string;
      model: string;
    };
  };
}

/**
 * Iteration 节点配置
 */
export interface IterationNodeConfig {
  /** 迭代器变量选择器 */
  iterator_selector: ValueSelector;
  /** 输出变量选择器 */
  output_selector: ValueSelector;
  /** 输出类型 */
  output_type: "string" | "array";
  /** 是否并行执行 */
  is_parallel: boolean;
  /** 并行数量 */
  parallel_nums: number;
  /** 错误处理模式 */
  error_handle_mode: "terminated" | "continue" | "remove_abnormal_output";
  /** 子节点列表 */
  _children?: Array<{
    nodeId: string;
    nodeType: string;
  }>;
}

/**
 * Loop 节点配置
 */
export interface LoopNodeConfig {
  /** 循环条件 */
  loop_condition?: {
    enabled: boolean;
    variable_selector: ValueSelector;
    comparison_operator: ComparisonOperator;
    value: any;
  };
  /** 最大迭代次数 */
  max_iterations: number;
}

/**
 * TemplateTransform 节点配置
 */
export interface TemplateTransformNodeConfig {
  /** 模板内容 */
  template: string;
  /** 输入变量 */
  variables: Array<{
    variable: string;
    value_selector: ValueSelector;
  }>;
}

/**
 * VariableAssigner 节点配置
 */
export interface VariableAssignerNodeConfig {
  /** 变量赋值列表 */
  assignments: Array<{
    variable: string;
    value_selector: ValueSelector;
  }>;
  /** 输出类型 */
  output_type?: string;
}

/**
 * ParameterExtractor 节点配置
 */
export interface ParameterExtractorNodeConfig {
  /** 输入文本变量选择器 */
  query_variable_selector: ValueSelector;
  /** 参数定义 */
  parameters: Array<{
    name: string;
    type: string;
    description: string;
    required: boolean;
  }>;
  /** 模型配置 */
  model: LLMNodeConfig["model"];
}

/**
 * QuestionClassifier 节点配置
 */
export interface QuestionClassifierNodeConfig {
  /** 输入问题变量选择器 */
  query_variable_selector: ValueSelector;
  /** 分类列表 */
  classes: Array<{
    id: string;
    name: string;
    description?: string;
  }>;
  /** 模型配置 */
  model: LLMNodeConfig["model"];
}

/**
 * 变量引用
 * 用于解析文本中的变量引用
 */
export interface VariableReference {
  /** 原始引用字符串 */
  raw: string;
  /** 变量选择器 */
  selector: string[];
  /** 开始位置 */
  start: number;
  /** 结束位置 */
  end: number;
}

/**
 * 工作流运行数据
 */
export interface WorkflowRunningData {
  task_id?: string;
  message_id?: string;
  conversation_id?: string;
  result: {
    workflow_id?: string;
    inputs?: string;
    outputs?: string;
    status: string;
    error?: string;
    elapsed_time?: number;
    total_tokens?: number;
    files?: any[];
  };
  tracing?: any[];
}

/**
 * 节点追踪信息
 */
export interface NodeTracing {
  node_id: string;
  node_type: string;
  title: string;
  status: NodeRunningStatus;
  inputs?: any;
  outputs?: any;
  error?: string;
  elapsed_time?: number;
  execution_metadata?: any;
}
