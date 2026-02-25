/**
 * 工作流验证增强工具
 *
 * 提供更详细的工作流验证功能，包括：
 * - 节点配置完整性检查
 * - 连接有效性验证
 * - 循环依赖检测
 * - 数据流分析
 * - 变量引用有效性检查
 * - 孤立节点检测
 * - 可达性分析
 */

import type {
    ApiNodeConfig,
    ConditionNodeConfig,
    DatabaseNodeConfig,
    InputNodeConfig,
    LoopNodeConfig,
    OutputNodeConfig,
    ParallelNodeConfig,
    ScriptNodeConfig,
    SkillNodeConfig,
    TransformNodeConfig,
    WorkflowDSL,
    WorkflowDSLEdge,
    WorkflowDSLNode,
} from "../types/workflow-dsl";
import { VariableReferenceParser } from "./variable-reference-parser";

/**
 * 验证错误
 */
export interface ValidationError {
  type: "error" | "warning";
  code: string;
  message: string;
  nodeId?: string;
  edgeId?: string;
  suggestion?: string;
}

/**
 * 验证结果
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

/**
 * 验证工作流 DSL
 */
export function validateWorkflowDSL(
  workflow: WorkflowDSL | null | undefined,
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // 1. 基本结构验证
  if (!workflow) {
    errors.push({
      type: "error",
      code: "NULL_WORKFLOW",
      message: "工作流数据为空",
    });
    return { valid: false, errors, warnings };
  }

  if (!workflow.nodes || workflow.nodes.length === 0) {
    errors.push({
      type: "error",
      code: "NO_NODES",
      message: "工作流至少需要一个节点",
    });
    return { valid: false, errors, warnings };
  }

  // 2. 节点验证
  const nodeIds = new Set<string>();
  const inputNodes: WorkflowDSLNode[] = [];
  const outputNodes: WorkflowDSLNode[] = [];

  for (const node of workflow.nodes) {
    // 检查节点 ID 唯一性
    if (nodeIds.has(node.id)) {
      errors.push({
        type: "error",
        code: "DUPLICATE_NODE_ID",
        message: `节点 ID 重复: ${node.id}`,
        nodeId: node.id,
      });
    }
    nodeIds.add(node.id);

    // 收集输入输出节点
    if (node.type === "input") {
      inputNodes.push(node);
    } else if (node.type === "output") {
      outputNodes.push(node);
    }

    // 验证节点配置
    const nodeErrors = validateNodeConfig(node);
    errors.push(...nodeErrors.filter((e) => e.type === "error"));
    warnings.push(...nodeErrors.filter((e) => e.type === "warning"));
  }

  // 3. 检查输入输出节点
  if (inputNodes.length === 0) {
    warnings.push({
      type: "warning",
      code: "NO_INPUT_NODE",
      message: "工作流没有输入节点，可能无法接收参数",
      suggestion: "添加一个输入节点来定义工作流的输入参数",
    });
  }

  if (outputNodes.length === 0) {
    warnings.push({
      type: "warning",
      code: "NO_OUTPUT_NODE",
      message: "工作流没有输出节点，可能无法返回结果",
      suggestion: "添加一个输出节点来定义工作流的返回值",
    });
  }

  if (inputNodes.length > 1) {
    warnings.push({
      type: "warning",
      code: "MULTIPLE_INPUT_NODES",
      message: "工作流有多个输入节点，只有第一个会被使用",
      suggestion: "合并多个输入节点为一个",
    });
  }

  if (outputNodes.length > 1) {
    warnings.push({
      type: "warning",
      code: "MULTIPLE_OUTPUT_NODES",
      message: "工作流有多个输出节点，只有第一个会被使用",
      suggestion: "合并多个输出节点为一个",
    });
  }

  // 4. 边验证
  const edgeMap = new Map<string, WorkflowDSLEdge[]>();
  const incomingEdges = new Map<string, number>();
  const outgoingEdges = new Map<string, number>();

  for (const edge of workflow.edges) {
    // 检查源节点和目标节点是否存在
    if (!nodeIds.has(edge.source)) {
      errors.push({
        type: "error",
        code: "INVALID_EDGE_SOURCE",
        message: `边 ${edge.id} 的源节点 ${edge.source} 不存在`,
        edgeId: edge.id,
      });
    }

    if (!nodeIds.has(edge.target)) {
      errors.push({
        type: "error",
        code: "INVALID_EDGE_TARGET",
        message: `边 ${edge.id} 的目标节点 ${edge.target} 不存在`,
        edgeId: edge.id,
      });
    }

    // 统计入度和出度
    incomingEdges.set(edge.target, (incomingEdges.get(edge.target) || 0) + 1);
    outgoingEdges.set(edge.source, (outgoingEdges.get(edge.source) || 0) + 1);

    // 构建邻接表
    if (!edgeMap.has(edge.source)) {
      edgeMap.set(edge.source, []);
    }
    edgeMap.get(edge.source)!.push(edge);
  }

  // 5. 检查孤立节点
  for (const node of workflow.nodes) {
    const incoming = incomingEdges.get(node.id) || 0;
    const outgoing = outgoingEdges.get(node.id) || 0;

    if (
      incoming === 0 &&
      outgoing === 0 &&
      node.type !== "input" &&
      node.type !== "output"
    ) {
      warnings.push({
        type: "warning",
        code: "ISOLATED_NODE",
        message: `节点 ${node.label || node.id} 没有任何连接`,
        nodeId: node.id,
        suggestion: "连接此节点到工作流中，或删除它",
      });
    }

    // 检查输入节点是否有输出
    if (node.type === "input" && outgoing === 0) {
      warnings.push({
        type: "warning",
        code: "INPUT_NO_OUTPUT",
        message: `输入节点 ${node.label || node.id} 没有输出连接`,
        nodeId: node.id,
        suggestion: "将输入节点连接到其他节点",
      });
    }

    // 检查输出节点是否有输入
    if (node.type === "output" && incoming === 0) {
      warnings.push({
        type: "warning",
        code: "OUTPUT_NO_INPUT",
        message: `输出节点 ${node.label || node.id} 没有输入连接`,
        nodeId: node.id,
        suggestion: "将其他节点连接到输出节点",
      });
    }
  }

  // 6. 循环依赖检测
  const cycles = detectCycles(workflow.nodes, edgeMap);
  if (cycles.length > 0) {
    for (const cycle of cycles) {
      errors.push({
        type: "error",
        code: "CIRCULAR_DEPENDENCY",
        message: `检测到循环依赖: ${cycle.join(" → ")}`,
        suggestion: "移除循环中的某条连接，或使用循环节点",
      });
    }
  }

  // 7. 数据流分析
  const reachability = analyzeReachability(workflow.nodes, edgeMap);
  for (const [nodeId, reachable] of reachability.entries()) {
    if (
      !reachable &&
      workflow.nodes.find((n) => n.id === nodeId)?.type !== "input"
    ) {
      const node = workflow.nodes.find((n) => n.id === nodeId);
      warnings.push({
        type: "warning",
        code: "UNREACHABLE_NODE",
        message: `节点 ${node?.label || nodeId} 无法从输入节点到达`,
        nodeId,
        suggestion: "确保此节点与输入节点之间有连接路径",
      });
    }
  }

  // 8. 变量引用验证
  const varErrors = validateVariableReferences(workflow);
  errors.push(...varErrors.filter((e) => e.type === "error"));
  warnings.push(...varErrors.filter((e) => e.type === "warning"));

  console.log("[WorkflowValidator] 工作流验证完成", {
    valid: errors.length === 0,
    errorsCount: errors.length,
    warningsCount: warnings.length,
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 验证节点配置
 */
function validateNodeConfig(node: WorkflowDSLNode): ValidationError[] {
  const errors: ValidationError[] = [];

  console.log("[WorkflowValidator] 验证节点配置", {
    nodeId: node.id,
    nodeType: node.type,
    nodeLabel: node.label,
  });

  // 基本字段检查
  if (!node.label || node.label.trim() === "") {
    errors.push({
      type: "warning",
      code: "MISSING_NODE_LABEL",
      message: `节点 ${node.id} 缺少标签`,
      nodeId: node.id,
      suggestion: "为节点添加描述性标签",
    });
  }

  // 根据节点类型验证配置
  switch (node.type) {
    case "input": {
      const config = node.config as InputNodeConfig;
      if (!config.parameters || config.parameters.length === 0) {
        errors.push({
          type: "warning",
          code: "INPUT_NO_PARAMETERS",
          message: `输入节点 ${node.label || node.id} 没有定义参数`,
          nodeId: node.id,
          suggestion: "定义至少一个输入参数",
        });
      } else {
        // 验证参数定义
        for (const param of config.parameters) {
          if (!param.name || param.name.trim() === "") {
            errors.push({
              type: "error",
              code: "INPUT_PARAM_NO_NAME",
              message: `输入节点 ${node.label || node.id} 的参数缺少名称`,
              nodeId: node.id,
              suggestion: "为每个参数指定名称",
            });
          }
          if (!param.type) {
            errors.push({
              type: "warning",
              code: "INPUT_PARAM_NO_TYPE",
              message: `输入节点 ${node.label || node.id} 的参数 ${param.name} 缺少类型`,
              nodeId: node.id,
              suggestion: "为参数指定类型",
            });
          }
        }
      }
      break;
    }

    case "output": {
      const config = node.config as OutputNodeConfig;
      if (!config.returnType) {
        errors.push({
          type: "warning",
          code: "OUTPUT_NO_RETURN_TYPE",
          message: `输出节点 ${node.label || node.id} 没有定义返回类型`,
          nodeId: node.id,
          suggestion: "指定输出的数据类型",
        });
      }
      break;
    }

    case "condition": {
      const config = node.config as ConditionNodeConfig;
      if (!config.expression) {
        errors.push({
          type: "error",
          code: "CONDITION_NO_EXPRESSION",
          message: `条件节点 ${node.label || node.id} 缺少条件表达式`,
          nodeId: node.id,
          suggestion: "添加条件表达式",
        });
      }
      break;
    }

    case "transform": {
      const config = node.config as TransformNodeConfig;
      if (!config.expression && !config.operation) {
        errors.push({
          type: "warning",
          code: "TRANSFORM_NO_CONFIG",
          message: `转换节点 ${node.label || node.id} 缺少转换配置`,
          nodeId: node.id,
          suggestion: "配置转换操作或表达式",
        });
      }
      break;
    }

    case "api": {
      const config = node.config as ApiNodeConfig;
      if (!config.url) {
        errors.push({
          type: "error",
          code: "API_NO_URL",
          message: `API 节点 ${node.label || node.id} 缺少 URL`,
          nodeId: node.id,
          suggestion: "配置 API 地址",
        });
      }
      if (!config.method) {
        errors.push({
          type: "error",
          code: "API_NO_METHOD",
          message: `API 节点 ${node.label || node.id} 缺少 HTTP 方法`,
          nodeId: node.id,
          suggestion: "选择 HTTP 方法（GET, POST 等）",
        });
      }
      // 验证 URL 格式
      if (config.url && !isValidUrl(config.url)) {
        errors.push({
          type: "warning",
          code: "API_INVALID_URL",
          message: `API 节点 ${node.label || node.id} 的 URL 格式可能不正确`,
          nodeId: node.id,
          suggestion: "确保 URL 格式正确（包含协议和域名）",
        });
      }
      break;
    }

    case "loop": {
      const config = node.config as LoopNodeConfig;
      if (!config.source && !config.iterator) {
        errors.push({
          type: "error",
          code: "LOOP_NO_SOURCE",
          message: `循环节点 ${node.label || node.id} 缺少数据源`,
          nodeId: node.id,
          suggestion: "指定要循环的数据源",
        });
      }
      break;
    }

    case "parallel": {
      const config = node.config as ParallelNodeConfig;
      if (!config.errorStrategy) {
        errors.push({
          type: "warning",
          code: "PARALLEL_NO_ERROR_STRATEGY",
          message: `并行节点 ${node.label || node.id} 没有配置错误处理策略`,
          nodeId: node.id,
          suggestion: "配置错误处理策略",
        });
      }
      break;
    }

    case "script": {
      const config = node.config as ScriptNodeConfig;
      if (!config.code) {
        errors.push({
          type: "error",
          code: "SCRIPT_NO_CODE",
          message: `脚本节点 ${node.label || node.id} 缺少代码`,
          nodeId: node.id,
          suggestion: "添加脚本代码",
        });
      }
      if (!config.language) {
        errors.push({
          type: "warning",
          code: "SCRIPT_NO_LANGUAGE",
          message: `脚本节点 ${node.label || node.id} 没有指定语言`,
          nodeId: node.id,
          suggestion: "指定脚本语言（如 JavaScript, Python）",
        });
      }
      break;
    }

    case "database": {
      const config = node.config as DatabaseNodeConfig;
      if (!config.query) {
        errors.push({
          type: "error",
          code: "DATABASE_NO_QUERY",
          message: `数据库节点 ${node.label || node.id} 缺少查询语句`,
          nodeId: node.id,
          suggestion: "添加 SQL 查询",
        });
      }
      if (!config.connection) {
        errors.push({
          type: "warning",
          code: "DATABASE_NO_CONNECTION",
          message: `数据库节点 ${node.label || node.id} 缺少数据库连接配置`,
          nodeId: node.id,
          suggestion: "配置数据库连接",
        });
      }
      break;
    }

    case "skill": {
      const config = node.config as SkillNodeConfig;
      if (!config.skillId) {
        errors.push({
          type: "error",
          code: "SKILL_NO_ID",
          message: `技能节点 ${node.label || node.id} 缺少技能 ID`,
          nodeId: node.id,
          suggestion: "选择要调用的技能",
        });
      }
      break;
    }
  }

  console.log("[WorkflowValidator] 节点配置验证完成", {
    nodeId: node.id,
    errorsCount: errors.filter((e) => e.type === "error").length,
    warningsCount: errors.filter((e) => e.type === "warning").length,
  });

  return errors;
}

/**
 * 验证 URL 格式
 */
function isValidUrl(url: string): boolean {
  // 简单的 URL 格式验证
  try {
    // 如果包含变量引用，跳过验证
    if (url.includes("{{") && url.includes("}}")) {
      return true;
    }
    new URL(url);
    return true;
  } catch {
    // 检查是否是相对路径或包含变量
    return url.startsWith("/") || url.includes("{{");
  }
}

/**
 * 验证变量引用
 * 检查工作流中的变量引用是否有效
 */
export function validateVariableReferences(
  workflow: WorkflowDSL,
): ValidationError[] {
  const errors: ValidationError[] = [];
  const nodeIds = new Set(workflow.nodes.map((n) => n.id));

  console.log("[WorkflowValidator] 开始验证变量引用", {
    nodesCount: workflow.nodes.length,
  });

  for (const node of workflow.nodes) {
    // 检查节点配置中的文本字段
    const configStr = JSON.stringify(node.config);
    const references = VariableReferenceParser.parse(configStr);

    for (const ref of references) {
      const [nodeId, ...rest] = ref.selector;

      // 检查引用的节点是否存在
      if (!nodeIds.has(nodeId)) {
        errors.push({
          type: "error",
          code: "INVALID_VARIABLE_REFERENCE",
          message: `节点 ${node.label || node.id} 引用了不存在的节点: ${nodeId}`,
          nodeId: node.id,
          suggestion: `检查变量引用 ${ref.raw}，确保引用的节点存在`,
        });
      }

      // 检查是否引用了自己（可能导致循环）
      if (nodeId === node.id) {
        errors.push({
          type: "warning",
          code: "SELF_REFERENCE",
          message: `节点 ${node.label || node.id} 引用了自己的输出`,
          nodeId: node.id,
          suggestion: "避免节点引用自己的输出，这可能导致问题",
        });
      }
    }
  }

  console.log("[WorkflowValidator] 变量引用验证完成", {
    errorsCount: errors.length,
  });

  return errors;
}

/**
 * 检测循环依赖
 */
function detectCycles(
  nodes: WorkflowDSLNode[],
  edgeMap: Map<string, WorkflowDSLEdge[]>,
): string[][] {
  const cycles: string[][] = [];
  const visited = new Set<string>();
  const recursionStack = new Set<string>();
  const path: string[] = [];

  function dfs(nodeId: string): boolean {
    visited.add(nodeId);
    recursionStack.add(nodeId);
    path.push(nodeId);

    const edges = edgeMap.get(nodeId) || [];
    for (const edge of edges) {
      if (!visited.has(edge.target)) {
        if (dfs(edge.target)) {
          return true;
        }
      } else if (recursionStack.has(edge.target)) {
        // 找到循环
        const cycleStart = path.indexOf(edge.target);
        cycles.push([...path.slice(cycleStart), edge.target]);
        return true;
      }
    }

    recursionStack.delete(nodeId);
    path.pop();
    return false;
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      dfs(node.id);
    }
  }

  return cycles;
}

/**
 * 分析节点可达性
 */
function analyzeReachability(
  nodes: WorkflowDSLNode[],
  edgeMap: Map<string, WorkflowDSLEdge[]>,
): Map<string, boolean> {
  const reachability = new Map<string, boolean>();
  const inputNodes = nodes.filter((n) => n.type === "input");

  // 初始化所有节点为不可达
  for (const node of nodes) {
    reachability.set(node.id, false);
  }

  // 从输入节点开始 BFS
  const queue: string[] = inputNodes.map((n) => n.id);
  const visited = new Set<string>();

  while (queue.length > 0) {
    const nodeId = queue.shift()!;
    if (visited.has(nodeId)) continue;

    visited.add(nodeId);
    reachability.set(nodeId, true);

    const edges = edgeMap.get(nodeId) || [];
    for (const edge of edges) {
      if (!visited.has(edge.target)) {
        queue.push(edge.target);
      }
    }
  }

  return reachability;
}
