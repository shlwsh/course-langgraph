/**
 * Workflow 数据类型定义
 */

/**
 * 端口定义
 */
export interface PortDefinition {
  id: string;
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'any';
  required: boolean;
}

/**
 * 参数 Schema 定义
 */
export interface ParameterSchema {
  type: 'object';
  properties: Record<string, PropertySchema>;
  required?: string[];
  uiSchema?: Record<string, UISchema>;
}

/**
 * 属性 Schema
 */
export interface PropertySchema {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  title?: string;
  description?: string;
  default?: any;
  // 字符串类型的约束
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: 'email' | 'uri' | 'date' | 'date-time' | 'uuid';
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
  'ui:widget'?: 'text' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'date' | 'file' | 'password';
  'ui:placeholder'?: string;
  'ui:help'?: string;
  'ui:disabled'?: boolean;
  'ui:readonly'?: boolean;
  'ui:options'?: {
    label?: string;
    inline?: boolean;
    rows?: number;
  };
}

/**
 * 节点数据
 */
export interface WorkflowNodeData {
  label: string;
  config: Record<string, any>;
  inputs?: PortDefinition[];
  outputs?: PortDefinition[];
  paramSchema?: ParameterSchema;
}

/**
 * Workflow 节点
 */
export interface WorkflowNode {
  id: string;
  type: 'input' | 'output' | 'condition' | 'transform' | 'api' | 'loop' | 'parallel';
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

/**
 * Workflow 边
 */
export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
  type?: 'data' | 'control' | 'default';
}

/**
 * Workflow 数据
 */
export interface WorkflowData {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  variables?: Record<string, any>;
  metadata?: {
    version: string;
    description?: string;
  };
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
  type: 'warning' | 'error';
  message: string;
  nodeId?: string;
}
