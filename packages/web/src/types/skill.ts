/**
 * Skill 相关类型定义
 */

/**
 * 参数 Schema 定义
 */
export interface PropertySchema {
  type:
    | "string"
    | "number"
    | "integer"
    | "boolean"
    | "array"
    | "object"
    | "enum";
  title?: string;
  description?: string;
  default?: any;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: "email" | "uri" | "date" | "date-time" | "uuid";
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  items?: PropertySchema;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  enum?: any[];
  properties?: Record<string, PropertySchema>;
  oneOf?: PropertySchema[];
  anyOf?: PropertySchema[];
  allOf?: PropertySchema[];
}

export interface ParameterSchema {
  type: "object";
  properties: Record<string, PropertySchema>;
  required?: string[];
}

/**
 * 技能元数据
 */
export interface SkillMetadata {
  name: string;
  description: string;
  version?: string;
  author?: string;
  params?: ParameterSchema;
  [key: string]: any;
}

/**
 * 技能简要信息（列表）
 */
export interface SkillBrief {
  id: string;
  name: string;
  description: string;
  metadata?: {
    version?: string;
    author?: string;
    [key: string]: any;
  };
  createdAt?: string;
  updatedAt?: string;
}

/**
 * 技能详细信息
 */
export interface SkillDetail {
  id: string;
  metadata: SkillMetadata;
  content: string;
  script?: string;
  scriptPath?: string;
  scriptFiles?: Array<{
    name: string;
    path: string;
    content: string;
  }>;
  exampleFiles?: Array<{
    name: string;
    path: string;
    content: string;
  }>;
  workflowFile?: {
    name: string;
    path: string;
    content: string;
    exists: boolean;
  };
  examples: string[];
  hasExamples: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * 分页信息
 */
export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * 技能列表响应
 */
export interface SkillListResponse {
  skills: SkillBrief[];
  pagination: Pagination;
}

/**
 * 验证结果
 */
export interface ValidationError {
  field: string;
  message: string;
  line?: number;
}

export interface ValidationWarning {
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

/**
 * 执行日志项
 */
export interface ExecutionLog {
  timestamp: number;
  level: "info" | "warn" | "error" | "debug";
  message: string;
  data?: any;
}

/**
 * 测试结果
 */
export interface TestResult {
  success: boolean;
  output: any;
  error?: string;
  stack?: string;
  logs?: ExecutionLog[];
  duration: number;
  timestamp: string;
}

/**
 * 创建技能参数
 */
export interface CreateSkillParams {
  id: string;
  name: string;
  description: string;
  template?: string;
  metadata?: Record<string, any>;
  script?: string;
}

/**
 * 更新技能参数
 */
export interface UpdateSkillParams {
  metadata?: string;
  content?: string;
  script?: string;
  files?: {
    path: string;
    content: string;
    action: "create" | "update" | "delete";
  }[];
  workflowFile?: {
    action: "create" | "update" | "delete";
    content?: string;
    filename?: string;
  };
}
