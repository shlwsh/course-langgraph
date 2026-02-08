<template>
  <div class="workflow-designer">
    <div class="designer-toolbar">
      <el-button-group>
        <el-button :icon="Plus" @click="showNodePanel = !showNodePanel">
          添加节点
        </el-button>
        <el-button :icon="Delete" @click="deleteSelected">
          删除
        </el-button>
        <el-button :icon="Undo" @click="undo" :disabled="!canUndo">
          撤销
        </el-button>
        <el-button :icon="Redo" @click="redo" :disabled="!canRedo">
          重做
        </el-button>
        <el-button :icon="ZoomIn" @click="zoomIn">
          放大
        </el-button>
        <el-button :icon="ZoomOut" @click="zoomOut">
          缩小
        </el-button>
        <el-button :icon="Maximize" @click="fitView">
          适应画布
        </el-button>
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
      <VueFlow
        v-model:nodes="nodes"
        v-model:edges="edges"
        :default-viewport="{ zoom: 1 }"
        :min-zoom="0.2"
        :max-zoom="4"
        @drop="onDrop"
        @dragover="onDragOver"
        @node-click="onNodeClick"
        @edge-click="onEdgeClick"
        @connect="onConnect"
        class="workflow-canvas"
      >
        <Background pattern-color="#aaa" :gap="16" />
        <Controls />
        <MiniMap />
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
            <component
              :is="getNodeConfigComponent(selectedNode.type)"
              v-model="selectedNode.data.config"
            />
          </el-form>
        </div>
      </el-drawer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { VueFlow, useVueFlow } from '@vue-flow/core';
import { Background } from '@vue-flow/background';
import { Controls } from '@vue-flow/controls';
import { MiniMap } from '@vue-flow/minimap';
import '@vue-flow/core/dist/style.css';
import '@vue-flow/core/dist/theme-default.css';
import '@vue-flow/controls/dist/style.css';
import '@vue-flow/minimap/dist/style.css';
import {
  Plus,
  Delete,
  Undo,
  Redo,
  ZoomIn,
  ZoomOut,
  Maximize,
  Download,
  Upload,
  GitBranch,
  Code,
  Network,
  Repeat,
  Split
} from 'lucide-vue-next';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { WorkflowData, WorkflowNode, WorkflowEdge, PortDefinition } from '../types/workflow';
import InputNodeConfig from './workflow-nodes/InputNodeConfig.vue';
import OutputNodeConfig from './workflow-nodes/OutputNodeConfig.vue';
import ConditionNodeConfig from './workflow-nodes/ConditionNodeConfig.vue';
import TransformNodeConfig from './workflow-nodes/TransformNodeConfig.vue';
import ApiNodeConfig from './workflow-nodes/ApiNodeConfig.vue';
import LoopNodeConfig from './workflow-nodes/LoopNodeConfig.vue';
import ParallelNodeConfig from './workflow-nodes/ParallelNodeConfig.vue';
import { validateConnection, validateWorkflow } from '../utils/workflow-validator';

/**
 * 组件属性
 */
interface Props {
  workflow?: WorkflowData;
  readonly?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  readonly: false
});

/**
 * 组件事件
 */
interface Emits {
  (e: 'save', workflow: WorkflowData): void;
  (e: 'change', workflow: WorkflowData): void;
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
  project
} = useVueFlow();

/**
 * 节点类型定义
 */
const nodeTypes = [
  {
    type: 'input',
    label: '输入节点',
    description: '定义 Skill 的输入参数',
    icon: Download,
    color: '#67C23A'
  },
  {
    type: 'output',
    label: '输出节点',
    description: '定义 Skill 的输出结果',
    icon: Upload,
    color: '#409EFF'
  },
  {
    type: 'condition',
    label: '条件判断',
    description: '根据条件分支执行',
    icon: GitBranch,
    color: '#E6A23C'
  },
  {
    type: 'transform',
    label: '数据转换',
    description: '转换或处理数据',
    icon: Code,
    color: '#909399'
  },
  {
    type: 'api',
    label: 'API 调用',
    description: '调用外部 API',
    icon: Network,
    color: '#F56C6C'
  },
  {
    type: 'loop',
    label: '循环',
    description: '循环处理数据',
    icon: Repeat,
    color: '#9C27B0'
  },
  {
    type: 'parallel',
    label: '并行执行',
    description: '并行执行多个任务',
    icon: Split,
    color: '#00BCD4'
  }
];

/**
 * UI 状态
 */
const showNodePanel = ref(false);
const showConfigPanel = ref(false);
const selectedNode = ref<WorkflowNode | null>(null);
const selectedEdge = ref<WorkflowEdge | null>(null);
const clipboard = ref<WorkflowNode | null>(null);

/**
 * 历史记录（用于撤销/重做）
 */
const history = ref<{ nodes: WorkflowNode[]; edges: WorkflowEdge[] }[]>([]);
const historyIndex = ref(-1);

const canUndo = computed(() => historyIndex.value > 0);
const canRedo = computed(() => historyIndex.value < history.value.length - 1);

/**
 * 初始化 Workflow
 */
watch(
  () => props.workflow,
  (newWorkflow) => {
    if (newWorkflow) {
      nodes.value = newWorkflow.nodes as any;
      edges.value = newWorkflow.edges as any;
      saveHistory();
    }
  },
  { immediate: true }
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
    edges: JSON.parse(JSON.stringify(edges.value)) as WorkflowEdge[]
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
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/vueflow', JSON.stringify(nodeType));
  }
}

/**
 * 拖拽悬停
 */
function onDragOver(event: DragEvent) {
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move';
  }
}

/**
 * 放置节点
 */
function onDrop(event: DragEvent) {
  if (!event.dataTransfer) return;

  const nodeTypeData = JSON.parse(
    event.dataTransfer.getData('application/vueflow')
  );

  // 计算节点位置
  const position = project({
    x: event.clientX,
    y: event.clientY
  });

  // 创建新节点
  const newNode: WorkflowNode = {
    id: `node_${Date.now()}`,
    type: nodeTypeData.type,
    position,
    data: {
      label: nodeTypeData.label,
      config: {},
      inputs: getDefaultInputs(nodeTypeData.type),
      outputs: getDefaultOutputs(nodeTypeData.type)
    }
  };

  addNodes([newNode as any]);
  saveHistory();

  ElMessage.success(`已添加${nodeTypeData.label}`);
}

/**
 * 获取默认输入端口
 */
function getDefaultInputs(nodeType: string): PortDefinition[] {
  switch (nodeType) {
    case 'input':
      return [];
    case 'output':
      return [{ id: 'in', name: '输入', type: 'any' as const, required: true }];
    case 'condition':
      return [{ id: 'in', name: '输入', type: 'any' as const, required: true }];
    case 'transform':
      return [{ id: 'in', name: '输入', type: 'any' as const, required: true }];
    case 'api':
      return [{ id: 'in', name: '输入', type: 'object' as const, required: false }];
    case 'loop':
      return [{ id: 'in', name: '数组', type: 'array' as const, required: true }];
    case 'parallel':
      return [{ id: 'in', name: '输入', type: 'any' as const, required: true }];
    default:
      return [];
  }
}

/**
 * 获取默认输出端口
 */
function getDefaultOutputs(nodeType: string): PortDefinition[] {
  switch (nodeType) {
    case 'input':
      return [{ id: 'out', name: '输出', type: 'object' as const, required: true }];
    case 'output':
      return [];
    case 'condition':
      return [
        { id: 'true', name: '真', type: 'any' as const, required: true },
        { id: 'false', name: '假', type: 'any' as const, required: true }
      ];
    case 'transform':
      return [{ id: 'out', name: '输出', type: 'any' as const, required: true }];
    case 'api':
      return [{ id: 'out', name: '响应', type: 'object' as const, required: true }];
    case 'loop':
      return [{ id: 'out', name: '结果', type: 'array' as const, required: true }];
    case 'parallel':
      return [{ id: 'out', name: '结果', type: 'array' as const, required: true }];
    default:
      return [];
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
  // 获取源节点和目标节点
  const sourceNode = findNode(params.source) as any as WorkflowNode;
  const targetNode = findNode(params.target) as any as WorkflowNode;

  if (!sourceNode || !targetNode) {
    ElMessage.error('无效的连接');
    return;
  }

  // 验证连接有效性
  const validation = validateConnection(
    sourceNode,
    targetNode,
    params.sourceHandle,
    params.targetHandle
  );

  if (!validation.valid) {
    // 显示所有错误信息
    const errorMessages = validation.errors.map(e => e.message).join('\n');
    ElMessage.error({
      message: errorMessages,
      duration: 3000
    });
    return;
  }

  // 添加连接
  addEdges([
    {
      id: `edge_${Date.now()}`,
      source: params.source,
      target: params.target,
      sourceHandle: params.sourceHandle,
      targetHandle: params.targetHandle,
      type: 'default'
    } as any
  ]);

  saveHistory();
  ElMessage.success('连接成功');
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
    ElMessage.success('已删除节点');
  } else if (selectedEdge.value) {
    removeEdges([selectedEdge.value.id]);
    selectedEdge.value = null;
    saveHistory();
    ElMessage.success('已删除连接');
  } else {
    ElMessage.warning('请先选择要删除的节点或连接');
  }
}

/**
 * 获取节点配置组件
 */
function getNodeConfigComponent(nodeType: string) {
  const componentMap: Record<string, any> = {
    input: InputNodeConfig,
    output: OutputNodeConfig,
    condition: ConditionNodeConfig,
    transform: TransformNodeConfig,
    api: ApiNodeConfig,
    loop: LoopNodeConfig,
    parallel: ParallelNodeConfig
  };
  
  return componentMap[nodeType] || 'div';
}

/**
 * 保存 Workflow
 */
async function saveWorkflow() {
  // 验证 Workflow
  const validation = validateWorkflow(nodes.value as any as WorkflowNode[], edges.value as any as WorkflowEdge[]);
  
  if (!validation.valid) {
    // 显示验证错误
    const errorList = validation.errors
      .map((e, i) => `${i + 1}. ${e.message}`)
      .join('\n');
    
    try {
      await ElMessageBox.confirm(
        `Workflow 存在以下问题：\n\n${errorList}\n\n是否仍要保存？`,
        '验证警告',
        {
          confirmButtonText: '仍要保存',
          cancelButtonText: '取消',
          type: 'warning'
        }
      );
    } catch {
      return; // 用户取消
    }
  }

  const workflow: WorkflowData = {
    nodes: nodes.value as any as WorkflowNode[],
    edges: edges.value as any as WorkflowEdge[],
    metadata: {
      version: '1.0',
      description: ''
    }
  };

  emit('save', workflow);
  ElMessage.success('Workflow 已保存');
}

/**
 * 监听变化
 */
watch([nodes, edges], () => {
  const workflow: WorkflowData = {
    nodes: nodes.value as any as WorkflowNode[],
    edges: edges.value as any as WorkflowEdge[],
    metadata: {
      version: '1.0',
      description: ''
    }
  };
  emit('change', workflow);
}, { deep: true });

/**
 * 键盘事件处理
 */
function handleKeyDown(event: KeyboardEvent) {
  // Delete 键删除选中的节点或边
  if (event.key === 'Delete') {
    deleteSelected();
    return;
  }

  // Ctrl+Z 撤销
  if (event.ctrlKey && event.key === 'z' && !event.shiftKey) {
    event.preventDefault();
    undo();
    return;
  }

  // Ctrl+Shift+Z 或 Ctrl+Y 重做
  if ((event.ctrlKey && event.shiftKey && event.key === 'Z') || 
      (event.ctrlKey && event.key === 'y')) {
    event.preventDefault();
    redo();
    return;
  }

  // Ctrl+C 复制
  if (event.ctrlKey && event.key === 'c') {
    if (selectedNode.value) {
      event.preventDefault();
      copyNode();
    }
    return;
  }

  // Ctrl+V 粘贴
  if (event.ctrlKey && event.key === 'v') {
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
    ElMessage.success('已复制节点');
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
      y: clipboard.value.position.y + 50
    }
  };

  addNodes([newNode as any]);
  saveHistory();
  
  // 选中新节点
  selectedNode.value = newNode;
  showConfigPanel.value = true;
  
  ElMessage.success('已粘贴节点');
}

/**
 * 组件挂载时添加键盘监听
 */
import { onMounted, onUnmounted } from 'vue';

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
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
}

.node-palette-item:hover {
  border-color: #409EFF;
  box-shadow: 0 2px 8px rgba(64, 158, 255, 0.2);
}

.node-icon {
  width: 24px;
  height: 24px;
  color: #409EFF;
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
</style>
