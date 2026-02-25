/**
 * 连接验证器（增强版）
 *
 * 验证节点连接的合法性
 */

import type { WorkflowEdge, WorkflowNode } from "../types/workflow";
import { CycleDetector } from "./cycle-detector";

/**
 * 验证错误
 */
export interface ValidationError {
  type: "error" | "warning";
  code: string;
  message: string;
  nodeId?: string;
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
 * 连接验证器
 */
export class ConnectionValidator {
  /**
   * 验证连接是否有效
   * @param sourceNode 源节点
   * @param targetNode 目标节点
   * @param sourceHandle 源端口（可选）
   * @param targetHandle 目标端口（可选）
   * @param existingEdges 现有边数组（用于循环检测）
   * @param allNodes 所有节点（用于循环检测）
   * @returns 验证结果
   */
  static validate(
    sourceNode: WorkflowNode,
    targetNode: WorkflowNode,
    sourceHandle?: string | null,
    targetHandle?: string | null,
    existingEdges?: WorkflowEdge[],
    allNodes?: WorkflowNode[],
  ): ValidationResult {
    console.log("[ConnectionValidator] 开始验证连接", {
      source: sourceNode.id,
      sourceType: sourceNode.type,
      target: targetNode.id,
      targetType: targetNode.type,
      sourceHandle,
      targetHandle,
      sourceHasData: !!sourceNode.data,
      targetHasData: !!targetNode.data,
      sourceInputsCount: sourceNode.data?.inputs?.length || 0,
      sourceOutputsCount: sourceNode.data?.outputs?.length || 0,
      targetInputsCount: targetNode.data?.inputs?.length || 0,
      targetOutputsCount: targetNode.data?.outputs?.length || 0,
    });

    const errors: ValidationError[] = [];
    const warnings: ValidationError[] = [];

    // 1. 检查输出节点不能有出边（输出节点是终点，不能作为源节点）
    if (this.isOutputNode(sourceNode.type)) {
      errors.push({
        type: "error",
        code: "OUTPUT_NO_OUTGOING",
        message: "输出节点不能有出边",
        nodeId: sourceNode.id,
        suggestion:
          "输出节点（output、end、answer）是工作流的终点，不能连接到其他节点",
      });
    }

    // 2. 检查输入节点不能有入边（输入节点是起点，不能作为目标节点）
    if (this.isInputNode(targetNode.type)) {
      errors.push({
        type: "error",
        code: "INPUT_NO_INCOMING",
        message: "输入节点不能有入边",
        nodeId: targetNode.id,
        suggestion:
          "输入节点（input、start）是工作流的起点，不能被其他节点连接",
      });
    }

    // 注意：输出节点可以有入边（接收数据作为最终输出）
    // 注意：输入节点可以有出边（向后续节点传递数据）

    // 检查节点数据完整性
    if (!sourceNode.data) {
      console.error("[ConnectionValidator] 源节点缺少 data 字段", {
        nodeId: sourceNode.id,
        nodeType: sourceNode.type,
      });
      errors.push({
        type: "error",
        code: "MISSING_NODE_DATA",
        message: `源节点 ${sourceNode.id} 缺少 data 字段`,
        nodeId: sourceNode.id,
        suggestion: "节点数据不完整，请重新创建节点",
      });
    }

    if (!targetNode.data) {
      console.error("[ConnectionValidator] 目标节点缺少 data 字段", {
        nodeId: targetNode.id,
        nodeType: targetNode.type,
      });
      errors.push({
        type: "error",
        code: "MISSING_NODE_DATA",
        message: `目标节点 ${targetNode.id} 缺少 data 字段`,
        nodeId: targetNode.id,
        suggestion: "节点数据不完整，请重新创建节点",
      });
    }

    // 检查端口数据
    if (sourceNode.data && !sourceNode.data.outputs) {
      console.warn("[ConnectionValidator] 源节点缺少 outputs 字段", {
        nodeId: sourceNode.id,
        nodeType: sourceNode.type,
      });
      warnings.push({
        type: "warning",
        code: "MISSING_OUTPUTS",
        message: `源节点 ${sourceNode.id} 缺少输出端口定义`,
        nodeId: sourceNode.id,
      });
    }

    if (targetNode.data && !targetNode.data.inputs) {
      console.warn("[ConnectionValidator] 目标节点缺少 inputs 字段", {
        nodeId: targetNode.id,
        nodeType: targetNode.type,
      });
      warnings.push({
        type: "warning",
        code: "MISSING_INPUTS",
        message: `目标节点 ${targetNode.id} 缺少输入端口定义`,
        nodeId: targetNode.id,
      });
    }

    // 3. 检查端口类型兼容性
    if (sourceHandle && targetHandle) {
      const sourcePort = sourceNode.data.outputs?.find(
        (p: any) => p.id === sourceHandle,
      );
      const targetPort = targetNode.data.inputs?.find(
        (p: any) => p.id === targetHandle,
      );

      if (sourcePort && targetPort) {
        if (!this.isTypeCompatible(sourcePort.type, targetPort.type)) {
          errors.push({
            type: "error",
            code: "TYPE_MISMATCH",
            message: `端口类型不匹配: ${sourcePort.type} -> ${targetPort.type}`,
            nodeId: sourceNode.id,
            suggestion: `源端口类型 ${sourcePort.type} 无法连接到目标端口类型 ${targetPort.type}`,
          });
        }
      }
    }

    // 4. 检查是否会形成循环
    if (existingEdges && allNodes) {
      const tempEdges: WorkflowEdge[] = [
        ...existingEdges,
        {
          id: "temp",
          source: sourceNode.id,
          target: targetNode.id,
        },
      ];

      const cycles = CycleDetector.detect(allNodes, tempEdges);

      if (cycles.length > 0) {
        errors.push({
          type: "error",
          code: "CIRCULAR_DEPENDENCY",
          message: "此连接会形成循环依赖",
          suggestion:
            "移除循环中的某条连接，或使用循环节点（Loop）来实现循环逻辑",
        });

        console.warn("[ConnectionValidator] 检测到循环依赖", {
          cycles: cycles.map((cycle) => cycle.join(" -> ")),
        });
      }
    }

    // 5. 检查自连接
    if (sourceNode.id === targetNode.id) {
      errors.push({
        type: "error",
        code: "SELF_CONNECTION",
        message: "节点不能连接到自己",
        nodeId: sourceNode.id,
        suggestion: "如需循环逻辑，请使用循环节点（Loop）",
      });
    }

    const valid = errors.length === 0;

    console.log("[ConnectionValidator] 验证完成", {
      valid,
      errorsCount: errors.length,
      warningsCount: warnings.length,
    });

    return {
      valid,
      errors,
      warnings,
    };
  }

  /**
   * 检查类型兼容性
   * @param sourceType 源类型
   * @param targetType 目标类型
   * @returns 是否兼容
   */
  private static isTypeCompatible(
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

    // 特定数组类型兼容性
    if (sourceType === "array" && targetType.startsWith("array")) {
      return true;
    }

    return false;
  }

  /**
   * 判断是否为输出节点
   * @param nodeType 节点类型
   * @returns 是否为输出节点
   */
  private static isOutputNode(nodeType: string): boolean {
    return ["output", "end", "answer"].includes(nodeType);
  }

  /**
   * 判断是否为输入节点
   * @param nodeType 节点类型
   * @returns 是否为输入节点
   */
  private static isInputNode(nodeType: string): boolean {
    return ["input", "start"].includes(nodeType);
  }

  /**
   * 批量验证所有连接
   * @param nodes 所有节点
   * @param edges 所有边
   * @returns 验证结果
   */
  static validateAll(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): ValidationResult {
    console.log("[ConnectionValidator] 开始批量验证连接", {
      nodesCount: nodes.length,
      edgesCount: edges.length,
    });

    const errors: ValidationError[] = [];
    const warnings: ValidationError[] = [];

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    for (const edge of edges) {
      const sourceNode = nodeMap.get(edge.source);
      const targetNode = nodeMap.get(edge.target);

      if (!sourceNode) {
        errors.push({
          type: "error",
          code: "INVALID_SOURCE",
          message: `边 ${edge.id} 的源节点 ${edge.source} 不存在`,
        });
        continue;
      }

      if (!targetNode) {
        errors.push({
          type: "error",
          code: "INVALID_TARGET",
          message: `边 ${edge.id} 的目标节点 ${edge.target} 不存在`,
        });
        continue;
      }

      const result = this.validate(
        sourceNode,
        targetNode,
        edge.sourceHandle,
        edge.targetHandle,
        edges,
        nodes,
      );

      errors.push(...result.errors);
      warnings.push(...result.warnings);
    }

    const valid = errors.length === 0;

    console.log("[ConnectionValidator] 批量验证完成", {
      valid,
      errorsCount: errors.length,
      warningsCount: warnings.length,
    });

    return {
      valid,
      errors,
      warnings,
    };
  }
}
