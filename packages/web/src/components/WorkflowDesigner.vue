<template>
  <div class="workflow-designer">
    <div class="designer-toolbar">
      <el-button-group>
        <el-button :icon="Plus" @click="showNodePanel = !showNodePanel">
          添加节点
        </el-button>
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
        <el-button type="primary" @click="saveWorkflow">
          保存 Workflow
        </el-button>
      </div>
    </div>

    <div class="designer-content">
      <!-- 节点面板 -->
      <el-drawer
        v-model="showNodePanel"
        title="节点类型"
        direction="ltr"
        size="300px"
      >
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
      </el-drawer>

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
      <VueFlow
        v-else-if="isFlowReady"
        v-model:nodes="nodes"
        :edges="validEdges"
        :default-viewport="defaultViewport"
        :min-zoom="0.2"
        :max-zoom="4"
        @drop="onDrop"
        @dragover="onDragOver"
        @node-click="onNodeClick"
        @edge-click="onEdgeClick"
        @connect="onConnect"
        class="workflow-canvas"
        :key="workflowKey"
      >
        <Background pattern-color="#aaa" :gap="16" />
        <Controls />
        <MiniMap />

        <!-- 空状态提示 -->
        <div v-if="nodes.length === 0" class="canvas-empty-hint">
          <p>拖拽左侧节点到画布中开始设计工作流</p>
        </div>
      </VueFlow>

      <!-- 节点配置面板 -->
      <el-drawer
        v-model="showConfigPanel"
        title="节点配置"
        direction="rtl"
        size="400px"
      >
        <div v-if="selectedNode" class="node-config">
          <el-form :model="selectedNode.data" label-width="100px">
            <el-form-item label="节点标签">
              <el-input v-model="selectedNode.data.label" />
            </el-form-item>

            <!-- 根据节点类型显示不同的配置项 -->
            <template v-if="selectedNode.type === 'input'">
              <InputNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'output'">
              <OutputNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'condition'">
              <ConditionNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'transform'">
              <TransformNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'api'">
              <ApiNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'loop'">
              <LoopNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'parallel'">
              <ParallelNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'skill'">
              <SkillNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'script'">
              <ScriptNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'database'">
              <DatabaseNodeConfig v-model="selectedNode.data.config" />
            </template>
          </el-form>
        </div>
      </el-drawer>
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
import { computed, nextTick, ref, watch } from "vue";
import type {
  PortDefinition,
  WorkflowEdge,
  WorkflowNode,
} from "../types/workflow";
import type { WorkflowDSL } from "../types/workflow-dsl";
import { getViewport, saveViewport } from "../utils/mode-switcher";
import { validateConnection } from "../utils/workflow-validator";
import {
  validateWorkflowDSL as validateWorkflowDSLEnhanced,
  type ValidationError,
  type ValidationResult,
} from "../utils/workflow-validator-enhanced";
import ApiNodeConfig from "./workflow-nodes/ApiNodeConfig.vue";
import ConditionNodeConfig from "./workflow-nodes/ConditionNodeConfig.vue";
import DatabaseNodeConfig from "./workflow-nodes/DatabaseNodeConfig.vue";
import InputNodeConfig from "./workflow-nodes/InputNodeConfig.vue";
import LoopNodeConfig from "./workflow-nodes/LoopNodeConfig.vue";
import OutputNodeConfig from "./workflow-nodes/OutputNodeConfig.vue";
import ParallelNodeConfig from "./workflow-nodes/ParallelNodeConfig.vue";
import ScriptNodeConfig from "./workflow-nodes/ScriptNodeConfig.vue";
import SkillNodeConfig from "./workflow-nodes/SkillNodeConfig.vue";
import TransformNodeConfig from "./workflow-nodes/TransformNodeConfig.vue";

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
 * Vue Flow 实例
 */
const {
  nodes,
  edges,
  addNodes,
  addEdges,
  removeNodes,
  removeEdges,
  findNode,
  fitView,
  zoomIn,
  zoomOut,
  project,
  viewport,
  setViewport,
} = useVueFlow();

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
const selectedNode = ref<WorkflowNode | null>(null);
const selectedEdge = ref<WorkflowEdge | null>(null);
const clipboard = ref<WorkflowNode | null>(null);
const isInitializing = ref(false); // 初始化状态
const initializationError = ref<string | null>(null); // 初始化错误
const workflowKey = ref(0); // 用于强制重新渲染 VueFlow
const isFlowReady = ref(false); // VueFlow 是否准备好渲染

/**
 * 验证边数据的有效性
 * 确保所有边都有必需的属性
 */
const validEdges = computed(() => {
  return edges.value
    .filter((edge: any) => {
      // 确保边对象存在且有必需属性
      if (!edge || typeof edge !== "object") {
        console.warn("发现无效边对象:", edge);
        return false;
      }
      // 确保 source 和 target 存在且为字符串
      if (
        !edge.source ||
        !edge.target ||
        typeof edge.source !== "string" ||
        typeof edge.target !== "string"
      ) {
        console.warn("边缺少有效的 source 或 target:", edge);
        return false;
      }
      // 确保 id 存在
      if (!edge.id) {
        console.warn("边缺少 id:", edge);
        return false;
      }
      return true;
    })
    .map((edge: any) => {
      // 返回完整的边对象，确保所有属性都存在且类型正确
      try {
        return {
          id: String(edge.id),
          source: String(edge.source),
          target: String(edge.target),
          sourceHandle: edge.sourceHandle || null,
          targetHandle: edge.targetHandle || null,
          type: edge.type || "default",
          label: edge.label || "",
          animated: Boolean(edge.animated),
          style: edge.style || {},
          data: edge.data || {},
        };
      } catch (error) {
        console.error("边数据转换失败:", edge, error);
        return null;
      }
    })
    .filter((edge): edge is NonNullable<typeof edge> => edge !== null); // 类型守卫，过滤掉 null
});

/**
 * 默认视口状态
 * 从 localStorage 恢复或使用默认值
 */
const defaultViewport = computed(() => {
  if (props.skillId) {
    const savedViewport = getViewport(props.skillId);
    logInfo("恢复画布视口状态", savedViewport);
    return savedViewport;
  }
  return { zoom: 1, x: 0, y: 0 };
});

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
 * 历史记录（用于撤销/重做）
 */
const history = ref<{ nodes: WorkflowNode[]; edges: WorkflowEdge[] }[]>([]);
const historyIndex = ref(-1);

const canUndo = computed(() => historyIndex.value > 0);
const canRedo = computed(() => historyIndex.value < history.value.length - 1);

/**
 * 内部更新标记（用于避免循环更新）
 */
let isInternalUpdate = false;

/**
 * 初始化 Workflow（DSL 格式）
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
      // 验证工作流 DSL 数据
      const validation: ValidationResult =
        validateWorkflowDSLEnhanced(newWorkflow);
      if (!validation.valid) {
        const errorMsg = validation.errors
          .map((e: ValidationError) => e.message)
          .join("; ");
        logError("工作流 DSL 数据验证失败", { errors: validation.errors });

        // 显示验证错误，但继续尝试加载有效的部分
        ElMessage.warning({
          message: `工作流数据存在问题，将跳过无效的节点和边: ${errorMsg}`,
          duration: 5000,
        });
      }

      // 设置标记，表示这是内部更新
      isInternalUpdate = true;

      // 先清空现有数据
      logInfo("清空现有节点和边");
      nodes.value = [];
      edges.value = [];

      // 使用 nextTick 确保 DOM 更新完成
      await nextTick();

      // 转换 DSL 节点为 VueFlow 节点格式，跳过无效节点
      logInfo("开始转换并加载节点", { count: newWorkflow.nodes.length });
      const validNodes: any[] = [];
      const skippedNodes: string[] = [];

      for (const node of newWorkflow.nodes) {
        const nodeValidation = validateNodeData(node);
        if (!nodeValidation.valid) {
          logWarn(`跳过无效节点 ${node.id}`, {
            errors: nodeValidation.errors,
          });
          skippedNodes.push(`${node.id}: ${nodeValidation.errors.join(", ")}`);
          continue;
        }

        try {
          validNodes.push({
            id: node.id,
            type: node.type,
            position: node.position,
            data: {
              label: node.label,
              config: node.config || {},
              inputs: getDefaultInputs(node.type),
              outputs: getDefaultOutputs(node.type),
            },
          });
        } catch (error: any) {
          logError(`节点 ${node.id} 转换失败`, error);
          skippedNodes.push(`${node.id}: 转换失败 - ${error.message}`);
        }
      }

      // 显示跳过的节点信息
      if (skippedNodes.length > 0) {
        logWarn("跳过了无效节点", {
          count: skippedNodes.length,
          nodes: skippedNodes,
        });
        ElMessage.warning({
          message: `跳过了 ${skippedNodes.length} 个无效节点`,
          duration: 3000,
        });
      }

      nodes.value = validNodes as any;
      logInfo("节点加载完成", {
        total: newWorkflow.nodes.length,
        loaded: validNodes.length,
        skipped: skippedNodes.length,
      });

      // 等待节点渲染完成
      await nextTick();

      // 再加载边，确保节点已经存在
      logInfo("开始加载边", { count: newWorkflow.edges.length });
      const nodeIds = new Set(validNodes.map((n) => n.id));
      const validEdges: any[] = [];
      const skippedEdges: string[] = [];

      // 先清空边，避免渲染旧数据
      edges.value = [];
      await nextTick();

      for (const edge of newWorkflow.edges) {
        // 确保边对象存在且有必要的属性
        if (!edge || typeof edge !== "object") {
          logWarn(`跳过无效边对象`, { edge });
          skippedEdges.push(`无效边对象`);
          continue;
        }

        // 验证边的 source 和 target 必须存在
        if (!edge.source || !edge.target) {
          logWarn(`边 ${edge.id || "未知"} 缺少 source 或 target`, { edge });
          skippedEdges.push(`${edge.id || "未知"}: 缺少 source 或 target`);
          continue;
        }

        const edgeValidation = validateEdgeData(edge, nodeIds);
        if (!edgeValidation.valid) {
          logWarn(`跳过无效边 ${edge.id}`, { errors: edgeValidation.errors });
          skippedEdges.push(`${edge.id}: ${edgeValidation.errors.join(", ")}`);
          continue;
        }

        try {
          // 确保所有必需属性都存在且有效
          if (!edge.id || !edge.source || !edge.target) {
            throw new Error("边缺少必需属性");
          }

          // 确保 source 和 target 是字符串
          if (
            typeof edge.source !== "string" ||
            typeof edge.target !== "string"
          ) {
            throw new Error("边的 source 或 target 不是字符串");
          }

          validEdges.push({
            id: edge.id,
            source: edge.source,
            target: edge.target,
            sourceHandle: edge.sourceHandle || null,
            targetHandle: edge.targetHandle || null,
            type: edge.type || "default",
            label: edge.label || "",
            animated: (edge as any).animated || false,
            style: (edge as any).style || {},
            data: (edge as any).data || {},
          });
        } catch (error: any) {
          logError(`边 ${edge.id || "未知"} 转换失败`, error);
          skippedEdges.push(
            `${edge.id || "未知"}: 转换失败 - ${error.message}`,
          );
        }
      }

      // 显示跳过的边信息
      if (skippedEdges.length > 0) {
        logWarn("跳过了无效边", {
          count: skippedEdges.length,
          edges: skippedEdges,
        });
        ElMessage.warning({
          message: `跳过了 ${skippedEdges.length} 个无效边`,
          duration: 3000,
        });
      }

      logInfo("边数据转换完成", {
        validEdges: validEdges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
        })),
      });

      // 只有当有有效节点时才设置边数据
      if (validNodes.length > 0 && validEdges.length > 0) {
        // 深度克隆边数据，确保数据完整性
        const clonedEdges = validEdges
          .map((edge) => {
            // 再次验证边数据的完整性
            if (!edge || !edge.id || !edge.source || !edge.target) {
              logError("发现无效边数据", { edge });
              return null;
            }

            return {
              id: String(edge.id),
              source: String(edge.source),
              target: String(edge.target),
              sourceHandle: edge.sourceHandle || null,
              targetHandle: edge.targetHandle || null,
              type: edge.type || "default",
              label: edge.label || "",
              animated: Boolean(edge.animated),
              style: edge.style || {},
              data: edge.data || {},
            };
          })
          .filter(Boolean); // 过滤掉 null 值

        edges.value = clonedEdges as any;
        logInfo("边加载完成", {
          total: newWorkflow.edges.length,
          loaded: clonedEdges.length,
          skipped: skippedEdges.length,
        });
      } else {
        edges.value = [];
        logInfo("没有有效边或节点，清空边数据");
      }

      // 等待边数据渲染完成
      await nextTick();

      // 保存历史记录
      saveHistory();
      logInfo("工作流 DSL 初始化完成");

      // 先重置内部更新标记
      isInternalUpdate = false;

      // 延迟重置初始化状态，确保 VueFlow 完全准备好
      await nextTick();

      // 更新 key 强制重新渲染 VueFlow
      workflowKey.value++;

      // 延迟设置 isFlowReady，确保数据完全准备好
      setTimeout(() => {
        isInitializing.value = false;
        // 只有当节点准备好时才设置为 ready
        if (nodes.value.length > 0) {
          isFlowReady.value = true;
          logInfo("VueFlow 准备就绪", {
            nodesCount: nodes.value.length,
            edgesCount: edges.value.length,
          });
        } else {
          // 没有有效节点，显示空状态
          logWarn("没有有效节点，显示空状态");
        }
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
 * 保存历史记录
 */
function saveHistory() {
  // 删除当前索引之后的历史记录
  history.value = history.value.slice(0, historyIndex.value + 1);

  // 添加新的历史记录
  history.value.push({
    nodes: JSON.parse(JSON.stringify(nodes.value)) as WorkflowNode[],
    edges: JSON.parse(JSON.stringify(edges.value)) as WorkflowEdge[],
  });

  historyIndex.value = history.value.length - 1;

  // 限制历史记录数量
  if (history.value.length > 50) {
    history.value.shift();
    historyIndex.value--;
  }
}

/**
 * 撤销
 */
function undo() {
  if (canUndo.value) {
    historyIndex.value--;
    const state = history.value[historyIndex.value];
    nodes.value = JSON.parse(JSON.stringify(state.nodes)) as any;
    edges.value = JSON.parse(JSON.stringify(state.edges)) as any;
  }
}

/**
 * 重做
 */
function redo() {
  if (canRedo.value) {
    historyIndex.value++;
    const state = history.value[historyIndex.value];
    nodes.value = JSON.parse(JSON.stringify(state.nodes)) as any;
    edges.value = JSON.parse(JSON.stringify(state.edges)) as any;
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
    const position = project({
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

  // 在画布中心位置创建节点
  const centerPosition = {
    x: (viewport.value.x + window.innerWidth / 2) / viewport.value.zoom,
    y: (viewport.value.y + window.innerHeight / 2) / viewport.value.zoom,
  };

  // 添加一些随机偏移，避免节点重叠
  const offset = Math.random() * 100 - 50;
  const position = {
    x: centerPosition.x + offset,
    y: centerPosition.y + offset,
  };

  createNodeFromType(nodeType, position);
}

/**
 * 从节点类型创建节点（通用函数）
 */
function createNodeFromType(
  nodeTypeData: any,
  position: { x: number; y: number },
) {
  try {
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

    logInfo("节点数据验证通过，添加到画布", { nodeId: newNode.id });

    addNodes([newNode as any]);
    saveHistory();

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
  selectedNode.value = event.node;
  selectedEdge.value = null;
  showConfigPanel.value = true;
}

/**
 * 边点击
 */
function onEdgeClick(event: any) {
  selectedEdge.value = event.edge;
  selectedNode.value = null;
}

/**
 * 连接节点
 */
function onConnect(params: any) {
  logInfo("开始创建连接", {
    source: params.source,
    target: params.target,
    sourceHandle: params.sourceHandle,
    targetHandle: params.targetHandle,
  });

  // 验证参数完整性
  if (!params.source || !params.target) {
    logError("连接参数不完整", params);
    ElMessage.error("连接参数不完整");
    return;
  }

  // 获取源节点和目标节点
  const sourceNode = findNode(params.source) as any as WorkflowNode;
  const targetNode = findNode(params.target) as any as WorkflowNode;

  if (!sourceNode || !targetNode) {
    logError("无法找到节点", {
      sourceFound: !!sourceNode,
      targetFound: !!targetNode,
    });
    ElMessage.error("无效的连接：节点不存在");
    return;
  }

  logInfo("找到源节点和目标节点", {
    sourceType: sourceNode.type,
    targetType: targetNode.type,
  });

  // 验证连接有效性
  const validation = validateConnection(
    sourceNode,
    targetNode,
    params.sourceHandle,
    params.targetHandle,
  );

  if (!validation.valid) {
    // 显示所有错误信息
    const errorMessages = validation.errors.map((e) => e.message).join("\n");
    logWarn("连接验证失败", { errors: validation.errors });
    ElMessage.error({
      message: errorMessages,
      duration: 3000,
    });
    return;
  }

  logInfo("连接验证通过");

  // 创建新边
  const newEdge: WorkflowEdge = {
    id: `edge_${Date.now()}`,
    source: params.source,
    target: params.target,
    sourceHandle: params.sourceHandle,
    targetHandle: params.targetHandle,
    type: "default",
  };

  // 验证边数据
  const nodeIds = new Set(nodes.value.map((n: any) => n.id));
  const edgeValidation = validateEdgeData(newEdge, nodeIds);
  if (!edgeValidation.valid) {
    logError("边数据验证失败", { errors: edgeValidation.errors });
    ElMessage.error(`连接创建失败: ${edgeValidation.errors.join(", ")}`);
    return;
  }

  logInfo("边数据验证通过，添加连接", { edgeId: newEdge.id });

  // 添加连接
  addEdges([newEdge as any]);
  saveHistory();

  logInfo("连接创建成功", { edgeId: newEdge.id });
  ElMessage.success("连接成功");
}

/**
 * 删除选中的节点或边
 */
function deleteSelected() {
  if (selectedNode.value) {
    removeNodes([selectedNode.value.id]);
    selectedNode.value = null;
    showConfigPanel.value = false;
    saveHistory();
    ElMessage.success("已删除节点");
  } else if (selectedEdge.value) {
    removeEdges([selectedEdge.value.id]);
    selectedEdge.value = null;
    saveHistory();
    ElMessage.success("已删除连接");
  } else {
    ElMessage.warning("请先选择要删除的节点或连接");
  }
}

/**
 * 保存 Workflow（转换为 DSL 格式）
 */
async function saveWorkflow() {
  // 将 VueFlow 节点转换为 DSL 节点
  const dslNodes = nodes.value.map((node: any) => ({
    id: node.id,
    type: node.type,
    label: node.data.label,
    position: node.position,
    config: node.data.config,
  }));

  // 将 VueFlow 边转换为 DSL 边
  const dslEdges = edges.value.map((edge: any) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: edge.type || "data",
    label: edge.label,
  }));

  const workflow: WorkflowDSL = {
    version: "1.0",
    source: "workflow",
    variables: {},
    nodes: dslNodes,
    edges: dslEdges,
  };

  // 使用增强验证器验证工作流
  const enhancedValidation: ValidationResult =
    validateWorkflowDSLEnhanced(workflow);

  if (!enhancedValidation.valid) {
    // 显示验证错误
    const errorList = enhancedValidation.errors
      .map((e: ValidationError, i: number) => {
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
      .map((w: ValidationError, i: number) => {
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
    nodesCount: dslNodes.length,
    edgesCount: dslEdges.length,
    hasErrors: !enhancedValidation.valid,
    warningsCount: enhancedValidation.warnings.length,
  });

  emit("save", workflow);
  ElMessage.success("Workflow 已保存");
}

/**
 * 监听变化
 * 只在用户操作时标记为已修改,不触发 change 事件避免循环更新
 */
watch(
  [nodes, edges],
  () => {
    // 如果是内部更新（从 props 同步），不做任何处理
    if (isInternalUpdate) {
      console.log("[WorkflowDesigner] 跳过内部更新");
      return;
    }

    console.log("[WorkflowDesigner] 工作流数据已变化", {
      nodesCount: nodes.value.length,
      edgesCount: edges.value.length,
    });

    // 不触发 change 事件,避免循环更新
    // 数据变化会在用户点击保存时通过 save 事件传递
  },
  { deep: true },
);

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

  addNodes([newNode as any]);
  saveHistory();

  // 选中新节点
  selectedNode.value = newNode;
  showConfigPanel.value = true;

  ElMessage.success("已粘贴节点");
}

/**
 * 监听视口变化并保存
 */
function watchViewportChanges() {
  if (!props.skillId) return;

  // 使用 watch 监听 viewport 变化
  watch(
    viewport,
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

/**
 * 自动添加开始节点（当工作流为空时）
 */
async function autoAddStartNode() {
  // 只有当工作流为空时才自动添加开始节点
  if (nodes.value.length === 0 && props.workflow) {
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

      // 添加节点到画布
      addNodes([startNode as any]);

      // 保存历史记录
      saveHistory();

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

  // 监听视口变化并保存
  if (props.skillId) {
    watchViewportChanges();
  }

  logInfo("[WorkflowDesigner] 组件已挂载");
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeyDown);

  // 清理视口保存定时器
  if (viewportSaveTimer) {
    clearTimeout(viewportSaveTimer);
  }

  logInfo("[WorkflowDesigner] 组件已卸载");
});

/**
 * 监听 isFlowReady 状态变化，当准备就绪时自动添加开始节点
 */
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
  position: relative;
  overflow: hidden;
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
