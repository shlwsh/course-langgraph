<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'

defineOptions({
  name: 'TraceNode'
})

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
  expandedNodes?: Set<string>
  isRoot?: boolean
}>()

const emit = defineEmits<{
  toggle: [nodeId: string]
}>()

const typeClass = computed(() => {
  if (props.node.type.includes('llm')) return 'type-llm'
  if (props.node.type.includes('tool')) return 'type-tool'
  return 'type-graph'
})

const hasChildren = computed(() => props.node.children && props.node.children.length > 0)

const isChildExpanded = (childId: string) => {
  return props.expandedNodes?.has(childId) || false
}

const handleToggle = () => {
  emit('toggle', props.node.id)
}
</script>

<template>
  <div class="tree-wrapper">
    <div 
      class="tree-node-content" 
      :class="{ 'has-error': node.status === 'error' }"
      @click="handleToggle"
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
      <TraceNode 
        v-for="child in node.children" 
        :key="child.id" 
        :node="child" 
        :expanded="isChildExpanded(child.id)"
        :expanded-nodes="expandedNodes"
        @toggle="(id) => emit('toggle', id)"
      />
    </div>
  </div>
</template>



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
    background: var(--bg-tertiary);
}

.tree-node-content.has-error {
    border-left: 3px solid var(--accent-red);
}

.node-toggle {
    display: flex;
    align-items: center;
    width: 20px;
    color: var(--text-secondary);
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
.type-graph { background: rgba(88, 166, 255, 0.15); color: var(--accent-blue); }
.type-llm { background: rgba(210, 153, 34, 0.15); color: var(--accent-orange); }
.type-tool { background: rgba(63, 185, 80, 0.15); color: var(--accent-green); }

.node-name {
    flex: 1;
    font-weight: 500;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--text-primary);
}

.node-meta {
    display: flex;
    gap: 12px;
    color: var(--text-secondary);
    font-size: 11px;
    align-items: center;
}

.detail-link {
    color: var(--accent-blue);
    text-decoration: none;
    padding: 2px 6px;
    border: 1px solid var(--accent-blue);
    border-radius: 4px;
    font-size: 10px;
    transition: all 0.2s;
}

.detail-link:hover {
    background: var(--accent-blue);
    color: var(--bg-primary);
}

.node-details {
    padding: 12px;
    background: var(--bg-primary);
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
}

.tree-children {
    padding-left: 20px;
    border-left: 1px solid var(--border);
    margin-left: 10px;
}

.error-msg {
    color: var(--accent-red);
    margin-bottom: 8px;
    font-weight: 500;
}

pre {
    background: var(--bg-secondary);
    padding: 8px;
    border-radius: 4px;
    font-size: 12px;
    white-space: pre-wrap;
    margin: 4px 0 0 0;
    color: var(--text-primary);
    border: 1px solid var(--border);
}

strong {
    color: var(--text-primary);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
}
</style>
