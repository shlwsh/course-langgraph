/**
 * 工作流性能优化工具
 *
 * 提供大型工作流的渲染优化功能
 */

import type { Edge, Node } from "@vue-flow/core";

/**
 * 性能配置
 */
export interface PerformanceConfig {
  /**
   * 启用虚拟化的节点数量阈值
   */
  virtualizationThreshold: number;

  /**
   * 视口缓冲区大小（像素）
   */
  viewportBuffer: number;

  /**
   * 边简化阈值（节点数量）
   */
  edgeSimplificationThreshold: number;

  /**
   * 启用节点缓存
   */
  enableNodeCache: boolean;
}

/**
 * 默认性能配置
 */
export const DEFAULT_PERFORMANCE_CONFIG: PerformanceConfig = {
  virtualizationThreshold: 100,
  viewportBuffer: 200,
  edgeSimplificationThreshold: 200,
  enableNodeCache: true,
};

/**
 * 视口信息
 */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

/**
 * 节点可见性检查器
 */
export class NodeVisibilityChecker {
  private config: PerformanceConfig;

  constructor(config: Partial<PerformanceConfig> = {}) {
    this.config = { ...DEFAULT_PERFORMANCE_CONFIG, ...config };
    console.log("[NodeVisibilityChecker] 初始化", { config: this.config });
  }

  /**
   * 检查节点是否在视口内
   * @param node 节点
   * @param viewport 视口信息
   * @param containerWidth 容器宽度
   * @param containerHeight 容器高度
   * @returns 是否可见
   */
  isNodeVisible(
    node: Node,
    viewport: Viewport,
    containerWidth: number,
    containerHeight: number,
  ): boolean {
    const { x, y, zoom } = viewport;
    const { viewportBuffer } = this.config;

    // 计算节点在屏幕上的位置
    const nodeScreenX = (node.position.x + x) * zoom;
    const nodeScreenY = (node.position.y + y) * zoom;

    // 节点尺寸（默认值）
    const nodeWidth = (node.dimensions?.width || 200) * zoom;
    const nodeHeight = (node.dimensions?.height || 100) * zoom;

    // 检查是否在视口内（包含缓冲区）
    const visible =
      nodeScreenX + nodeWidth >= -viewportBuffer &&
      nodeScreenX <= containerWidth + viewportBuffer &&
      nodeScreenY + nodeHeight >= -viewportBuffer &&
      nodeScreenY <= containerHeight + viewportBuffer;

    return visible;
  }

  /**
   * 过滤可见节点
   * @param nodes 所有节点
   * @param viewport 视口信息
   * @param containerWidth 容器宽度
   * @param containerHeight 容器高度
   * @returns 可见节点列表
   */
  filterVisibleNodes(
    nodes: Node[],
    viewport: Viewport,
    containerWidth: number,
    containerHeight: number,
  ): Node[] {
    // 如果节点数量小于阈值，不进行过滤
    if (nodes.length < this.config.virtualizationThreshold) {
      return nodes;
    }

    console.log("[NodeVisibilityChecker] 开始过滤可见节点", {
      totalNodes: nodes.length,
      viewport,
    });

    const visibleNodes = nodes.filter((node) =>
      this.isNodeVisible(node, viewport, containerWidth, containerHeight),
    );

    console.log("[NodeVisibilityChecker] 过滤完成", {
      visibleNodes: visibleNodes.length,
      totalNodes: nodes.length,
      ratio: `${((visibleNodes.length / nodes.length) * 100).toFixed(1)}%`,
    });

    return visibleNodes;
  }
}

/**
 * 边优化器
 */
export class EdgeOptimizer {
  private config: PerformanceConfig;

  constructor(config: Partial<PerformanceConfig> = {}) {
    this.config = { ...DEFAULT_PERFORMANCE_CONFIG, ...config };
    console.log("[EdgeOptimizer] 初始化", { config: this.config });
  }

  /**
   * 过滤与可见节点相关的边
   * @param edges 所有边
   * @param visibleNodeIds 可见节点 ID 集合
   * @returns 可见边列表
   */
  filterVisibleEdges(edges: Edge[], visibleNodeIds: Set<string>): Edge[] {
    // 如果节点数量小于阈值，不进行过滤
    if (visibleNodeIds.size < this.config.edgeSimplificationThreshold) {
      return edges;
    }

    console.log("[EdgeOptimizer] 开始过滤可见边", {
      totalEdges: edges.length,
      visibleNodes: visibleNodeIds.size,
    });

    const visibleEdges = edges.filter(
      (edge) =>
        visibleNodeIds.has(edge.source) || visibleNodeIds.has(edge.target),
    );

    console.log("[EdgeOptimizer] 过滤完成", {
      visibleEdges: visibleEdges.length,
      totalEdges: edges.length,
      ratio: `${((visibleEdges.length / edges.length) * 100).toFixed(1)}%`,
    });

    return visibleEdges;
  }

  /**
   * 简化边的样式（用于大型工作流）
   * @param edges 边列表
   * @returns 简化后的边列表
   */
  simplifyEdges(edges: Edge[]): Edge[] {
    if (edges.length < this.config.edgeSimplificationThreshold) {
      return edges;
    }

    console.log("[EdgeOptimizer] 开始简化边样式", {
      totalEdges: edges.length,
    });

    // 简化边的样式，移除动画和复杂样式
    const simplifiedEdges = edges.map((edge) => ({
      ...edge,
      animated: false,
      style: {
        ...edge.style,
        strokeWidth: 1,
      },
    }));

    console.log("[EdgeOptimizer] 边样式简化完成");

    return simplifiedEdges;
  }
}

/**
 * 节点缓存管理器
 */
export class NodeCacheManager {
  private cache: Map<string, any> = new Map();
  private maxCacheSize: number = 1000;

  constructor(maxCacheSize: number = 1000) {
    this.maxCacheSize = maxCacheSize;
    console.log("[NodeCacheManager] 初始化", { maxCacheSize });
  }

  /**
   * 获取缓存的节点数据
   * @param nodeId 节点 ID
   * @returns 缓存的数据
   */
  get(nodeId: string): any {
    return this.cache.get(nodeId);
  }

  /**
   * 设置节点缓存
   * @param nodeId 节点 ID
   * @param data 数据
   */
  set(nodeId: string, data: any): void {
    // 如果缓存已满，删除最旧的条目
    if (this.cache.size >= this.maxCacheSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
      console.log("[NodeCacheManager] 缓存已满，删除最旧条目", { firstKey });
    }

    this.cache.set(nodeId, data);
  }

  /**
   * 删除节点缓存
   * @param nodeId 节点 ID
   */
  delete(nodeId: string): void {
    this.cache.delete(nodeId);
  }

  /**
   * 清空缓存
   */
  clear(): void {
    console.log("[NodeCacheManager] 清空缓存", { size: this.cache.size });
    this.cache.clear();
  }

  /**
   * 获取缓存大小
   * @returns 缓存条目数量
   */
  size(): number {
    return this.cache.size;
  }
}

/**
 * 性能监控器
 */
export class PerformanceMonitor {
  private metrics: Map<string, number[]> = new Map();

  /**
   * 记录性能指标
   * @param name 指标名称
   * @param value 指标值
   */
  record(name: string, value: number): void {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }

    const values = this.metrics.get(name)!;
    values.push(value);

    // 只保留最近 100 个值
    if (values.length > 100) {
      values.shift();
    }
  }

  /**
   * 获取平均值
   * @param name 指标名称
   * @returns 平均值
   */
  getAverage(name: string): number {
    const values = this.metrics.get(name);
    if (!values || values.length === 0) {
      return 0;
    }

    const sum = values.reduce((acc, val) => acc + val, 0);
    return sum / values.length;
  }

  /**
   * 获取最大值
   * @param name 指标名称
   * @returns 最大值
   */
  getMax(name: string): number {
    const values = this.metrics.get(name);
    if (!values || values.length === 0) {
      return 0;
    }

    return Math.max(...values);
  }

  /**
   * 获取最小值
   * @param name 指标名称
   * @returns 最小值
   */
  getMin(name: string): number {
    const values = this.metrics.get(name);
    if (!values || values.length === 0) {
      return 0;
    }

    return Math.min(...values);
  }

  /**
   * 打印性能报告
   */
  printReport(): void {
    console.log("[PerformanceMonitor] 性能报告");

    for (const [name, values] of this.metrics.entries()) {
      if (values.length === 0) continue;

      console.log(`  ${name}:`, {
        average: this.getAverage(name).toFixed(2),
        max: this.getMax(name).toFixed(2),
        min: this.getMin(name).toFixed(2),
        samples: values.length,
      });
    }
  }

  /**
   * 清空指标
   */
  clear(): void {
    this.metrics.clear();
  }
}

/**
 * 创建性能优化管理器
 * @param config 性能配置
 * @returns 优化管理器实例
 */
export function createPerformanceManager(
  config: Partial<PerformanceConfig> = {},
) {
  const finalConfig = { ...DEFAULT_PERFORMANCE_CONFIG, ...config };

  return {
    visibilityChecker: new NodeVisibilityChecker(finalConfig),
    edgeOptimizer: new EdgeOptimizer(finalConfig),
    cacheManager: finalConfig.enableNodeCache ? new NodeCacheManager() : null,
    performanceMonitor: new PerformanceMonitor(),
    config: finalConfig,
  };
}
