<template>
  <div class="validation-report">
    <div v-if="loading" class="loading-state">
      <Loader :size="32" class="spinner" />
      <p>加载验证报告...</p>
    </div>

    <div v-else-if="!report" class="empty-state">
      <AlertCircle :size="48" />
      <p>暂无验证报告</p>
    </div>

    <div v-else class="report-content">
      <!-- 总体状态 -->
      <div class="report-header">
        <div class="header-icon" :class="`status-${report.status}`">
          <CheckCircle v-if="report.status === 'passed'" :size="32" />
          <XCircle v-else :size="32" />
        </div>
        <div class="header-info">
          <h3>{{ report.status === 'passed' ? '验证通过' : '验证失败' }}</h3>
          <p>{{ report.message || '文档处理验证完成' }}</p>
        </div>
        <div class="header-score">
          <span class="score-value">{{ report.score }}</span>
          <span class="score-total">/{{ report.total }}</span>
        </div>
      </div>

      <!-- 验证项列表 -->
      <div class="checks-section">
        <h4>验证项详情</h4>
        <div class="checks-list">
          <div
            v-for="(check, index) in report.checks"
            :key="index"
            :class="['check-item', `check-${check.status}`]"
          >
            <div class="check-header">
              <div class="check-icon">
                <CheckCircle v-if="check.status === 'passed'" :size="18" />
                <XCircle v-else-if="check.status === 'failed'" :size="18" />
                <AlertCircle v-else :size="18" />
              </div>
              <div class="check-info">
                <span class="check-name">{{ check.name }}</span>
                <span class="check-description">{{ check.description }}</span>
              </div>
              <span :class="['check-status', `status-${check.status}`]">
                {{ getStatusText(check.status) }}
              </span>
            </div>

            <div v-if="check.details" class="check-details">
              <div v-for="(value, key) in check.details" :key="key" class="detail-item">
                <span class="detail-label">{{ formatKey(key) }}:</span>
                <span class="detail-value">{{ formatValue(value) }}</span>
              </div>
            </div>

            <div v-if="check.error" class="check-error">
              <AlertCircle :size="14" />
              <span>{{ check.error }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 文档统计 -->
      <div class="stats-section">
        <h4>文档处理统计</h4>
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon">
              <FileText :size="20" />
            </div>
            <div class="stat-info">
              <span class="stat-label">总页数</span>
              <span class="stat-value">{{ report.statistics?.totalPages || 0 }}</span>
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">
              <Grid :size="20" />
            </div>
            <div class="stat-info">
              <span class="stat-label">分片数量</span>
              <span class="stat-value">{{ report.statistics?.chunkCount || 0 }}</span>
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">
              <Zap :size="20" />
            </div>
            <div class="stat-info">
              <span class="stat-label">向量数量</span>
              <span class="stat-value">{{ report.statistics?.embeddingCount || 0 }}</span>
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">
              <BookOpen :size="20" />
            </div>
            <div class="stat-info">
              <span class="stat-label">PageIndex 条目</span>
              <span class="stat-value">{{ report.statistics?.pageIndexCount || 0 }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 时间信息 -->
      <div class="time-info">
        <Clock :size="14" />
        <span>验证时间: {{ formatDate(report.timestamp) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AlertCircle, BookOpen, CheckCircle, Clock, FileText, Grid, Loader, XCircle, Zap } from 'lucide-vue-next'
import { onMounted, ref, watch } from 'vue'
import { API_BASE } from '../config/api'

interface ValidationCheck {
  name: string
  description: string
  status: 'passed' | 'failed' | 'warning'
  details?: Record<string, any>
  error?: string
}

interface ValidationReport {
  status: 'passed' | 'failed'
  message?: string
  score: number
  total: number
  checks: ValidationCheck[]
  statistics?: {
    totalPages?: number
    chunkCount?: number
    embeddingCount?: number
    pageIndexCount?: number
  }
  timestamp: string
}

interface Props {
  documentId: string
}

const props = defineProps<Props>()

const report = ref<ValidationReport | null>(null)
const loading = ref(true)

watch(() => props.documentId, () => {
  loadReport()
})

onMounted(() => {
  loadReport()
})

async function loadReport() {
  loading.value = true
  try {
    const response = await fetch(`${API_BASE}/knowledge/documents/${props.documentId}/validation`)
    const data = await response.json()

    if (data.success) {
      report.value = data.data
    } else {
      report.value = null
    }
  } catch (error) {
    console.error('加载验证报告失败:', error)
    report.value = null
  } finally {
    loading.value = false
  }
}

function getStatusText(status: string): string {
  const texts: Record<string, string> = {
    passed: '通过',
    failed: '失败',
    warning: '警告'
  }
  return texts[status] || status
}

function formatKey(key: string): string {
  const keyMap: Record<string, string> = {
    expected: '预期值',
    actual: '实际值',
    threshold: '阈值',
    fileSize: '文件大小',
    contentLength: '内容长度',
    chunkCount: '分片数量',
    embeddingCount: '向量数量',
    pageIndexCount: 'PageIndex 条目'
  }
  return keyMap[key] || key
}

function formatValue(value: any): string {
  if (typeof value === 'boolean') {
    return value ? '是' : '否'
  }
  if (typeof value === 'number') {
    return value.toLocaleString()
  }
  return String(value)
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}
</script>

<style scoped>
.validation-report {
  height: 100%;
  overflow-y: auto;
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

.report-content {
  padding: 1.5rem;
}

.report-header {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  padding: 1.5rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  margin-bottom: 1.5rem;
}

.header-icon {
  flex-shrink: 0;
}

.header-icon.status-passed {
  color: #10b981;
}

.header-icon.status-failed {
  color: #ef4444;
}

.header-info {
  flex: 1;
}

.header-info h3 {
  margin: 0 0 0.25rem 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.header-info p {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.header-score {
  display: flex;
  align-items: baseline;
  gap: 0.25rem;
  flex-shrink: 0;
}

.score-value {
  font-size: 2rem;
  font-weight: 700;
  color: var(--accent-blue);
}

.score-total {
  font-size: 1.25rem;
  color: var(--text-secondary);
}

.checks-section,
.stats-section {
  margin-bottom: 1.5rem;
}

.checks-section h4,
.stats-section h4 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.checks-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.check-item {
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
}

.check-item.check-passed {
  border-left: 3px solid #10b981;
}

.check-item.check-failed {
  border-left: 3px solid #ef4444;
}

.check-item.check-warning {
  border-left: 3px solid #f59e0b;
}

.check-header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.check-icon {
  flex-shrink: 0;
}

.check-passed .check-icon {
  color: #10b981;
}

.check-failed .check-icon {
  color: #ef4444;
}

.check-warning .check-icon {
  color: #f59e0b;
}

.check-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.check-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
}

.check-description {
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.check-status {
  padding: 0.25rem 0.625rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
}

.check-status.status-passed {
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.check-status.status-failed {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.check-status.status-warning {
  background: rgba(251, 191, 36, 0.1);
  color: #f59e0b;
}

.check-details {
  margin-top: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.detail-item {
  display: flex;
  gap: 0.5rem;
  font-size: 0.8125rem;
}

.detail-label {
  color: var(--text-secondary);
  font-weight: 600;
  min-width: 80px;
}

.detail-value {
  color: var(--text-primary);
  font-family: monospace;
}

.check-error {
  margin-top: 0.75rem;
  padding: 0.75rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
  color: #ef4444;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
}

.stat-icon {
  color: var(--accent-blue);
  flex-shrink: 0;
}

.stat-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
}

.time-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: var(--bg-secondary);
  border-radius: 6px;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}
</style>
