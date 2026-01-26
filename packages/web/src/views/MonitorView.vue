<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'

import TraceNode from '../components/TraceNode.vue'


const stats = ref<any>(null)
const traces = ref<any[]>([])
const loading = ref(true)
let pollTimer: any = null

const activeTab = ref('traces')

// Track expanded nodes
const expandedNodes = ref<Set<string>>(new Set())

const toggleNode = (nodeId: string) => {
  if (expandedNodes.value.has(nodeId)) {
    expandedNodes.value.delete(nodeId)
  } else {
    expandedNodes.value.add(nodeId)
  }
}

const isNodeExpanded = (nodeId: string) => {
  return expandedNodes.value.has(nodeId)
}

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

const maxTokens = computed(() => {
    if (!stats.value?.tokens?.dailyTrend.length) return 1
    return Math.max(...stats.value.tokens.dailyTrend.map((d: any) => d.tokens)) || 1
})
</script>

<template>
  <div class="monitor-container">
    <header class="header">
      <div class="header-left">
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
                <TraceNode 
                  :node="trace" 
                  :is-root="true" 
                  :expanded="isNodeExpanded(trace.id)" 
                  :expanded-nodes="expandedNodes"
                  @toggle="toggleNode" 
                />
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
  height: 100%; /* Changed from 100vh to 100% to fit in TabLayout */
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  color: var(--text-primary);
  overflow: hidden;
}

.header {
  padding: 1rem 1.5rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header h1 {
  color: var(--text-primary);
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

/* Remove back link styles as it will be removed */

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
  background: var(--bg-secondary);
  padding: 1.25rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.stat-card .label {
  font-size: 0.8rem;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
  font-weight: 500;
}

.stat-card .value {
  font-size: 1.75rem;
  font-weight: 600;
  color: var(--text-primary);
}

.stat-card .value.error { color: var(--accent-red); }

.panel {
  background: var(--bg-secondary);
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

.panel-header h2 {
  color: var(--text-primary);
  font-size: 1.1rem;
  font-weight: 600;
}

.tabs button {
  background: none;
  border: none;
  color: var(--text-secondary);
  padding: 0.5rem 1rem;
  cursor: pointer;
  border-radius: 6px;
  font-weight: 500;
  transition: all 0.2s;
}
.tabs button.active {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}
.tabs button:hover:not(.active) {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.05);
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
    background: var(--bg-primary);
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
    background: var(--bg-tertiary);
}

:deep(.tree-node-content.has-error) {
    border-left: 3px solid var(--accent-red);
}

:deep(.node-toggle) {
    display: flex;
    align-items: center;
    width: 20px;
    color: var(--text-secondary);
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
    color: var(--text-primary);
}

:deep(.node-meta) {
    display: flex;
    gap: 12px;
    color: var(--text-secondary);
    font-size: 11px;
    align-items: center;
}

:deep(.detail-link) {
    color: var(--accent-blue);
    text-decoration: none;
    padding: 2px 6px;
    border: 1px solid var(--accent-blue);
    border-radius: 4px;
    font-size: 10px;
}

:deep(.node-details) {
    padding: 12px;
    background: var(--bg-primary);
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
    background: var(--accent-blue);
    border-radius: 4px 4px 0 0;
    min-height: 4px;
    transition: height 0.3s;
    opacity: 0.7;
}
.chart-bar:hover { 
    opacity: 1;
    background: var(--accent-blue);
}

.loading-state {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--text-secondary);
    font-size: 1rem;
}

.empty-state {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2rem;
    color: var(--text-secondary);
    font-size: 0.9rem;
}
</style>
