<template>
  <div :class="['custom-node', `node-${type}`]" :style="nodeStyle">
    <div class="node-header">
      <component :is="icon" class="node-icon" :size="16" />
      <span class="node-label">{{ data.label }}</span>
    </div>

    <!-- 输入端口 -->
    <div
      v-if="data.inputs && data.inputs.length > 0"
      class="node-ports node-inputs"
    >
      <Handle
        v-for="input in data.inputs"
        :key="input.id"
        :id="input.id"
        type="target"
        :position="Position.Left"
        :class="['node-handle', 'input-handle']"
      >
        <span class="port-label">{{ input.name }}</span>
      </Handle>
    </div>

    <!-- 输出端口 -->
    <div
      v-if="data.outputs && data.outputs.length > 0"
      class="node-ports node-outputs"
    >
      <Handle
        v-for="output in data.outputs"
        :key="output.id"
        :id="output.id"
        type="source"
        :position="Position.Right"
        :class="['node-handle', 'output-handle']"
      >
        <span class="port-label">{{ output.name }}</span>
      </Handle>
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
  min-width: 180px;
  background: white;
  border: 2px solid #ddd;
  border-radius: 8px;
  padding: 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  transition: all 0.2s;
}

.custom-node:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  transform: translateY(-2px);
}

.node-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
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

.node-ports {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.node-handle {
  position: relative;
  width: 12px;
  height: 12px;
  border: 2px solid #409eff;
  border-radius: 50%;
  background: white;
}

.node-handle:hover {
  background: #409eff;
}

.input-handle {
  margin-left: -18px;
}

.output-handle {
  margin-right: -18px;
}

.port-label {
  position: absolute;
  font-size: 12px;
  color: #606266;
  white-space: nowrap;
  pointer-events: none;
}

.input-handle .port-label {
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
}

.output-handle .port-label {
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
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
</style>
