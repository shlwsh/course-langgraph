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
        <el-button type="primary" @click="saveWorkflow">
          保存 Workflow
        </el-button>
      </div>
    </div>

    <div class="designer-content">
      <!-- 节点面板 -->
      <!-- 节点面板 -->
      <el-drawer
        v-if="showNodePanel"
        :model-value="true"
        @update:model-value="
          (val: boolean) => {
            if (!val) showNodePanel = false;
            logInfo('节点面板关闭', { value: val });
          }
        "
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
        :nodes="nodes"
        :edges="edges"
        :node-types="nodeTypesConfig"
        :min-zoom="0.2"
        :max-zoom="4"
        @drop="onDrop"
        @dragover="onDragOver"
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

      <!-- 节点配置面板 -->
      <el-drawer
        :model-value="showConfigPanel"
        @update:model-value="
          (val: boolean) => {
            showConfigPanel = val;
            logInfo('配置面板状态更新', { value: val });
          }
        "
        title="节点配置"
        direction="rtl"
        size="400px"
        :append-to-body="true"
        :destroy-on-close="false"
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
            <!-- 新增的节点配置组件 -->
            <template v-else-if="selectedNode.type === 'llm'">
              <LLMNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'agent'">
              <AgentNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'if-else'">
              <IfElseNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'code'">
              <CodeNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'http-request'">
              <HttpRequestNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'knowledge-retrieval'">
              <KnowledgeRetrievalNodeConfig
                v-model="selectedNode.data.config"
              />
            </template>
            <template v-else-if="selectedNode.type === 'iteration'">
              <IterationNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'template-transform'">
              <TemplateTransformNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'variable-assigner'">
              <VariableAssignerNodeConfig v-model="selectedNode.data.config" />
            </template>
            <template v-else-if="selectedNode.type === 'parameter-extractor'">
              <ParameterExtractorNodeConfig
                v-model="selectedNode.data.config"
              />
            </template>
            <template v-else-if="selectedNode.type === 'question-classifier'">
              <QuestionClassifierNodeConfig
                v-model="selectedNode.data.config"
              />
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
import { computed, nextTick, ref, shallowRef, watch } from "vue";
import type {
  PortDefinition,
  WorkflowEdge,
  WorkflowNode,
} from "../types/workflow";
import type { WorkflowDSL } from "../types/workflow-dsl";
import { getViewport, saveViewport } from "../utils/mode-switcher";
import {
  validateWorkflowDSL as validateWorkflowDSLEnhanced,
  type ValidationError,
  type ValidationResult,
} from "../utils/workflow-validator-enhanced";
import ApiNodeConfig from "./workflow-nodes/ApiNodeConfig.vue";
import ConditionNodeConfig from "./workflow-nodes/ConditionNodeConfig.vue";
import CustomNode from "./workflow-nodes/CustomNode.vue";
import DatabaseNodeConfig from "./workflow-nodes/DatabaseNodeConfig.vue";
import InputNodeConfig from "./workflow-nodes/InputNodeConfig.vue";
import LoopNodeConfig from "./workflow-nodes/LoopNodeConfig.vue";
import OutputNodeConfig from "./workflow-nodes/OutputNodeConfig.vue";
import ParallelNodeConfig from "./workflow-nodes/ParallelNodeConfig.vue";
import ScriptNodeConfig from "./workflow-nodes/ScriptNodeConfig.vue";
import SkillNodeConfig from "./workflow-nodes/SkillNodeConfig.vue";
import TransformNodeConfig from "./workflow-nodes/TransformNodeConfig.vue";
// 导入新增的节点配置组件

// 导入 Pinia Stores
import { useWorkflowStore } from "../stores/workflow";
import { useHistoryStore } from "../stores/history";
import { useVariableStore } from "../stores/variable";

// 导入草稿管理器
import { DraftManager } from "../utils/draft-manager-enhanced";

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
 * 初始化草稿管理器
 */
const draftManager = props.skillId ? new DraftManager(props.skillId) : null;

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
  project,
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
 * 使用 shallowRef 避免深度响应式导致的循环更新
 */

const nodeTypesConfig = shallowRef({
  input: CustomNode as any,
  output: CustomNode as any,
  condition: CustomNode as any,
  transform: CustomNode as any,
  api: CustomNode as any,
  loop: CustomNode as any,
  parallel: CustomNode as any,
  skill: CustomNode as any,
  script: CustomNode as any,
  database: CustomNode as any,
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
 * 初始化 Workflow（使用 DSL 解析器）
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
      // 对于空工作流（新建的工作流），跳过验证
      const isEmptyWorkflow =
        newWorkflow.nodes.length === 0 && newWorkflow.edges.length === 0;

      if (!isEmptyWorkflow) {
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
      } else {
        logInfo("检测到空工作流，跳过验证");
      }

      // 使用 DSL 解析器解析工作流
      const parseResult = WorkflowDSLParser.parse(newWorkflow);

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
          edgesCount: workflowStore.edges.length,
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
function saveHistory() {
  historyStore.saveSnapshot({
    nodes: workflowStore.nodes,
    edges: workflowStore.edges,
  });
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
  const nodeIds = new Set(workflowStore.nodes.map((n) => n.id));
  const edgeValidation = validateEdgeData(newEdge, nodeIds);
  if (!edgeValidation.valid) {
    logError("边数据验证失败", { errors: edgeValidation.errors });
    ElMessage.error(`连接创建失败: ${edgeValidation.errors.join(", ")}`);
    return;
  }

  logInfo("边数据验证通过，添加连接", { edgeId: newEdge.id });

  // 添加连接到 Store
  workflowStore.addEdge(newEdge);
  saveHistory();

  logInfo("连接创建成功", { edgeId: newEdge.id });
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
    saveHistory();
    ElMessage.success("已删除节点");
  } else if (selectedEdge.value) {
    const edgeId = selectedEdge.value.id;
    workflowStore.removeEdge(edgeId);
    workflowStore.clearSelection();
    saveHistory();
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
      variableStore.getAllVariables ? variableStore.getAllVariables() : {},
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
    if (draftManager) {
      draftManager.clearDraft();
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
  saveHistory();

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

  // 加载草稿（如果有）
  if (draftManager) {
    const draft = draftManager.loadDraft();
    if (draft) {
      workflowStore.setWorkflow(draft.nodes, draft.edges);
      console.log("[WorkflowDesigner] 草稿已加载");
      ElMessage.info("已加载上次未保存的草稿");
    }
  }

  // 监听工作流变化并自动保存草稿
  if (draftManager) {
    watch(
      () => [workflowStore.nodes, workflowStore.edges],
      () => {
        if (workflowStore.isDirty) {
          draftManager.saveDraft({
            nodes: workflowStore.nodes,
            edges: workflowStore.edges,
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
  if (draftManager && workflowStore.isDirty) {
    draftManager.saveDraft({
      nodes: workflowStore.nodes,
      edges: workflowStore.edges,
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
