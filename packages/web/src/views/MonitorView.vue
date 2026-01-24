<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { 
  Activity, 
  Clock, 
  AlertCircle, 
  Database,
  Search,
  ChevronRight,
  ChevronDown,
  Box,
  Bot,
  Wrench
} from 'lucide-vue-next'

const router = useRouter()
const stats = ref<any>(null)
const traces = ref<any[]>([])
const loading = ref(true)
let pollTimer: any = null

const activeTab = ref('traces')

// Fetch data logic
const fetchData = async () => {
  try {
    const [overviewRes, tracesRes] = await Promise.all([
      fetch('/api/monitor/overview'),
      fetch('/api/monitor/traces?limit=50')
    ])
    
    const overviewData = await overviewRes.json()
    const tracesData = await tracesRes.json()

    if (overviewData.status === 'success') {
      stats.value = overviewData.data
    }
    if (tracesData.status === 'success') {
      traces.value = tracesData.data.traces
    }
  } catch (e) {
    console.error('Failed to fetch monitor data', e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchData()
  pollTimer = setInterval(fetchData, 5000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})

const formatDate = (ts: string) => new Date(ts).toLocaleString()
const formatTime = (ts: string) => new Date(ts).toLocaleTimeString()

// Recursive Tree Node Component
const TraceNode = {
  name: 'TraceNode',
  props: ['node', 'isRoot'],
  setup(props: any) {
    const expanded = ref(props.isRoot)
    const toggle = () => expanded.value = !expanded.value
    
    const typeClass = computed(() => {
      if (props.node.type.includes('llm')) return 'type-llm'
      if (props.node.type.includes('tool')) return 'type-tool'
      return 'type-graph'
    })

    const icon = computed(() => {
      if (props.node.type.includes('llm')) return Bot
      if (props.node.type.includes('tool')) return Wrench
      return Box
    })

    const hasChildren = computed(() => props.node.children && props.node.children.length > 0)

    return { expanded, toggle, typeClass, icon, hasChildren }
  },
  template: `
    <div class="tree-wrapper">
      <div class="tree-node-content" :class="[{ 'has-error': node.status === 'error' }]" @click="toggle">
        <div class="node-toggle" :class="{ expanded }">
          <component :is="hasChildren ? 'ChevronRight' : 'Box'" size="14" v-if="hasChildren" />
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

      <!-- Children -->
      <div v-if="expanded && hasChildren" class="tree-children">
        <params-recursive-node 
          v-for="child in node.children" 
          :key="child.id" 
          :node="child" 
        />
      </div>
    </div>
  `
}

// Token Chart Bar Component
const TokenBar = (props: { data: any, max: number }) => {
    const height = (props.data.tokens / props.max * 150) + 20
    return `<div class="chart-bar" style="height:${height}px" title="${props.data.date}: ${props.data.tokens}"></div>`
}

const maxTokens = computed(() => {
    if (!stats.value?.tokens?.dailyTrend.length) return 1
    return Math.max(...stats.value.tokens.dailyTrend.map((d: any) => d.tokens)) || 1
})
</script>

<script lang="ts">
// Need to register recursive component for self-reference
import { defineComponent } from 'vue'
export default defineComponent({
  components: {
    ParamsRecursiveNode: {
      props: ['node'],
      template: `
        <div class="tree-node">
            <!-- Re-use the setup logic by composition or duplicate slightly for simplicity in this inline demo -->
            <!-- For proper recursive components in SFC, we usually use a separate file. 
                 Since we are putting everything in one file for quick migration, 
                 let's use a simpler recursive approach: simple v-if/v-for loop won't work easily for infinite depth without component recursion.
                 Let's assume we use the logical component above called TraceNode.
            -->
            <TraceNode :node="node" :is-root="false" />
        </div>
      `
    }
  }
})
</script>

<template>
  <div class="monitor-container">
    <header class="header">
      <div class="header-left">
        <router-link to="/" class="back-link">← Chat</router-link>
        <h1>🔍 Monitor Dashboard</h1>
      </div>
      <div class="status-dot"></div>
    </header>

    <div class="content" v-if="!loading && stats">
      <!-- Stats Grid -->
      <div class="stats-grid">
        <div class="stat-card">
          <div class="label">Total Runs</div>
          <div class="value">{{ stats.summary.totalRuns }}</div>
        </div>
        <div class="stat-card">
          <div class="label">Total Tokens</div>
          <div class="value">{{ stats.summary.totalTokens.toLocaleString() }}</div>
        </div>
        <div class="stat-card">
          <div class="label">Avg Latency</div>
          <div class="value">{{ stats.summary.avgLatency }}ms</div>
        </div>
        <div class="stat-card">
          <div class="label">Total Errors</div>
          <div class="value error">{{ stats.summary.totalErrors }}</div>
        </div>
      </div>

      <!-- Main Panel -->
      <div class="panel">
        <div class="panel-header">
          <h2>Recent Traces</h2>
          <div class="tabs">
            <button 
              v-for="tab in ['traces', 'tokens']" 
              :key="tab"
              :class="{ active: activeTab === tab }"
              @click="activeTab = tab"
            >
              {{ tab.charAt(0).toUpperCase() + tab.slice(1) }}
            </button>
          </div>
        </div>

        <div class="panel-content">
            <!-- Trace List -->
            <ul v-if="activeTab === 'traces'" class="trace-list">
              <li v-for="trace in traces" :key="trace.id" class="trace-group">
                <TraceNode :node="trace" :is-root="true" />
              </li>
              <div v-if="traces.length === 0" class="empty-state">No traces found</div>
            </ul>

            <!-- Token Chart -->
            <div v-if="activeTab === 'tokens'" class="chart-container">
                <div v-if="stats.tokens.dailyTrend.length === 0" class="empty-state">No token data</div>
                <div v-else class="bars-wrapper">
                    <div 
                        v-for="d in stats.tokens.dailyTrend" 
                        :key="d.date"
                        class="chart-bar"
                        :style="{ 
                            height: ((d.tokens / maxTokens * 180) + 20) + 'px',
                            width: stats.tokens.dailyTrend.length > 1 ? '100%' : '60px',
                            flex: stats.tokens.dailyTrend.length > 1 ? 1 : 'none'
                        }"
                        :title="d.date + ': ' + d.tokens"
                    ></div>
                </div>
            </div>
        </div>
      </div>
    </div>
    
    <div v-else class="loading-state">
      Loading monitor data...
    </div>
  </div>
</template>

<style scoped>
.monitor-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
  overflow: hidden;
}

.header {
  padding: 1rem 1.5rem;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.back-link {
  color: var(--text-dim);
  text-decoration: none;
  font-size: 0.9rem;
}
.back-link:hover { color: var(--primary); }

.content {
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
}

.stat-card {
  background: var(--surface);
  padding: 1.25rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.stat-card .label {
  font-size: 0.8rem;
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
}

.stat-card .value {
  font-size: 1.75rem;
  font-weight: 600;
}

.stat-card .value.error { color: var(--accent-red); }

.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.panel-header {
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.tabs button {
  background: none;
  border: none;
  color: var(--text-dim);
  padding: 0.5rem 1rem;
  cursor: pointer;
  border-radius: 6px;
}
.tabs button.active {
  background: var(--surface-2);
  color: var(--text);
}

.panel-content {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
}

.trace-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.trace-group {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 6px;
    overflow: hidden;
}

/* Tree Styles */
:deep(.tree-wrapper) {
    font-family: 'SF Mono', monospace;
    font-size: 13px;
}

:deep(.tree-node-content) {
    display: flex;
    align-items: center;
    padding: 8px 12px;
    cursor: pointer;
    transition: background 0.1s;
}

:deep(.tree-node-content:hover) {
    background: var(--surface-2);
}

:deep(.tree-node-content.has-error) {
    border-left: 3px solid var(--accent-red);
}

:deep(.node-toggle) {
    display: flex;
    align-items: center;
    width: 20px;
    color: var(--text-dim);
    transition: transform 0.2s;
}
:deep(.node-toggle.expanded) {
    transform: rotate(90deg);
}

:deep(.node-type) {
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 10px;
    margin-right: 8px;
    text-transform: uppercase;
    font-weight: 700;
}
:deep(.type-graph) { background: rgba(88, 166, 255, 0.15); color: var(--accent-blue); }
:deep(.type-llm) { background: rgba(210, 153, 34, 0.15); color: var(--accent-orange); }
:deep(.type-tool) { background: rgba(63, 185, 80, 0.15); color: var(--accent-green); }

:deep(.node-name) {
    flex: 1;
    font-weight: 500;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}

:deep(.node-meta) {
    display: flex;
    gap: 12px;
    color: var(--text-dim);
    font-size: 11px;
    align-items: center;
}

:deep(.detail-link) {
    color: var(--primary);
    text-decoration: none;
    padding: 2px 6px;
    border: 1px solid var(--primary);
    border-radius: 4px;
    font-size: 10px;
}

:deep(.node-details) {
    padding: 12px;
    background: #0d1117;
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
}

:deep(.tree-children) {
    padding-left: 20px;
    border-left: 1px solid var(--border);
    margin-left: 10px;
}

/* Charts */
.chart-container {
    height: 300px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding-bottom: 20px;
}
.bars-wrapper {
    display: flex;
    align-items: flex-end;
    gap: 4px;
    width: 100%;
    height: 100%;
}
.chart-bar {
    background: var(--primary);
    border-radius: 4px 4px 0 0;
    min-height: 4px;
    transition: height 0.3s;
    opacity: 0.8;
}
.chart-bar:hover { opacity: 1; }

.loading-state {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100vh;
    color: var(--text-dim);
}
</style>
