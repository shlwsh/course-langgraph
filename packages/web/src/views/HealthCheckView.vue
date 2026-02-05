<script setup lang="ts">
import axios from 'axios'
import { Activity, AlertCircle, Brain, CheckCircle, Clock, Database, MinusCircle, Plug, RefreshCw, Server, Wrench, XCircle } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { API_BASE } from '../config/api'

interface HealthCheckResult {
    service: string
    status: 'healthy' | 'unhealthy' | 'disabled'
    message: string
    details?: Record<string, any>
    error?: string
    duration?: number
}

interface HealthCheckData {
    summary: {
        total: number
        healthy: number
        unhealthy: number
        disabled: number
    }
    results: HealthCheckResult[]
    timestamp: string
}

// 分类定义
type CategoryType = 'all' | 'model' | 'database' | 'mcp' | 'tool' | 'service'

interface Category {
    key: CategoryType
    label: string
    icon: any
}

const categories: Category[] = [
    { key: 'all', label: '全部', icon: Activity },
    { key: 'model', label: '模型', icon: Brain },
    { key: 'database', label: '数据库', icon: Database },
    { key: 'mcp', label: 'MCP服务', icon: Plug },
    { key: 'tool', label: '工具', icon: Wrench },
    { key: 'service', label: '服务', icon: Server },
]

// 服务分类映射
const serviceCategories: Record<string, CategoryType> = {
    '大语言模型 (LLM)': 'model',
    '嵌入模型 (Embedding)': 'model',
    'Reranker 排序模型': 'model',
    '向量存储服务': 'database',
    'LanceDB 向量库': 'database',
    'PostgreSQL 数据库': 'database',
    'MCP Personnel 服务': 'mcp',
    'DB Tool 工具': 'tool',
    'Ollama 服务': 'service',
    '知识库服务': 'service',
    '文件服务': 'service',
    'Agent 服务': 'service',
    'Web 前端服务': 'service',
}

const loading = ref(false)
const checking = ref(false)
const healthData = ref<HealthCheckData | null>(null)
const error = ref<string | null>(null)
const activeCategory = ref<CategoryType>('all')

// 获取健康检查结果
const fetchHealthStatus = async () => {
    loading.value = true
    error.value = null
    
    try {
        const response = await axios.get(`${API_BASE}/health`)
        if (response.data.status === 'success') {
            healthData.value = response.data.data
        } else {
            error.value = response.data.message || '获取健康状态失败'
        }
    } catch (err: any) {
        error.value = err.message || '网络请求失败'
    } finally {
        loading.value = false
    }
}

// 执行健康检查
const runHealthCheck = async () => {
    checking.value = true
    error.value = null
    
    try {
        const response = await axios.post(`${API_BASE}/health/check`)
        if (response.data.status === 'success') {
            healthData.value = response.data.data
        } else {
            error.value = response.data.message || '健康检查失败'
        }
    } catch (err: any) {
        error.value = err.message || '网络请求失败'
    } finally {
        checking.value = false
    }
}

// 根据分类过滤结果
const filteredResults = computed(() => {
    if (!healthData.value) return []
    if (activeCategory.value === 'all') return healthData.value.results
    
    return healthData.value.results.filter(result => {
        const category = serviceCategories[result.service]
        return category === activeCategory.value
    })
})

// 计算每个分类的统计信息
const getCategorySummary = (categoryKey: CategoryType) => {
    if (!healthData.value) return { total: 0, healthy: 0, unhealthy: 0, disabled: 0 }
    
    if (categoryKey === 'all') {
        return healthData.value.summary
    }
    
    const categoryResults = healthData.value.results.filter(result => {
        const category = serviceCategories[result.service]
        return category === categoryKey
    })
    
    return {
        total: categoryResults.length,
        healthy: categoryResults.filter(r => r.status === 'healthy').length,
        unhealthy: categoryResults.filter(r => r.status === 'unhealthy').length,
        disabled: categoryResults.filter(r => r.status === 'disabled').length,
    }
}

// 获取状态图标
const getStatusIcon = (status: string) => {
    switch (status) {
        case 'healthy':
            return CheckCircle
        case 'unhealthy':
            return XCircle
        case 'disabled':
            return MinusCircle
        default:
            return AlertCircle
    }
}

// 获取状态颜色类
const getStatusClass = (status: string) => {
    switch (status) {
        case 'healthy':
            return 'status-healthy'
        case 'unhealthy':
            return 'status-unhealthy'
        case 'disabled':
            return 'status-disabled'
        default:
            return 'status-unknown'
    }
}

// 获取状态文本
const getStatusText = (status: string) => {
    switch (status) {
        case 'healthy':
            return '健康'
        case 'unhealthy':
            return '异常'
        case 'disabled':
            return '已禁用'
        default:
            return '未知'
    }
}

// 格式化时间
const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp)
    return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    })
}

// 格式化持续时间
const formatDuration = (duration?: number) => {
    if (!duration) return '-'
    if (duration < 1000) return `${duration}ms`
    return `${(duration / 1000).toFixed(2)}s`
}

onMounted(() => {
    fetchHealthStatus()
})
</script>

<template>
    <div class="health-check-view">
        <!-- 错误提示 -->
        <div v-if="error" class="error-banner">
            <AlertCircle :size="20" />
            <span>{{ error }}</span>
        </div>

        <!-- 加载状态 -->
        <div v-if="loading" class="loading-state">
            <RefreshCw :size="32" class="spinning" />
            <p>加载健康状态...</p>
        </div>

        <!-- 健康状态内容 -->
        <div v-else-if="healthData" class="content">
            <!-- 顶部操作栏 -->
            <div class="action-bar">
                <button 
                    class="check-button" 
                    @click="runHealthCheck"
                    :disabled="checking"
                >
                    <RefreshCw :size="16" :class="{ spinning: checking }" />
                    <span>{{ checking ? '检查中...' : '重新检查' }}</span>
                </button>
                <div class="timestamp">
                    <Clock :size="14" />
                    <span>最后检查: {{ formatTimestamp(healthData.timestamp) }}</span>
                </div>
            </div>
            <!-- 概览卡片 -->
            <div class="summary-cards">
                <div class="summary-card total">
                    <div class="card-icon">
                        <Activity :size="24" />
                    </div>
                    <div class="card-content">
                        <div class="card-value">{{ healthData.summary.total }}</div>
                        <div class="card-label">总计检查项</div>
                    </div>
                </div>

                <div class="summary-card healthy">
                    <div class="card-icon">
                        <CheckCircle :size="24" />
                    </div>
                    <div class="card-content">
                        <div class="card-value">{{ healthData.summary.healthy }}</div>
                        <div class="card-label">健康服务</div>
                    </div>
                </div>

                <div class="summary-card unhealthy">
                    <div class="card-icon">
                        <XCircle :size="24" />
                    </div>
                    <div class="card-content">
                        <div class="card-value">{{ healthData.summary.unhealthy }}</div>
                        <div class="card-label">异常服务</div>
                    </div>
                </div>

                <div class="summary-card disabled">
                    <div class="card-icon">
                        <MinusCircle :size="24" />
                    </div>
                    <div class="card-content">
                        <div class="card-value">{{ healthData.summary.disabled }}</div>
                        <div class="card-label">禁用服务</div>
                    </div>
                </div>
            </div>

            <!-- 分类选项卡 -->
            <div class="category-tabs">
                <button
                    v-for="category in categories"
                    :key="category.key"
                    class="category-tab"
                    :class="{ active: activeCategory === category.key }"
                    @click="activeCategory = category.key"
                >
                    <component :is="category.icon" :size="18" />
                    <span>{{ category.label }}</span>
                    <span class="tab-badge">{{ getCategorySummary(category.key).total }}</span>
                </button>
            </div>

            <!-- 服务详情列表 -->
            <div class="services-list">
                <div 
                    v-for="result in filteredResults" 
                    :key="result.service"
                    class="service-card"
                    :class="getStatusClass(result.status)"
                >
                    <div class="service-header">
                        <div class="service-title">
                            <component :is="getStatusIcon(result.status)" :size="20" class="status-icon" />
                            <h3>{{ result.service }}</h3>
                            <span class="status-badge" :class="getStatusClass(result.status)">
                                {{ getStatusText(result.status) }}
                            </span>
                        </div>
                        <div class="service-duration">
                            <Clock :size="14" />
                            <span>{{ formatDuration(result.duration) }}</span>
                        </div>
                    </div>

                    <div class="service-message">
                        {{ result.message }}
                    </div>

                    <!-- 错误信息 -->
                    <div v-if="result.error" class="service-error">
                        <AlertCircle :size="16" />
                        <span>{{ result.error }}</span>
                    </div>

                    <!-- 详细信息 -->
                    <div v-if="result.details && Object.keys(result.details).length > 0" class="service-details">
                        <div class="details-title">详细信息</div>
                        <div class="details-grid">
                            <div 
                                v-for="(value, key) in result.details" 
                                :key="key"
                                class="detail-item"
                            >
                                <span class="detail-key">{{ key }}:</span>
                                <span class="detail-value">{{ typeof value === 'object' ? JSON.stringify(value) : value }}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- 空状态 -->
        <div v-else class="empty-state">
            <Activity :size="48" />
            <p>暂无健康检查数据</p>
            <button class="check-button" @click="runHealthCheck">
                <RefreshCw :size="16" />
                <span>开始检查</span>
            </button>
        </div>
    </div>
</template>

<style scoped>
.health-check-view {
    height: 100%;
    overflow-y: auto;
    padding: 24px;
    max-width: 1400px;
    margin: 0 auto;
}

/* 自定义滚动条样式 */
.health-check-view::-webkit-scrollbar {
    width: 8px;
}

.health-check-view::-webkit-scrollbar-track {
    background: var(--bg-secondary);
    border-radius: 4px;
}

.health-check-view::-webkit-scrollbar-thumb {
    background: var(--border);
    border-radius: 4px;
    transition: background 0.2s;
}

.health-check-view::-webkit-scrollbar-thumb:hover {
    background: var(--text-secondary);
}

.action-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0;
}

.check-button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 20px;
    background: var(--accent-blue);
    color: white;
    border: none;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
}

.check-button:hover:not(:disabled) {
    background: #4a8fd9;
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(88, 166, 255, 0.3);
}

.check-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
}

.timestamp {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    border-radius: 8px;
    font-size: 13px;
    color: var(--text-secondary);
}

.spinning {
    animation: spin 1s linear infinite;
}

@keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}

.error-banner {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.3);
    border-radius: 8px;
    color: #ef4444;
    margin-bottom: 24px;
}

.loading-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 80px 20px;
    color: var(--text-secondary);
}

.loading-state p {
    margin-top: 16px;
    font-size: 14px;
}

.content {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.summary-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 16px;
}

.summary-card {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 20px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    border-radius: 12px;
    transition: all 0.2s;
}

.summary-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.card-icon {
    width: 48px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
}

.summary-card.total .card-icon {
    background: rgba(88, 166, 255, 0.1);
    color: var(--accent-blue);
}

.summary-card.healthy .card-icon {
    background: rgba(34, 197, 94, 0.1);
    color: #22c55e;
}

.summary-card.unhealthy .card-icon {
    background: rgba(239, 68, 68, 0.1);
    color: #ef4444;
}

.summary-card.disabled .card-icon {
    background: rgba(156, 163, 175, 0.1);
    color: #9ca3af;
}

.card-content {
    flex: 1;
}

.card-value {
    font-size: 28px;
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1;
    margin-bottom: 4px;
}

.card-label {
    font-size: 13px;
    color: var(--text-secondary);
}

.category-tabs {
    display: flex;
    gap: 8px;
    padding: 4px;
    background: var(--bg-secondary);
    border-radius: 10px;
    overflow-x: auto;
}

.category-tabs::-webkit-scrollbar {
    height: 4px;
}

.category-tabs::-webkit-scrollbar-track {
    background: transparent;
}

.category-tabs::-webkit-scrollbar-thumb {
    background: var(--border);
    border-radius: 2px;
}

.category-tab {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    background: transparent;
    border: none;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    color: var(--text-secondary);
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
}

.category-tab:hover {
    background: var(--bg-tertiary);
    color: var(--text-primary);
}

.category-tab.active {
    background: var(--accent-blue);
    color: white;
}

.category-tab svg {
    flex-shrink: 0;
}

.tab-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    background: rgba(0, 0, 0, 0.1);
    border-radius: 10px;
    font-size: 11px;
    font-weight: 600;
}

.category-tab.active .tab-badge {
    background: rgba(255, 255, 255, 0.2);
}

.services-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 16px;
}

.service-card {
    padding: 16px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    border-radius: 12px;
    transition: all 0.2s;
    display: flex;
    flex-direction: column;
}

.service-card:hover {
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.service-card.status-healthy {
    border-left: 4px solid #22c55e;
}

.service-card.status-unhealthy {
    border-left: 4px solid #ef4444;
}

.service-card.status-disabled {
    border-left: 4px solid #9ca3af;
}

.service-header {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 12px;
}

.service-title {
    display: flex;
    align-items: center;
    gap: 8px;
}

.status-icon {
    flex-shrink: 0;
}

.service-card.status-healthy .status-icon {
    color: #22c55e;
}

.service-card.status-unhealthy .status-icon {
    color: #ef4444;
}

.service-card.status-disabled .status-icon {
    color: #9ca3af;
}

.service-title h3 {
    font-size: 15px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0;
    flex: 1;
}

.status-badge {
    padding: 3px 10px;
    border-radius: 12px;
    font-size: 11px;
    font-weight: 500;
    white-space: nowrap;
}

.status-badge.status-healthy {
    background: rgba(34, 197, 94, 0.1);
    color: #22c55e;
}

.status-badge.status-unhealthy {
    background: rgba(239, 68, 68, 0.1);
    color: #ef4444;
}

.status-badge.status-disabled {
    background: rgba(156, 163, 175, 0.1);
    color: #9ca3af;
}

.service-duration {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--text-secondary);
}

.service-message {
    font-size: 13px;
    color: var(--text-secondary);
    margin-bottom: 10px;
}

.service-error {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px;
    background: rgba(239, 68, 68, 0.05);
    border: 1px solid rgba(239, 68, 68, 0.2);
    border-radius: 6px;
    font-size: 12px;
    color: #ef4444;
    margin-bottom: 10px;
}

.service-details {
    padding: 10px;
    background: var(--bg-tertiary);
    border-radius: 6px;
    margin-top: auto;
}

.details-title {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-secondary);
    text-transform: uppercase;
    margin-bottom: 8px;
}

.details-grid {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.detail-item {
    display: flex;
    gap: 6px;
    font-size: 12px;
}

.detail-key {
    color: var(--text-secondary);
    font-weight: 500;
    min-width: 80px;
}

.detail-value {
    color: var(--text-primary);
    word-break: break-all;
    flex: 1;
}

.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 80px 20px;
    color: var(--text-secondary);
}

.empty-state p {
    margin: 16px 0 24px;
    font-size: 14px;
}

/* 响应式布局 */
@media (max-width: 1400px) {
    .services-list {
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    }
}

@media (max-width: 1024px) {
    .services-list {
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    }
}

@media (max-width: 768px) {
    .services-list {
        grid-template-columns: 1fr;
    }
}
</style>
