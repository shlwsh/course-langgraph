/**
 * 工作流执行引擎
 */

import { logger } from "../config/index";
import { executeSkill } from "../skills/executor";
import { loadFullSkill } from "../skills/loader";
import type {
    ExecutionContext,
    SkillNodeConfig,
    TransformNodeConfig,
    WorkflowDSL,
    WorkflowEdge,
    WorkflowNode,
    WorkflowResult,
} from "../types/workflow";

/**
 * 工作流执行器
 */
export class WorkflowExecutor {
  private workflow: WorkflowDSL;
  private context: ExecutionContext;
  private logs: Array<{
    timestamp: number;
    level: "info" | "warn" | "error" | "debug";
    message: string;
    data?: any;
  }> = [];

  constructor(workflow: WorkflowDSL) {
    this.workflow = workflow;
    this.context = {
      variables: { ...workflow.variables },
      nodeOutputs: new Map(),
      input: null,
    };
  }

  /**
   * 添加日志
   */
  private addLog(
    level: "info" | "warn" | "error" | "debug",
    message: string,
    data?: any,
  ) {
    this.logs.push({
      timestamp: Date.now(),
      level,
      message,
      data,
    });

    // 同时输出到系统日志
    if (level === "error") {
      logger.error(message, data || {});
    } else if (level === "warn") {
      logger.warn(message, data || {});
    } else if (level === "debug") {
      logger.debug(message, data || {});
    } else {
      logger.info(message, data || {});
    }
  }

  /**
   * 执行工作流
   */
  async execute(input: any): Promise<WorkflowResult> {
    this.addLog("info", "开始执行工作流", {
      nodeCount: this.workflow.nodes.length,
      edgeCount: this.workflow.edges.length,
    });

    this.context.input = input;

    try {
      // 拓扑排序节点
      const sortedNodes = this.topologicalSort(
        this.workflow.nodes,
        this.workflow.edges,
      );
      this.addLog("debug", "节点拓扑排序完成", {
        nodeCount: sortedNodes.length,
      });

      // 按顺序执行节点
      for (const node of sortedNodes) {
        this.addLog("info", "执行节点", { nodeId: node.id, type: node.type });

        try {
          const output = await this.executeNode(node);
          this.context.nodeOutputs.set(node.id, output);

          this.addLog("debug", "节点执行成功", {
            nodeId: node.id,
            outputType: typeof output,
          });
        } catch (error: any) {
          this.addLog("error", "节点执行失败", {
            nodeId: node.id,
            error: error.message,
          });
          throw error;
        }
      }

      // 获取输出节点的结果
      const outputNode = this.workflow.nodes.find((n) => n.type === "output");
      if (outputNode) {
        const output = this.context.nodeOutputs.get(outputNode.id);
        this.addLog("info", "工作流执行完成", { hasOutput: !!output });

        return {
          success: true,
          output,
          logs: this.logs,
        };
      }

      return {
        success: true,
        output: null,
        logs: this.logs,
      };
    } catch (error: any) {
      this.addLog("error", "工作流执行失败", { error: error.message });

      return {
        success: false,
        output: null,
        error: error.message,
        logs: this.logs,
      };
    }
  }

  /**
   * 执行单个节点
   */
  private async executeNode(node: WorkflowNode): Promise<any> {
    switch (node.type) {
      case "input":
        return this.executeInputNode(node);

      case "transform":
        return this.executeTransformNode(node);

      case "skill":
        return this.executeSkillNode(node);

      case "output":
        return this.executeOutputNode(node);

      default:
        throw new Error(`不支持的节点类型: ${node.type}`);
    }
  }

  /**
   * 执行输入节点
   */
  private async executeInputNode(node: WorkflowNode): Promise<any> {
    return this.context.input;
  }

  /**
   * 执行转换节点
   */
  private async executeTransformNode(node: WorkflowNode): Promise<any> {
    const config = node.config as TransformNodeConfig;
    const { expression } = config;

    this.addLog("debug", "执行转换节点", {
      nodeId: node.id,
      expression,
    });

    try {
      const result = this.evaluateExpression(expression);
      return result;
    } catch (error: any) {
      this.addLog("error", "转换节点执行失败", {
        nodeId: node.id,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 执行 Skill 节点
   */
  private async executeSkillNode(node: WorkflowNode): Promise<any> {
    const config = node.config as SkillNodeConfig;
    const { skillId, parameters, timeout, errorHandling } = config;

    this.addLog("info", "执行 Skill 节点", { nodeId: node.id, skillId });

    try {
      // 解析参数表达式
      const resolvedParams = this.resolveParameters(parameters);

      this.addLog("debug", "参数解析完成", {
        nodeId: node.id,
        params: resolvedParams,
      });

      // 加载 Skill
      const skill = await loadFullSkill(skillId);
      if (!skill) {
        throw new Error(`Skill 不存在: ${skillId}`);
      }

      // 执行 Skill
      const result = await executeSkill(skill, resolvedParams, { timeout });

      if (!result.success) {
        throw new Error(result.error || "Skill 执行失败");
      }

      return result.output;
    } catch (error: any) {
      this.addLog("error", "Skill 节点执行失败", {
        nodeId: node.id,
        error: error.message,
      });

      if (errorHandling === "continue") {
        return { error: error.message };
      } else {
        throw error;
      }
    }
  }

  /**
   * 执行输出节点
   */
  private async executeOutputNode(node: WorkflowNode): Promise<any> {
    // 获取输入节点的输出
    const inputEdge = this.workflow.edges.find((e) => e.target === node.id);
    if (inputEdge) {
      return this.context.nodeOutputs.get(inputEdge.source);
    }
    return null;
  }

  /**
   * 解析参数表达式
   */
  private resolveParameters(parameters: any): any {
    if (typeof parameters === "string") {
      return this.evaluateExpression(parameters);
    }

    if (Array.isArray(parameters)) {
      return parameters.map((p) => this.resolveParameters(p));
    }

    if (typeof parameters === "object" && parameters !== null) {
      const resolved: any = {};
      for (const [key, value] of Object.entries(parameters)) {
        resolved[key] = this.resolveParameters(value);
      }
      return resolved;
    }

    return parameters;
  }

  /**
   * 计算表达式
   */
  private evaluateExpression(expr: string): any {
    // 支持 {{node_id.out.field}} 或 {{node_id}} 格式
    const match = expr.match(/\{\{(.+?)\}\}/);
    if (!match) {
      return expr;
    }

    const path = match[1].trim().split(".");
    const nodeId = path[0];

    // 检查是否引用变量
    if (nodeId === "variables") {
      let value = this.context.variables;
      for (let i = 1; i < path.length; i++) {
        value = value[path[i]];
        if (value === undefined) {
          throw new Error(`变量不存在: ${match[1]}`);
        }
      }
      return value;
    }

    // 引用节点输出
    const output = this.context.nodeOutputs.get(nodeId);
    if (output === undefined) {
      throw new Error(`节点输出不存在: ${nodeId}`);
    }

    // 如果只有节点 ID,直接返回输出
    if (path.length === 1) {
      return output;
    }

    // 遍历路径获取值
    let value = output;
    for (let i = 1; i < path.length; i++) {
      // 跳过 'out' 这个中间路径（为了兼容性）
      if (path[i] === "out" && i === 1) {
        continue;
      }

      value = value[path[i]];
      if (value === undefined) {
        throw new Error(`路径不存在: ${match[1]}`);
      }
    }

    return value;
  }

  /**
   * 拓扑排序
   */
  private topologicalSort(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): WorkflowNode[] {
    // 构建邻接表和入度表
    const adjList = new Map<string, string[]>();
    const inDegree = new Map<string, number>();

    // 初始化
    for (const node of nodes) {
      adjList.set(node.id, []);
      inDegree.set(node.id, 0);
    }

    // 构建图
    for (const edge of edges) {
      adjList.get(edge.source)?.push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
    }

    // 拓扑排序
    const queue: string[] = [];
    const result: WorkflowNode[] = [];

    // 找到所有入度为 0 的节点
    for (const [nodeId, degree] of inDegree.entries()) {
      if (degree === 0) {
        queue.push(nodeId);
      }
    }

    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      const node = nodes.find((n) => n.id === nodeId);
      if (node) {
        result.push(node);
      }

      // 减少相邻节点的入度
      for (const neighbor of adjList.get(nodeId) || []) {
        const degree = inDegree.get(neighbor)! - 1;
        inDegree.set(neighbor, degree);

        if (degree === 0) {
          queue.push(neighbor);
        }
      }
    }

    // 检查是否有环
    if (result.length !== nodes.length) {
      throw new Error("工作流包含循环依赖");
    }

    return result;
  }
}
