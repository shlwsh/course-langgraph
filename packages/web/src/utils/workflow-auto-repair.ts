/**
 * 工作流自动修复工具
 *
 * 用于修复损坏的工作流 DSL，移除无效节点和边
 */

import type {
    WorkflowDSL,
    WorkflowDSLEdge,
    WorkflowDSLNode,
} from "../types/workflow-dsl";

export interface RepairResult {
  success: boolean;
  repaired: WorkflowDSL;
  issues: RepairIssue[];
  removedNodes: string[];
  removedEdges: string[];
}

export interface RepairIssue {
  type: "node" | "edge" | "property";
  severity: "error" | "warning";
  message: string;
  nodeId?: string;
  edgeId?: string;
  property?: string;
  fixed: boolean;
}

/**
 * 工作流自动修复器
 */
export class WorkflowAutoRepair {
  /**
   * 修复工作流 DSL
   * @param workflow 原始工作流 DSL
   * @returns 修复结果
   */
  static repair(workflow: WorkflowDSL): RepairResult {
    console.log("[WorkflowAutoRepair] 开始修复工作流", {
      nodesCount: workflow.nodes?.length || 0,
      edgesCount: workflow.edges?.length || 0,
    });

    const issues: RepairIssue[] = [];
    const removedNodes: string[] = [];
    const removedEdges: string[] = [];

    // 修复基本结构
    const repairedWorkflow: WorkflowDSL = {
      version: workflow.version || "1.0",
      source: workflow.source || "workflow",
      variables: workflow.variables || {},
      nodes: [],
      edges: [],
    };

    // 修复节点
    const validNodes = this.repairNodes(
      workflow.nodes || [],
      issues,
      removedNodes,
    );
    repairedWorkflow.nodes = validNodes;

    // 创建有效节点 ID 集合
    const validNodeIds = new Set(validNodes.map((n) => n.id));

    // 修复边
    const validEdges = this.repairEdges(
      workflow.edges || [],
      validNodeIds,
      issues,
      removedEdges,
    );
    repairedWorkflow.edges = validEdges;

    console.log("[WorkflowAutoRepair] 修复完成", {
      originalNodes: workflow.nodes?.length || 0,
      repairedNodes: validNodes.length,
      removedNodes: removedNodes.length,
      originalEdges: workflow.edges?.length || 0,
      repairedEdges: validEdges.length,
      removedEdges: removedEdges.length,
      issuesCount: issues.length,
    });

    return {
      success: true,
      repaired: repairedWorkflow,
      issues,
      removedNodes,
      removedEdges,
    };
  }

  /**
   * 修复节点数组
   */
  private static repairNodes(
    nodes: any[],
    issues: RepairIssue[],
    removedNodes: string[],
  ): WorkflowDSLNode[] {
    const validNodes: WorkflowDSLNode[] = [];

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];

      // 检查节点是否为 null 或 undefined
      if (!node) {
        issues.push({
          type: "node",
          severity: "error",
          message: `节点 #${i} 为空，已移除`,
          fixed: true,
        });
        continue;
      }

      // 检查必需字段
      if (!node.id) {
        issues.push({
          type: "node",
          severity: "error",
          message: `节点 #${i} 缺少 ID，已移除`,
          fixed: true,
        });
        removedNodes.push(`node_${i}`);
        continue;
      }

      if (!node.type) {
        issues.push({
          type: "node",
          severity: "error",
          message: `节点 ${node.id} 缺少类型，已移除`,
          nodeId: node.id,
          fixed: true,
        });
        removedNodes.push(node.id);
        continue;
      }

      // 修复节点数据
      const repairedNode: WorkflowDSLNode = {
        id: node.id,
        type: node.type,
        label: node.label || node.type || "未命名节点",
        position: this.repairPosition(node.position, node.id, issues),
        config: this.repairConfig(node.config, node.id, issues),
      };

      // 检查并修复可选字段
      if (node.isInIteration !== undefined) {
        (repairedNode as any).isInIteration = Boolean(node.isInIteration);
      }
      if (node.iteration_id) {
        (repairedNode as any).iteration_id = node.iteration_id;
      }
      if (node.isInLoop !== undefined) {
        (repairedNode as any).isInLoop = Boolean(node.isInLoop);
      }
      if (node.loop_id) {
        (repairedNode as any).loop_id = node.loop_id;
      }

      validNodes.push(repairedNode);
    }

    return validNodes;
  }

  /**
   * 修复节点位置
   */
  private static repairPosition(
    position: any,
    nodeId: string,
    issues: RepairIssue[],
  ): { x: number; y: number } {
    if (!position || typeof position !== "object") {
      issues.push({
        type: "property",
        severity: "warning",
        message: `节点 ${nodeId} 缺少位置信息，使用默认位置`,
        nodeId,
        property: "position",
        fixed: true,
      });
      return { x: 0, y: 0 };
    }

    const x = typeof position.x === "number" ? position.x : 0;
    const y = typeof position.y === "number" ? position.y : 0;

    if (position.x === undefined || position.y === undefined) {
      issues.push({
        type: "property",
        severity: "warning",
        message: `节点 ${nodeId} 位置信息不完整，已修复`,
        nodeId,
        property: "position",
        fixed: true,
      });
    }

    return { x, y };
  }

  /**
   * 修复节点配置
   */
  private static repairConfig(
    config: any,
    nodeId: string,
    issues: RepairIssue[],
  ): any {
    if (!config || typeof config !== "object") {
      issues.push({
        type: "property",
        severity: "warning",
        message: `节点 ${nodeId} 缺少配置信息，使用空配置`,
        nodeId,
        property: "config",
        fixed: true,
      });
      return {};
    }

    // 移除无效的配置属性
    const validConfig: any = {};
    for (const [key, value] of Object.entries(config)) {
      if (value !== undefined && value !== null) {
        validConfig[key] = value;
      }
    }

    return validConfig;
  }

  /**
   * 修复边数组
   */
  private static repairEdges(
    edges: any[],
    validNodeIds: Set<string>,
    issues: RepairIssue[],
    removedEdges: string[],
  ): WorkflowDSLEdge[] {
    const validEdges: WorkflowDSLEdge[] = [];

    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];

      // 检查边是否为 null 或 undefined
      if (!edge) {
        issues.push({
          type: "edge",
          severity: "error",
          message: `边 #${i} 为空，已移除`,
          fixed: true,
        });
        continue;
      }

      // 检查必需字段
      if (!edge.id) {
        issues.push({
          type: "edge",
          severity: "error",
          message: `边 #${i} 缺少 ID，已移除`,
          fixed: true,
        });
        removedEdges.push(`edge_${i}`);
        continue;
      }

      if (!edge.source) {
        issues.push({
          type: "edge",
          severity: "error",
          message: `边 ${edge.id} 缺少源节点，已移除`,
          edgeId: edge.id,
          fixed: true,
        });
        removedEdges.push(edge.id);
        continue;
      }

      if (!edge.target) {
        issues.push({
          type: "edge",
          severity: "error",
          message: `边 ${edge.id} 缺少目标节点，已移除`,
          edgeId: edge.id,
          fixed: true,
        });
        removedEdges.push(edge.id);
        continue;
      }

      // 检查源节点和目标节点是否存在
      if (!validNodeIds.has(edge.source)) {
        issues.push({
          type: "edge",
          severity: "error",
          message: `边 ${edge.id} 的源节点 ${edge.source} 不存在，已移除`,
          edgeId: edge.id,
          fixed: true,
        });
        removedEdges.push(edge.id);
        continue;
      }

      if (!validNodeIds.has(edge.target)) {
        issues.push({
          type: "edge",
          severity: "error",
          message: `边 ${edge.id} 的目标节点 ${edge.target} 不存在，已移除`,
          edgeId: edge.id,
          fixed: true,
        });
        removedEdges.push(edge.id);
        continue;
      }

      // 修复边数据
      const repairedEdge: WorkflowDSLEdge = {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle || undefined,
        targetHandle: edge.targetHandle || undefined,
        type: edge.type || "data",
        label: edge.label || undefined,
      };

      validEdges.push(repairedEdge);
    }

    return validEdges;
  }

  /**
   * 生成修复报告
   */
  static generateReport(result: RepairResult): string {
    const lines: string[] = [];

    lines.push("=".repeat(60));
    lines.push("工作流自动修复报告");
    lines.push("=".repeat(60));
    lines.push("");

    if (result.issues.length === 0) {
      lines.push("✓ 工作流数据完整，无需修复");
    } else {
      lines.push(`发现 ${result.issues.length} 个问题：`);
      lines.push("");

      // 按严重程度分组
      const errors = result.issues.filter((i) => i.severity === "error");
      const warnings = result.issues.filter((i) => i.severity === "warning");

      if (errors.length > 0) {
        lines.push(`错误 (${errors.length}):`);
        errors.forEach((issue, index) => {
          lines.push(`  ${index + 1}. ${issue.message}`);
        });
        lines.push("");
      }

      if (warnings.length > 0) {
        lines.push(`警告 (${warnings.length}):`);
        warnings.forEach((issue, index) => {
          lines.push(`  ${index + 1}. ${issue.message}`);
        });
        lines.push("");
      }
    }

    if (result.removedNodes.length > 0) {
      lines.push(`已移除 ${result.removedNodes.length} 个无效节点：`);
      result.removedNodes.forEach((id) => {
        lines.push(`  - ${id}`);
      });
      lines.push("");
    }

    if (result.removedEdges.length > 0) {
      lines.push(`已移除 ${result.removedEdges.length} 条无效边：`);
      result.removedEdges.forEach((id) => {
        lines.push(`  - ${id}`);
      });
      lines.push("");
    }

    lines.push("修复后的工作流：");
    lines.push(`  - 节点数量: ${result.repaired.nodes.length}`);
    lines.push(`  - 边数量: ${result.repaired.edges.length}`);
    lines.push("");
    lines.push("=".repeat(60));

    return lines.join("\n");
  }
}
