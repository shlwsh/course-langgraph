<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'

const props = defineProps<{
  node: {
    id: string
    name: string
    type: string
    status?: 'running' | 'completed' | 'error'
    duration?: number
    children?: any[]
    tokenUsage?: { totalTokens: number }
    startTime: string
    input?: any
    output?: any
    error?: string
  }
  expanded: boolean
  isRoot?: boolean
}>()

const emit = defineEmits(['toggle']) // Define emit for toggle event

const typeClass = computed(() => {
  if (props.node.type.includes('llm')) return 'type-llm'
  if (props.node.type.includes('tool')) return 'type-tool'
  return 'type-graph'
})

const hasChildren = computed(() => props.node.children && props.node.children.length > 0)
</script>

<template>
  <div class="tree-wrapper">
    <div 
      class="tree-node-content" 
      :class="{ 'has-error': node.status === 'error' }"
      @click="emit('toggle', node.id)"
    >
      <div 
        class="node-toggle" 
        :class="{ expanded: expanded }"
      >
        <ChevronRight :size="14" v-if="hasChildren" />
        <div v-else style="width:14px"></div>
      </div>
      
      <div class="node-type" :class="typeClass">{{ node.type }}</div>
      
      <div class="node-name" :title="node.id">
        {{ node.name || 'unknown' }}
      </div>
      
      <div class="node-meta">
        <span v-if="node.tokenUsage" class="meta-item tokens">
          💎 {{ node.tokenUsage.totalTokens }}
        </span>
        <span class="meta-item">⏱ {{ node.duration || '-' }}ms</span>
        <span class="meta-item">{{ new Date(node.startTime).toLocaleTimeString() }}</span>
        
        <router-link 
            v-if="isRoot" 
            :to="'/monitor/trace/' + node.id" 
            class="detail-link"
            @click.stop
        >
            🔍 详情
        </router-link>
      </div>
    </div>

    <!-- Details (Input/Output/Error) -->
    <div v-if="expanded && (node.input || node.output || node.error)" class="node-details">
      <div v-if="node.error" class="error-msg">❌ {{ node.error }}</div>
      <div v-if="node.input">
        <strong>Input:</strong>
        <pre>{{ JSON.stringify(node.input, null, 2) }}</pre>
      </div>
      <div v-if="node.output" style="margin-top:8px">
        <strong>Output:</strong>
        <pre>{{ JSON.stringify(node.output, null, 2) }}</pre>
      </div>
    </div>

    <!-- Children (Recursive) -->
    <div v-if="expanded && hasChildren" class="tree-children">
      <!-- Self-reference using component name explicitly handled by import in parent or defineOptions -->
      <TraceNode 
        v-for="child in node.children" 
        :key="child.id" 
        :node="child" 
        :expanded="false"
      />
    </div>
  </div>
</template>

<script lang="ts">
export default {
    name: 'TraceNode', // Necessary for recursion
}
</script>

<style scoped>
.tree-wrapper {
    font-family: 'SF Mono', monospace;
    font-size: 13px;
}

.tree-node-content {
    display: flex;
    align-items: center;
    padding: 8px 12px;
    cursor: pointer;
    transition: background 0.1s;
}

.tree-node-content:hover {
    background: var(--bg-tertiary); /* Fix variable */
}

.tree-node-content.has-error {
    border-left: 3px solid #f85149;
}

.node-toggle {
    display: flex;
    align-items: center;
    width: 20px;
    color: #8b949e;
    transition: transform 0.2s;
}
.node-toggle.expanded {
    transform: rotate(90deg);
}

.node-type {
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 10px;
    margin-right: 8px;
    text-transform: uppercase;
    font-weight: 700;
}
.type-graph { background: rgba(88, 166, 255, 0.15); color: #58a6ff; }
.type-llm { background: rgba(210, 153, 34, 0.15); color: #d29922; }
.type-tool { background: rgba(63, 185, 80, 0.15); color: #3fb950; }

.node-name {
    flex: 1;
    font-weight: 500;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}

.node-meta {
    display: flex;
    gap: 12px;
    color: #8b949e;
    font-size: 11px;
    align-items: center;
}

.detail-link {
    color: #58a6ff;
    text-decoration: none;
    padding: 2px 6px;
    border: 1px solid #58a6ff;
    border-radius: 4px;
    font-size: 10px;
}

.node-details {
    padding: 12px;
    background: #0d1117;
    border-top: 1px solid #30363d;
    border-bottom: 1px solid #30363d;
}

.tree-children {
    padding-left: 20px;
    border-left: 1px solid #30363d;
    margin-left: 10px;
}

.error-msg {
    color: #f85149;
    margin-bottom: 8px;
}

pre {
    background: #161b22;
    padding: 8px;
    border-radius: 4px;
    font-size: 12px;
    white-space: pre-wrap;
    margin: 4px 0 0 0;
}
</style>
