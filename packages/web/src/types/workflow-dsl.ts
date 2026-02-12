/**
 * Workflow DSL 类型定义
 * 
 * 本文件定义了工作流 DSL 的核心类型，用于在 SKILL.md 的 YAML frontmatter 中
 * 以结构化方式定义工作流，实现文本编辑模式和工作流设计模式的数据统一。
 */

/** DSL 版本号 */
export type WorkflowDSLVersion = '1.0';

/** 工作流数据来源标记 */
export type WorkflowSource = 'workflow' | 'text' | 'imported';

/**
 * 输入参数定义
 */
export interface InputParameter {
  /** 参数名称 */
  name: string;
  /** 参数类型 */
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  /** 参数描述 */
  description: string;
  /** 是否必填 */
  required: boolean;
  /** 默认值 */
  default?: any;
  /** 验证规则 */
  validation?: {
    /** 最小长度（字符串） */
    minLength?: number;
    /** 最大长度（字符串） */
    maxLength?: number;
    /** 正则表达式模式（字符串） */
    pattern?: string;
    /** 最小值（数字） */
    minimum?: number;
    /** 最大值（数字） */
    maximum?: number;
    /** 枚举值 */
    enum?: any[];
  };
}

/**
 * Input 节点配置
 */
export interface InputNodeConfig {
  /** 输入参数列表 */
  parameters: InputParameter[];
}

/**
 * Output 节点配置
 */
export interface OutputNodeConfig {
  /** 返回值类型 */
  returnType: string;
  /** 返回值描述 */
  returnDescription: string;
  /** 返回字段定义（对象类型时） */
  fields?: Array<{
    name: string;
    type: string;
    description?: string;
  }>;
}

/**
 * Condition 节点配置
 */
export interface ConditionNodeConfig {
  /** 条件表达式 */
  expression: string;
  /** 条件描述 */
  description?: string;
}

/**
 * Transform 节点配置
 */
export interface TransformNodeConfig {
  /** 转换操作类型 */
  operation: 'map' | 'filter' | 'reduce' | 'custom';
  /** 转换表达式 */
  expression: string;
  /** 转换描述 */
  description?: string;
}

/**
 * API 节点配置
 */
export interface ApiNodeConfig {
  /** API URL */
  url: string;
  /** HTTP 方法 */
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  /** 请求头 */
  headers?: Record<string, string>;
  /** 请求体（JSON 字符串） */
  body?: string;
  /** 超时时间（毫秒） */
  timeout?: number;
  /** 重试次数 */
  retry?: number;
  /** 重试延迟（毫秒） */
  retryDelay?: number;
  /** 错误处理策略 */
  errorHandler?: 'throw' | 'ignore' | 'fallback';
  /** 降级默认值 */
  fallbackValue?: any;
}

/**
 * Loop 节点配置
 */
export interface LoopNodeConfig {
  /** 迭代器变量名 */
  iterator: string;
  /** 索引变量名（可选） */
  indexVar?: string;
  /** 数据源表达式 */
  source: string;
  /** 最大迭代次数 */
  maxIterations?: number;
  /** 中断条件 */
  breakCondition?: string;
}

/**
 * Parallel 节点配置
 */
export interface ParallelNodeConfig {
  /** 并发数 */
  concurrency?: number;
  /** 错误处理策略 */
  errorStrategy: 'all' | 'allSettled' | 'race';
  /** 超时时间（毫秒） */
  timeout?: number;
}

/**
 * Skill 节点配置
 */
export interface SkillNodeConfig {
  /** 技能 ID */
  skillId: string;
  /** 技能参数 */
  parameters: Record<string, any>;
  /** 超时时间（毫秒） */
  timeout?: number;
  /** 错误处理策略 */
  errorHandling?: 'continue' | 'stop' | 'retry';
}

/**
 * Script 节点配置
 */
export interface ScriptNodeConfig {
  /** 脚本语言 */
  language: 'javascript' | 'typescript';
  /** 脚本代码 */
  code: string;
}

/**
 * Database 节点配置
 */
export interface DatabaseNodeConfig {
  /** 数据库连接标识 */
  connection: string;
  /** SQL 查询 */
  query: string;
  /** 查询参数 */
  parameters?: any[];
}

/**
 * 节点配置联合类型
 */
export type NodeConfig =
  | InputNodeConfig
  | OutputNodeConfig
  | ConditionNodeConfig
  | TransformNodeConfig
  | ApiNodeConfig
  | LoopNodeConfig
  | ParallelNodeConfig
  | SkillNodeConfig
  | ScriptNodeConfig
  | DatabaseNodeConfig;

/**
 * 工作流 DSL 节点
 */
export interface WorkflowDSLNode {
  /** 节点唯一标识 */
  id: string;
  /** 节点类型 */
  type: 'input' | 'output' | 'condition' | 'transform' | 'api' | 'loop' | 'parallel' | 'skill' | 'script' | 'database';
  /** 节点显示标签 */
  label: string;
  /** 节点在画布上的位置 */
  position: { x: number; y: number };
  /** 节点类型特定的配置 */
  config: NodeConfig;
}

/**
 * 工作流 DSL 连接
 */
export interface WorkflowDSLEdge {
  /** 连接唯一标识 */
  id: string;
  /** 源节点 ID */
  source: string;
  /** 目标节点 ID */
  target: string;
  /** 源节点端口 */
  sourceHandle?: string;
  /** 目标节点端口 */
  targetHandle?: string;
  /** 连接类型 */
  type?: 'data' | 'control' | 'default';
  /** 连接标签 */
  label?: string;
}

/**
 * 工作流 DSL 定义
 */
export interface WorkflowDSL {
  /** DSL 版本号 */
  version: WorkflowDSLVersion;
  /** 数据来源标记 */
  source: WorkflowSource;
  /** 全局变量 */
  variables?: Record<string, any>;
  /** 节点列表 */
  nodes: WorkflowDSLNode[];
  /** 连接列表 */
  edges: WorkflowDSLEdge[];
}

/**
 * SKILL.md 增强的 frontmatter
 */
export interface SkillFrontmatter {
  /** 技能名称 */
  name: string;
  /** 技能描述 */
  description: string;
  /** 版本号 */
  version?: string;
  /** 作者 */
  author?: string;
  /** 工作流定义（可选） */
  workflow?: WorkflowDSL;
  /** 参数 Schema */
  params?: any;
  /** 标签 */
  tags?: string[];
}

/**
 * 格式错误
 */
export interface FormatError {
  /** 错误类型 */
  type: 'syntax' | 'structure' | 'reference' | 'cycle' | 'config';
  /** 错误消息 */
  message: string;
  /** 错误所在行号 */
  line?: number;
  /** 错误所在列号 */
  column?: number;
  /** 相关节点 ID */
  nodeId?: string;
}

/**
 * 格式警告
 */
export interface FormatWarning {
  /** 警告类型 */
  type: 'unused' | 'deprecated' | 'performance';
  /** 警告消息 */
  message: string;
  /** 警告所在行号 */
  line?: number;
}

/**
 * 修复建议
 */
export interface FixSuggestion {
  /** 对应的错误索引 */
  errorIndex: number;
  /** 修复描述 */
  description: string;
  /** 修复补丁 */
  patch: {
    line: number;
    oldText: string;
    newText: string;
  };
}

/**
 * 格式校验结果
 */
export interface FormatValidationResult {
  /** 是否有效 */
  valid: boolean;
  /** 错误列表 */
  errors: FormatError[];
  /** 警告列表 */
  warnings: FormatWarning[];
  /** 可修复项列表 */
  fixable: FixSuggestion[];
}

/**
 * 兼容性状态
 */
export type CompatibilityStatus = 'supported' | 'convertible' | 'manual' | 'legacy';

/**
 * 兼容性检测结果
 */
export interface CompatibilityResult {
  /** 兼容性状态 */
  status: CompatibilityStatus;
  /** 不兼容原因列表 */
  reasons?: string[];
}
