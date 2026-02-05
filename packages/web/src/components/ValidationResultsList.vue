<template>
  <div class="validation-results-list">
    <!-- 过滤器 -->
    <div class="filters">
      <div class="filter-group">
        <label>验证状态:</label>
        <div class="filter-buttons">
          <button
            v-for="status in statusFilters"
            :key="status.value"
            :class="['filter-btn', { active: selectedStatus === status.value }]"
            @click="selectedStatus = status.value"
          >
            <component :is="status.icon" :size="14" />
            {{ status.label }}
          </button>
        </div>
      </div>

      <!-- 统计信息 -->
      <div class="stats-summary">
        <div class="stat-item">
          <span class="stat-label">总文档:</span>
          <span class="stat-value">{{ documents.length }}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">验证通过:</span>
          <span class="stat-value success">{{ verifiedCount }}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">验证失败:</span>
          <span class="stat-value error">{{ failedCount }}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">通过率:</span>
          <span class="stat-value">{{ passRate }}%</span>
        </div>
      </div>
    </div>

    <!-- 文档列表 -->
    <div class="documents-list">
      <div v-if="loading" class="loading-state">
        <Loader :size="32" class="spinner" />
        <p>加载中...</p>
      </div>

      <div v-else-if="filteredDocuments.length === 0" class="empty-state">
        <FileSearch :size="48" />
        <p>暂无文档</p>
      </div>

      <div v-else class="document-items">
        <div
          v-for="doc in filteredDocuments"
          :key="doc.id"
          :class="['document-item', `status-${doc.verificationStatus}`]"
          @click="selectDocument(doc)"
        >
          <div class="doc-icon">
            <FileText :size="20" />
          </div>

          <div class="doc-info">
            <div class="doc-name">{{ doc.originalFilename }}</div>
            <div class="doc-meta">
              <span>{{ formatSize(doc.fileSize) }}</span>
              <span>{{ formatDate(doc.createdAt) }}</span>
            </div>
          </div>

          <div class="doc-status">
            <span :class="['status-badge', `status-${doc.verificationStatus}`]">
              <CheckCircle v-if="doc.verificationStatus === 'verified'" :size="14" />
              <XCircle v-else-if="doc.verificationStatus === 'failed'" :size="14" />
              <Clock v-else :size="14" />
              {{ getStatusText(doc.verificationStatus) }}
            </span>
          </div>

          <div v-if="doc.verificationResult" class="doc-validation">
            <div class="validation-score">
              <span class="score-label">验证得分:</span>
              <span class="score-value">{{ doc.verificationResult.score || 0 }}/{{ doc.verificationResult.total || 0 }}</span>
            </div>
          </div>

          <ChevronRight :size="18" class="doc-arrow" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CheckCircle, ChevronRight, Clock, FileSearch, FileText, Loader, XCircle } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { API_BASE } from '../config/api'

interface Document {
  id: string
  originalFilename: string
  fileSize: number
  createdAt: string
  verificationStatus: 'verified' | 'failed' | 'pending'
  verificationResult?: {
    score: number
    total: number
    checks: any[]
  }
}

interface Props {
  datasetId?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'select', document: Document): void
}>()

const documents = ref<Document[]>([])
const loading = ref(true)
const selectedStatus = ref<'all' | 'verified' | 'failed' | 'pending'>('all')

const statusFilters = [
  { value: 'all', label: '全部', icon: FileText },
  { value: 'verified', label: '已验证', icon: CheckCircle },
  { value: 'failed', label: '验证失败', icon: XCircle },
  { value: 'pending', label: '待验证', icon: Clock }
]

const filteredDocuments = computed(() => {
  if (selectedStatus.value === 'all') {
    return documents.value
  }
  return documents.value.filter(doc => doc.verificationStatus === selectedStatus.value)
})

const verifiedCount = computed(() => {
  return documents.value.filter(doc => doc.verificationStatus === 'verified').length
})

const failedCount = computed(() => {
  return documents.value.filter(doc => doc.verificationStatus === 'failed').length
})

const passRate = computed(() => {
  if (documents.value.length === 0) return 0
  return ((verifiedCount.value / documents.value.length) * 100).toFixed(1)
})

onMounted(async () => {
  await loadDocuments()
})

async function loadDocuments() {
  loading.value = true
  try {
    const url = props.datasetId
      ? `${API_BASE}/datasets/${props.datasetId}/documents`
      : `${API_BASE}/documents`

    const response = await fetch(url)
    const data = await response.json()

    if (data.success) {
      documents.value = data.data.documents || []
    }
  } catch (error) {
    console.error('加载文档失败:', error)
  } finally {
    loading.value = false
  }
}

function selectDocument(doc: Document) {
  emit('select', doc)
}

function getStatusText(status: string): string {
  const texts: Record<string, string> = {
    verified: '已验证',
    failed: '验证失败',
    pending: '待验证'
  }
  return texts[status] || status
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
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}
</script>

<style scoped>
.validation-results-list {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.filters {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1rem;
}

.filter-group {
  margin-bottom: 1rem;
}

.filter-group label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.filter-buttons {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.filter-btn {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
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

.stats-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.stat-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.stat-value.success {
  color: #10b981;
}

.stat-value.error {
  color: #ef4444;
}

.documents-list {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1rem;
}

.loading-state,
.empty-state {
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

.document-items {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.document-item {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.document-item:hover {
  border-color: var(--accent-blue);
  transform: translateX(4px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.doc-icon {
  color: var(--accent-blue);
  flex-shrink: 0;
}

.doc-info {
  flex: 1;
  min-width: 0;
}

.doc-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-bottom: 0.25rem;
}

.doc-meta {
  display: flex;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.doc-status {
  flex-shrink: 0;
}

.status-badge {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  border-radius: 6px;
  font-size: 0.8125rem;
  font-weight: 600;
}

.status-verified {
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.status-failed {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.status-pending {
  background: rgba(251, 191, 36, 0.1);
  color: #f59e0b;
}

.doc-validation {
  flex-shrink: 0;
}

.validation-score {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.125rem;
}

.score-label {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.score-value {
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--accent-blue);
  font-family: monospace;
}

.doc-arrow {
  color: var(--text-secondary);
  flex-shrink: 0;
}
</style>
