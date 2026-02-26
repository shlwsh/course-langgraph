<template>
  <div class="workflow-designer">
    <div class="designer-toolbar">
      <el-button-group>
        <el-button :icon="Plus" @click="toggleNodePanel"> 添加节点 </el-button>
        <el-button :icon="Delete" @click="deleteSelected"> 删除 </el-button>
        <el-button :icon="Undo" @click="undo" :disabled="!canUndo">
          撤销
        </el-button>
        <el-button :icon="Redo" @click="redo" :disabled="!canRedo">
          重做
        </el-button>
        <el-button :icon="ZoomIn" @click="zoomIn"> 放大 </el-button>
        <el-button :icon="ZoomOut" @click="zoomOut"> 缩小 </el-button>
        <el-button :icon="Maximize" @click="fitView"> 适应画布 </el-button>
      </el-button-group>

      <div class="toolbar-right">
        <el-button
          @click="showTestDialog = true"
          :disabled="nodes.length === 0"
        >
          测试工作流
        </el-button>
        <el-button type="primary" @click="saveWorkflow">
          保存 Workflow
        </el-button>
      </div>
    </div>

    <div class="designer-content">
      <!-- 节点面板（纯 div 侧边栏，无遮罩层，支持自由拖放） -->
      <transition name="slide-panel">
        <div v-if="showNodePanel" class="node-panel-sidebar">
          <div class="node-panel-header">
            <span class="node-panel-title">节点类型</span>
            <button class="node-panel-close" @click="showNodePanel = false">
              &times;
            </button>
          </div>
          <div class="node-palette">
            <div
              v-for="nodeType in nodeTypes"
              :key="nodeType.type"
              class="node-palette-item"
              draggable="true"
              @dragstart="onDragStart($event, nodeType)"
              @dblclick="onNodeTypeDoubleClick(nodeType)"
            >
              <component :is="nodeType.icon" class="node-icon" />
              <div class="node-info">
                <div class="node-name">{{ nodeType.label }}</div>
                <div class="node-description">{{ nodeType.description }}</div>
              </div>
            </div>
          </div>
        </div>
      </transition>

      <!-- Vue Flow 画布 -->
      <div v-if="isInitializing" class="workflow-initializing">
        <div class="initializing-content">
          <div class="loading-spinner"></div>
          <p>正在初始化工作流...</p>
        </div>
      </div>
      <div v-else-if="initializationError" class="workflow-error">
        <div class="error-content">
          <p class="error-title">工作流初始化失败</p>
          <p class="error-message">{{ initializationError }}</p>
        </div>
      </div>
      <div
        v-else-if="isFlowReady"
        class="workflow-canvas-wrapper"
        @drop.prevent="onDrop"
        @dragover.prevent="onDragOver"
        @dragenter.prevent
      >
        <VueFlow
          :nodes="nodes"
          :edges="edges"
          :node-types="nodeTypesConfig"
          :min-zoom="0.2"
          :max-zoom="4"
          @node-click="onNodeClick"
          @edge-click="onEdgeClick"
          @connect="onConnect"
          @edges-change="onEdgesChange"
          @nodes-change="onNodesChange"
          class="workflow-canvas"
        >
          <Background pattern-color="#aaa" :gap="16" />
          <Controls />
          <MiniMap />

          <!-- 空状态提示 -->
          <div v-if="nodes.length === 0" class="canvas-empty-hint">
            <p>拖拽左侧节点到画布中开始设计工作流</p>
          </div>
        </VueFlow>
      </div>

      <!-- 节点配置面板 -->
      <NodeConfigPanel
        v-model="showConfigPanel"
        :selected-node="selectedNode"
        @save="handleSaveNodeConfig"
      />

      <!-- 测试对话框 -->
      <WorkflowTestDialog
        v-model="showTestDialog"
        :workflow="currentWorkflow"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { Background } from "@vue-flow/background";
import { Controls } from "@vue-flow/controls";
import "@vue-flow/controls/dist/style.css";
import { VueFlow, useVueFlow } from "@vue-flow/core";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import { MiniMap } from "@vue-flow/minimap";
import "@vue-flow/minimap/dist/style.css";
import { ElMessage, ElMessageBox } from "element-plus";
import {
    Code,
    Database,
    Delete,
    Download,
    GitBranch,
    Maximize,
    Network,
    Play,
    Plus,
    Redo,
    Repeat,
    Split,
    Undo,
    Upload,
    Wand2,
    ZoomIn,
    ZoomOut,
} from "lucide-vue-next";
import { computed, markRaw, nextTick, ref, shallowRef, watch } from "vue";
import type { PortDefinition, WorkflowNode } from "../types/workflow";
import type { WorkflowDSL } from "../types/workflow-dsl";
import { getViewport, saveViewport } from "../utils/mode-switcher";
import {
    validateWorkflowDSL as validateWorkflowDSLEnhanced,
    type ValidationError,
    type ValidationResult,
} from "../utils/workflow-validator-enhanced";
import CustomNode from "./workflow-nodes/CustomNode.vue";

// 导入新增的节点配置组件

// 导入测试对话框
import WorkflowTestDialog from "./WorkflowTestDialog.vue";

// 导入节点配置面板
import NodeConfigPanel from "./NodeConfigPanel.vue";

// 导入 Pinia Stores
import { HistoryAction, useHistoryStore } from "../stores/history";
import { useVariableStore } from "../stores/variable";
import { useWorkflowStore } from "../stores/workflow";

// 导入草稿管理器
import { DraftManager } from "../utils/draft-manager-enhanced";

// 导入 DSL 解析器和序列化器
import { WorkflowDSLParser } from "../utils/workflow-dsl-parser-enhanced";
import { WorkflowDSLSerializer } from "../utils/workflow-dsl-serializer-enhanced";

// 导入连接验证器
import { ConnectionValidator } from "../utils/connection-validator-enhanced";

// 导入边对象工具函数
import { createEdge, validateEdge } from "../utils/edge-utils";

/**
 * 组件属性
 */
interface Props {
  workflow?: WorkflowDSL;
  readonly?: boolean;
  skillId?: string; // 添加 skillId 属性用于保存/恢复视口状态
}

const props = withDefaults(defineProps<Props>(), {
  readonly: false,
});

/**
 * 组件事件
 */
interface Emits {
  (e: "save", workflow: WorkflowDSL): void;
}

const emit = defineEmits<Emits>();

/**
 * 初始化 Pinia Stores
 */
const workflowStore = useWorkflowStore();
const historyStore = useHistoryStore();
const variableStore = useVariableStore();

/**
 * Vue Flow 实例
 */
const {
  addNodes,
  addEdges,
  removeNodes,
  removeEdges,
  findNode,
  fitView,
  zoomIn,
  zoomOut,
  screenToFlowCoordinate,
  setViewport,
} = useVueFlow();

/**
 * 使用 Store 中的状态（通过 computed 访问）
 */
const nodes = computed({
  get: () => workflowStore.nodes,
  set: (value) => workflowStore.setWorkflow(value, workflowStore.edges),
});

const edges = computed({
  get: () => workflowStore.edges,
  set: (value) => workflowStore.setWorkflow(workflowStore.nodes, value),
});

const viewport = computed({
  get: () => workflowStore.viewport,
  set: (value) => workflowStore.updateViewport(value),
});

/**
 * 注册自定义节点类型
 * 使用 shallowRef 和 markRaw 避免深度响应式导致的循环更新和性能问题
 */

const nodeTypesConfig = shallowRef({
  input: markRaw(CustomNode) as any,
  output: markRaw(CustomNode) as any,
  condition: markRaw(CustomNode) as any,
  transform: markRaw(CustomNode) as any,
  api: markRaw(CustomNode) as any,
  loop: markRaw(CustomNode) as any,
  parallel: markRaw(CustomNode) as any,
  skill: markRaw(CustomNode) as any,
  script: markRaw(CustomNode) as any,
  database: markRaw(CustomNode) as any,
});

/**
 * 节点类型定义
 */
const nodeTypes = [
  {
    type: "input",
    label: "输入节点",
    description: "定义 Skill 的输入参数",
    icon: Download,
    color: "#67C23A",
  },
  {
    type: "output",
    label: "输出节点",
    description: "定义 Skill 的输出结果",
    icon: Upload,
    color: "#409EFF",
  },
  {
    type: "condition",
    label: "条件判断",
    description: "根据条件分支执行",
    icon: GitBranch,
    color: "#E6A23C",
  },
  {
    type: "transform",
    label: "数据转换",
    description: "转换或处理数据",
    icon: Code,
    color: "#909399",
  },
  {
    type: "api",
    label: "API 调用",
    description: "调用外部 API",
    icon: Network,
    color: "#F56C6C",
  },
  {
    type: "loop",
    label: "循环",
    description: "循环处理数据",
    icon: Repeat,
    color: "#9C27B0",
  },
  {
    type: "parallel",
    label: "并行执行",
    description: "并行执行多个任务",
    icon: Split,
    color: "#00BCD4",
  },
  {
    type: "skill",
    label: "技能调用",
    description: "调用其他技能",
    icon: Wand2,
    color: "#FF9800",
  },
  {
    type: "script",
    label: "脚本执行",
    description: "执行自定义脚本",
    icon: Play,
    color: "#795548",
  },
  {
    type: "database",
    label: "数据库操作",
    description: "执行数据库查询",
    icon: Database,
    color: "#607D8B",
  },
];

/**
 * UI 状态
 */
const showNodePanel = ref(false);
const showConfigPanel = ref(false);
const selectedNode = computed(() => workflowStore.selectedNode);
const selectedEdge = computed(() => workflowStore.selectedEdge);
const clipboard = ref<WorkflowNode | null>(null);
const isInitializing = ref(false); // 初始化状态
const initializationError = ref<string | null>(null); // 初始化错误
const workflowKey = ref(0); // 用于强制重新渲染 VueFlow
const isFlowReady = ref(false); // VueFlow 是否准备好渲染

/**
 * 测试对话框显示状态
 */
const showTestDialog = ref(false);

/**
 * 当前工作流（用于测试）
 */
const currentWorkflow = computed(() => {
  return WorkflowDSLSerializer.serialize(
    workflowStore.nodes,
    workflowStore.edges,
    (variableStore as any).allVariables
      ? (variableStore as any).allVariables
      : {},
  );
});

/**
 * 处理节点配置保存
 */
function handleSaveNodeConfig() {
  logInfo("节点配置已保存", {
    nodeId: selectedNode.value?.id,
    nodeType: selectedNode.value?.type,
    nodeLabel: selectedNode.value?.data?.label,
  });

  // 关闭配置面板
  showConfigPanel.value = false;

  ElMessage.success("节点配置已保存");
}

/**
 * 监听节点面板状态变化（调试用）
 */
watch(showNodePanel, (newValue, oldValue) => {
  logInfo("节点面板状态变化", {
    from: oldValue,
    to: newValue,
    timestamp: Date.now(),
  });
});

/**
 * 默认视口状态
 */
const defaultViewport = ref({ zoom: 1, x: 0, y: 0 });

// 在组件挂载时恢复视口状态
if (props.skillId) {
  const savedViewport = getViewport(props.skillId);
  if (savedViewport) {
    defaultViewport.value = savedViewport;
    logInfo("恢复画布视口状态", savedViewport);
  }
}

/**
 * 视口变化防抖定时器
 */
let viewportSaveTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 日志工具函数
 */
function logInfo(message: string, data?: any) {
  console.log(`[WorkflowDesigner] ${message}`, data || "");
}

function logWarn(message: string, data?: any) {
  console.warn(`[WorkflowDesigner] ${message}`, data || "");
}

function logError(message: string, error?: any) {
  console.error(`[WorkflowDesigner] ${message}`, error || "");
}

/**
 * 切换节点面板显示状态
 */
function toggleNodePanel() {
  showNodePanel.value = !showNodePanel.value;
  logInfo("切换节点面板", {
    visible: showNodePanel.value,
    timestamp: Date.now(),
  });

  // 使用 nextTick 确保 DOM 更新
  nextTick(() => {
    logInfo("节点面板状态已更新", {
      visible: showNodePanel.value,
    });
  });
}

/**
 * 根据节点类型返回完整的默认 config 对象
 */
function getDefaultConfig(nodeType: string): Record<string, any> {
  switch (nodeType) {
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
 * 验证节点数据（DSL 格式）
 * 采用宽松验证：仅在 id 和 type 缺失时报错，其余缺失字段仅产生警告
 */
function validateNodeData(node: any): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  // id 和 type 是必须的
  if (!node.id) {
    errors.push("节点缺少 ID");
  }
  if (!node.type) {
    errors.push(`节点 ${node.id || "?"} 缺少类型`);
  }

  // 其余字段缺失时产生警告而非错误
  if (!node.label) {
    warnings.push(`节点 ${node.id} 缺少标签`);
  }
  if (!node.position) {
    warnings.push(`节点 ${node.id} 缺少位置信息`);
  } else {
    if (
      typeof node.position.x !== "number" ||
      typeof node.position.y !== "number"
    ) {
      warnings.push(`节点 ${node.id} 位置信息格式错误`);
    }
  }
  if (!node.config || Object.keys(node.config).length === 0) {
    warnings.push(`节点 ${node.id} 缺少配置`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 验证边数据（DSL 格式）
 */
function validateEdgeData(
  edge: any,
  nodeIds: Set<string>,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // 验证必填字段
  if (!edge.id) {
    errors.push("边缺少 ID");
  }
  if (!edge.source) {
    errors.push(`边 ${edge.id} 缺少源节点`);
  } else if (!nodeIds.has(edge.source)) {
    errors.push(`边 ${edge.id} 的源节点 ${edge.source} 不存在`);
  }
  if (!edge.target) {
    errors.push(`边 ${edge.id} 缺少目标节点`);
  } else if (!nodeIds.has(edge.target)) {
    errors.push(`边 ${edge.id} 的目标节点 ${edge.target} 不存在`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 历史记录（使用 Store）
 */
const canUndo = computed(() => historyStore.canUndo);
const canRedo = computed(() => historyStore.canRedo);

/**
 * 初始化 Workflow（使用 DSL 解析器 + 自动修复）
 */
watch(
  () => props.workflow,
  async (newWorkflow) => {
    if (!newWorkflow) {
      logWarn("工作流数据为空，跳过初始化");
      isInitializing.value = false;
      isFlowReady.value = false;
      initializationError.value = null;
      return;
    }

    // 安全地访问工作流属性
    logInfo("开始从 props 初始化 workflow DSL", {
      version: newWorkflow?.version || "未知",
      source: newWorkflow?.source || "未知",
      nodesCount: newWorkflow?.nodes?.length || 0,
      edgesCount: newWorkflow?.edges?.length || 0,
    });

    // 设置初始化状态
    isInitializing.value = true;
    initializationError.value = null;
    isFlowReady.value = false;

    try {
      // 对于空工作流（新建的工作流），跳过验证和修复
      const isEmptyWorkflow =
        newWorkflow.nodes.length === 0 && newWorkflow.edges.length === 0;

      let workflowToLoad = newWorkflow;

      if (!isEmptyWorkflow) {
        // 先尝试自动修复工作流
        const { WorkflowAutoRepair } =
          await import("../utils/workflow-auto-repair");
        const repairResult = WorkflowAutoRepair.repair(newWorkflow);

        if (repairResult.issues.length > 0) {
          logWarn("工作流存在问题，已自动修复", {
            issuesCount: repairResult.issues.length,
            removedNodes: repairResult.removedNodes.length,
            removedEdges: repairResult.removedEdges.length,
          });

          // 生成修复报告
          const report = WorkflowAutoRepair.generateReport(repairResult);
          console.log(report);

          // 显示修复提示
          const errorCount = repairResult.issues.filter(
            (i) => i.severity === "error",
          ).length;
          const warningCount = repairResult.issues.filter(
            (i) => i.severity === "warning",
          ).length;

          ElMessage.warning({
            message: `工作流已自动修复：${errorCount} 个错误，${warningCount} 个警告。已移除 ${repairResult.removedNodes.length} 个无效节点和 ${repairResult.removedEdges.length} 条无效边。`,
            duration: 5000,
            showClose: true,
          });

          // 使用修复后的工作流
          workflowToLoad = repairResult.repaired;
        }

        // 验证工作流 DSL 数据
        const validation: ValidationResult =
          validateWorkflowDSLEnhanced(workflowToLoad);
        if (!validation.valid) {
          const errorMsg = validation.errors
            .map((e: ValidationError) => e.message)
            .join("; ");

          // 详细输出每个错误
          console.group(
            "%c❌ 工作流 DSL 验证失败",
            "color: #f44336; font-weight: bold; font-size: 14px;",
          );
          console.log(
            "%c错误数量:",
            "font-weight: bold;",
            validation.errors.length,
          );
          validation.errors.forEach((error: ValidationError, index: number) => {
            console.group(`%c错误 ${index + 1}`, "color: #ff5722;");
            console.log("代码:", error.code);
            console.log("消息:", error.message);
            console.log("节点ID:", error.nodeId || "无");
            console.log("建议:", error.suggestion || "无");
            console.groupEnd();
          });
          console.groupEnd();

          logError("工作流 DSL 数据验证失败", {
            errors: validation.errors,
            errorMessages: validation.errors.map((e: ValidationError) => ({
              code: e.code,
              message: e.message,
              nodeId: e.nodeId,
              suggestion: e.suggestion,
            })),
          });

          // 显示验证错误，但继续尝试加载有效的部分
          ElMessage.warning({
            message: `工作流数据仍存在问题: ${errorMsg}`,
            duration: 5000,
          });
        }
      } else {
        logInfo("检测到空工作流，跳过验证和修复");
      }

      // 使用 DSL 解析器解析工作流
      const parseResult = WorkflowDSLParser.parse(workflowToLoad);

      if (!parseResult.success) {
        const errorMsg = parseResult.errors?.join("; ") || "未知错误";
        logError("工作流 DSL 解析失败", { errors: parseResult.errors });
        throw new Error(`解析失败: ${errorMsg}`);
      }

      logInfo("工作流 DSL 解析成功", {
        nodesCount: parseResult.nodes?.length || 0,
        edgesCount: parseResult.edges?.length || 0,
      });

      // 使用 nextTick 确保 DOM 更新完成
      await nextTick();

      // 设置工作流数据到 Store
      workflowStore.setWorkflow(
        parseResult.nodes || [],
        parseResult.edges || [],
      );

      // 保存历史记录
      saveHistory();

      logInfo("工作流 DSL 初始化完成");

      // 延迟重置初始化状态，确保 VueFlow 完全准备好
      await nextTick();

      // 更新 key 强制重新渲染 VueFlow
      workflowKey.value++;

      // 延迟设置 isFlowReady，确保数据完全准备好
      setTimeout(() => {
        isInitializing.value = false;
        // 无论是否有节点，都设置为 ready，以便显示空画布
        isFlowReady.value = true;
        logInfo("VueFlow 准备就绪", {
          nodesCount: workflowStore.nodes.length,
          edgesCount: workflowStore.nodes.length,
          isEmpty: workflowStore.nodes.length === 0,
        });
        logInfo("工作流初始化状态已重置");
      }, 200);
    } catch (error: any) {
      logError("工作流 DSL 初始化失败", error);
      initializationError.value = error.message;
      isInitializing.value = false;
      isFlowReady.value = false;
      ElMessage.error(`工作流初始化失败: ${error.message}`);
    }
  },
  { immediate: true },
);

/**
 * 保存历史记录（使用 Store）
 */
function saveHistory(action: HistoryAction = HistoryAction.BatchChange) {
  historyStore.saveSnapshot(workflowStore.nodes, workflowStore.edges, action);
}

/**
 * 撤销（使用 Store）
 */
function undo() {
  const snapshot = historyStore.undo();
  if (snapshot) {
    workflowStore.setWorkflow(snapshot.nodes, snapshot.edges);
    console.log("[WorkflowDesigner] 撤销操作完成");
  }
}

/**
 * 重做（使用 Store）
 */
function redo() {
  const snapshot = historyStore.redo();
  if (snapshot) {
    workflowStore.setWorkflow(snapshot.nodes, snapshot.edges);
    console.log("[WorkflowDesigner] 重做操作完成");
  }
}

/**
 * 拖拽开始
 */
function onDragStart(event: DragEvent, nodeType: any) {
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/vueflow", JSON.stringify(nodeType));
  }
}

/**
 * 拖拽悬停
 */
function onDragOver(event: DragEvent) {
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }
}

/**
 * 放置节点（DSL 格式）
 */
function onDrop(event: DragEvent) {
  if (!event.dataTransfer) {
    logWarn("拖放事件缺少 dataTransfer");
    return;
  }

  try {
    const nodeTypeData = JSON.parse(
      event.dataTransfer.getData("application/vueflow"),
    );

    logInfo("开始创建新节点（拖拽）", { type: nodeTypeData.type });

    // 验证节点类型数据
    if (!nodeTypeData.type || !nodeTypeData.label) {
      logError("节点类型数据不完整", nodeTypeData);
      ElMessage.error("节点类型数据不完整");
      return;
    }

    // 计算节点位置
    const position = screenToFlowCoordinate({
      x: event.clientX,
      y: event.clientY,
    });

    logInfo("计算节点位置", position);

    // 创建节点
    createNodeFromType(nodeTypeData, position);
  } catch (error: any) {
    logError("创建节点失败", error);
    ElMessage.error(`创建节点失败: ${error.message}`);
  }
}

/**
 * 双击节点类型添加节点
 */
function onNodeTypeDoubleClick(nodeType: any) {
  logInfo("双击添加节点", { type: nodeType.type });

  // 计算下一个节点的位置（使用网格布局）
  const position = calculateNextNodePosition();

  createNodeFromType(nodeType, position);

  // 关闭节点面板
  showNodePanel.value = false;
}

/**
 * 计算下一个节点的位置（网格布局）
 * 避免节点重叠
 */
function calculateNextNodePosition(): { x: number; y: number } {
  const gridSize = 250; // 网格大小
  const startX = 100; // 起始 X 坐标
  const startY = 100; // 起始 Y 坐标
  const columns = 4; // 每行最多 4 个节点

  // 计算当前节点数量
  const nodeCount = nodes.value.length;

  // 计算行列位置
  const row = Math.floor(nodeCount / columns);
  const col = nodeCount % columns;

  // 计算实际位置
  const x = startX + col * gridSize;
  const y = startY + row * gridSize;

  logInfo("计算节点位置", {
    nodeCount,
    row,
    col,
    position: { x, y },
  });

  return { x, y };
}

/**
 * 从节点类型创建节点（通用函数）
 */
function createNodeFromType(
  nodeTypeData: any,
  position: { x: number; y: number },
) {
  try {
    logInfo("开始创建节点", {
      type: nodeTypeData.type,
      label: nodeTypeData.label,
      position,
    });

    // 验证节点类型数据
    if (!nodeTypeData.type || !nodeTypeData.label) {
      logError("节点类型数据不完整", nodeTypeData);
      ElMessage.error("节点类型数据不完整");
      return;
    }

    // 创建新节点（VueFlow 格式，包含 data 字段用于显示）
    const newNode = {
      id: `node_${Date.now()}`,
      type: nodeTypeData.type,
      position,
      data: {
        label: nodeTypeData.label,
        config: {},
        inputs: getDefaultInputs(nodeTypeData.type),
        outputs: getDefaultOutputs(nodeTypeData.type),
      },
    };

    logInfo("新节点对象已创建", {
      nodeId: newNode.id,
      nodeType: newNode.type,
      hasData: !!newNode.data,
      dataKeys: Object.keys(newNode.data),
    });

    // 验证新节点数据（使用 DSL 格式验证）
    const dslNode = {
      id: newNode.id,
      type: newNode.type,
      label: newNode.data.label,
      position: newNode.position,
      config: newNode.data.config,
    };

    const validation = validateNodeData(dslNode);
    if (!validation.valid) {
      logError("新节点数据验证失败", { errors: validation.errors });
      ElMessage.error(`节点创建失败: ${validation.errors.join(", ")}`);
      return;
    }

    logInfo("节点数据验证通过，准备添加到画布", {
      nodeId: newNode.id,
      currentNodesCount: workflowStore.nodes.length,
    });

    // 使用 Store 添加节点
    workflowStore.addNode(newNode as any);
    logInfo("节点已添加到 Store", { nodeId: newNode.id });

    // 等待节点添加完成
    nextTick(() => {
      logInfo("节点添加完成（nextTick）", {
        nodeId: newNode.id,
        newNodesCount: workflowStore.nodes.length,
        addedSuccessfully: workflowStore.nodes.some(
          (n: any) => n.id === newNode.id,
        ),
      });
    });

    saveHistory(HistoryAction.NodeAdd);

    logInfo("节点创建成功", { nodeId: newNode.id, type: newNode.type });
    ElMessage.success(`已添加${nodeTypeData.label}`);
  } catch (error: any) {
    logError("创建节点失败", error);
    ElMessage.error(`创建节点失败: ${error.message}`);
  }
}

/**
 * 获取默认输入端口
 */
function getDefaultInputs(nodeType: string): PortDefinition[] {
  switch (nodeType) {
    case "input":
      return [];
    case "output":
      return [{ id: "in", name: "输入", type: "any" as const, required: true }];
    case "condition":
      return [{ id: "in", name: "输入", type: "any" as const, required: true }];
    case "transform":
      return [{ id: "in", name: "输入", type: "any" as const, required: true }];
    case "api":
      return [
        { id: "in", name: "输入", type: "object" as const, required: false },
      ];
    case "loop":
      return [
        { id: "in", name: "数组", type: "array" as const, required: true },
      ];
    case "parallel":
      return [{ id: "in", name: "输入", type: "any" as const, required: true }];
    case "skill":
      return [
        { id: "in", name: "输入", type: "object" as const, required: false },
      ];
    case "script":
      return [
        { id: "in", name: "输入", type: "any" as const, required: false },
      ];
    case "database":
      return [
        { id: "in", name: "参数", type: "object" as const, required: false },
      ];
    default:
      return [
        { id: "in", name: "输入", type: "any" as const, required: false },
      ];
  }
}

/**
 * 获取默认输出端口
 */
function getDefaultOutputs(nodeType: string): PortDefinition[] {
  switch (nodeType) {
    case "input":
      return [
        { id: "out", name: "输出", type: "object" as const, required: true },
      ];
    case "output":
      return [];
    case "condition":
      return [
        { id: "true", name: "真", type: "any" as const, required: true },
        { id: "false", name: "假", type: "any" as const, required: true },
      ];
    case "transform":
      return [
        { id: "out", name: "输出", type: "any" as const, required: true },
      ];
    case "api":
      return [
        { id: "out", name: "响应", type: "object" as const, required: true },
      ];
    case "loop":
      return [
        { id: "out", name: "结果", type: "array" as const, required: true },
      ];
    case "parallel":
      return [
        { id: "out", name: "结果", type: "array" as const, required: true },
      ];
    case "skill":
      return [
        { id: "out", name: "结果", type: "object" as const, required: true },
      ];
    case "script":
      return [
        { id: "out", name: "输出", type: "any" as const, required: true },
      ];
    case "database":
      return [
        { id: "out", name: "查询结果", type: "array" as const, required: true },
      ];
    default:
      return [
        { id: "out", name: "输出", type: "any" as const, required: true },
      ];
  }
}

/**
 * 节点点击
 */
function onNodeClick(event: any) {
  workflowStore.selectNode(event.node.id);
  showConfigPanel.value = true;
  console.log("[WorkflowDesigner] 节点已选中", { nodeId: event.node.id });
}

/**
 * 边点击
 */
function onEdgeClick(event: any) {
  workflowStore.selectEdge(event.edge.id);
  console.log("[WorkflowDesigner] 边已选中", { edgeId: event.edge.id });
}

/**
 * 节点变化事件处理
 */
function onNodesChange(changes: any[]) {
  logInfo("节点变化事件", { changesCount: changes.length, changes });

  // 手动应用节点的变化
  changes.forEach((change) => {
    if (change.type === "add") {
      // 添加节点
      const exists = workflowStore.hasNode(change.item.id);
      if (!exists) {
        workflowStore.addNode(change.item);
        logInfo("节点已添加", { nodeId: change.item.id });
      }
    } else if (change.type === "remove") {
      // 删除节点
      workflowStore.removeNode(change.id);
      logInfo("节点已删除", { nodeId: change.id });
    } else if (change.type === "position") {
      // 更新节点位置
      if (change.position) {
        workflowStore.updateNodePosition(change.id, change.position);
      }
    } else if (change.type === "select") {
      // 更新节点选中状态
      const node = workflowStore.getNodeById(change.id);
      if (node) {
        workflowStore.updateNode(change.id, {
          selected: change.selected,
        } as any);
      }
    }
  });
}

/**
 * 边变化事件处理
 */
function onEdgesChange(changes: any[]) {
  // 手动应用边的变化
  changes.forEach((change) => {
    if (change.type === "add") {
      workflowStore.addEdge(change.item);
    } else if (change.type === "remove") {
      workflowStore.removeEdge(change.id);
    } else if (change.type === "select") {
      const edge = workflowStore.getEdgeById(change.id);
      if (edge) {
        workflowStore.updateEdge(change.id, {
          selected: change.selected,
        } as any);
      }
    }
  });
}

/**
 * 连接节点
 */
function onConnect(params: any) {
  console.log(
    "%c[WorkflowDesigner] ========== 连接事件触发 ==========",
    "color: #4CAF50; font-weight: bold; font-size: 14px;",
  );
  logInfo("开始创建连接", {
    source: params.source,
    target: params.target,
    sourceHandle: params.sourceHandle,
    targetHandle: params.targetHandle,
    paramsKeys: Object.keys(params),
    fullParams: params,
  });

  // 验证参数完整性
  if (!params.source || !params.target) {
    logError("连接参数不完整", params);
    ElMessage.error("连接参数不完整");
    return;
  }

  // 获取源节点和目标节点
  let sourceNode = findNode(params.source) as any as WorkflowNode;
  let targetNode = findNode(params.target) as any as WorkflowNode;

  if (!sourceNode || !targetNode) {
    logError("无法找到节点", {
      sourceFound: !!sourceNode,
      targetFound: !!targetNode,
    });
    ElMessage.error("无效的连接：节点不存在");
    return;
  }

  // 检测是否是从目标节点反向拖拽（从 input 连向 output）
  const isReverseDrag = sourceNode.data?.inputs?.some(
    (p: any) => p.id === params.sourceHandle,
  );
  if (isReverseDrag) {
    logInfo("检测到反向连接拖拽，自动交换源和目标节点");

    // 交换 params
    const tempSource = params.source;
    const tempSourceHandle = params.sourceHandle;
    params.source = params.target;
    params.sourceHandle = params.targetHandle;
    params.target = tempSource;
    params.targetHandle = tempSourceHandle;

    // 交换节点变量
    const tempNode = sourceNode;
    sourceNode = targetNode;
    targetNode = tempNode;
  }

  logInfo("找到源节点和目标节点", {
    sourceType: sourceNode.type,
    targetType: targetNode.type,
    sourceLabel: sourceNode.data?.label,
    targetLabel: targetNode.data?.label,
    sourceInputs: sourceNode.data?.inputs?.length || 0,
    sourceOutputs: sourceNode.data?.outputs?.length || 0,
    targetInputs: targetNode.data?.inputs?.length || 0,
    targetOutputs: targetNode.data?.outputs?.length || 0,
  });

  // 使用增强的连接验证器
  const validation = ConnectionValidator.validate(
    sourceNode,
    targetNode,
    params.sourceHandle,
    params.targetHandle,
    workflowStore.edges,
    workflowStore.nodes,
  );

  if (!validation.valid) {
    // 详细记录每个错误
    console.group(
      "%c❌ 连接验证失败",
      "color: #f44336; font-weight: bold; font-size: 14px;",
    );
    console.log("%c错误数量:", "font-weight: bold;", validation.errors.length);
    validation.errors.forEach((error, index) => {
      console.group(`%c错误 ${index + 1}`, "color: #ff5722;");
      console.log("代码:", error.code);
      console.log("消息:", error.message);
      console.log("节点ID:", error.nodeId || "无");
      console.log("建议:", error.suggestion || "无");
      console.groupEnd();
    });
    console.groupEnd();

    // 显示所有错误信息
    const errorMessages = validation.errors.map((e) => e.message).join("\n");
    logWarn("连接验证失败", {
      errors: validation.errors,
      sourceNode: {
        id: sourceNode.id,
        type: sourceNode.type,
        label: sourceNode.data?.label,
      },
      targetNode: {
        id: targetNode.id,
        type: targetNode.type,
        label: targetNode.data?.label,
      },
    });
    ElMessage.error({
      message: errorMessages,
      duration: 3000,
    });
    return;
  }

  logInfo("连接验证通过");

  // 使用 createEdge 工厂函数创建新边
  const newEdge = createEdge(params.source, params.target, {
    sourceHandle: params.sourceHandle,
    targetHandle: params.targetHandle,
    type: "default",
  });

  // 验证边对象
  const edgeValidation = validateEdge(newEdge);
  if (!edgeValidation.valid) {
    logError("边对象验证失败", { errors: edgeValidation.errors });
    ElMessage.error(
      `连接创建失败: ${edgeValidation.errors.map((e) => e.message).join(", ")}`,
    );
    return;
  }

  // 使用修复后的边对象（如果有）
  const finalEdge = edgeValidation.fixed || newEdge;

  logInfo("边对象验证通过，添加连接", { edgeId: finalEdge.id });

  // 添加连接到 Store（Store 会自动处理 Proxy 转换）
  workflowStore.addEdge(finalEdge);
  saveHistory(HistoryAction.EdgeAdd);

  logInfo("连接创建成功", { edgeId: finalEdge.id });
  ElMessage.success("连接成功");
}

/**
 * 删除选中的节点或边
 */
function deleteSelected() {
  if (selectedNode.value) {
    const nodeId = selectedNode.value.id;
    workflowStore.removeNode(nodeId);
    workflowStore.clearSelection();
    showConfigPanel.value = false;
    saveHistory(HistoryAction.NodeDelete);
    ElMessage.success("已删除节点");
  } else if (selectedEdge.value) {
    const edgeId = selectedEdge.value.id;
    workflowStore.removeEdge(edgeId);
    workflowStore.clearSelection();
    saveHistory(HistoryAction.EdgeDelete);
    ElMessage.success("已删除连接");
  } else {
    ElMessage.warning("请先选择要删除的节点或连接");
  }
}

/**
 * 保存 Workflow（使用 DSL 序列化器）
 */
async function saveWorkflow() {
  try {
    // 使用 DSL 序列化器转换工作流
    const workflow = WorkflowDSLSerializer.serialize(
      workflowStore.nodes,
      workflowStore.edges,
      (variableStore as any).allVariables
        ? (variableStore as any).allVariables
        : {},
    );

    // 对于空工作流，跳过验证直接保存
    const isEmptyWorkflow =
      workflow.nodes.length === 0 && workflow.edges.length === 0;

    if (!isEmptyWorkflow) {
      // 使用增强验证器验证工作流
      const enhancedValidation: ValidationResult =
        validateWorkflowDSLEnhanced(workflow);

      if (!enhancedValidation.valid) {
        // 显示验证错误
        const errorList = enhancedValidation.errors
          .map((e, i: number) => {
            let msg = `${i + 1}. ${e.message}`;
            if (e.suggestion) {
              msg += `\n   建议: ${e.suggestion}`;
            }
            return msg;
          })
          .join("\n\n");

        try {
          await ElMessageBox.confirm(
            `工作流存在以下问题：\n\n${errorList}\n\n是否仍要保存？`,
            "验证错误",
            {
              confirmButtonText: "仍要保存",
              cancelButtonText: "取消",
              type: "error",
            },
          );
        } catch {
          return; // 用户取消
        }
      } else if (enhancedValidation.warnings.length > 0) {
        // 显示验证警告
        const warningList = enhancedValidation.warnings
          .map((w, i: number) => {
            let msg = `${i + 1}. ${w.message}`;
            if (w.suggestion) {
              msg += `\n   建议: ${w.suggestion}`;
            }
            return msg;
          })
          .join("\n\n");

        try {
          await ElMessageBox.confirm(
            `工作流存在以下警告：\n\n${warningList}\n\n是否继续保存？`,
            "验证警告",
            {
              confirmButtonText: "继续保存",
              cancelButtonText: "取消",
              type: "warning",
            },
          );
        } catch {
          return; // 用户取消
        }
      }

      logInfo("保存工作流 DSL", {
        nodesCount: workflow.nodes.length,
        edgesCount: workflow.edges.length,
        hasErrors: !enhancedValidation.valid,
        warningsCount: enhancedValidation.warnings.length,
      });
    } else {
      logInfo("保存空工作流（草稿）", {
        nodesCount: 0,
        edgesCount: 0,
      });
    }

    emit("save", workflow);
    workflowStore.markAsSaved();

    // 清空草稿
    if (props.skillId) {
      DraftManager.clearDraft(props.skillId);
    }

    // 不在这里显示消息，让父组件决定显示什么消息
  } catch (error: any) {
    logError("保存工作流失败", error);
    ElMessage.error(`保存失败: ${error.message}`);
  }
}

/**
 * 键盘事件处理
 */
function handleKeyDown(event: KeyboardEvent) {
  // Delete 键删除选中的节点或边
  if (event.key === "Delete") {
    deleteSelected();
    return;
  }

  // Ctrl+Z 撤销
  if (event.ctrlKey && event.key === "z" && !event.shiftKey) {
    event.preventDefault();
    undo();
    return;
  }

  // Ctrl+Shift+Z 或 Ctrl+Y 重做
  if (
    (event.ctrlKey && event.shiftKey && event.key === "Z") ||
    (event.ctrlKey && event.key === "y")
  ) {
    event.preventDefault();
    redo();
    return;
  }

  // Ctrl+C 复制
  if (event.ctrlKey && event.key === "c") {
    if (selectedNode.value) {
      event.preventDefault();
      copyNode();
    }
    return;
  }

  // Ctrl+V 粘贴
  if (event.ctrlKey && event.key === "v") {
    if (clipboard.value) {
      event.preventDefault();
      pasteNode();
    }
    return;
  }
}

/**
 * 复制节点
 */
function copyNode() {
  if (selectedNode.value) {
    clipboard.value = JSON.parse(JSON.stringify(selectedNode.value));
    ElMessage.success("已复制节点");
  }
}

/**
 * 粘贴节点
 */
function pasteNode() {
  if (!clipboard.value) return;

  // 创建新节点（偏移位置）
  const newNode: WorkflowNode = {
    ...JSON.parse(JSON.stringify(clipboard.value)),
    id: `node_${Date.now()}`,
    position: {
      x: clipboard.value.position.x + 50,
      y: clipboard.value.position.y + 50,
    },
  };

  workflowStore.addNode(newNode);
  saveHistory(HistoryAction.Paste);

  // 选中新节点
  workflowStore.selectNode(newNode.id);
  showConfigPanel.value = true;

  ElMessage.success("已粘贴节点");
}

/**
 * 自动添加开始节点（当工作流为空时）
 */
async function autoAddStartNode() {
  // 只有当工作流为空时才自动添加开始节点
  if (workflowStore.nodes.length === 0 && props.workflow) {
    logInfo("[WorkflowDesigner] 检测到空工作流，自动添加开始节点");

    try {
      // 创建一个 input 节点作为开始节点
      const startNode = {
        id: `input_${Date.now()}`,
        type: "input",
        position: { x: 250, y: 150 },
        data: {
          label: "开始",
          config: {
            parameters: [
              {
                name: "input",
                type: "string",
                description: "输入参数",
                required: true,
              },
            ],
          },
          inputs: getDefaultInputs("input"),
          outputs: getDefaultOutputs("input"),
        },
      };

      logInfo("[WorkflowDesigner] 创建开始节点", {
        nodeId: startNode.id,
        position: startNode.position,
      });

      // 添加节点到 Store
      workflowStore.addNode(startNode as any);

      // 保存历史记录
      saveHistory(HistoryAction.NodeAdd);

      // 等待节点渲染完成
      await nextTick();

      // 自动适应画布
      setTimeout(() => {
        fitView({ padding: 0.2, duration: 300 });
        logInfo("[WorkflowDesigner] 开始节点已添加并适应画布");
      }, 100);

      ElMessage.success("已自动添加开始节点");
    } catch (error: any) {
      logError("[WorkflowDesigner] 自动添加开始节点失败", error);
    }
  }
}

/**
 * 组件挂载时添加键盘监听和初始化工作流数据
 */
import { onMounted, onUnmounted } from "vue";

onMounted(() => {
  window.addEventListener("keydown", handleKeyDown);

  // 加载草稿（如果有）
  if (props.skillId) {
    const draft = DraftManager.loadDraft(props.skillId);
    if (draft) {
      workflowStore.setWorkflow(draft.nodes as any, draft.edges as any);
      console.log("[WorkflowDesigner] 草稿已加载");
      ElMessage.info("已加载上次未保存的草稿");
    }
  }

  // 监听工作流变化并自动保存草稿
  if (props.skillId) {
    watch(
      () => [workflowStore.nodes, workflowStore.edges],
      () => {
        if (workflowStore.isDirty && props.skillId) {
          DraftManager.saveDraft(props.skillId, {
            version: "1.0",
            source: "workflow",
            variables: {},
            nodes: workflowStore.nodes.map((n: any) => ({
              id: n.id,
              type: n.type,
              label: n.data.label,
              position: n.position,
              config: n.data.config || {},
            })),
            edges: workflowStore.edges.map((e: any) => ({
              id: e.id,
              source: e.source,
              target: e.target,
              type: e.type || "data",
            })),
          });
        }
      },
      { deep: true },
    );
  }

  // 监听视口变化并保存（仅当有 skillId 时）
  if (props.skillId) {
    watch(
      () => workflowStore.viewport,
      (newViewport) => {
        // 防抖保存，避免频繁写入 localStorage
        if (viewportSaveTimer) {
          clearTimeout(viewportSaveTimer);
        }

        viewportSaveTimer = setTimeout(() => {
          if (props.skillId && newViewport) {
            saveViewport(props.skillId, {
              zoom: newViewport.zoom,
              x: newViewport.x,
              y: newViewport.y,
            });
            logInfo("画布视口状态已保存", {
              zoom: newViewport.zoom,
              x: newViewport.x,
              y: newViewport.y,
            });
          }
        }, 500); // 500ms 防抖
      },
      { deep: true },
    );
  }

  logInfo("[WorkflowDesigner] 组件已挂载");
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeyDown);

  // 清理视口保存定时器
  if (viewportSaveTimer) {
    clearTimeout(viewportSaveTimer);
  }

  // 保存草稿
  if (props.skillId && workflowStore.isDirty) {
    DraftManager.saveDraft(props.skillId, {
      version: "1.0",
      source: "workflow",
      variables: {},
      nodes: workflowStore.nodes.map((n: any) => ({
        id: n.id,
        type: n.type,
        label: n.data.label,
        position: n.position,
        config: n.data.config || {},
      })),
      edges: workflowStore.edges.map((e: any) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: e.type || "data",
      })),
    });
    console.log("[WorkflowDesigner] 草稿已保存");
  }

  logInfo("[WorkflowDesigner] 组件已卸载");
});

/**
 * 监听 isFlowReady 状态变化，当准备就绪时自动添加开始节点
 * 暂时禁用自动添加开始节点功能，避免循环更新问题
 */
/*
watch(isFlowReady, async (ready) => {
  if (ready) {
    logInfo("[WorkflowDesigner] VueFlow 已准备就绪，检查是否需要添加开始节点", {
      nodesCount: nodes.value.length,
    });

    // 延迟执行，确保 VueFlow 完全初始化
    await nextTick();
    setTimeout(() => {
      autoAddStartNode();
    }, 200);
  }
});
*/
</script>

<style scoped>
.workflow-designer {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f5f5f5;
}

.designer-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: white;
  border-bottom: 1px solid #e0e0e0;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.designer-content {
  flex: 1;
  display: flex;
  flex-direction: row;
  position: relative;
  overflow: hidden;
}

/* 侧边栏节点面板 */
.node-panel-sidebar {
  width: 280px;
  min-width: 280px;
  height: 100%;
  background: #fff;
  border-right: 1px solid #e4e7ed;
  display: flex;
  flex-direction: column;
  z-index: 10;
  box-shadow: 2px 0 8px rgba(0, 0, 0, 0.06);
}

.node-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid #e4e7ed;
  background: #fafbfc;
}

.node-panel-title {
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}

.node-panel-close {
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  font-size: 20px;
  color: #909399;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.node-panel-close:hover {
  background: #f2f3f5;
  color: #303133;
}

/* slide 动画 */
.slide-panel-enter-active,
.slide-panel-leave-active {
  transition: all 0.25s ease;
}

.slide-panel-enter-from,
.slide-panel-leave-to {
  width: 0;
  min-width: 0;
  opacity: 0;
  overflow: hidden;
}

.workflow-canvas-wrapper {
  width: 100%;
  height: 100%;
  flex: 1;
}

.workflow-canvas {
  width: 100%;
  height: 100%;
}

.node-palette {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  flex: 1;
  overflow-y: auto;
}

.node-palette-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: white;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  cursor: move;
  transition: all 0.2s;
  user-select: none;
}

.node-palette-item:hover {
  border-color: #409eff;
  box-shadow: 0 2px 8px rgba(64, 158, 255, 0.2);
  transform: translateY(-2px);
}

.node-palette-item:active {
  transform: translateY(0);
  box-shadow: 0 1px 4px rgba(64, 158, 255, 0.3);
}

.node-icon {
  width: 24px;
  height: 24px;
  color: #409eff;
}

.node-info {
  flex: 1;
}

.node-name {
  font-weight: 500;
  color: #303133;
  margin-bottom: 4px;
}

.node-description {
  font-size: 12px;
  color: #909399;
}

.node-config {
  padding: 16px;
}

/* 初始化状态 */
.workflow-initializing,
.workflow-error {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f5f5;
}

.initializing-content,
.error-content {
  text-align: center;
  padding: 2rem;
}

.loading-spinner {
  width: 48px;
  height: 48px;
  margin: 0 auto 1rem;
  border: 4px solid #e0e0e0;
  border-top-color: #409eff;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.initializing-content p {
  color: #606266;
  font-size: 14px;
  margin: 0;
}

.error-content {
  max-width: 500px;
}

.error-title {
  color: #f56c6c;
  font-size: 16px;
  font-weight: 600;
  margin: 0 0 0.5rem;
}

.error-message {
  color: #909399;
  font-size: 14px;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

/* 空画布提示 */
.canvas-empty-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  pointer-events: none;
  z-index: 1;
}

.canvas-empty-hint p {
  color: #909399;
  font-size: 16px;
  margin: 0;
  padding: 1rem 2rem;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}
</style>
