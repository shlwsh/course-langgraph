/**
 * 工作流节点类型配置
 *
 * 定义所有可用的节点类型及其配置
 */

import { BlockEnum } from "../types/workflow-dsl-enhanced";

/**
 * 节点类型配置
 */
export interface NodeTypeConfig {
  type: string;
  label: string;
  icon: string;
  color: string;
  category: string;
  description: string;
  configurable: boolean;
}

/**
 * 节点类别
 */
export enum NodeCategory {
  BASIC = "基础节点",
  LOGIC = "逻辑控制",
  AI = "AI 模型",
  DATA = "数据处理",
  INTEGRATION = "集成服务",
  ADVANCED = "高级功能",
}

/**
 * 所有节点类型配置
 */
export const NODE_TYPE_CONFIGS: NodeTypeConfig[] = [
  // 基础节点
  {
    type: BlockEnum.Start,
    label: "开始",
    icon: "play-circle",
    color: "#67C23A",
    category: NodeCategory.BASIC,
    description: "工作流的起点",
    configurable: false,
  },
  {
    type: BlockEnum.End,
    label: "结束",
    icon: "stop-circle",
    color: "#F56C6C",
    category: NodeCategory.BASIC,
    description: "工作流的终点",
    configurable: false,
  },
  {
    type: BlockEnum.Answer,
    label: "回答",
    icon: "chat-dot-round",
    color: "#409EFF",
    category: NodeCategory.BASIC,
    description: "返回回答给用户",
    configurable: true,
  },

  // 逻辑控制
  {
    type: BlockEnum.IfElse,
    label: "条件分支",
    icon: "share",
    color: "#E6A23C",
    category: NodeCategory.LOGIC,
    description: "根据条件执行不同分支",
    configurable: true,
  },
  {
    type: BlockEnum.QuestionClassifier,
    label: "问题分类",
    icon: "collection-tag",
    color: "#E6A23C",
    category: NodeCategory.LOGIC,
    description: "对用户问题进行分类",
    configurable: true,
  },
  {
    type: BlockEnum.Iteration,
    label: "迭代",
    icon: "refresh",
    color: "#909399",
    category: NodeCategory.LOGIC,
    description: "对数组进行迭代处理",
    configurable: true,
  },
  {
    type: BlockEnum.Loop,
    label: "循环",
    icon: "refresh-right",
    color: "#909399",
    category: NodeCategory.LOGIC,
    description: "循环执行直到满足条件",
    configurable: true,
  },
  {
    type: BlockEnum.Parallel,
    label: "并行",
    icon: "connection",
    color: "#909399",
    category: NodeCategory.LOGIC,
    description: "并行执行多个分支",
    configurable: true,
  },

  // AI 模型
  {
    type: BlockEnum.LLM,
    label: "LLM",
    icon: "chat-line-round",
    color: "#409EFF",
    category: NodeCategory.AI,
    description: "大语言模型节点",
    configurable: true,
  },
  {
    type: BlockEnum.Agent,
    label: "Agent",
    icon: "user",
    color: "#409EFF",
    category: NodeCategory.AI,
    description: "智能代理节点",
    configurable: true,
  },
  {
    type: BlockEnum.KnowledgeRetrieval,
    label: "知识检索",
    icon: "search",
    color: "#409EFF",
    category: NodeCategory.AI,
    description: "从知识库检索相关信息",
    configurable: true,
  },

  // 数据处理
  {
    type: BlockEnum.Code,
    label: "代码执行",
    icon: "document-copy",
    color: "#606266",
    category: NodeCategory.DATA,
    description: "执行自定义代码",
    configurable: true,
  },
  {
    type: BlockEnum.TemplateTransform,
    label: "模板转换",
    icon: "document",
    color: "#606266",
    category: NodeCategory.DATA,
    description: "使用模板转换数据",
    configurable: true,
  },
  {
    type: BlockEnum.VariableAggregator,
    label: "变量聚合",
    icon: "collection",
    color: "#606266",
    category: NodeCategory.DATA,
    description: "聚合多个变量",
    configurable: true,
  },
  {
    type: BlockEnum.VariableAssigner,
    label: "变量赋值",
    icon: "edit",
    color: "#606266",
    category: NodeCategory.DATA,
    description: "为变量赋值",
    configurable: true,
  },
  {
    type: BlockEnum.ParameterExtractor,
    label: "参数提取",
    icon: "download",
    color: "#606266",
    category: NodeCategory.DATA,
    description: "从文本中提取参数",
    configurable: true,
  },

  // 集成服务
  {
    type: BlockEnum.HttpRequest,
    label: "HTTP 请求",
    icon: "link",
    color: "#67C23A",
    category: NodeCategory.INTEGRATION,
    description: "发送 HTTP 请求",
    configurable: true,
  },
  {
    type: BlockEnum.Tool,
    label: "工具调用",
    icon: "tools",
    color: "#67C23A",
    category: NodeCategory.INTEGRATION,
    description: "调用外部工具",
    configurable: true,
  },

  // 高级功能
  {
    type: BlockEnum.IterationStart,
    label: "迭代开始",
    icon: "right",
    color: "#C0C4CC",
    category: NodeCategory.ADVANCED,
    description: "迭代的起始节点（自动生成）",
    configurable: false,
  },
  {
    type: BlockEnum.LoopStart,
    label: "循环开始",
    icon: "right",
    color: "#C0C4CC",
    category: NodeCategory.ADVANCED,
    description: "循环的起始节点（自动生成）",
    configurable: false,
  },
];

/**
 * 节点类型映射
 */
export const NODE_TYPE_MAP = new Map<string, NodeTypeConfig>(
  NODE_TYPE_CONFIGS.map((config) => [config.type, config]),
);

/**
 * 按类别分组的节点类型
 */
export const NODE_TYPES_BY_CATEGORY = NODE_TYPE_CONFIGS.reduce(
  (acc, config) => {
    if (!acc[config.category]) {
      acc[config.category] = [];
    }
    acc[config.category].push(config);
    return acc;
  },
  {} as Record<string, NodeTypeConfig[]>,
);

/**
 * 获取节点类型配置
 * @param type 节点类型
 * @returns 节点类型配置，如果不存在则返回 undefined
 */
export function getNodeTypeConfig(type: string): NodeTypeConfig | undefined {
  return NODE_TYPE_MAP.get(type);
}

/**
 * 获取节点类型标签
 * @param type 节点类型
 * @returns 节点类型标签
 */
export function getNodeTypeLabel(type: string): string {
  const config = NODE_TYPE_MAP.get(type);
  return config?.label || type;
}

/**
 * 获取节点类型颜色
 * @param type 节点类型
 * @returns 节点类型颜色
 */
export function getNodeTypeColor(type: string): string {
  const config = NODE_TYPE_MAP.get(type);
  return config?.color || "#909399";
}

/**
 * 获取节点类型图标
 * @param type 节点类型
 * @returns 节点类型图标
 */
export function getNodeTypeIcon(type: string): string {
  const config = NODE_TYPE_MAP.get(type);
  return config?.icon || "document";
}

/**
 * 检查节点类型是否可配置
 * @param type 节点类型
 * @returns 是否可配置
 */
export function isNodeConfigurable(type: string): boolean {
  const config = NODE_TYPE_MAP.get(type);
  return config?.configurable ?? false;
}

/**
 * 获取可添加的节点类型（排除自动生成的节点）
 * @returns 可添加的节点类型列表
 */
export function getAddableNodeTypes(): NodeTypeConfig[] {
  return NODE_TYPE_CONFIGS.filter(
    (config) =>
      config.type !== BlockEnum.IterationStart &&
      config.type !== BlockEnum.LoopStart,
  );
}

/**
 * 按类别获取可添加的节点类型
 * @returns 按类别分组的节点类型
 */
export function getAddableNodeTypesByCategory(): Record<
  string,
  NodeTypeConfig[]
> {
  const addableTypes = getAddableNodeTypes();

  return addableTypes.reduce(
    (acc, config) => {
      if (!acc[config.category]) {
        acc[config.category] = [];
      }
      acc[config.category].push(config);
      return acc;
    },
    {} as Record<string, NodeTypeConfig[]>,
  );
}

/**
 * 搜索节点类型
 * @param query 搜索关键词
 * @returns 匹配的节点类型列表
 */
export function searchNodeTypes(query: string): NodeTypeConfig[] {
  const lowerQuery = query.toLowerCase();

  return NODE_TYPE_CONFIGS.filter(
    (config) =>
      config.label.toLowerCase().includes(lowerQuery) ||
      config.description.toLowerCase().includes(lowerQuery) ||
      config.type.toLowerCase().includes(lowerQuery),
  );
}
