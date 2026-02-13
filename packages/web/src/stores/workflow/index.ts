/**
 * 工作流主状态 Store
 *
 * 管理工作流的节点、边、视口和运行状态
 */

import { produce } from "immer";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { WorkflowEdge, WorkflowNode } from "../../types/workflow";
import type { WorkflowRunningData } from "../../types/workflow-dsl-enhanced";

/**
 * 视口状态
 */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

/**
 * 工作流主状态 Store
 */
export const useWorkflowStore = defineStore("workflow", () => {
  // ========== 状态 ==========

  /** 节点列表 */
  const nodes = ref<WorkflowNode[]>([]);

  /** 边列表 */
  const edges = ref<WorkflowEdge[]>([]);

  /** 视口状态 */
  const viewport = ref<Viewport>({
    x: 0,
    y: 0,
    zoom: 1,
  });

  /** 选中的节点 ID */
  const selectedNodeId = ref<string | null>(null);

  /** 选中的边 ID */
  const selectedEdgeId = ref<string | null>(null);

  /** 是否正在运行 */
  const isRunning = ref(false);

  /** 运行数据 */
  const runningData = ref<WorkflowRunningData | null>(null);

  /** 是否有未保存的更改 */
  const isDirty = ref(false);

  /** 是否为只读模式 */
  const isReadOnly = ref(false);

  // ========== 计算属性 ==========

  /** 选中的节点 */
  const selectedNode = computed(() => {
    if (!selectedNodeId.value) return null;
    return nodes.value.find((n) => n.id === selectedNodeId.value) || null;
  });

  /** 选中的边 */
  const selectedEdge = computed(() => {
    if (!selectedEdgeId.value) return null;
    return edges.value.find((e) => e.id === selectedEdgeId.value) || null;
  });

  /** 是否可以保存 */
  const canSave = computed(() => {
    return isDirty.value && !isRunning.value && !isReadOnly.value;
  });

  /** 节点数量 */
  const nodesCount = computed(() => nodes.value.length);

  /** 边数量 */
  const edgesCount = computed(() => edges.value.length);

  // ========== Actions - 节点操作 ==========

  /**
   * 添加节点
   * @param node 节点对象
   */
  function addNode(node: WorkflowNode) {
    console.log("[WorkflowStore] 添加节点", {
      nodeId: node.id,
      nodeType: node.type,
    });

    nodes.value = produce(nodes.value, (draft: WorkflowNode[]) => {
      draft.push(node);
    });

    isDirty.value = true;
  }

  /**
   * 批量添加节点
   * @param newNodes 节点数组
   */
  function addNodes(newNodes: WorkflowNode[]) {
    console.log("[WorkflowStore] 批量添加节点", {
      count: newNodes.length,
    });

    nodes.value = produce(nodes.value, (draft: WorkflowNode[]) => {
      draft.push(...newNodes);
    });

    isDirty.value = true;
  }

  /**
   * 移除节点
   * @param nodeId 节点 ID
   */
  function removeNode(nodeId: string) {
    console.log("[WorkflowStore] 移除节点", { nodeId });

    nodes.value = produce(nodes.value, (draft: WorkflowNode[]) => {
      const index = draft.findIndex((n: WorkflowNode) => n.id === nodeId);
      if (index !== -1) {
        draft.splice(index, 1);
      }
    });

    // 同时移除相关的边
    edges.value = produce(edges.value, (draft: WorkflowEdge[]) => {
      return draft.filter(
        (e: WorkflowEdge) => e.source !== nodeId && e.target !== nodeId,
      );
    });

    // 如果删除的是选中的节点，清空选中状态
    if (selectedNodeId.value === nodeId) {
      selectedNodeId.value = null;
    }

    isDirty.value = true;
  }

  /**
   * 批量移除节点
   * @param nodeIds 节点 ID 数组
   */
  function removeNodes(nodeIds: string[]) {
    console.log("[WorkflowStore] 批量移除节点", {
      count: nodeIds.length,
    });

    const nodeIdSet = new Set(nodeIds);

    nodes.value = produce(nodes.value, (draft: WorkflowNode[]) => {
      return draft.filter((n: WorkflowNode) => !nodeIdSet.has(n.id));
    });

    edges.value = produce(edges.value, (draft: WorkflowEdge[]) => {
      return draft.filter(
        (e: WorkflowEdge) =>
          !nodeIdSet.has(e.source) && !nodeIdSet.has(e.target),
      );
    });

    // 如果删除的节点包含选中的节点，清空选中状态
    if (selectedNodeId.value && nodeIdSet.has(selectedNodeId.value)) {
      selectedNodeId.value = null;
    }

    isDirty.value = true;
  }

  /**
   * 更新节点
   * @param nodeId 节点 ID
   * @param updates 更新的属性
   */
  function updateNode(nodeId: string, updates: Partial<WorkflowNode>) {
    console.log("[WorkflowStore] 更新节点", {
      nodeId,
      updates: Object.keys(updates),
    });

    nodes.value = produce(nodes.value, (draft: WorkflowNode[]) => {
      const node = draft.find((n: WorkflowNode) => n.id === nodeId);
      if (node) {
        Object.assign(node, updates);
      }
    });

    isDirty.value = true;
  }

  /**
   * 更新节点位置
   * @param nodeId 节点 ID
   * @param position 新位置
   */
  function updateNodePosition(
    nodeId: string,
    position: { x: number; y: number },
  ) {
    nodes.value = produce(nodes.value, (draft: WorkflowNode[]) => {
      const node = draft.find((n: WorkflowNode) => n.id === nodeId);
      if (node) {
        node.position = position;
      }
    });

    isDirty.value = true;
  }

  /**
   * 更新节点数据
   * @param nodeId 节点 ID
   * @param data 新数据
   */
  function updateNodeData(nodeId: string, data: Partial<any>) {
    console.log("[WorkflowStore] 更新节点数据", {
      nodeId,
      dataKeys: Object.keys(data),
    });

    nodes.value = produce(nodes.value, (draft: WorkflowNode[]) => {
      const node = draft.find((n: WorkflowNode) => n.id === nodeId);
      if (node) {
        node.data = { ...node.data, ...data };
      }
    });

    isDirty.value = true;
  }

  // ========== Actions - 边操作 ==========

  /**
   * 添加边
   * @param edge 边对象
   */
  function addEdge(edge: WorkflowEdge) {
    console.log("[WorkflowStore] 添加边", {
      edgeId: edge.id,
      source: edge.source,
      target: edge.target,
    });

    edges.value = produce(edges.value, (draft: WorkflowEdge[]) => {
      draft.push(edge);
    });

    isDirty.value = true;
  }

  /**
   * 批量添加边
   * @param newEdges 边数组
   */
  function addEdges(newEdges: WorkflowEdge[]) {
    console.log("[WorkflowStore] 批量添加边", {
      count: newEdges.length,
    });

    edges.value = produce(edges.value, (draft: WorkflowEdge[]) => {
      draft.push(...newEdges);
    });

    isDirty.value = true;
  }

  /**
   * 移除边
   * @param edgeId 边 ID
   */
  function removeEdge(edgeId: string) {
    console.log("[WorkflowStore] 移除边", { edgeId });

    edges.value = produce(edges.value, (draft: WorkflowEdge[]) => {
      const index = draft.findIndex((e: WorkflowEdge) => e.id === edgeId);
      if (index !== -1) {
        draft.splice(index, 1);
      }
    });

    // 如果删除的是选中的边，清空选中状态
    if (selectedEdgeId.value === edgeId) {
      selectedEdgeId.value = null;
    }

    isDirty.value = true;
  }

  /**
   * 批量移除边
   * @param edgeIds 边 ID 数组
   */
  function removeEdges(edgeIds: string[]) {
    console.log("[WorkflowStore] 批量移除边", {
      count: edgeIds.length,
    });

    const edgeIdSet = new Set(edgeIds);

    edges.value = produce(edges.value, (draft: WorkflowEdge[]) => {
      return draft.filter((e: WorkflowEdge) => !edgeIdSet.has(e.id));
    });

    // 如果删除的边包含选中的边，清空选中状态
    if (selectedEdgeId.value && edgeIdSet.has(selectedEdgeId.value)) {
      selectedEdgeId.value = null;
    }

    isDirty.value = true;
  }

  /**
   * 更新边
   * @param edgeId 边 ID
   * @param updates 更新的属性
   */
  function updateEdge(edgeId: string, updates: Partial<WorkflowEdge>) {
    console.log("[WorkflowStore] 更新边", {
      edgeId,
      updates: Object.keys(updates),
    });

    edges.value = produce(edges.value, (draft: WorkflowEdge[]) => {
      const edge = draft.find((e: WorkflowEdge) => e.id === edgeId);
      if (edge) {
        Object.assign(edge, updates);
      }
    });

    isDirty.value = true;
  }

  // ========== Actions - 选择操作 ==========

  /**
   * 选择节点
   * @param nodeId 节点 ID
   */
  function selectNode(nodeId: string | null) {
    console.log("[WorkflowStore] 选择节点", { nodeId });
    selectedNodeId.value = nodeId;
    selectedEdgeId.value = null; // 清空边选择
  }

  /**
   * 选择边
   * @param edgeId 边 ID
   */
  function selectEdge(edgeId: string | null) {
    console.log("[WorkflowStore] 选择边", { edgeId });
    selectedEdgeId.value = edgeId;
    selectedNodeId.value = null; // 清空节点选择
  }

  /**
   * 清空选择
   */
  function clearSelection() {
    console.log("[WorkflowStore] 清空选择");
    selectedNodeId.value = null;
    selectedEdgeId.value = null;
  }

  // ========== Actions - 视口操作 ==========

  /**
   * 更新视口
   * @param newViewport 新视口状态
   */
  function updateViewport(newViewport: Partial<Viewport>) {
    viewport.value = { ...viewport.value, ...newViewport };
  }

  /**
   * 重置视口
   */
  function resetViewport() {
    console.log("[WorkflowStore] 重置视口");
    viewport.value = { x: 0, y: 0, zoom: 1 };
  }

  // ========== Actions - 运行状态操作 ==========

  /**
   * 开始运行
   * @param data 运行数据
   */
  function startRunning(data?: WorkflowRunningData) {
    console.log("[WorkflowStore] 开始运行工作流");
    isRunning.value = true;
    runningData.value = data || null;
  }

  /**
   * 停止运行
   */
  function stopRunning() {
    console.log("[WorkflowStore] 停止运行工作流");
    isRunning.value = false;
  }

  /**
   * 更新运行数据
   * @param data 运行数据
   */
  function updateRunningData(data: WorkflowRunningData) {
    runningData.value = data;
  }

  /**
   * 清空运行数据
   */
  function clearRunningData() {
    console.log("[WorkflowStore] 清空运行数据");
    runningData.value = null;
  }

  // ========== Actions - 工作流操作 ==========

  /**
   * 设置工作流数据
   * @param newNodes 节点数组
   * @param newEdges 边数组
   */
  function setWorkflow(newNodes: WorkflowNode[], newEdges: WorkflowEdge[]) {
    console.log("[WorkflowStore] 设置工作流数据", {
      nodesCount: newNodes.length,
      edgesCount: newEdges.length,
    });

    nodes.value = newNodes;
    edges.value = newEdges;
    isDirty.value = false;
  }

  /**
   * 清空工作流
   */
  function clearWorkflow() {
    console.log("[WorkflowStore] 清空工作流");
    nodes.value = [];
    edges.value = [];
    selectedNodeId.value = null;
    selectedEdgeId.value = null;
    isDirty.value = false;
  }

  /**
   * 标记为已保存
   */
  function markAsSaved() {
    console.log("[WorkflowStore] 标记为已保存");
    isDirty.value = false;
  }

  /**
   * 标记为脏数据
   */
  function markAsDirty() {
    isDirty.value = true;
  }

  /**
   * 设置只读模式
   * @param readOnly 是否只读
   */
  function setReadOnly(readOnly: boolean) {
    console.log("[WorkflowStore] 设置只读模式", { readOnly });
    isReadOnly.value = readOnly;
  }

  // ========== Actions - 查询操作 ==========

  /**
   * 根据 ID 获取节点
   * @param nodeId 节点 ID
   * @returns 节点对象或 null
   */
  function getNodeById(nodeId: string): WorkflowNode | null {
    return nodes.value.find((n) => n.id === nodeId) || null;
  }

  /**
   * 根据 ID 获取边
   * @param edgeId 边 ID
   * @returns 边对象或 null
   */
  function getEdgeById(edgeId: string): WorkflowEdge | null {
    return edges.value.find((e) => e.id === edgeId) || null;
  }

  /**
   * 获取节点的所有入边
   * @param nodeId 节点 ID
   * @returns 入边数组
   */
  function getIncomingEdges(nodeId: string): WorkflowEdge[] {
    return edges.value.filter((e) => e.target === nodeId);
  }

  /**
   * 获取节点的所有出边
   * @param nodeId 节点 ID
   * @returns 出边数组
   */
  function getOutgoingEdges(nodeId: string): WorkflowEdge[] {
    return edges.value.filter((e) => e.source === nodeId);
  }

  /**
   * 检查节点是否存在
   * @param nodeId 节点 ID
   * @returns 是否存在
   */
  function hasNode(nodeId: string): boolean {
    return nodes.value.some((n) => n.id === nodeId);
  }

  /**
   * 检查边是否存在
   * @param edgeId 边 ID
   * @returns 是否存在
   */
  function hasEdge(edgeId: string): boolean {
    return edges.value.some((e) => e.id === edgeId);
  }

  return {
    // 状态
    nodes,
    edges,
    viewport,
    selectedNodeId,
    selectedEdgeId,
    isRunning,
    runningData,
    isDirty,
    isReadOnly,

    // 计算属性
    selectedNode,
    selectedEdge,
    canSave,
    nodesCount,
    edgesCount,

    // Actions - 节点操作
    addNode,
    addNodes,
    removeNode,
    removeNodes,
    updateNode,
    updateNodePosition,
    updateNodeData,

    // Actions - 边操作
    addEdge,
    addEdges,
    removeEdge,
    removeEdges,
    updateEdge,

    // Actions - 选择操作
    selectNode,
    selectEdge,
    clearSelection,

    // Actions - 视口操作
    updateViewport,
    resetViewport,

    // Actions - 运行状态操作
    startRunning,
    stopRunning,
    updateRunningData,
    clearRunningData,

    // Actions - 工作流操作
    setWorkflow,
    clearWorkflow,
    markAsSaved,
    markAsDirty,
    setReadOnly,

    // Actions - 查询操作
    getNodeById,
    getEdgeById,
    getIncomingEdges,
    getOutgoingEdges,
    hasNode,
    hasEdge,
  };
});
