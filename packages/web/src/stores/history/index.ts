/**
 * 历史记录 Store
 *
 * 管理工作流的撤销/重做历史记录
 */

import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { WorkflowEdge, WorkflowNode } from "../../types/workflow";
import { debounce } from "../../utils/debounce";
import { isEqual } from "../../utils/deep-equal";

/**
 * 历史操作类型
 */
export enum HistoryAction {
  NodeAdd = "node_add",
  NodeDelete = "node_delete",
  NodeChange = "node_change",
  NodeMove = "node_move",
  EdgeAdd = "edge_add",
  EdgeDelete = "edge_delete",
  Paste = "paste",
  BatchChange = "batch_change",
}

/**
 * 历史快照
 */
export interface HistorySnapshot {
  /** 节点列表 */
  nodes: WorkflowNode[];
  /** 边列表 */
  edges: WorkflowEdge[];
  /** 时间戳 */
  timestamp: number;
  /** 操作类型 */
  action: HistoryAction;
}

/**
 * 历史记录 Store
 */
export const useHistoryStore = defineStore("history", () => {
  // ========== 状态 ==========

  /** 历史记录列表 */
  const past = ref<HistorySnapshot[]>([]);

  /** 未来记录列表（用于重做） */
  const future = ref<HistorySnapshot[]>([]);

  /** 当前索引 */
  const currentIndex = ref(-1);

  /** 最大历史记录数量 */
  const maxSize = ref(50);

  // ========== 计算属性 ==========

  /** 是否可以撤销 */
  const canUndo = computed(() => currentIndex.value > 0);

  /** 是否可以重做 */
  const canRedo = computed(() => currentIndex.value < past.value.length - 1);

  /** 历史记录数量 */
  const historyCount = computed(() => past.value.length);

  // ========== Actions ==========

  /**
   * 保存历史快照（防抖 500ms）
   * @param nodes 节点列表
   * @param edges 边列表
   * @param action 操作类型
   */
  const saveSnapshot = debounce(
    (nodes: WorkflowNode[], edges: WorkflowEdge[], action: HistoryAction) => {
      console.log("[HistoryStore] 保存历史快照", {
        action,
        nodesCount: nodes.length,
        edgesCount: edges.length,
      });

      // 删除当前索引之后的所有历史记录
      past.value = past.value.slice(0, currentIndex.value + 1);
      future.value = [];

      // 深度克隆数据（使用 JSON 序列化）
      const snapshot: HistorySnapshot = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        edges: JSON.parse(JSON.stringify(edges)),
        timestamp: Date.now(),
        action,
      };

      // 检查是否与上一个快照相同（避免重复）
      if (past.value.length > 0) {
        const lastSnapshot = past.value[past.value.length - 1];
        if (
          isEqual(lastSnapshot.nodes, snapshot.nodes) &&
          isEqual(lastSnapshot.edges, snapshot.edges)
        ) {
          console.log("[HistoryStore] 快照与上一个相同，跳过保存");
          return;
        }
      }

      // 添加新快照
      past.value.push(snapshot);
      currentIndex.value = past.value.length - 1;

      // 限制历史记录数量
      if (past.value.length > maxSize.value) {
        past.value.shift();
        currentIndex.value--;
        console.log("[HistoryStore] 历史记录超过限制，删除最早的记录");
      }

      console.log("[HistoryStore] 历史快照已保存", {
        action,
        index: currentIndex.value,
        total: past.value.length,
      });
    },
    500,
  );

  /**
   * 撤销
   * @returns 撤销后的状态，如果无法撤销则返回 null
   */
  function undo(): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } | null {
    if (!canUndo.value) {
      console.warn("[HistoryStore] 无法撤销：已到达历史记录起点");
      return null;
    }

    currentIndex.value--;
    const snapshot = past.value[currentIndex.value];

    console.log("[HistoryStore] 执行撤销", {
      action: snapshot.action,
      index: currentIndex.value,
      timestamp: new Date(snapshot.timestamp).toLocaleString(),
    });

    return {
      nodes: JSON.parse(JSON.stringify(snapshot.nodes)),
      edges: JSON.parse(JSON.stringify(snapshot.edges)),
    };
  }

  /**
   * 重做
   * @returns 重做后的状态，如果无法重做则返回 null
   */
  function redo(): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } | null {
    if (!canRedo.value) {
      console.warn("[HistoryStore] 无法重做：已到达历史记录终点");
      return null;
    }

    currentIndex.value++;
    const snapshot = past.value[currentIndex.value];

    console.log("[HistoryStore] 执行重做", {
      action: snapshot.action,
      index: currentIndex.value,
      timestamp: new Date(snapshot.timestamp).toLocaleString(),
    });

    return {
      nodes: JSON.parse(JSON.stringify(snapshot.nodes)),
      edges: JSON.parse(JSON.stringify(snapshot.edges)),
    };
  }

  /**
   * 清空历史记录
   */
  function clear() {
    console.log("[HistoryStore] 清空历史记录");
    past.value = [];
    future.value = [];
    currentIndex.value = -1;
  }

  /**
   * 获取指定索引的快照
   * @param index 索引
   * @returns 快照或 null
   */
  function getSnapshot(
    index: number,
  ): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } | null {
    if (index < 0 || index >= past.value.length) {
      console.warn("[HistoryStore] 无效的快照索引", { index });
      return null;
    }

    const snapshot = past.value[index];
    return {
      nodes: JSON.parse(JSON.stringify(snapshot.nodes)),
      edges: JSON.parse(JSON.stringify(snapshot.edges)),
    };
  }

  /**
   * 跳转到指定索引的快照
   * @param index 索引
   * @returns 快照或 null
   */
  function jumpTo(
    index: number,
  ): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } | null {
    if (index < 0 || index >= past.value.length) {
      console.warn("[HistoryStore] 无效的快照索引", { index });
      return null;
    }

    currentIndex.value = index;
    const snapshot = past.value[index];

    console.log("[HistoryStore] 跳转到快照", {
      action: snapshot.action,
      index,
      timestamp: new Date(snapshot.timestamp).toLocaleString(),
    });

    return {
      nodes: JSON.parse(JSON.stringify(snapshot.nodes)),
      edges: JSON.parse(JSON.stringify(snapshot.edges)),
    };
  }

  /**
   * 获取历史记录列表（用于显示历史面板）
   * @returns 历史记录列表
   */
  function getHistory(): Array<{
    index: number;
    action: HistoryAction;
    timestamp: number;
    isCurrent: boolean;
  }> {
    return past.value.map((snapshot, index) => ({
      index,
      action: snapshot.action,
      timestamp: snapshot.timestamp,
      isCurrent: index === currentIndex.value,
    }));
  }

  /**
   * 设置最大历史记录数量
   * @param size 最大数量
   */
  function setMaxSize(size: number) {
    if (size < 1) {
      console.warn("[HistoryStore] 最大历史记录数量必须大于0", { size });
      return;
    }

    console.log("[HistoryStore] 设置最大历史记录数量", {
      oldSize: maxSize.value,
      newSize: size,
    });

    maxSize.value = size;

    // 如果当前历史记录超过新的限制，删除最早的记录
    if (past.value.length > size) {
      const removeCount = past.value.length - size;
      past.value.splice(0, removeCount);
      currentIndex.value = Math.max(0, currentIndex.value - removeCount);

      console.log("[HistoryStore] 删除超出限制的历史记录", {
        removeCount,
        newIndex: currentIndex.value,
      });
    }
  }

  return {
    // 状态
    past,
    future,
    currentIndex,
    maxSize,

    // 计算属性
    canUndo,
    canRedo,
    historyCount,

    // Actions
    saveSnapshot,
    undo,
    redo,
    clear,
    getSnapshot,
    jumpTo,
    getHistory,
    setMaxSize,
  };
});
