<template>
  <div class="document-details">
    <div v-if="loading" class="loading-state">
      <Loader :size="32" class="spinner" />
      <p>加载中...</p>
    </div>

    <div v-else-if="error" class="error-state">
      <AlertCircle :size="48" />
      <p>{{ error }}</p>
    </div>

    <div v-else-if="document" class="details-content">
      <!-- 文档元数据 -->
      <div class="metadata-section">
        <h3 class="section-title">
          <FileText :size="20" />
          文档元数据
        </h3>
        <div class="metadata-grid">
          <div class="metadata-item">
            <span class="label">文件名:</span>
            <span class="value">{{ document.originalFilename }}</span>
          </div>
          <div class="metadata-item">
            <span class="label">文件类型:</span>
            <span class="value">{{ document.fileType }}</span>
          </div>
          <div class="metadata-item">
            <span class="label">文件大小:</span>
            <span class="value">{{ formatSize(document.fileSize) }}</span>
          </div>
          <div class="metadata-item">
            <span class="label">处理状态:</span>
            <span :class="['status-badge', `status-${document.processingStatus}`]">
              {{ statusText[document.processingStatus] }}
            </span>
          </div>
          <div class="metadata-item">
            <span class="label">上传时间:</span>
            <span class="value">{{ formatDate(document.createdAt) }}</span>
          </div>
          <div v-if="document.processedAt" class="metadata-item">
            <span class="label">处理完成:</span>
            <span class="value">{{ formatDate(document.processedAt) }}</span>
          </div>
          <div v-if="document.chunkCount" class="metadata-item">
            <span class="label">分片数量:</span>
            <span class="value">{{ document.chunkCount }}</span>
          </div>
          <div v-if="document.embeddingCount" class="metadata-item">
            <span class="label">向量数量:</span>
            <span class="value">{{ document.embeddingCount }}</span>
          </div>
        </div>
      </div>

      <!-- 处理日志 -->
      <div class="logs-section">
        <div class="section-header">
          <h3 class="section-title">
            <Activity :size="20" />
            处理日志
          </h3>
          <div class="log-filters">
            <button
              v-for="level in logLevels"
              :key="level"
              :class="['filter-btn', { active: selectedLogLevel === level }]"
              @click="selectedLogLevel = level"
            >
              {{ level }}
            </button>
          </div>
        </div>
        <div class="logs-list">
          <div
            v-for="(log, index) in filteredLogs"
            :key="index"
            :class="['log-item', `log-${log.level}`]"
          >
            <span class="log-time">{{ formatTime(log.timestamp) }}</span>
            <span class="log-level">{{ log.level }}</span>
            <span class="log-message">{{ log.message }}</span>
          </div>
          <div v-if="filteredLogs.length === 0" class="empty-logs">
            暂无日志
          </div>
        </div>
      </div>

      <!-- 分片预览 -->
      <div class="chunks-section">
        <div class="section-header">
          <h3 class="section-title">
            <Grid :size="20" />
            分片预览
          </h3>
          <span class="chunk-count">共 {{ chunks.length }} 个分片</span>
        </div>
        <div class="chunks-list">
          <div
            v-for="(chunk, index) in chunks"
            :key="chunk.id"
            class="chunk-item"
          >
            <div class="chunk-header">
              <span class="chunk-index">#{{ index + 1 }}</span>
              <span v-if="chunk.pageReferences?.length" class="chunk-pages">
                页面: {{ chunk.pageReferences.join(', ') }}
              </span>
            </div>
            <div class="chunk-content">{{ chunk.content }}</div>
            <div v-if="chunk.metadata" class="chunk-metadata">
              <span v-if="chunk.metadata.chunkType" class="meta-tag">
                类型: {{ chunk.metadata.chunkType }}
              </span>
              <span v-if="chunk.metadata.semanticTags?.length" class="meta-tag">
                标签: {{ chunk.metadata.semanticTags.join(', ') }}
              </span>
            </div>
          </div>
          <div v-if="chunks.length === 0" class="empty-chunks">
            暂无分片数据
          </div>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="actions-section">
        <button @click="downloadOriginal" class="btn-action">
          <Download :size="16" />
          下载原始文件
        </button>
        <button v-if="hasMarkdown" @click="downloadMarkdown" class="btn-action">
          <FileText :size="16" />
          下载 Markdown
        </button>
        <button @click="reprocess" class="btn-action btn-primary">
          <RefreshCw :size="16" />
          重新处理
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Activity, AlertCircle, Download, FileText, Grid, Loader, RefreshCw } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { API_BASE } from '../config/api';

interface Props {
  documentId: string
}

const props = defineProps<Props>()

const document = ref<any>(null)
const chunks = ref<any[]>([])
const logs = ref<any[]>([])
const loading = ref(true)
const error = ref('')
const selectedLogLevel = ref('all')

const logLevels = ['all', 'debug', 'info', 'warn', 'error']

const statusText: Record<string, string> = {
  pending: '待处理',
  processing: '处理中',
  completed: '已完成',
  failed: '失败',
}

const hasMarkdown = computed(() => {
  return document.value?.processingStatus === 'completed'
})

const filteredLogs = computed(() => {
  if (selectedLogLevel.value === 'all') {
    return logs.value
  }
  return logs.value.filter(log => log.level === selectedLogLevel.value)
})

onMounted(async () => {
  await loadDocument()
  await loadChunks()
  await loadLogs()
})

async function loadDocument() {
  try {
    const response = await fetch(`${API_BASE}/documents/${props.documentId}`)
    const data = await response.json()
    if (data.success) {
      document.value = data.data
    } else {
      error.value = data.error || '加载文档失败'
    }
  } catch (err: any) {
    error.value = err.message || '加载文档失败'
  } finally {
    loading.value = false
  }
}

async function loadChunks() {
  try {
    const response = await fetch(`${API_BASE}/documents/${props.documentId}/chunks`)
    const data = await response.json()
    if (data.success) {
      chunks.value = data.data.chunks || []
    }
  } catch (err) {
    console.error('加载分片失败:', err)
  }
}

async function loadLogs() {
  try {
    const response = await fetch(`${API_BASE}/documents/${props.documentId}/logs`)
    const data = await response.json()
    if (data.success) {
      logs.value = data.data.logs || []
    }
  } catch (err) {
    console.error('加载日志失败:', err)
  }
}

async function downloadOriginal() {
  window.open(`${API_BASE}/documents/${props.documentId}/download`, '_blank')
}

async function downloadMarkdown() {
  window.open(`${API_BASE}/documents/${props.documentId}/markdown`, '_blank')
}

async function reprocess() {
  if (!confirm('确定要重新处理这个文档吗？')) return

  try {
    const response = await fetch(`${API_BASE}/documents/${props.documentId}/reprocess`, {
      method: 'POST'
    })
    const data = await response.json()
    if (data.success) {
      alert('重新处理已启动')
      await loadDocument()
    } else {
      alert('重新处理失败: ' + data.error)
    }
  } catch (err: any) {
    alert('重新处理失败: ' + err.message)
  }
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i]
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp)
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
</script>

<style scoped>
.document-details {
  height: 100%;
  overflow-y: auto;
}

.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.details-content {
  padding: 1.5rem;
}

.metadata-section,
.logs-section,
.chunks-section {
  margin-bottom: 2rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1.5rem;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1rem 0;
}

.metadata-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1rem;
}

.metadata-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
}

.value {
  font-size: 0.875rem;
  color: var(--text-primary);
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.625rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  width: fit-content;
}

.status-pending {
  background: rgba(251, 191, 36, 0.1);
  color: #f59e0b;
}

.status-processing {
  background: rgba(59, 130, 246, 0.1);
  color: #3b82f6;
}

.status-completed {
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.status-failed {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.log-filters {
  display: flex;
  gap: 0.5rem;
}

.filter-btn {
  padding: 0.375rem 0.75rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  text-transform: uppercase;
}

.filter-btn:hover {
  border-color: var(--accent-blue);
  color: var(--text-primary);
}

.filter-btn.active {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.logs-list {
  max-height: 400px;
  overflow-y: auto;
}

.log-item {
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem;
  border-bottom: 1px solid var(--border);
  font-size: 0.8125rem;
}

.log-time {
  color: var(--text-secondary);
  font-family: monospace;
  min-width: 80px;
}

.log-level {
  font-weight: 600;
  text-transform: uppercase;
  min-width: 50px;
}

.log-debug .log-level {
  color: #6b7280;
}

.log-info .log-level {
  color: #3b82f6;
}

.log-warn .log-level {
  color: #f59e0b;
}

.log-error .log-level {
  color: #ef4444;
}

.log-message {
  color: var(--text-primary);
  flex: 1;
}

.empty-logs {
  text-align: center;
  padding: 2rem;
  color: var(--text-secondary);
}

.chunk-count {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.chunks-list {
  max-height: 500px;
  overflow-y: auto;
}

.chunk-item {
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  margin-bottom: 0.75rem;
  border: 1px solid var(--border);
}

.chunk-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.chunk-index {
  font-weight: 600;
  color: var(--accent-blue);
  font-size: 0.875rem;
}

.chunk-pages {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.chunk-content {
  font-size: 0.875rem;
  color: var(--text-primary);
  line-height: 1.6;
  margin-bottom: 0.5rem;
}

.chunk-metadata {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.meta-tag {
  padding: 0.25rem 0.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.empty-chunks {
  text-align: center;
  padding: 2rem;
  color: var(--text-secondary);
}

.actions-section {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.btn-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-action:hover {
  border-color: var(--accent-blue);
  transform: translateY(-1px);
}

.btn-action.btn-primary {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.btn-action.btn-primary:hover {
  background: #4a8fd9;
}
</style>
