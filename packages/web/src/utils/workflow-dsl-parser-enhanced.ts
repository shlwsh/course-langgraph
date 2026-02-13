/**
 * 工作流 DSL 解析器（增强版）
 *
 * 负责将 Dify DSL JSON 转换为 VueFlow 可用的节点和边
 */

import type { WorkflowEdge, WorkflowNode } from "../types/workflow";
import type {
    WorkflowDSL,
    WorkflowDSLEdge,
    WorkflowDSLNode,
} from "../types/workflow-dsl";
import { BlockEnum } from "../types/workflow-dsl-enhanced";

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
 * 解析结果
 */
export interface ParseResult {
  success: boolean;
  nodes?: WorkflowNode[];
  edges?: WorkflowEdge[];
  errors: ValidationError[];
  warnings: ValidationError[];
}

/**
 * 工作流 DSL 解析器
 */
export class WorkflowDSLParser {
  /**
   * 解析工作流 DSL
   * @param dsl 工作流 DSL 对象
   * @returns 解析结果
   */
  static parse(dsl: WorkflowDSL): ParseResult {
    console.log("[WorkflowDSLParser] 开始解析工作流 DSL", {
      version: dsl.version,
      source: dsl.source,
      nodesCount: dsl.nodes.length,
      edgesCount: dsl.edges.length,
    });

    const errors: ValidationError[] = [];
    const warnings: ValidationError[] = [];

    try {
      // 1. 验证 DSL 基本结构
      if (!dsl.nodes || !Array.isArray(dsl.nodes)) {
        errors.push({
          type: "error",
          code: "INVALID_STRUCTURE",
          message: "DSL 缺少 nodes 数组",
        });
        return { success: false, errors, warnings };
      }

      if (!dsl.edges || !Array.isArray(dsl.edges)) {
        errors.push({
          type: "error",
          code: "INVALID_STRUCTURE",
          message: "DSL 缺少 edges 数组",
        });
        return { success: false, errors, warnings };
      }

      // 2. 转换节点
      console.log("[WorkflowDSLParser] 开始转换节点");
      const nodes = this.parseNodes(dsl.nodes, errors, warnings);
      console.log("[WorkflowDSLParser] 节点转换完成", {
        totalNodes: dsl.nodes.length,
        parsedNodes: nodes.length,
        errors: errors.length,
      });

      // 3. 转换边
      console.log("[WorkflowDSLParser] 开始转换边");
      const edges = this.parseEdges(dsl.edges, nodes, errors, warnings);
      console.log("[WorkflowDSLParser] 边转换完成", {
        totalEdges: dsl.edges.length,
        parsedEdges: edges.length,
        errors: errors.length,
      });

      // 4. 预处理（处理 Iteration/Loop 子节点）
      console.log("[WorkflowDSLParser] 开始预处理");
      const { nodes: processedNodes, edges: processedEdges } = this.preprocess(
        nodes,
        edges,
        warnings,
      );
      console.log("[WorkflowDSLParser] 预处理完成", {
        finalNodesCount: processedNodes.length,
        finalEdgesCount: processedEdges.length,
      });

      return {
        success: errors.length === 0,
        nodes: processedNodes,
        edges: processedEdges,
        errors,
        warnings,
      };
    } catch (error: any) {
      console.error("[WorkflowDSLParser] 解析失败", error);
      errors.push({
        type: "error",
        code: "PARSE_ERROR",
        message: `解析失败: ${error.message}`,
      });
      return { success: false, errors, warnings };
    }
  }

  /**
   * 转换节点
   * @param dslNodes DSL 节点数组
   * @param errors 错误列表
   * @param warnings 警告列表
   * @returns VueFlow 节点数组
   */
  private static parseNodes(
    dslNodes: WorkflowDSLNode[],
    errors: ValidationError[],
    warnings: ValidationError[],
  ): WorkflowNode[] {
    const nodes: WorkflowNode[] = [];

    for (const dslNode of dslNodes) {
      try {
        // 验证节点必填字段
        if (!dslNode.id) {
          errors.push({
            type: "error",
            code: "MISSING_NODE_ID",
            message: "节点缺少 ID",
          });
          continue;
        }

        if (!dslNode.type) {
          errors.push({
            type: "error",
            code: "MISSING_NODE_TYPE",
            message: `节点 ${dslNode.id} 缺少类型`,
            nodeId: dslNode.id,
          });
          continue;
        }

        // 验证节点位置
        if (
          !dslNode.position ||
          typeof dslNode.position.x !== "number" ||
          typeof dslNode.position.y !== "number"
        ) {
          warnings.push({
            type: "warning",
            code: "INVALID_POSITION",
            message: `节点 ${dslNode.id} 位置信息无效，使用默认位置`,
            nodeId: dslNode.id,
          });
          dslNode.position = { x: 0, y: 0 };
        }

        // 转换为 VueFlow 节点格式
        const node: WorkflowNode = {
          id: dslNode.id,
          type: dslNode.type as any,
          position: dslNode.position,
          data: {
            label: dslNode.label || dslNode.type,
            config: dslNode.config || {},
            inputs: this.getDefaultInputs(dslNode.type),
            outputs: this.getDefaultOutputs(dslNode.type),
          },
        };

        nodes.push(node);
        console.log("[WorkflowDSLParser] 节点转换成功", {
          nodeId: dslNode.id,
          nodeType: dslNode.type,
        });
      } catch (error: any) {
        console.error("[WorkflowDSLParser] 节点转换失败", {
          nodeId: dslNode.id,
          error: error.message,
        });
        errors.push({
          type: "error",
          code: "NODE_PARSE_ERROR",
          message: `节点 ${dslNode.id} 转换失败: ${error.message}`,
          nodeId: dslNode.id,
        });
      }
    }

    return nodes;
  }

  /**
   * 转换边
   * @param dslEdges DSL 边数组
   * @param nodes 已转换的节点数组
   * @param errors 错误列表
   * @param warnings 警告列表
   * @returns VueFlow 边数组
   */
  private static parseEdges(
    dslEdges: WorkflowDSLEdge[],
    nodes: WorkflowNode[],
    errors: ValidationError[],
    warnings: ValidationError[],
  ): WorkflowEdge[] {
    const edges: WorkflowEdge[] = [];
    const nodeIds = new Set(nodes.map((n) => n.id));

    for (const dslEdge of dslEdges) {
      try {
        // 验证边必填字段
        if (!dslEdge.id) {
          errors.push({
            type: "error",
            code: "MISSING_EDGE_ID",
            message: "边缺少 ID",
          });
          continue;
        }

        if (!dslEdge.source) {
          errors.push({
            type: "error",
            code: "MISSING_EDGE_SOURCE",
            message: `边 ${dslEdge.id} 缺少源节点`,
          });
          continue;
        }

        if (!dslEdge.target) {
          errors.push({
            type: "error",
            code: "MISSING_EDGE_TARGET",
            message: `边 ${dslEdge.id} 缺少目标节点`,
          });
          continue;
        }

        // 验证节点存在性
        if (!nodeIds.has(dslEdge.source)) {
          errors.push({
            type: "error",
            code: "INVALID_EDGE_SOURCE",
            message: `边 ${dslEdge.id} 的源节点 ${dslEdge.source} 不存在`,
          });
          continue;
        }

        if (!nodeIds.has(dslEdge.target)) {
          errors.push({
            type: "error",
            code: "INVALID_EDGE_TARGET",
            message: `边 ${dslEdge.id} 的目标节点 ${dslEdge.target} 不存在`,
          });
          continue;
        }

        // 转换为 VueFlow 边格式
        const edge: WorkflowEdge = {
          id: dslEdge.id,
          source: dslEdge.source,
          target: dslEdge.target,
          sourceHandle: dslEdge.sourceHandle || null,
          targetHandle: dslEdge.targetHandle || null,
          type: dslEdge.type || "default",
          label: dslEdge.label || "",
        };

        edges.push(edge);
        console.log("[WorkflowDSLParser] 边转换成功", {
          edgeId: dslEdge.id,
          source: dslEdge.source,
          target: dslEdge.target,
        });
      } catch (error: any) {
        console.error("[WorkflowDSLParser] 边转换失败", {
          edgeId: dslEdge.id,
          error: error.message,
        });
        errors.push({
          type: "error",
          code: "EDGE_PARSE_ERROR",
          message: `边 ${dslEdge.id} 转换失败: ${error.message}`,
        });
      }
    }

    return edges;
  }

  /**
   * 预处理节点和边
   * 处理 Iteration 和 Loop 节点的子节点创建
   * @param nodes 节点数组
   * @param edges 边数组
   * @param warnings 警告列表
   * @returns 处理后的节点和边
   */
  private static preprocess(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
    warnings: ValidationError[],
  ): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
    const newNodes = [...nodes];
    const newEdges = [...edges];

    // 查找 Iteration 和 Loop 节点
    const iterationNodes = nodes.filter((n) => n.type === BlockEnum.Iteration);
    const loopNodes = nodes.filter((n) => n.type === BlockEnum.Loop);

    console.log("[WorkflowDSLParser] 预处理统计", {
      iterationNodes: iterationNodes.length,
      loopNodes: loopNodes.length,
    });

    // 为每个 Iteration 节点创建 IterationStart 子节点
    for (const iterNode of iterationNodes) {
      try {
        const startNode = this.createIterationStartNode(iterNode);
        newNodes.push(startNode);

        // 创建连接边
        newEdges.push({
          id: `${iterNode.id}-start`,
          source: iterNode.id,
          target: startNode.id,
          type: "default",
        });

        console.log("[WorkflowDSLParser] 创建 IterationStart 子节点", {
          parentId: iterNode.id,
          childId: startNode.id,
        });
      } catch (error: any) {
        console.error("[WorkflowDSLParser] 创建 IterationStart 失败", {
          nodeId: iterNode.id,
          error: error.message,
        });
        warnings.push({
          type: "warning",
          code: "ITERATION_START_CREATION_FAILED",
          message: `为节点 ${iterNode.id} 创建 IterationStart 失败: ${error.message}`,
          nodeId: iterNode.id,
        });
      }
    }

    // 为每个 Loop 节点创建 LoopStart 子节点
    for (const loopNode of loopNodes) {
      try {
        const startNode = this.createLoopStartNode(loopNode);
        newNodes.push(startNode);

        // 创建连接边
        newEdges.push({
          id: `${loopNode.id}-start`,
          source: loopNode.id,
          target: startNode.id,
          type: "default",
        });

        console.log("[WorkflowDSLParser] 创建 LoopStart 子节点", {
          parentId: loopNode.id,
          childId: startNode.id,
        });
      } catch (error: any) {
        console.error("[WorkflowDSLParser] 创建 LoopStart 失败", {
          nodeId: loopNode.id,
          error: error.message,
        });
        warnings.push({
          type: "warning",
          code: "LOOP_START_CREATION_FAILED",
          message: `为节点 ${loopNode.id} 创建 LoopStart 失败: ${error.message}`,
          nodeId: loopNode.id,
        });
      }
    }

    return { nodes: newNodes, edges: newEdges };
  }

  /**
   * 创建 IterationStart 子节点
   * @param iterNode Iteration 节点
   * @returns IterationStart 节点
   */
  private static createIterationStartNode(
    iterNode: WorkflowNode,
  ): WorkflowNode {
    return {
      id: `${iterNode.id}-start`,
      type: BlockEnum.IterationStart as any,
      position: {
        x: iterNode.position.x + 50,
        y: iterNode.position.y + 100,
      },
      data: {
        label: "Iteration Start",
        config: {},
        inputs: [],
        outputs: [{ id: "out", name: "输出", type: "any", required: true }],
        isAutoGenerated: true,
        parentId: iterNode.id,
        isInIteration: true,
        iteration_id: iterNode.id,
      },
    };
  }

  /**
   * 创建 LoopStart 子节点
   * @param loopNode Loop 节点
   * @returns LoopStart 节点
   */
  private static createLoopStartNode(loopNode: WorkflowNode): WorkflowNode {
    return {
      id: `${loopNode.id}-start`,
      type: BlockEnum.LoopStart as any,
      position: {
        x: loopNode.position.x + 50,
        y: loopNode.position.y + 100,
      },
      data: {
        label: "Loop Start",
        config: {},
        inputs: [],
        outputs: [{ id: "out", name: "输出", type: "any", required: true }],
        isAutoGenerated: true,
        parentId: loopNode.id,
        isInLoop: true,
        loop_id: loopNode.id,
      },
    };
  }

  /**
   * 获取节点默认输入端口
   * @param nodeType 节点类型
   * @returns 输入端口数组
   */
  private static getDefaultInputs(nodeType: string): any[] {
    switch (nodeType) {
      case "input":
      case "start":
        return [];
      case "output":
      case "end":
      case "answer":
        return [{ id: "in", name: "输入", type: "any", required: true }];
      case "condition":
      case "if-else":
        return [{ id: "in", name: "输入", type: "any", required: true }];
      case "transform":
      case "template-transform":
        return [{ id: "in", name: "输入", type: "any", required: true }];
      case "api":
      case "http-request":
        return [{ id: "in", name: "输入", type: "object", required: false }];
      case "loop":
      case "iteration":
        return [{ id: "in", name: "数组", type: "array", required: true }];
      case "parallel":
        return [{ id: "in", name: "输入", type: "any", required: true }];
      case "skill":
        return [{ id: "in", name: "输入", type: "object", required: false }];
      case "script":
      case "code":
        return [{ id: "in", name: "输入", type: "any", required: false }];
      case "database":
        return [{ id: "in", name: "参数", type: "object", required: false }];
      case "llm":
      case "agent":
        return [{ id: "in", name: "输入", type: "string", required: false }];
      case "knowledge-retrieval":
        return [{ id: "in", name: "查询", type: "string", required: true }];
      default:
        return [{ id: "in", name: "输入", type: "any", required: false }];
    }
  }

  /**
   * 获取节点默认输出端口
   * @param nodeType 节点类型
   * @returns 输出端口数组
   */
  private static getDefaultOutputs(nodeType: string): any[] {
    switch (nodeType) {
      case "input":
      case "start":
        return [{ id: "out", name: "输出", type: "object", required: true }];
      case "output":
      case "end":
      case "answer":
        return [];
      case "condition":
      case "if-else":
        return [
          { id: "true", name: "真", type: "any", required: true },
          { id: "false", name: "假", type: "any", required: true },
        ];
      case "transform":
      case "template-transform":
        return [{ id: "out", name: "输出", type: "any", required: true }];
      case "api":
      case "http-request":
        return [{ id: "out", name: "响应", type: "object", required: true }];
      case "loop":
      case "iteration":
        return [{ id: "out", name: "结果", type: "array", required: true }];
      case "parallel":
        return [{ id: "out", name: "结果", type: "array", required: true }];
      case "skill":
        return [{ id: "out", name: "结果", type: "object", required: true }];
      case "script":
      case "code":
        return [{ id: "out", name: "输出", type: "any", required: true }];
      case "database":
        return [{ id: "out", name: "查询结果", type: "array", required: true }];
      case "llm":
      case "agent":
        return [{ id: "out", name: "文本", type: "string", required: true }];
      case "knowledge-retrieval":
        return [{ id: "out", name: "检索结果", type: "array", required: true }];
      default:
        return [{ id: "out", name: "输出", type: "any", required: true }];
    }
  }
}
