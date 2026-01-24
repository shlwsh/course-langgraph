<script setup lang="ts">
import { computed } from 'vue'

interface NodeStatus {
  name: string
  status: 'waiting' | 'running' | 'completed'
  duration?: number
}

const props = defineProps<{
  nodes: NodeStatus[]
}>()

const nodeLabels: Record<string, string> = {
  'supervisor': '调度员',
  'log_analyst': '日志专家',
  'tools': '工具执行'
}
</script>

<template>
  <div class="flow-chart">
    <div 
      v-for="(node, index) in nodes" 
      :key="node.name"
      class="node-row"
    >
      <div :class="['node', node.status]">
        <span class="node-icon">
          <template v-if="node.status === 'completed'">✓</template>
          <template v-else-if="node.status === 'running'">
            <span class="spinner"></span>
          </template>
          <template v-else>○</template>
        </span>
        <span class="node-label">{{ nodeLabels[node.name] || node.name }}</span>
        <span v-if="node.duration" class="node-time">{{ node.duration }}ms</span>
      </div>
      <div v-if="index < nodes.length - 1" class="connector"></div>
    </div>
  </div>
</template>

<style scoped>
.flow-chart {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.node-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.node {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  width: 100%;
  transition: all 0.2s;
}

.node.running {
  border-color: var(--primary);
  background: rgba(59, 130, 246, 0.1);
}

.node.completed {
  border-color: var(--accent);
  background: rgba(16, 185, 129, 0.1);
}

.node-icon {
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
}

.node.completed .node-icon {
  color: var(--accent);
}

.node.running .node-icon {
  color: var(--primary);
}

.spinner {
  width: 14px;
  height: 14px;
  border: 2px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.node-label {
  flex: 1;
  font-size: 0.875rem;
}

.node-time {
  font-size: 0.75rem;
  font-family: monospace;
  color: var(--text-dim);
  background: var(--bg);
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}

.connector {
  width: 2px;
  height: 12px;
  background: var(--border);
  margin-left: 1.5rem;
}
</style>
