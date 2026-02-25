<template>
  <el-drawer
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    :title="drawerTitle"
    direction="rtl"
    :size="isFullscreen ? '100%' : '70%'"
    :append-to-body="true"
    :destroy-on-close="false"
    class="node-config-drawer"
    :class="{ 'is-fullscreen': isFullscreen }"
  >
    <!-- 自定义头部 -->
    <template #header>
      <div class="drawer-header">
        <div class="header-left">
          <el-icon class="node-icon" :size="20">
            <component :is="getNodeIcon(selectedNode?.type)" />
          </el-icon>
          <div class="header-info">
            <h3 class="header-title">{{ drawerTitle }}</h3>
            <span class="header-subtitle">{{
              getNodeTypeLabel(selectedNode?.type)
            }}</span>
          </div>
        </div>
        <div class="header-actions">
          <el-tooltip content="重置配置" placement="bottom">
            <el-button
              :icon="RefreshCw"
              circle
              size="small"
              @click="handleReset"
            />
          </el-tooltip>
          <el-tooltip
            :content="isFullscreen ? '退出全屏' : '全屏'"
            placement="bottom"
          >
            <el-button
              :icon="isFullscreen ? Minimize2 : Maximize2"
              circle
              size="small"
              @click="toggleFullscreen"
            />
          </el-tooltip>
        </div>
      </div>
    </template>

    <!-- 配置内容 -->
    <div v-if="selectedNode" class="config-content">
      <!-- 基础信息区域 -->
      <div class="config-section basic-section">
        <div class="section-header">
          <el-icon><Settings /></el-icon>
          <span>基础配置</span>
        </div>
        <div class="section-body">
          <el-form :model="selectedNode.data" label-position="top">
            <el-form-item label="节点标签">
              <el-input
                v-model="selectedNode.data.label"
                placeholder="输入节点标签"
                clearable
              >
                <template #prefix>
                  <el-icon><Edit /></el-icon>
                </template>
              </el-input>
            </el-form-item>
          </el-form>
        </div>
      </div>

      <!-- 节点特定配置区域 -->
      <div class="config-section main-section">
        <div class="section-header">
          <el-icon><Wrench /></el-icon>
          <span>节点配置</span>
        </div>
        <div class="section-body">
          <!-- 根据节点类型显示不同的配置组件 -->
          <component
            :is="getConfigComponent(selectedNode.type)"
            v-model="selectedNode.data.config"
            :node="selectedNode"
          />
        </div>
      </div>

      <!-- IO 参数面板（非输入/输出节点才展示） -->
      <div
        v-if="!['input', 'output'].includes(selectedNode.type)"
        class="config-section io-section"
      >
        <div class="section-header">
          <el-icon><ArrowLeftRight /></el-icon>
          <span>参数配置</span>
        </div>
        <div class="section-body io-section-body">
          <NodeIOPanel
            :node-id="selectedNode.id"
            @output-change="handleOutputParamChange"
            ref="ioPanelRef"
          />
        </div>
      </div>
    </div>

    <!-- 底部操作栏 -->
    <template #footer>
      <div class="drawer-footer">
        <div class="footer-left">
          <el-button @click="handleClose">取消</el-button>
        </div>
        <div class="footer-right">
          <el-button type="primary" @click="handleSave">
            <el-icon class="mr-1"><Check /></el-icon>
            保存配置
          </el-button>
        </div>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from "element-plus";
import {
    ArrowLeftRight,
    Check,
    Edit,
    Maximize2,
    Minimize2,
    RefreshCw,
    Settings,
    Wrench,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { useWorkflowStore } from "../stores/workflow";
import NodeIOPanel from "./workflow-nodes/NodeIOPanel.vue";

// 导入节点配置组件
import AgentNodeConfig from "./workflow-nodes/AgentNodeConfig.vue";
import ApiNodeConfig from "./workflow-nodes/ApiNodeConfig.vue";
import CodeNodeConfig from "./workflow-nodes/CodeNodeConfig.vue";
import ConditionNodeConfig from "./workflow-nodes/ConditionNodeConfig.vue";
import DatabaseNodeConfig from "./workflow-nodes/DatabaseNodeConfig.vue";
import HttpRequestNodeConfig from "./workflow-nodes/HttpRequestNodeConfig.vue";
import IfElseNodeConfig from "./workflow-nodes/IfElseNodeConfig.vue";
import InputNodeConfig from "./workflow-nodes/InputNodeConfig.vue";
import IterationNodeConfig from "./workflow-nodes/IterationNodeConfig.vue";
import KnowledgeRetrievalNodeConfig from "./workflow-nodes/KnowledgeRetrievalNodeConfig.vue";
import LLMNodeConfig from "./workflow-nodes/LLMNodeConfig.vue";
import LoopNodeConfig from "./workflow-nodes/LoopNodeConfig.vue";
import OutputNodeConfig from "./workflow-nodes/OutputNodeConfig.vue";
import ParallelNodeConfig from "./workflow-nodes/ParallelNodeConfig.vue";
import ParameterExtractorNodeConfig from "./workflow-nodes/ParameterExtractorNodeConfig.vue";
import QuestionClassifierNodeConfig from "./workflow-nodes/QuestionClassifierNodeConfig.vue";
import ScriptNodeConfig from "./workflow-nodes/ScriptNodeConfig.vue";
import SkillNodeConfig from "./workflow-nodes/SkillNodeConfig.vue";
import TemplateTransformNodeConfig from "./workflow-nodes/TemplateTransformNodeConfig.vue";
import TransformNodeConfig from "./workflow-nodes/TransformNodeConfig.vue";
import VariableAssignerNodeConfig from "./workflow-nodes/VariableAssignerNodeConfig.vue";

/**
 * 组件属性
 */
interface Props {
  modelValue: boolean;
  selectedNode: any;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: "update:modelValue", value: boolean): void;
  (e: "save"): void;
}

const emit = defineEmits<Emits>();

/**
 * 是否全屏
 */
const isFullscreen = ref(false);

/**
 * IO 面板引用
 */
const ioPanelRef = ref<InstanceType<typeof NodeIOPanel> | null>(null);

/**
 * Workflow Store
 */
const workflowStore = useWorkflowStore();

/**
 * 当选中节点变化时，刷新 IO 面板
 */
watch(
  () => props.selectedNode?.id,
  () => {
    // 延迟一帧确保 DOM 已挂载
    setTimeout(() => {
      ioPanelRef.value?.deriveInputParams?.();
    }, 50);
  },
);

/**
 * 抽屉标题
 */
const drawerTitle = computed(() => {
  return props.selectedNode?.data?.label || "节点配置";
});

/**
 * 获取节点类型标签
 */
function getNodeTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    input: "输入节点",
    output: "输出节点",
    condition: "条件节点",
    transform: "转换节点",
    api: "API 节点",
    loop: "循环节点",
    parallel: "并行节点",
    skill: "技能节点",
    script: "脚本节点",
    database: "数据库节点",
    llm: "LLM 节点",
    agent: "Agent 节点",
    "if-else": "条件分支节点",
    code: "代码节点",
    "http-request": "HTTP 请求节点",
    "knowledge-retrieval": "知识检索节点",
    iteration: "迭代节点",
    "template-transform": "模板转换节点",
    "variable-assigner": "变量赋值节点",
    "parameter-extractor": "参数提取节点",
    "question-classifier": "问题分类节点",
  };
  return labels[type] || "未知节点";
}

/**
 * 获取节点图标
 */
function getNodeIcon(type: string) {
  // 这里可以根据节点类型返回不同的图标组件
  return Settings;
}

/**
 * 获取配置组件
 */
function getConfigComponent(type: string) {
  const components: Record<string, any> = {
    input: InputNodeConfig,
    output: OutputNodeConfig,
    condition: ConditionNodeConfig,
    transform: TransformNodeConfig,
    api: ApiNodeConfig,
    loop: LoopNodeConfig,
    parallel: ParallelNodeConfig,
    skill: SkillNodeConfig,
    script: ScriptNodeConfig,
    database: DatabaseNodeConfig,
    llm: LLMNodeConfig,
    agent: AgentNodeConfig,
    "if-else": IfElseNodeConfig,
    code: CodeNodeConfig,
    "http-request": HttpRequestNodeConfig,
    "knowledge-retrieval": KnowledgeRetrievalNodeConfig,
    iteration: IterationNodeConfig,
    "template-transform": TemplateTransformNodeConfig,
    "variable-assigner": VariableAssignerNodeConfig,
    "parameter-extractor": ParameterExtractorNodeConfig,
    "question-classifier": QuestionClassifierNodeConfig,
  };
  return components[type];
}

/**
 * 切换全屏
 */
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;
}

/**
 * 重置配置
 */
async function handleReset() {
  try {
    await ElMessageBox.confirm(
      "确定要重置配置吗？此操作不可恢复。",
      "确认重置",
      {
        confirmButtonText: "确定",
        cancelButtonText: "取消",
        type: "warning",
      },
    );

    // 重置配置逻辑
    if (props.selectedNode) {
      props.selectedNode.data.config = {};
      ElMessage.success("配置已重置");
    }
  } catch {
    // 用户取消
  }
}

/**
 * 处理输出参数变更（保存到节点 config）
 */
function handleOutputParamChange(params: any[]) {
  if (!props.selectedNode) return;
  if (!props.selectedNode.data.config) {
    props.selectedNode.data.config = {};
  }
  props.selectedNode.data.config.outputParams = params;
  workflowStore.updateNodeData(props.selectedNode.id, {
    config: props.selectedNode.data.config,
  });
}

/**
 * 保存配置
 */
function handleSave() {
  emit("save");
  ElMessage.success("配置已保存");
}

/**
 * 关闭面板
 */
function handleClose() {
  emit("update:modelValue", false);
}
</script>

<style scoped>
/* 抽屉样式 */
.node-config-drawer :deep(.el-drawer__header) {
  margin-bottom: 0;
  padding: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.node-config-drawer :deep(.el-drawer__body) {
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.node-config-drawer :deep(.el-drawer__footer) {
  padding: 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

/* 全屏模式 */
.node-config-drawer.is-fullscreen :deep(.el-drawer__header) {
  background: var(--el-bg-color);
}

/* 头部样式 */
.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 24px;
  background: var(--el-bg-color);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
}

.node-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: linear-gradient(
    135deg,
    var(--el-color-primary-light-9) 0%,
    var(--el-color-primary-light-8) 100%
  );
  color: var(--el-color-primary);
}

.header-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.header-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.4;
}

.header-subtitle {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.4;
}

.header-actions {
  display: flex;
  gap: 8px;
}

/* 配置内容 */
.config-content {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
  background: var(--el-bg-color-page);
}

/* 配置区块 */
.config-section {
  margin-bottom: 24px;
  background: var(--el-bg-color);
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
  overflow: hidden;
  transition: all 0.3s ease;
}

.config-section:hover {
  border-color: var(--el-border-color);
  box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.05);
}

.config-section:last-child {
  margin-bottom: 0;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 20px;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.section-header .el-icon {
  color: var(--el-color-primary);
}

.section-body {
  padding: 20px;
}

/* 基础配置区域 */
.basic-section .section-body {
  padding: 16px 20px;
}

/* 主配置区域 */
.main-section {
  flex: 1;
}

.main-section .section-body {
  /* 移除 padding: 0，让内容自然流动 */
  max-height: none;
  overflow: visible;
}

/* 底部操作栏 */
.drawer-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  background: var(--el-bg-color);
}

.footer-left,
.footer-right {
  display: flex;
  gap: 12px;
}

/* 工具类 */
.mr-1 {
  margin-right: 4px;
}

/* 响应式 */
@media (max-width: 768px) {
  .node-config-drawer {
    :deep(.el-drawer) {
      width: 100% !important;
    }
  }

  .drawer-header {
    padding: 16px;
  }

  .config-content {
    padding: 16px;
  }

  .drawer-footer {
    padding: 12px 16px;
  }
}

/* 滚动条样式 */
.config-content::-webkit-scrollbar {
  width: 8px;
}

.config-content::-webkit-scrollbar-track {
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
}

.config-content::-webkit-scrollbar-thumb {
  background: var(--el-fill-color-dark);
  border-radius: 4px;
}

.config-content::-webkit-scrollbar-thumb:hover {
  background: var(--el-fill-color-darker);
}
</style>
