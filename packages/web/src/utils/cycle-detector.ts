/**
 * 循环检测器
 *
 * 使用 DFS 和颜色标记算法检测有向图中的环
 */

import type { WorkflowEdge, WorkflowNode } from "../types/workflow";

/**
 * 节点颜色（用于 DFS 算法）
 */
enum NodeColor {
  /** 未访问 */
  WHITE = "WHITE",
  /** 访问中 */
  GRAY = "GRAY",
  /** 已完成 */
  BLACK = "BLACK",
}

/**
 * 循环检测器
 */
export class CycleDetector {
  /**
   * 检测工作流中的循环依赖
   * @param nodes 节点数组
   * @param edges 边数组
   * @returns 循环路径数组，如果没有循环则返回空数组
   */
  static detect(nodes: WorkflowNode[], edges: WorkflowEdge[]): string[][] {
    console.log("[CycleDetector] 开始检测循环依赖", {
      nodesCount: nodes.length,
      edgesCount: edges.length,
    });

    // 构建邻接表
    const adjacencyList = this.buildAdjacencyList(nodes, edges);

    const cycles: string[][] = [];
    const colors = new Map<string, NodeColor>();
    const path: string[] = [];

    // 初始化所有节点为白色
    for (const node of nodes) {
      colors.set(node.id, NodeColor.WHITE);
    }

    // DFS 遍历
    for (const node of nodes) {
      if (colors.get(node.id) === NodeColor.WHITE) {
        this.dfs(node.id, adjacencyList, colors, path, cycles);
      }
    }

    if (cycles.length > 0) {
      console.warn("[CycleDetector] 检测到循环依赖", {
        cyclesCount: cycles.length,
        cycles: cycles.map((cycle) => cycle.join(" -> ")),
      });
    } else {
      console.log("[CycleDetector] 未检测到循环依赖");
    }

    return cycles;
  }

  /**
   * 深度优先搜索
   * @param nodeId 当前节点 ID
   * @param adjacencyList 邻接表
   * @param colors 节点颜色映射
   * @param path 当前路径
   * @param cycles 检测到的循环列表
   */
  private static dfs(
    nodeId: string,
    adjacencyList: Map<string, string[]>,
    colors: Map<string, NodeColor>,
    path: string[],
    cycles: string[][],
  ): void {
    // 标记当前节点为访问中
    colors.set(nodeId, NodeColor.GRAY);
    path.push(nodeId);

    const neighbors = adjacencyList.get(nodeId) || [];
    for (const neighbor of neighbors) {
      const color = colors.get(neighbor);

      if (color === NodeColor.WHITE) {
        // 未访问的节点，继续 DFS
        this.dfs(neighbor, adjacencyList, colors, path, cycles);
      } else if (color === NodeColor.GRAY) {
        // 发现环：当前节点指向一个正在访问中的节点
        const cycleStart = path.indexOf(neighbor);
        const cycle = [...path.slice(cycleStart), neighbor];
        cycles.push(cycle);
        console.log("[CycleDetector] 发现循环", {
          cycle: cycle.join(" -> "),
        });
      }
      // 如果是 BLACK，说明已经访问完成，不需要处理
    }

    // 标记当前节点为已完成
    colors.set(nodeId, NodeColor.BLACK);
    path.pop();
  }

  /**
   * 构建邻接表
   * @param nodes 节点数组
   * @param edges 边数组
   * @returns 邻接表
   */
  private static buildAdjacencyList(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): Map<string, string[]> {
    const adjacencyList = new Map<string, string[]>();

    // 初始化所有节点
    for (const node of nodes) {
      adjacencyList.set(node.id, []);
    }

    // 添加边
    for (const edge of edges) {
      const neighbors = adjacencyList.get(edge.source) || [];
      neighbors.push(edge.target);
      adjacencyList.set(edge.source, neighbors);
    }

    console.log("[CycleDetector] 邻接表构建完成", {
      nodesCount: adjacencyList.size,
      edgesCount: edges.length,
    });

    return adjacencyList;
  }

  /**
   * 获取形成循环的边
   * @param nodes 节点数组
   * @param edges 边数组
   * @returns 形成循环的边数组
   */
  static getCycleEdges(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): WorkflowEdge[] {
    const cycles = this.detect(nodes, edges);
    if (cycles.length === 0) {
      return [];
    }

    const cycleEdges: WorkflowEdge[] = [];
    const cycleEdgeSet = new Set<string>();

    // 收集所有循环中的边
    for (const cycle of cycles) {
      for (let i = 0; i < cycle.length - 1; i++) {
        const source = cycle[i];
        const target = cycle[i + 1];
        cycleEdgeSet.add(`${source}->${target}`);
      }
    }

    // 找到对应的边对象
    for (const edge of edges) {
      const edgeKey = `${edge.source}->${edge.target}`;
      if (cycleEdgeSet.has(edgeKey)) {
        cycleEdges.push(edge);
      }
    }

    console.log("[CycleDetector] 找到循环边", {
      cycleEdgesCount: cycleEdges.length,
      edges: cycleEdges.map((e) => `${e.source} -> ${e.target}`),
    });

    return cycleEdges;
  }

  /**
   * 移除循环边
   * @param nodes 节点数组
   * @param edges 边数组
   * @returns 移除循环边后的边数组
   */
  static removeCycleEdges(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): WorkflowEdge[] {
    const cycleEdges = this.getCycleEdges(nodes, edges);
    if (cycleEdges.length === 0) {
      return edges;
    }

    const cycleEdgeIds = new Set(cycleEdges.map((e) => e.id));
    const cleanEdges = edges.filter((e) => !cycleEdgeIds.has(e.id));

    console.warn("[CycleDetector] 移除循环边", {
      originalEdgesCount: edges.length,
      removedEdgesCount: cycleEdges.length,
      remainingEdgesCount: cleanEdges.length,
      removedEdges: cycleEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
      })),
    });

    return cleanEdges;
  }
}
