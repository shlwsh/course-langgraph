/**
 * Workflow DSL 解析器
 *
 * 负责将独立 .yaml 工作流文件的 YAML 内容解析为 WorkflowDSL 对象。
 * 注意：不再需要 WorkflowData 格式，统一使用 WorkflowDSL。
 */

import * as yaml from "js-yaml";
import type { FormatError, WorkflowDSL } from "../types/workflow-dsl";
import { normalizeEdges } from "./edge-utils";

/**
 * 解析结果
 */
export interface ParseResult {
  success: boolean;
  data?: WorkflowDSL;
  errors?: FormatError[];
  warnings?: FormatError[];
}

/**
 * 所有合法的节点类型（与后端 NodeType 对齐）
 */
const validNodeTypes = [
  "input",
  "output",
  "condition",
  "transform",
  "api",
  "loop",
  "parallel",
  "skill",
  "script",
  "database",
];

/**
 * 根据节点类型返回默认 config
 */
function getDefaultNodeConfig(type: string): Record<string, any> {
  switch (type) {
    case "input":
      return { parameters: [] };
    case "output":
      return { returnType: "object", returnDescription: "" };
    case "condition":
      return { expression: "" };
    case "transform":
      return { operation: "custom", expression: "" };
    case "api":
      return { url: "", method: "GET" };
    case "loop":
      return { iterator: "item", source: "" };
    case "parallel":
      return { errorStrategy: "all" };
    case "skill":
      return { skillId: "", parameters: {} };
    case "script":
      return { language: "typescript", code: "" };
    case "database":
      return { connection: "", query: "" };
    default:
      return {};
  }
}

/**
 * 从独立 .yaml 工作流文件的 YAML 内容中解析 WorkflowDSL
 *
 * @param yamlContent - .yaml 工作流文件的 YAML 内容
 * @returns 解析结果，包含数据或错误信息以及警告
 */
export function parseWorkflowDSL(yamlContent: string): ParseResult {
  const errors: FormatError[] = [];
  const warnings: FormatError[] = [];

  try {
    // 1. 移除可能存在的 YAML frontmatter 标记
    // 只去除首行独立的 ---，保留文档内部的 --- 分隔符
    let content = yamlContent.trim();
    if (/^---\s*(\r?\n|$)/.test(content)) {
      // 首行是独立的 ---（后面跟换行或结束），剥离它
      content = content.replace(/^---\s*\r?\n/, "");
    }
    // 去除末尾独立的 --- 标记
    if (/\r?\n---\s*$/.test(content)) {
      content = content.replace(/\r?\n---\s*$/, "");
    }
    content = content.trim();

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
      return { success: false, errors, warnings };
    }

    // 3. 验证解析结果
    if (!parsed || typeof parsed !== "object") {
      errors.push({
        type: "structure",
        message: "YAML 内容不是有效的对象",
      });
      return { success: false, errors, warnings };
    }

    console.log(
      "[parseWorkflowDSL] 解析的工作流对象字段:",
      Object.keys(parsed),
    );
    console.log(
      "[parseWorkflowDSL] 完整的解析对象:",
      JSON.stringify(parsed, null, 2),
    );

    // 4. 验证必填字段（独立 .yaml 工作流文件格式）
    // version 和 source 缺失时自动补默认值，转为 warning
    if (!parsed.version) {
      warnings.push({
        type: "structure",
        message: '缺少 version 字段，已自动设为 "1.0"',
      });
      parsed.version = "1.0";
    }

    if (!parsed.source) {
      warnings.push({
        type: "structure",
        message: '缺少 source 字段，已自动设为 "imported"',
      });
      parsed.source = "imported";
    }

    if (!Array.isArray(parsed.nodes)) {
      errors.push({
        type: "structure",
        message: "nodes 字段必须是数组",
      });
    }

    if (!Array.isArray(parsed.edges)) {
      // edges 缺失时自动补空数组
      if (parsed.edges === undefined || parsed.edges === null) {
        warnings.push({
          type: "structure",
          message: "缺少 edges 字段，已自动设为空数组",
        });
        parsed.edges = [];
      } else {
        errors.push({
          type: "structure",
          message: "edges 字段必须是数组",
        });
      }
    }

    if (errors.length > 0) {
      return { success: false, errors, warnings };
    }

    // 5. 验证并修复节点
    const nodeIds = new Set<string>();
    for (let i = 0; i < parsed.nodes.length; i++) {
      const node = parsed.nodes[i];
      const { errors: nodeErrors, warnings: nodeWarnings } = validateAndFixNode(
        node,
        i,
      );

      errors.push(...nodeErrors);
      warnings.push(...nodeWarnings);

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

    // 6. 验证并修复连接
    for (let i = 0; i < parsed.edges.length; i++) {
      const edge = parsed.edges[i];
      const { errors: edgeErrors, warnings: edgeWarnings } = validateAndFixEdge(
        edge,
        i,
        nodeIds,
      );

      errors.push(...edgeErrors);
      warnings.push(...edgeWarnings);
    }

    // errors 中有阻断性错误时返回失败
    if (errors.length > 0) {
      return { success: false, errors, warnings };
    }

    // 7. 最终规范化边对象数组，确保所有边都包含 type 属性
    const normalizedEdges = normalizeEdges(parsed.edges);
    console.log("[parseWorkflowDSL] 边对象已规范化", {
      original: parsed.edges.length,
      normalized: normalizedEdges.length,
    });

    // 8. 构建 WorkflowDSL 对象
    const dsl: WorkflowDSL = {
      version: parsed.version,
      source: parsed.source,
      variables: parsed.variables || {},
      nodes: parsed.nodes,
      edges: normalizedEdges,
    };

    console.log("[parseWorkflowDSL] 解析成功");
    return { success: true, data: dsl, warnings };
  } catch (error: any) {
    errors.push({
      type: "syntax",
      message: `解析失败: ${error.message}`,
    });
    return { success: false, errors, warnings };
  }
}

/**
 * 验证并修复节点（容错）
 * 对缺失的非关键字段自动补全默认值并产生 warning，而非 error
 */
function validateAndFixNode(
  node: any,
  index: number,
): { errors: FormatError[]; warnings: FormatError[] } {
  const errors: FormatError[] = [];
  const warnings: FormatError[] = [];
  const prefix = `节点 [${index}]`;

  // id 是真正必填的
  if (!node.id) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 id`,
    });
    return { errors, warnings };
  }

  // type 是真正必填的
  if (!node.type) {
    errors.push({
      type: "structure",
      message: `${prefix}: 缺少必填字段 type`,
      nodeId: node.id,
    });
    return { errors, warnings };
  }

  // 验证节点类型
  if (!validNodeTypes.includes(node.type)) {
    errors.push({
      type: "structure",
      message: `${prefix}: 无效的节点类型 "${node.type}"，支持的类型: ${validNodeTypes.join(", ")}`,
      nodeId: node.id,
    });
    return { errors, warnings };
  }

  // label 缺失时自动生成
  if (!node.label) {
    node.label = `${node.type}_${node.id}`;
    warnings.push({
      type: "structure",
      message: `${prefix}: 缺少 label 字段，已自动生成为 "${node.label}"`,
      nodeId: node.id,
    });
  }

  // position 缺失时自动生成默认位置（基于索引自动布局）
  if (!node.position || typeof node.position !== "object") {
    const col = index % 3;
    const row = Math.floor(index / 3);
    node.position = { x: 100 + col * 250, y: 100 + row * 200 };
    warnings.push({
      type: "structure",
      message: `${prefix}: 缺少 position 字段，已自动生成默认位置`,
      nodeId: node.id,
    });
  } else {
    if (typeof node.position.x !== "number") {
      node.position.x = 100 + (index % 3) * 250;
      warnings.push({
        type: "structure",
        message: `${prefix}: position.x 不是数字，已自动修正`,
        nodeId: node.id,
      });
    }
    if (typeof node.position.y !== "number") {
      node.position.y = 100 + Math.floor(index / 3) * 200;
      warnings.push({
        type: "structure",
        message: `${prefix}: position.y 不是数字，已自动修正`,
        nodeId: node.id,
      });
    }
  }

  // config 缺失时提供类型对应的空默认值
  if (!node.config || typeof node.config !== "object") {
    node.config = getDefaultNodeConfig(node.type);
    warnings.push({
      type: "structure",
      message: `${prefix}: 缺少 config 字段，已自动补充默认配置`,
      nodeId: node.id,
    });
  } else {
    // 根据节点类型验证 config，降级为 warning
    const configWarnings = validateNodeConfig(node.type, node.config, node.id);
    warnings.push(...configWarnings);
  }

  return { errors, warnings };
}

/**
 * 验证节点配置（所有缺失字段降级为 warning，不阻断解析）
 */
function validateNodeConfig(
  type: string,
  config: any,
  nodeId: string,
): FormatError[] {
  const warnings: FormatError[] = [];
  const prefix = `节点 ${nodeId} 的配置`;

  switch (type) {
    case "input":
      if (!Array.isArray(config.parameters)) {
        warnings.push({
          type: "config",
          message: `${prefix}: parameters 应为数组，已自动设为空数组`,
          nodeId,
        });
        config.parameters = [];
      }
      break;

    case "output":
      if (!config.returnType) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 returnType 字段`,
          nodeId,
        });
      }
      if (!config.returnDescription) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 returnDescription 字段`,
          nodeId,
        });
      }
      break;

    case "condition":
      if (!config.expression) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 expression 字段`,
          nodeId,
        });
      }
      break;

    case "transform":
      if (!config.operation) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 operation 字段`,
          nodeId,
        });
      } else {
        const validOperations = ["map", "filter", "reduce", "custom"];
        if (!validOperations.includes(config.operation)) {
          warnings.push({
            type: "config",
            message: `${prefix}: 无效的 operation "${config.operation}"`,
            nodeId,
          });
        }
      }
      if (!config.expression) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 expression 字段`,
          nodeId,
        });
      }
      break;

    case "api":
      if (!config.url) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 url 字段`,
          nodeId,
        });
      }
      if (!config.method) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 method 字段`,
          nodeId,
        });
      } else {
        const validMethods = ["GET", "POST", "PUT", "DELETE", "PATCH"];
        if (!validMethods.includes(config.method)) {
          warnings.push({
            type: "config",
            message: `${prefix}: 无效的 method "${config.method}"`,
            nodeId,
          });
        }
      }
      break;

    case "loop":
      if (!config.iterator) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 iterator 字段`,
          nodeId,
        });
      }
      if (!config.source) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 source 字段`,
          nodeId,
        });
      }
      break;

    case "parallel":
      if (!config.errorStrategy) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 errorStrategy 字段`,
          nodeId,
        });
      } else {
        const validStrategies = ["all", "allSettled", "race"];
        if (!validStrategies.includes(config.errorStrategy)) {
          warnings.push({
            type: "config",
            message: `${prefix}: 无效的 errorStrategy "${config.errorStrategy}"`,
            nodeId,
          });
        }
      }
      break;

    case "skill":
      if (!config.skillId) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 skillId 字段`,
          nodeId,
        });
      }
      break;

    case "script":
      if (!config.code) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 code 字段`,
          nodeId,
        });
      }
      break;

    case "database":
      if (!config.query) {
        warnings.push({
          type: "config",
          message: `${prefix}: 缺少 query 字段`,
          nodeId,
        });
      }
      break;
  }

  return warnings;
}

/**
 * 验证并修复连接（容错）
 */
function validateAndFixEdge(
  edge: any,
  index: number,
  nodeIds: Set<string>,
): { errors: FormatError[]; warnings: FormatError[] } {
  const errors: FormatError[] = [];
  const warnings: FormatError[] = [];
  const prefix = `连接 [${index}]`;

  // source 和 target 是真正必填的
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

  // id 缺失时自动生成
  if (!edge.id) {
    if (edge.source && edge.target) {
      edge.id = `edge_${edge.source}_${edge.target}`;
    } else {
      edge.id = `edge_${index}`;
    }
    warnings.push({
      type: "structure",
      message: `${prefix}: 缺少 id 字段，已自动生成为 "${edge.id}"`,
    });
  }

  // type 缺失时自动添加默认值 "default"
  if (!edge.type) {
    edge.type = "default";
    warnings.push({
      type: "structure",
      message: `${prefix}: 缺少 type 字段，已自动设置为 "default"`,
    });
  } else if (typeof edge.type !== "string" || edge.type.length === 0) {
    edge.type = "default";
    warnings.push({
      type: "structure",
      message: `${prefix}: type 字段无效，已自动设置为 "default"`,
    });
  }

  return { errors, warnings };
}
