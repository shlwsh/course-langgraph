/**
 * 工作流节点端口配置
 *
 * 定义每种节点类型的输入输出端口
 */

import { BlockEnum } from "../types/workflow-dsl-enhanced";

/**
 * 端口配置
 */
export interface PortConfig {
  id: string;
  name: string;
  type: string;
  required: boolean;
  description?: string;
}

/**
 * 节点端口配置
 */
export interface NodePortsConfig {
  inputs: PortConfig[];
  outputs: PortConfig[];
}

/**
 * 获取节点的默认输入端口
 * @param nodeType 节点类型
 * @returns 输入端口配置数组
 */
export function getDefaultInputs(nodeType: string): PortConfig[] {
  const inputsMap: Record<string, PortConfig[]> = {
    // 基础节点
    [BlockEnum.Start]: [],
    [BlockEnum.End]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: true,
        description: "工作流的最终输出",
      },
    ],
    [BlockEnum.Answer]: [
      {
        id: "in",
        name: "输入",
        type: "string",
        required: true,
        description: "要返回给用户的回答",
      },
    ],

    // 逻辑控制
    [BlockEnum.IfElse]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: true,
        description: "用于条件判断的输入",
      },
    ],
    [BlockEnum.QuestionClassifier]: [
      {
        id: "in",
        name: "问题",
        type: "string",
        required: true,
        description: "用户的问题",
      },
    ],
    [BlockEnum.Iteration]: [
      {
        id: "in",
        name: "数组",
        type: "array",
        required: true,
        description: "要迭代的数组",
      },
    ],
    [BlockEnum.Loop]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: false,
        description: "循环的初始输入",
      },
    ],
    [BlockEnum.Parallel]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: true,
        description: "并行分支的输入",
      },
    ],

    // AI 模型
    [BlockEnum.LLM]: [
      {
        id: "in",
        name: "输入",
        type: "string",
        required: false,
        description: "LLM 的输入文本",
      },
    ],
    [BlockEnum.Agent]: [
      {
        id: "in",
        name: "输入",
        type: "string",
        required: false,
        description: "Agent 的输入",
      },
    ],
    [BlockEnum.KnowledgeRetrieval]: [
      {
        id: "in",
        name: "查询",
        type: "string",
        required: true,
        description: "检索查询文本",
      },
    ],

    // 数据处理
    [BlockEnum.Code]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: false,
        description: "代码的输入参数",
      },
    ],
    [BlockEnum.TemplateTransform]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: true,
        description: "模板的输入数据",
      },
    ],
    [BlockEnum.VariableAggregator]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: false,
        description: "要聚合的变量",
      },
    ],
    [BlockEnum.VariableAssigner]: [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: false,
        description: "要赋值的数据",
      },
    ],
    [BlockEnum.ParameterExtractor]: [
      {
        id: "in",
        name: "文本",
        type: "string",
        required: true,
        description: "要提取参数的文本",
      },
    ],

    // 集成服务
    [BlockEnum.HttpRequest]: [
      {
        id: "in",
        name: "参数",
        type: "object",
        required: false,
        description: "HTTP 请求参数",
      },
    ],
    [BlockEnum.Tool]: [
      {
        id: "in",
        name: "参数",
        type: "object",
        required: false,
        description: "工具调用参数",
      },
    ],

    // 高级功能
    [BlockEnum.IterationStart]: [],
    [BlockEnum.LoopStart]: [],
  };

  return (
    inputsMap[nodeType] || [
      {
        id: "in",
        name: "输入",
        type: "any",
        required: false,
        description: "节点输入",
      },
    ]
  );
}

/**
 * 获取节点的默认输出端口
 * @param nodeType 节点类型
 * @returns 输出端口配置数组
 */
export function getDefaultOutputs(nodeType: string): PortConfig[] {
  const outputsMap: Record<string, PortConfig[]> = {
    // 基础节点
    [BlockEnum.Start]: [
      {
        id: "out",
        name: "输出",
        type: "object",
        required: true,
        description: "工作流的初始输入",
      },
    ],
    [BlockEnum.End]: [],
    [BlockEnum.Answer]: [],

    // 逻辑控制
    [BlockEnum.IfElse]: [
      {
        id: "true",
        name: "真",
        type: "any",
        required: true,
        description: "条件为真时的输出",
      },
      {
        id: "false",
        name: "假",
        type: "any",
        required: true,
        description: "条件为假时的输出",
      },
    ],
    [BlockEnum.QuestionClassifier]: [
      {
        id: "class_1",
        name: "类别 1",
        type: "any",
        required: true,
        description: "分类结果 1",
      },
      {
        id: "class_2",
        name: "类别 2",
        type: "any",
        required: true,
        description: "分类结果 2",
      },
    ],
    [BlockEnum.Iteration]: [
      {
        id: "out",
        name: "结果",
        type: "array",
        required: true,
        description: "迭代的结果数组",
      },
    ],
    [BlockEnum.Loop]: [
      {
        id: "out",
        name: "输出",
        type: "any",
        required: true,
        description: "循环的最终输出",
      },
    ],
    [BlockEnum.Parallel]: [
      {
        id: "out",
        name: "结果",
        type: "array",
        required: true,
        description: "并行分支的结果数组",
      },
    ],

    // AI 模型
    [BlockEnum.LLM]: [
      {
        id: "out",
        name: "文本",
        type: "string",
        required: true,
        description: "LLM 生成的文本",
      },
    ],
    [BlockEnum.Agent]: [
      {
        id: "out",
        name: "结果",
        type: "object",
        required: true,
        description: "Agent 的执行结果",
      },
    ],
    [BlockEnum.KnowledgeRetrieval]: [
      {
        id: "out",
        name: "检索结果",
        type: "array",
        required: true,
        description: "检索到的文档列表",
      },
    ],

    // 数据处理
    [BlockEnum.Code]: [
      {
        id: "out",
        name: "输出",
        type: "any",
        required: true,
        description: "代码的执行结果",
      },
    ],
    [BlockEnum.TemplateTransform]: [
      {
        id: "out",
        name: "输出",
        type: "string",
        required: true,
        description: "转换后的文本",
      },
    ],
    [BlockEnum.VariableAggregator]: [
      {
        id: "out",
        name: "聚合结果",
        type: "object",
        required: true,
        description: "聚合后的变量对象",
      },
    ],
    [BlockEnum.VariableAssigner]: [
      {
        id: "out",
        name: "输出",
        type: "any",
        required: true,
        description: "赋值后的变量",
      },
    ],
    [BlockEnum.ParameterExtractor]: [
      {
        id: "out",
        name: "参数",
        type: "object",
        required: true,
        description: "提取的参数对象",
      },
    ],

    // 集成服务
    [BlockEnum.HttpRequest]: [
      {
        id: "out",
        name: "响应",
        type: "object",
        required: true,
        description: "HTTP 响应数据",
      },
    ],
    [BlockEnum.Tool]: [
      {
        id: "out",
        name: "结果",
        type: "any",
        required: true,
        description: "工具的执行结果",
      },
    ],

    // 高级功能
    [BlockEnum.IterationStart]: [
      {
        id: "out",
        name: "输出",
        type: "any",
        required: true,
        description: "迭代项",
      },
    ],
    [BlockEnum.LoopStart]: [
      {
        id: "out",
        name: "输出",
        type: "any",
        required: true,
        description: "循环输出",
      },
    ],
  };

  return (
    outputsMap[nodeType] || [
      {
        id: "out",
        name: "输出",
        type: "any",
        required: true,
        description: "节点输出",
      },
    ]
  );
}

/**
 * 获取节点的完整端口配置
 * @param nodeType 节点类型
 * @returns 节点端口配置
 */
export function getNodePorts(nodeType: string): NodePortsConfig {
  return {
    inputs: getDefaultInputs(nodeType),
    outputs: getDefaultOutputs(nodeType),
  };
}

/**
 * 检查端口类型是否兼容
 * @param sourceType 源端口类型
 * @param targetType 目标端口类型
 * @returns 是否兼容
 */
export function arePortTypesCompatible(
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

  // 整数可以转换为数字
  if (sourceType === "integer" && targetType === "number") {
    return true;
  }

  // 数组类型兼容性
  if (sourceType.startsWith("array") && targetType === "array") {
    return true;
  }

  if (sourceType === "array" && targetType.startsWith("array")) {
    return true;
  }

  // 对象类型兼容性
  if (sourceType === "object" && targetType === "any") {
    return true;
  }

  return false;
}

/**
 * 获取端口的显示名称
 * @param port 端口配置
 * @returns 显示名称
 */
export function getPortDisplayName(port: PortConfig): string {
  return port.required ? `${port.name} *` : port.name;
}

/**
 * 获取端口的工具提示
 * @param port 端口配置
 * @returns 工具提示文本
 */
export function getPortTooltip(port: PortConfig): string {
  const parts: string[] = [];

  parts.push(`名称: ${port.name}`);
  parts.push(`类型: ${port.type}`);
  parts.push(`必需: ${port.required ? "是" : "否"}`);

  if (port.description) {
    parts.push(`说明: ${port.description}`);
  }

  return parts.join("\n");
}
