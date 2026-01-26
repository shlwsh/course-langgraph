<script setup lang="ts">
import { ref } from 'vue'
import AgentFlowChart from './AgentFlowChart.vue'
import { 
  CheckCircle2, 
  Circle, 
  Loader2, 
  Wrench, 
  Box, 
  MessageSquare,
  ChevronRight,
  ChevronDown,
  Clock,
  Pin,
  PinOff,
  X,
  Workflow,
  History,
  Database
} from 'lucide-vue-next'

export interface TraceEvent {
  id: string
  type: 'node' | 'tool' | 'message' | 'tool_start' | 'tool_end' | 'custom_event' | 'http_request' | 'http_response' | 'llm_call' | 'db_query'
  name: string
  status: 'running' | 'completed' | 'error' | 'pending'
  timestamp: string
  duration?: number
  input?: any
  output?: any
  data?: any
  metadata?: {
    method?: string
    url?: string
    statusCode?: number
    model?: string
    tokens?: number
    sql?: string
    [key: string]: any
  }
}

const props = defineProps<{
  events: TraceEvent[]
  nodeStatuses: any[]
  totalDuration?: number
  pinned?: boolean
}>()

const activeTab = ref<'flow' | 'trace'>('trace') // 默认显示链路追踪
const expandedEvents = ref<Set<string>>(new Set())

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'update:pinned', value: boolean): void
}>()


const toggleExpand = (id: string) => {
  if (expandedEvents.value.has(id)) {
    expandedEvents.value.delete(id)
  } else {
    expandedEvents.value.add(id)
  }
}

const togglePin = () => {
  emit('update:pinned', !props.pinned)
}

const formatTime = (isoString: string) => {
  return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

const getEventIcon = (type: TraceEvent['type']) => {
  switch (type) {
    case 'tool': 
    case 'tool_start':
    case 'tool_end':
        return Wrench
    case 'message': return MessageSquare
    case 'custom_event': return Database
    case 'http_request':
    case 'http_response':
        return Box
    case 'llm_call': return MessageSquare
    case 'db_query': return Database
    default: return Box
  }
}

const getStatusColor = (status: TraceEvent['status']) => {
  switch (status) {
    case 'running': return 'var(--primary)'
    case 'completed': return 'var(--accent)'
    case 'error': return '#ef4444'
    default: return 'var(--text-dim)'
  }
}
</script>

<template>
  <div class="trace-timeline" :class="{ 'is-pinned': pinned }">
    <div class="timeline-header">
      <div class="header-left">
        <div class="tabs">
          <button 
            class="tab-btn" 
            :class="{ active: activeTab === 'flow' }" 
            @click="activeTab = 'flow'"
          >
            <Workflow :size="14" />
            执行流
          </button>
          <button 
            class="tab-btn" 
            :class="{ active: activeTab === 'trace' }" 
            @click="activeTab = 'trace'"
          >
            <History :size="14" />
            链路
          </button>
        </div>
      </div>
      <div class="header-actions">
        <button class="action-btn" @click="togglePin" :title="pinned ? '取消固定' : '固定面板'">
          <Pin v-if="!pinned" :size="16" />
          <PinOff v-else :size="16" />
        </button>
        <button class="action-btn" @click="$emit('close')" title="隐藏面板">
          <X :size="16" />
        </button>
      </div>
    </div>

    <div class="tab-content">
      <!-- 页签1: 执行流 (思考过程) -->
      <div v-if="activeTab === 'flow'" class="flow-tab">
        <div class="flow-header">
          <span>Agent 思考过程</span>
          <span v-if="totalDuration" class="duration-tag">{{ totalDuration }}ms</span>
        </div>
        <div class="flow-body">
          <AgentFlowChart :nodes="nodeStatuses" />
        </div>
      </div>

      <!-- 页签2: 链路追踪 -->
      <div v-if="activeTab === 'trace'" class="trace-tab">
      <div v-if="events.length === 0" class="empty-state">
        <Clock :size="20" class="icon" />
        <span>等待任务执行...</span>
      </div>

      <div 
        v-for="(event, index) in events" 
        :key="event.id || index"
        class="event-item"
        :class="{ expanded: expandedEvents.has(event.id), [event.status]: true }"
      >
        <div class="event-main" @click="toggleExpand(event.id)">
          <div class="event-line-container">
            <div class="event-dot" :style="{ background: getStatusColor(event.status) }">
              <Loader2 v-if="event.status === 'running'" :size="12" class="spin" />
              <CheckCircle2 v-else-if="event.status === 'completed'" :size="12" />
              <Database v-else-if="event.type === 'custom_event'" :size="12" />
              <Circle v-else :size="12" />
            </div>
            <div v-if="index < events.length - 1" class="event-line"></div>
          </div>

          <div class="event-content">
            <div class="event-info">
              <div class="event-name-row">
                <component :is="getEventIcon(event.type)" :size="14" class="type-icon" />
                <span class="event-name">{{ event.name }}</span>
                <span v-if="event.metadata?.tokens" class="token-badge">
                  {{ event.metadata.tokens }} tokens
                </span>
                <span v-if="event.duration" class="event-duration">{{ event.duration }}ms</span>
              </div>
              <div class="event-meta">
                <span class="event-time">{{ formatTime(event.timestamp) }}</span>
                <span class="event-status-tag" :style="{ color: getStatusColor(event.status) }">
                  {{ event.status === 'running' ? '运行中' : event.status === 'completed' ? '已完成' : '空闲' }}
                </span>
              </div>
            </div>
            
            <div class="expand-toggle">
              <ChevronDown v-if="expandedEvents.has(event.id)" :size="16" />
              <ChevronRight v-else :size="16" />
            </div>
          </div>
        </div>

        <transition name="fade">
          <div v-if="expandedEvents.has(event.id)" class="event-details">
            <div v-if="event.metadata" class="detail-section">
              <label>元数据</label>
              <div class="metadata-grid">
                <div v-if="event.metadata.method" class="metadata-item">
                  <span class="meta-key">Method:</span>
                  <span class="meta-value">{{ event.metadata.method }}</span>
                </div>
                <div v-if="event.metadata.url" class="metadata-item">
                  <span class="meta-key">URL:</span>
                  <span class="meta-value">{{ event.metadata.url }}</span>
                </div>
                <div v-if="event.metadata.statusCode" class="metadata-item">
                  <span class="meta-key">Status:</span>
                  <span class="meta-value">{{ event.metadata.statusCode }}</span>
                </div>
                <div v-if="event.metadata.model" class="metadata-item">
                  <span class="meta-key">模型:</span>
                  <span class="meta-value">{{ event.metadata.model }}</span>
                </div>
                <div v-if="event.metadata.tokens" class="metadata-item">
                  <span class="meta-key">总 Tokens:</span>
                  <span class="meta-value">{{ event.metadata.tokens }}</span>
                </div>
                <div v-if="event.metadata.promptTokens" class="metadata-item">
                  <span class="meta-key">输入 Tokens:</span>
                  <span class="meta-value">{{ event.metadata.promptTokens }}</span>
                </div>
                <div v-if="event.metadata.completionTokens" class="metadata-item">
                  <span class="meta-key">输出 Tokens:</span>
                  <span class="meta-value">{{ event.metadata.completionTokens }}</span>
                </div>
                <div v-if="event.metadata.sql" class="metadata-item full-width">
                  <span class="meta-key">SQL:</span>
                  <pre class="sql-code">{{ event.metadata.sql }}</pre>
                </div>
              </div>
            </div>
            <div v-if="event.input" class="detail-section">
              <label>输入 / 参数</label>
              <pre>{{ typeof event.input === 'string' ? event.input : JSON.stringify(event.input, null, 2) }}</pre>
            </div>
            <div v-if="event.output" class="detail-section">
              <label>输出 / 结果</label>
              <pre>{{ typeof event.output === 'string' ? event.output : JSON.stringify(event.output, null, 2) }}</pre>
            </div>
            <div v-if="event.type === 'custom_event' && event.data" class="detail-section">
                <label>详细信息</label>
                <pre>{{ typeof event.data === 'string' ? event.data : JSON.stringify(event.data, null, 2) }}</pre>
            </div>
          </div>
        </transition>
      </div>
    </div>
  </div>
</div>
</template>

<style scoped>
.trace-timeline {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 40px);
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(12px);
  border: 1px solid var(--border);
  width: 400px;
  position: fixed;
  right: 20px;
  top: 20px;
  border-radius: 16px;
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.1);
  z-index: 100;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.trace-timeline.is-pinned {
  position: static;
  height: 100%;
  width: 450px;
  flex-shrink: 0;
  border-radius: 0;
  border-top: none;
  border-bottom: none;
  border-right: none;
  box-shadow: none;
  background: var(--surface);
}

.timeline-header {
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--surface-2);
}

.tabs {
  display: flex;
  gap: 4px;
  background: var(--bg);
  padding: 2px;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: none;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-dim);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.tab-btn.active {
  background: var(--primary);
  color: white;
}

.tab-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.flow-tab {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.flow-header {
  padding: 1rem;
  font-size: 0.85rem;
  color: var(--text-dim);
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid var(--border);
}

.duration-tag {
  background: var(--primary-dim);
  color: var(--primary);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: monospace;
}

.flow-body {
  padding: 1rem;
  overflow-y: auto;
}

.trace-tab {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
}

.events-container {
  padding: 1rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-actions {
  display: flex;
  gap: 0.25rem;
}

.action-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--text-dim);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.action-btn:hover {
  background: var(--surface-2);
  color: var(--text);
}

.timeline-header .title {
  font-weight: 600;
  font-size: 0.9rem;
  color: var(--text);
}

.timeline-header .count {
  font-size: 0.75rem;
  color: var(--text-dim);
  background: var(--surface-2);
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
}

.events-container {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 1rem;
  color: var(--text-dim);
  gap: 0.75rem;
  font-size: 0.85rem;
}

.empty-state .icon {
  opacity: 0.5;
}

.event-item {
  display: flex;
  flex-direction: column;
}

.event-main {
  display: flex;
  gap: 0.75rem;
  cursor: pointer;
  padding: 0.5rem 0;
  border-radius: 6px;
  transition: background 0.15s;
}

.event-main:hover {
  background: var(--surface-2);
}

.event-line-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 20px;
}

.event-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  z-index: 2;
  flex-shrink: 0;
}

.event-line {
  flex: 1;
  width: 2px;
  background: var(--border);
  margin: 4px 0;
}

.event-content {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-right: 0.5rem;
}

.event-info {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.event-name-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.type-icon {
  color: var(--text-dim);
}

.event-name {
  font-size: 0.825rem;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.event-duration {
  font-size: 0.7rem;
  color: var(--text-dim);
  background: var(--bg);
  padding: 0 0.3rem;
  border-radius: 3px;
  font-family: monospace;
}

.token-badge {
  font-size: 0.7rem;
  color: var(--accent-blue);
  background: rgba(59, 130, 246, 0.1);
  padding: 0 0.4rem;
  border-radius: 3px;
  font-family: monospace;
  font-weight: 500;
}

.event-meta {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.event-time {
  font-size: 0.7rem;
  color: var(--text-dim);
}

.event-status-tag {
  font-size: 0.7rem;
  font-weight: 500;
}

.expand-toggle {
  color: var(--text-dim);
}

.event-details {
  margin-left: 28px;
  padding: 0.75rem;
  background: var(--bg);
  border-radius: 8px;
  border: 1px solid var(--border);
  margin-bottom: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.detail-section label {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--text-dim);
  text-transform: uppercase;
  margin-bottom: 0.4rem;
  display: block;
}

.detail-section pre {
  margin: 0;
  padding: 0.5rem;
  font-size: 0.7rem;
  background: var(--surface-2);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 150px;
  overflow-y: auto;
}

.metadata-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.5rem;
}

.metadata-item {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  font-size: 0.75rem;
}

.metadata-item.full-width {
  grid-column: 1 / -1;
  flex-direction: column;
}

.meta-key {
  font-weight: 600;
  color: var(--text-secondary);
  min-width: 60px;
}

.meta-value {
  color: var(--text-primary);
  word-break: break-all;
}

.sql-code {
  margin-top: 0.25rem;
  padding: 0.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.7rem;
  font-family: 'SF Mono', monospace;
  white-space: pre-wrap;
  word-break: break-all;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.fade-enter-active, .fade-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}

.fade-enter-from, .fade-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

/* 滚动条自定义 */
.events-container::-webkit-scrollbar {
  width: 4px;
}
.events-container::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 2px;
}
</style>
