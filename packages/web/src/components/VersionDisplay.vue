<template>
  <div :class="[
    'version-display',
    `version-display--${displayFormat}`,
    `version-display--${position}`
  ]">
    <div v-if="loading" class="version-loading">
      <span class="loading-spinner"></span>
      <span class="loading-text">加载中...</span>
    </div>
    
    <div v-else-if="error" class="version-error" :title="error">
      <span class="error-icon">⚠️</span>
      <span class="error-text">版本信息加载失败</span>
    </div>
    
    <div v-else class="version-content">
      <!-- 完整格式 -->
      <div v-if="displayFormat === 'full'" class="version-full">
        <span class="version-label">版本:</span>
        <span class="version-number" :title="versionTooltip">{{ formattedVersion }}</span>
        <span v-if="versionInfo?.description" class="version-description">
          ({{ versionInfo.description }})
        </span>
      </div>
      
      <!-- 简短格式 -->
      <div v-else-if="displayFormat === 'short'" class="version-short">
        <span class="version-number" :title="versionTooltip">{{ shortVersion }}</span>
      </div>
      
      <!-- 最小格式 -->
      <div v-else class="version-minimal">
        <span class="version-number" :title="versionTooltip">{{ minimalVersion }}</span>
      </div>
      
      <!-- 详情链接 -->
      <button 
        v-if="showDetailsLink && !isMinimal" 
        @click="showDetails = !showDetails"
        class="version-details-toggle"
        :title="showDetails ? '隐藏详情' : '显示详情'"
      >
        {{ showDetails ? '▼' : '▶' }}
      </button>
    </div>
    
    <!-- 详情面板 -->
    <div v-if="showDetails && versionInfo" class="version-details-panel">
      <div class="version-detail-item">
        <span class="detail-label">完整版本:</span>
        <span class="detail-value">{{ versionInfo.version }}</span>
      </div>
      <div class="version-detail-item">
        <span class="detail-label">发布日期:</span>
        <span class="detail-value">{{ formattedDate }}</span>
      </div>
      <div class="version-detail-item">
        <span class="detail-label">当日序号:</span>
        <span class="detail-value">#{{ versionInfo.sequence }}</span>
      </div>
      <div v-if="versionInfo.description" class="version-detail-item">
        <span class="detail-label">描述:</span>
        <span class="detail-value">{{ versionInfo.description }}</span>
      </div>
      <div class="version-detail-item">
        <span class="detail-label">创建时间:</span>
        <span class="detail-value">{{ formattedTimestamp }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { 
  formatVersion, 
  getShortVersion, 
  getMinimalVersion, 
  parseVersionDate,
  VERSION_DISPLAY_CONFIG,
  type FrontendVersionInfo
} from '@/constants/version'
import { getVersion } from '@/utils/version'

// Props
interface Props {
  /** 显示格式 */
  displayFormat?: 'full' | 'short' | 'minimal'
  /** 显示位置 */
  position?: 'header' | 'footer' | 'sidebar'
  /** 是否显示详情链接 */
  showDetailsLink?: boolean
  /** 自动刷新间隔（毫秒），0表示不自动刷新 */
  refreshInterval?: number
}

const props = withDefaults(defineProps<Props>(), {
  displayFormat: VERSION_DISPLAY_CONFIG.DISPLAY_FORMAT,
  position: VERSION_DISPLAY_CONFIG.DISPLAY_POSITION,
  showDetailsLink: VERSION_DISPLAY_CONFIG.SHOW_DETAILS_LINK,
  refreshInterval: VERSION_DISPLAY_CONFIG.REFRESH_INTERVAL
})

// 响应式数据
const loading = ref(true)
const error = ref<string | null>(null)
const versionInfo = ref<FrontendVersionInfo | null>(null)
const showDetails = ref(false)

// 定时器
let refreshTimer: number | null = null

// 计算属性
const formattedVersion = computed(() => {
  return versionInfo.value ? formatVersion(versionInfo.value.version) : ''
})

const shortVersion = computed(() => {
  return versionInfo.value ? getShortVersion(versionInfo.value.version) : ''
})

const minimalVersion = computed(() => {
  return versionInfo.value ? getMinimalVersion(versionInfo.value.version) : ''
})

const formattedDate = computed(() => {
  return versionInfo.value ? parseVersionDate(versionInfo.value.version) : ''
})

const formattedTimestamp = computed(() => {
  if (!versionInfo.value?.timestamp) return ''
  return new Date(versionInfo.value.timestamp).toLocaleString('zh-CN')
})

const versionTooltip = computed(() => {
  if (!versionInfo.value) return ''
  
  const parts = [
    `版本: ${versionInfo.value.version}`,
    `发布: ${formattedDate.value}`,
    `序号: #${versionInfo.value.sequence}`
  ]
  
  if (versionInfo.value.description) {
    parts.push(`描述: ${versionInfo.value.description}`)
  }
  
  return parts.join('\n')
})

const isMinimal = computed(() => props.displayFormat === 'minimal')

// 方法
const fetchVersionInfo = async () => {
  try {
    loading.value = true
    error.value = null
    
    const response = await getVersion()
    versionInfo.value = {
      ...response,
      formatted: formatVersion(response.version),
      shortDescription: `${parseVersionDate(response.version)} #${response.sequence}`
    }
  } catch (err: any) {
    error.value = err.message || '获取版本信息失败'
    console.error('获取版本信息失败:', err)
  } finally {
    loading.value = false
  }
}

const startAutoRefresh = () => {
  if (props.refreshInterval > 0) {
    refreshTimer = window.setInterval(fetchVersionInfo, props.refreshInterval)
  }
}

const stopAutoRefresh = () => {
  if (refreshTimer) {
    window.clearInterval(refreshTimer)
    refreshTimer = null
  }
}

// 生命周期
onMounted(() => {
  fetchVersionInfo()
  startAutoRefresh()
})

onUnmounted(() => {
  stopAutoRefresh()
})

// 暴露方法给父组件
defineExpose({
  refresh: fetchVersionInfo,
  versionInfo: versionInfo
})
</script>

<style scoped>
.version-display {
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 0.875rem;
  color: var(--color-text-secondary, #666);
  user-select: none;
}

/* 位置样式 */
.version-display--header {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.version-display--footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem;
  border-top: 1px solid var(--color-border, #e0e0e0);
  background-color: var(--color-background-soft, #f8f9fa);
}

.version-display--sidebar {
  display: block;
  padding: 0.75rem;
  border-radius: 0.375rem;
  background-color: var(--color-background-mute, #f5f5f5);
}

/* 加载状态 */
.version-loading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  opacity: 0.7;
}

.loading-spinner {
  display: inline-block;
  width: 0.875rem;
  height: 0.875rem;
  border: 2px solid transparent;
  border-top: 2px solid currentColor;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 错误状态 */
.version-error {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--color-error, #dc3545);
  cursor: help;
}

.error-icon {
  font-size: 0.75rem;
}

/* 版本内容 */
.version-content {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.version-full {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.version-label {
  font-weight: 500;
  color: var(--color-text, #333);
}

.version-number {
  font-weight: 600;
  color: var(--color-primary, #007bff);
  cursor: help;
}

.version-description {
  font-style: italic;
  opacity: 0.8;
}

.version-short .version-number,
.version-minimal .version-number {
  cursor: help;
}

/* 详情切换按钮 */
.version-details-toggle {
  background: none;
  border: none;
  color: var(--color-text-secondary, #666);
  cursor: pointer;
  padding: 0.125rem 0.25rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  transition: all 0.2s ease;
}

.version-details-toggle:hover {
  background-color: var(--color-background-soft, #f0f0f0);
  color: var(--color-primary, #007bff);
}

/* 详情面板 */
.version-details-panel {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 1000;
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: white;
  border: 1px solid var(--color-border, #e0e0e0);
  border-radius: 0.5rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  font-size: 0.8125rem;
}

.version-display--footer .version-details-panel {
  bottom: 100%;
  top: auto;
  margin-top: 0;
  margin-bottom: 0.5rem;
}

.version-detail-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.25rem 0;
  border-bottom: 1px solid var(--color-border-light, #f0f0f0);
}

.version-detail-item:last-child {
  border-bottom: none;
}

.detail-label {
  font-weight: 500;
  color: var(--color-text, #333);
  min-width: 4rem;
}

.detail-value {
  color: var(--color-text-secondary, #666);
  text-align: right;
  word-break: break-all;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .version-display {
    font-size: 0.8125rem;
  }
  
  .version-details-panel {
    position: fixed;
    left: 1rem;
    right: 1rem;
    top: auto;
    bottom: 1rem;
    margin: 0;
  }
}

/* 暗色主题支持 */
@media (prefers-color-scheme: dark) {
  .version-display {
    color: #a0a0a0;
  }
  
  .version-label {
    color: #e0e0e0;
  }
  
  .version-number {
    color: #4dabf7;
  }
  
  .version-details-panel {
    background: #2d3748;
    border-color: #4a5568;
  }
  
  .detail-label {
    color: #e0e0e0;
  }
  
  .detail-value {
    color: #a0a0a0;
  }
}
</style>