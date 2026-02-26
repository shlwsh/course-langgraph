<template>
  <div
    :class="['custom-node', `node-${type}`, executionStatusClass]"
    :style="nodeStyle"
  >
    <!-- 输入端口（左侧） -->
    <div
      v-if="data.inputs && data.inputs.length > 0"
      class="node-ports node-inputs"
    >
      <div
        v-for="input in data.inputs"
        :key="input.id"
        class="port-item input-port"
      >
        <Handle
          :id="input.id"
          type="target"
          :position="Position.Left"
          :class="['node-handle', 'input-handle']"
        />
        <span class="port-label">{{ input.name }}</span>
      </div>
    </div>

    <!-- 节点主体 -->
    <div class="node-body">
      <div class="node-header">
        <component :is="icon" class="node-icon" :size="16" />
        <span class="node-label">{{ data.label }}</span>
        <!-- 执行状态指示器 -->
        <div v-if="executionStatus" class="execution-indicator">
          <span
            v-if="executionStatus === 'running'"
            class="status-icon running"
          >
            <span class="spinner"></span>
          </span>
          <span
            v-else-if="executionStatus === 'success'"
            class="status-icon success"
            >✓</span
          >
          <span
            v-else-if="executionStatus === 'failed'"
            class="status-icon failed"
            >✗</span
          >
        </div>
      </div>
    </div>

    <!-- 输出端口（右侧） -->
    <div
      v-if="data.outputs && data.outputs.length > 0"
      class="node-ports node-outputs"
    >
      <div
        v-for="output in data.outputs"
        :key="output.id"
        class="port-item output-port"
      >
        <span class="port-label">{{ output.name }}</span>
        <Handle
          :id="output.id"
          type="source"
          :position="Position.Right"
          :class="['node-handle', 'output-handle']"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Handle, Position } from "@vue-flow/core";
import {
    Code,
    Database,
    Download,
    GitBranch,
    Network,
    Play,
    Repeat,
    Split,
    Upload,
    Wand2,
} from "lucide-vue-next";
import { computed } from "vue";
import { useWorkflowStore } from "../../stores/workflow";

interface Props {
  id: string;
  type: string;
  data: {
    label: string;
    config?: any;
    inputs?: Array<{ id: string; name: string; type: string }>;
    outputs?: Array<{ id: string; name: string; type: string }>;
  };
}

const props = defineProps<Props>();

/**
 * 获取 Workflow Store
 */
const workflowStore = useWorkflowStore();

/**
 * 获取节点执行状态
 */
const executionStatus = computed(() => {
  return workflowStore.nodeExecutionStatus[props.id] || null;
});

/**
 * 执行状态 CSS 类
 */
const executionStatusClass = computed(() => {
  if (!executionStatus.value) return "";
  return `execution-${executionStatus.value}`;
});

/**
 * 根据节点类型获取图标
 */
const icon = computed(() => {
  const iconMap: Record<string, any> = {
    input: Download,
    output: Upload,
    condition: GitBranch,
    transform: Code,
    api: Network,
    loop: Repeat,
    parallel: Split,
    skill: Wand2,
    script: Play,
    database: Database,
  };
  return iconMap[props.type] || Code;
});

/**
 * 根据节点类型获取颜色
 */
const nodeStyle = computed(() => {
  const colorMap: Record<string, string> = {
    input: "#67C23A",
    output: "#409EFF",
    condition: "#E6A23C",
    transform: "#909399",
    api: "#F56C6C",
    loop: "#9C27B0",
    parallel: "#00BCD4",
    skill: "#FF9800",
    script: "#795548",
    database: "#607D8B",
  };
  const color = colorMap[props.type] || "#909399";
  return {
    borderColor: color,
  };
});
</script>

<style scoped>
.custom-node {
  display: flex;
  align-items: stretch;
  min-width: 200px;
  min-height: 60px;
  background: white;
  border: 2px solid #ddd;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  transition: all 0.2s;
}

.custom-node:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  transform: translateY(-2px);
}

/* 节点主体（中间） */
.node-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 12px 16px;
  min-width: 120px;
}

.node-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  color: #303133;
}

.node-icon {
  flex-shrink: 0;
}

.node-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 端口容器（左右两侧） */
.node-ports {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  padding: 8px 0;
}

.node-inputs {
  padding-left: 0;
}

.node-outputs {
  padding-right: 0;
}

/* 端口项 */
.port-item {
  display: flex;
  align-items: center;
  gap: 8px;
  position: relative;
}

.input-port {
  flex-direction: row;
  padding-left: 4px;
}

.output-port {
  flex-direction: row-reverse;
  padding-right: 4px;
}

/* 连接点 */
.node-handle {
  position: relative;
  width: 12px;
  height: 12px;
  border: 2px solid #409eff;
  border-radius: 50%;
  background: white;
  cursor: crosshair;
  flex-shrink: 0;
}

.node-handle:hover {
  background: #409eff;
  transform: scale(1.2);
}

.input-handle {
  margin-left: -6px;
}

.output-handle {
  margin-right: -6px;
}

/* 端口标签 */
.port-label {
  font-size: 12px;
  color: #606266;
  white-space: nowrap;
  user-select: none;
  padding: 2px 6px;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 4px;
}

.input-port .port-label {
  text-align: left;
}

.output-port .port-label {
  text-align: right;
}

/* 节点类型特定样式 */
.node-input {
  border-color: #67c23a;
}

.node-output {
  border-color: #409eff;
}

.node-condition {
  border-color: #e6a23c;
}

.node-transform {
  border-color: #909399;
}

.node-api {
  border-color: #f56c6c;
}

.node-loop {
  border-color: #9c27b0;
}

.node-parallel {
  border-color: #00bcd4;
}

.node-skill {
  border-color: #ff9800;
}

.node-script {
  border-color: #795548;
}

.node-database {
  border-color: #607d8b;
}

/* 执行状态样式 */
.execution-indicator {
  margin-left: auto;
  display: flex;
  align-items: center;
}

.status-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: bold;
}

.status-icon.running {
  background: #409eff;
  color: white;
}

.status-icon.success {
  background: #67c23a;
  color: white;
}

.status-icon.failed {
  background: #f56c6c;
  color: white;
}

/* 旋转动画 */
.spinner {
  display: inline-block;
  width: 10px;
  height: 10px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 执行状态高亮效果 */
.custom-node.execution-running {
  border-color: #409eff;
  box-shadow:
    0 0 0 3px rgba(64, 158, 255, 0.2),
    0 4px 12px rgba(0, 0, 0, 0.15);
  animation: pulse 1.5s ease-in-out infinite;
}

.custom-node.execution-success {
  border-color: #67c23a;
  box-shadow: 0 0 0 3px rgba(103, 194, 58, 0.2);
}

.custom-node.execution-failed {
  border-color: #f56c6c;
  box-shadow: 0 0 0 3px rgba(245, 108, 108, 0.2);
}

@keyframes pulse {
  0%,
  100% {
    box-shadow:
      0 0 0 3px rgba(64, 158, 255, 0.2),
      0 4px 12px rgba(0, 0, 0, 0.15);
  }
  50% {
    box-shadow:
      0 0 0 6px rgba(64, 158, 255, 0.3),
      0 4px 12px rgba(0, 0, 0, 0.15);
  }
}
</style>
