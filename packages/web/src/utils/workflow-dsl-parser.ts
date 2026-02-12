/**
 * Workflow DSL 解析器
 *
 * 负责将 YAML frontmatter 中的 workflow 字段解析为 WorkflowDSL 对象，
 * 并提供 DSL 与 WorkflowData 之间的双向转换功能。
 */

import * as yaml from "js-yaml";
import type {
    WorkflowData,
    WorkflowEdge,
    WorkflowNode,
} from "../types/workflow";
import type {
    FormatError,
    WorkflowDSL,
    WorkflowDSLEdge,
    WorkflowDSLNode,
    WorkflowSource,
} from "../types/workflow-dsl";

/**
 * 解析结果
 */
export interface ParseResult {
  success: boolean;
  data?: WorkflowDSL;
  errors?: FormatError[];
}

/**
 * 从 YAML frontmatter 文本中提取并解析 WorkflowDSL
 *
 * @param yamlContent - YAML frontmatter 文本（包含 --- 标记）
 * @returns 解析结果，包含数据或错误信息
 */
export function parseWorkflowDSL(yamlContent: string): ParseResult {
  const errors: FormatError[] = [];

  try {
    // 1. 移除 YAML frontmatter 标记（--- 开头和结尾）
    let content = yamlContent.trim();
    if (content.startsWith("---")) {
      content = content.substring(3);
    }
    if (content.endsWith("---")) {
      content = content.substring(0, content.length - 3);
    }

    // 2. 解析 YAML
    let parsed: any;
    try {
      parsed = yaml.load(content);
    } catch (yamlError: any) {
      errors.push({
        type: "syntax",
        message: `YAML 语法错误: ${yamlError.message}`,
        line: yamlError.mark?.line,
        column: yamlError.mark?.column,
      });
      return { success: false, errors };
    }

    // 3. 检查是否包含 workflow 字段
    if (!parsed || typeof parsed !== "object") {
      errors.push({
        type: "structure",
        message: "YAML 内容不是有效的对象",
      });
      return { success: false, errors };
    }

    if (!parsed.workflow) {
      // 没有 workflow 字段不算错误，返回成功但无数据
      console.log("[parseWorkflowDSL] 未找到 workflow 字段");
      return { success: true, data: undefined };
    }

    let workflowData = parsed.workflow;
    console.log("[parseWorkflowDSL] workflow 字段类型:", typeof workflowData);

    // 4. 如果 workflow 是字符串（使用了 | 或 > 语法），需要再次解析
    if (typeof workflowData === "string") {
      console.log("[parseWorkflowDSL] workflow 是字符串，尝试解析为对象");
      try {
        workflowData = yaml.load(workflowData);
        console.log("[parseWorkflowDSL] workflow 字符串解析成功");
      } catch (yamlError: any) {
        console.error("[parseWorkflowDSL] workflow 字符串解析失败:", yamlError);
        errors.push({
          type: "syntax",
          message: `workflow 字段 YAML 语法错误: ${yamlError.message}`,
          line: yamlError.mark?.line,
          column: yamlError.mark?.column,
        });
        return { success: false, errors };
      }
    }

    // 5. 验证 workflow 结构
    if (typeof workflowData !== "object") {
      console.error(
        "[parseWorkflowDSL] workflow 不是对象:",
        typeof workflowData,
      );
      errors.push({
        type: "structure",
        message: "workflow 字段必须是对象",
      });
      return { success: false, errors };
    }

    console.log(
      "[parseWorkflowDSL] workflow 对象字段:",
      Object.keys(workflowData),
    );

    // 5. 验证必填字段
    if (!workflowData.version) {
      errors.push({
        type: "structure",
        message: "缺少必填字段: version",
      });
    }

    if (!workflowData.source) {
      errors.push({
        type: "structure",
        message: "缺少必填字段: source",
      });
    }

    if (!Array.isArray(workflowData.nodes)) {
      errors.push({
        type: "structure",
        message: "nodes 字段必须是数组",
      });
    }

    if (!Array.isArray(workflowData.edges)) {
      errors.push({
        type: "structure",
        message: "edges 字段必须是数组",
      });
    }

    if (errors.length > 0) {
      return { success: false, errors };
    }

    // 6. 验证节点
    const nodeIds = new Set<string>();
    for (let i = 0; i < workflowData.nodes.length; i++) {
      const node = workflowData.nodes[i];
      const nodeErrors = validateNode(node, i);

      if (nodeErrors.length > 0) {
        errors.push(...nodeErrors);
      }

      // 检查节点 ID 唯一性
      if (node.id) {
        if (nodeIds.has(node.id)) {
          errors.push({
            type: "structure",
            message: `节点 ID 重复: ${node.id}`,
            nodeId: node.id,
          });
        }
        nodeIds.add(node.id);
      }
    }

    // 7. 验证连接
    for (let i = 0; i < workflowData.edges.length; i++) {
      const edge = workflowData.edges[i];
      const edgeErrors = validateEdge(edge, i, nodeIds);

      if (edgeErrors.length > 0) {
        errors.push(...edgeErrors);
      }
    }

    if (errors.length > 0) {
      return { success: false, errors };
    }

    // 8. 构建 WorkflowDSL 对象
    const dsl: WorkflowDSL = {
      version: workflowData.version,
      source: workflowData.source,
      variables: workflowData.variables || {},
      nodes: workflowData.nodes,
      edges: workflowData.edges,
    };

    return { success: true, data: dsl };
  } catch (error: any) {
    errors.push({
      type: "syntax",
      message: `解析失败: ${error.message}`,
    });
    return { success: false, errors };
  }
}

/**
 * 验证节点
 */
function validateNode(node: any, index: number): FormatError[] {
  const errors: FormatError[] = [];
  const prefix = `节点 [${index}]`;

  // 验证必填字段
  if (!node.id) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 id`,
    });
  }

  if (!node.type) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 type`,
      nodeId: node.id,
    });
  } else {
    // 验证节点类型
    const validTypes = [
      "input",
      "output",
      "condition",
      "transform",
      "api",
      "loop",
      "parallel",
    ];
    if (!validTypes.includes(node.type)) {
      errors.push({
        type: "structure",
        message: `${prefix}: 无效的节点类型 "${node.type}"`,
        nodeId: node.id,
      });
    }
  }

  if (!node.label) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 label`,
      nodeId: node.id,
    });
  }

  if (!node.position || typeof node.position !== "object") {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少或无效的 position 字段`,
      nodeId: node.id,
    });
  } else {
    if (typeof node.position.x !== "number") {
      errors.push({
        type: "structure",
        message: `${prefix}: position.x 必须是数字`,
        nodeId: node.id,
      });
    }
    if (typeof node.position.y !== "number") {
      errors.push({
        type: "structure",
        message: `${prefix}: position.y 必须是数字`,
        nodeId: node.id,
      });
    }
  }

  if (!node.config || typeof node.config !== "object") {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少或无效的 config 字段`,
      nodeId: node.id,
    });
  } else {
    // 根据节点类型验证 config
    const configErrors = validateNodeConfig(node.type, node.config, node.id);
    errors.push(...configErrors);
  }

  return errors;
}

/**
 * 验证节点配置
 */
function validateNodeConfig(
  type: string,
  config: any,
  nodeId: string,
): FormatError[] {
  const errors: FormatError[] = [];
  const prefix = `节点 ${nodeId} 的配置`;

  switch (type) {
    case "input":
      if (!Array.isArray(config.parameters)) {
        errors.push({
          type: "config",
          message: `${prefix}: parameters 必须是数组`,
          nodeId,
        });
      }
      break;

    case "output":
      if (!config.returnType) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 returnType`,
          nodeId,
        });
      }
      if (!config.returnDescription) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 returnDescription`,
          nodeId,
        });
      }
      break;

    case "condition":
      if (!config.expression) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 expression`,
          nodeId,
        });
      }
      break;

    case "transform":
      if (!config.operation) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 operation`,
          nodeId,
        });
      } else {
        const validOperations = ["map", "filter", "reduce", "custom"];
        if (!validOperations.includes(config.operation)) {
          errors.push({
            type: "config",
            message: `${prefix}: 无效的 operation "${config.operation}"`,
            nodeId,
          });
        }
      }
      if (!config.expression) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 expression`,
          nodeId,
        });
      }
      break;

    case "api":
      if (!config.url) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 url`,
          nodeId,
        });
      }
      if (!config.method) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 method`,
          nodeId,
        });
      } else {
        const validMethods = ["GET", "POST", "PUT", "DELETE", "PATCH"];
        if (!validMethods.includes(config.method)) {
          errors.push({
            type: "config",
            message: `${prefix}: 无效的 method "${config.method}"`,
            nodeId,
          });
        }
      }
      break;

    case "loop":
      if (!config.iterator) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 iterator`,
          nodeId,
        });
      }
      if (!config.source) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 source`,
          nodeId,
        });
      }
      break;

    case "parallel":
      if (!config.errorStrategy) {
        errors.push({
          type: "config",
          message: `${prefix}: 缺少必填字段 errorStrategy`,
          nodeId,
        });
      } else {
        const validStrategies = ["all", "allSettled", "race"];
        if (!validStrategies.includes(config.errorStrategy)) {
          errors.push({
            type: "config",
            message: `${prefix}: 无效的 errorStrategy "${config.errorStrategy}"`,
            nodeId,
          });
        }
      }
      break;
  }

  return errors;
}

/**
 * 验证连接
 */
function validateEdge(
  edge: any,
  index: number,
  nodeIds: Set<string>,
): FormatError[] {
  const errors: FormatError[] = [];
  const prefix = `连接 [${index}]`;

  // 验证必填字段
  if (!edge.id) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 id`,
    });
  }

  if (!edge.source) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 source`,
    });
  } else if (!nodeIds.has(edge.source)) {
    errors.push({
      type: "reference",
      message: `${prefix}: source 引用的节点 "${edge.source}" 不存在`,
    });
  }

  if (!edge.target) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 target`,
    });
  } else if (!nodeIds.has(edge.target)) {
    errors.push({
      type: "reference",
      message: `${prefix}: target 引用的节点 "${edge.target}" 不存在`,
    });
  }

  return errors;
}

/**
 * 将 WorkflowDSL 转换为 WorkflowData 格式（兼容 Vue Flow）
 *
 * @param dsl - WorkflowDSL 对象
 * @returns WorkflowData 对象
 */
export function dslToWorkflowData(dsl: WorkflowDSL): WorkflowData {
  const nodes: WorkflowNode[] = dsl.nodes.map((dslNode) => ({
    id: dslNode.id,
    type: dslNode.type,
    position: dslNode.position,
    data: {
      label: dslNode.label,
      config: dslNode.config,
    },
  }));

  const edges: WorkflowEdge[] = dsl.edges.map((dslEdge) => ({
    id: dslEdge.id,
    source: dslEdge.source,
    target: dslEdge.target,
    sourceHandle: dslEdge.sourceHandle,
    targetHandle: dslEdge.targetHandle,
    type: dslEdge.type,
    label: dslEdge.label,
  }));

  return {
    nodes,
    edges,
    variables: dsl.variables,
    metadata: {
      version: dsl.version,
      description: "",
    },
  };
}

/**
 * 将 WorkflowData 转换为 WorkflowDSL 格式
 *
 * @param data - WorkflowData 对象
 * @param source - 数据来源标记（默认为 'workflow'）
 * @returns WorkflowDSL 对象
 */
export function workflowDataToDSL(
  data: WorkflowData,
  source: WorkflowSource = "workflow",
): WorkflowDSL {
  const nodes: WorkflowDSLNode[] = data.nodes.map((node) => ({
    id: node.id,
    type: node.type,
    label: node.data.label,
    position: node.position,
    config: node.data.config,
  }));

  const edges: WorkflowDSLEdge[] = data.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: edge.type,
    label: edge.label,
  }));

  return {
    version: "1.0",
    source,
    variables: data.variables || {},
    nodes,
    edges,
  };
}
