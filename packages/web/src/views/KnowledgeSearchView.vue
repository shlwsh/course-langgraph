<template>
  <div class="knowledge-search-view">
    <div class="search-container">
      <div class="search-header">
        <h1 class="title">知识库检索</h1>
        <p class="subtitle">在所有知识库中搜索相关内容 - 实时查看处理过程</p>
      </div>

      <div class="search-box">
        <div class="search-input-wrapper">
          <Search :size="20" class="search-icon" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="输入关键词搜索知识库..."
            class="search-input"
            @keyup.enter="performSearch"
          />
          <button
            v-if="searchQuery"
            @click="clearSearch"
            class="clear-btn"
            title="清除"
          >
            <X :size="16" />
          </button>
        </div>
        <button
          @click="performSearch"
          :disabled="!searchQuery || isSearching"
          class="search-btn"
        >
          <Loader v-if="isSearching" :size="16" class="spinner" />
          <span v-else>搜索</span>
        </button>
      </div>

      <!-- 知识库选择器 -->
      <div class="dataset-selector">
        <label class="selector-label">选择知识库：</label>
        <div class="dataset-chips">
          <div
            v-for="dataset in datasets"
            :key="dataset.id"
            @click="toggleDataset(dataset.id)"
            :class="['dataset-chip', { active: selectedDatasets.includes(dataset.id) }]"
          >
            <Database :size="14" />
            <span>{{ dataset.name }}</span>
            <span class="dataset-count">({{ dataset.documentCount || 0 }})</span>
          </div>
        </div>
      </div>

      <!-- 处理进度展示 -->
      <div v-if="isSearching || progressStages.length > 0" class="progress-container">
        <h3 class="progress-title">
          <Activity :size="18" class="progress-icon" />
          处理进度
        </h3>
        
        <!-- 预处理阶段 -->
        <div v-if="progressStages.preprocessing" class="progress-stage">
          <div class="stage-header">
            <div class="stage-title">
              <CheckCircle v-if="progressStages.preprocessing.status === 'complete'" :size="16" class="icon-success" />
              <AlertCircle v-else-if="progressStages.preprocessing.status === 'warning'" :size="16" class="icon-warning" />
              <Loader v-else :size="16" class="spinner" />
              <span>1. 查询预处理</span>
            </div>
            <span class="stage-time">{{ progressStages.preprocessing.time }}ms</span>
          </div>
          <div v-if="progressStages.preprocessing.details" class="stage-details">
            <div class="detail-item">
              <span class="detail-label">原始查询:</span>
              <span class="detail-value">{{ progressStages.preprocessing.details.original }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">标准化:</span>
              <span class="detail-value">{{ progressStages.preprocessing.details.normalized }}</span>
            </div>
            <div v-if="progressStages.preprocessing.details.expansions?.length" class="detail-item">
              <span class="detail-label">查询扩展:</span>
              <div class="expansion-list">
                <span v-for="(exp, idx) in progressStages.preprocessing.details.expansions" :key="idx" class="expansion-tag">
                  {{ exp }}
                </span>
              </div>
            </div>
            <div v-if="progressStages.preprocessing.details.entities?.length" class="detail-item">
              <span class="detail-label">实体识别:</span>
              <div class="entity-list">
                <span v-for="(entity, idx) in progressStages.preprocessing.details.entities" :key="idx" class="entity-tag">
                  {{ entity.text }} ({{ entity.type }})
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 多路召回阶段 -->
        <div v-if="progressStages.recall" class="progress-stage">
          <div class="stage-header">
            <div class="stage-title">
              <CheckCircle v-if="progressStages.recall.status === 'complete'" :size="16" class="icon-success" />
              <Loader v-else :size="16" class="spinner" />
              <span>2. 多路召回</span>
            </div>
            <span class="stage-time">{{ progressStages.recall.time }}ms</span>
          </div>
          <div class="recall-methods">
            <div v-for="method in recallMethods" :key="method.name" class="recall-method">
              <div class="method-header">
                <CheckCircle v-if="method.status === 'complete'" :size="14" class="icon-success" />
                <Loader v-else :size="14" class="spinner-small" />
                <span class="method-name">{{ method.label }}</span>
              </div>
              <span v-if="method.count !== undefined" class="method-count">{{ method.count }} 条</span>
            </div>
          </div>
        </div>

        <!-- 权重计算与合并阶段 -->
        <div v-if="progressStages.merge" class="progress-stage">
          <div class="stage-header">
            <div class="stage-title">
              <CheckCircle v-if="progressStages.merge.status === 'complete'" :size="16" class="icon-success" />
              <Loader v-else :size="16" class="spinner" />
              <span>3. 权重计算与结果合并</span>
            </div>
            <span class="stage-time">{{ progressStages.merge.time }}ms</span>
          </div>
          <div v-if="progressStages.merge.weights" class="stage-details">
            <div class="weights-display">
              <div class="weight-item">
                <span class="weight-label">向量权重:</span>
                <div class="weight-bar">
                  <div class="weight-fill" :style="{ width: (progressStages.merge.weights.vectorWeight * 100) + '%' }"></div>
                </div>
                <span class="weight-value">{{ (progressStages.merge.weights.vectorWeight * 100).toFixed(0) }}%</span>
              </div>
              <div class="weight-item">
                <span class="weight-label">关键词权重:</span>
                <div class="weight-bar">
                  <div class="weight-fill" :style="{ width: (progressStages.merge.weights.keywordWeight * 100) + '%' }"></div>
                </div>
                <span class="weight-value">{{ (progressStages.merge.weights.keywordWeight * 100).toFixed(0) }}%</span>
              </div>
              <div class="weight-item">
                <span class="weight-label">PageIndex权重:</span>
                <div class="weight-bar">
                  <div class="weight-fill" :style="{ width: (progressStages.merge.weights.pageIndexWeight * 100) + '%' }"></div>
                </div>
                <span class="weight-value">{{ (progressStages.merge.weights.pageIndexWeight * 100).toFixed(0) }}%</span>
              </div>
            </div>
            <div v-if="progressStages.merge.details" class="detail-item">
              <span class="detail-label">合并结果:</span>
              <span class="detail-value">{{ progressStages.merge.details.mergedCount }} 条 (最高分: {{ progressStages.merge.details.topScore?.toFixed(3) }})</span>
            </div>
          </div>
        </div>

        <!-- Reranker 精排阶段 -->
        <div v-if="progressStages.rerank" class="progress-stage">
          <div class="stage-header">
            <div class="stage-title">
              <CheckCircle v-if="progressStages.rerank.status === 'complete'" :size="16" class="icon-success" />
              <AlertCircle v-else-if="progressStages.rerank.status === 'skipped'" :size="16" class="icon-muted" />
              <Loader v-else :size="16" class="spinner" />
              <span>4. Reranker 精排</span>
            </div>
            <span class="stage-time">{{ progressStages.rerank.time }}ms</span>
          </div>
          <div v-if="progressStages.rerank.details" class="stage-details">
            <div class="detail-item">
              <span class="detail-label">候选数量:</span>
              <span class="detail-value">{{ progressStages.rerank.details.candidateCount }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">精排结果:</span>
              <span class="detail-value">{{ progressStages.rerank.details.finalCount }} 条</span>
            </div>
          </div>
        </div>

        <!-- 过滤和分页阶段 -->
        <div v-if="progressStages.filter" class="progress-stage">
          <div class="stage-header">
            <div class="stage-title">
              <CheckCircle v-if="progressStages.filter.status === 'complete'" :size="16" class="icon-success" />
              <Loader v-else :size="16" class="spinner" />
              <span>5. 过滤与分页</span>
            </div>
          </div>
          <div v-if="progressStages.filter.details" class="stage-details">
            <div class="detail-item">
              <span class="detail-label">总结果数:</span>
              <span class="detail-value">{{ progressStages.filter.details.total }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">返回数量:</span>
              <span class="detail-value">{{ progressStages.filter.details.returned }}</span>
            </div>
          </div>
        </div>

        <!-- 总体统计 -->
        <div v-if="searchComplete" class="progress-summary">
          <div class="summary-item">
            <Clock :size="16" />
            <span>总耗时: <strong>{{ totalSearchTime }}ms</strong></span>
          </div>
          <div class="summary-item">
            <FileText :size="16" />
            <span>返回结果: <strong>{{ searchResults.length }}</strong> 条</span>
          </div>
        </div>
      </div>

      <!-- 搜索结果 -->
      <div v-if="hasSearched" class="results-container">
        <div class="results-header">
          <h2 class="results-title">
            搜索结果
            <span v-if="searchResults.length > 0" class="results-count">
              ({{ searchResults.length }} 条)
            </span>
          </h2>
        </div>

        <div v-if="isSearching && searchResults.length === 0" class="loading-state">
          <Loader :size="32" class="spinner" />
          <p>正在搜索...</p>
        </div>

        <div v-else-if="searchResults.length === 0 && searchComplete" class="empty-state">
          <FileSearch :size="48" />
          <p>未找到相关内容</p>
          <p class="empty-hint">尝试使用不同的关键词或选择其他知识库</p>
        </div>

        <div v-else class="results-list">
          <div
            v-for="result in searchResults"
            :key="result.chunkId"
            class="result-item"
          >
            <div class="result-header">
              <div class="result-meta">
                <FileText :size="16" />
                <span class="result-filename">{{ result.metadata?.filename || '未知文件' }}</span>
                <span class="result-score">相似度: {{ (result.score * 100).toFixed(1) }}%</span>
              </div>
            </div>
            <div class="result-content">
              {{ result.content }}
            </div>
            <div v-if="result.metadata?.relevanceFactors" class="result-factors">
              <span v-if="result.metadata.relevanceFactors.vectorScore" class="factor-tag">
                向量: {{ result.metadata.relevanceFactors.vectorScore.toFixed(3) }}
              </span>
              <span v-if="result.metadata.relevanceFactors.keywordScore" class="factor-tag">
                关键词: {{ result.metadata.relevanceFactors.keywordScore.toFixed(3) }}
              </span>
              <span v-if="result.metadata.relevanceFactors.pageIndexScore" class="factor-tag">
                PageIndex: {{ result.metadata.relevanceFactors.pageIndexScore.toFixed(3) }}
              </span>
            </div>
            <div class="result-footer">
              <span class="result-chunk">块 #{{ result.metadata?.chunkIndex || 0 }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 初始状态 -->
      <div v-else class="initial-state">
        <Search :size="64" class="initial-icon" />
        <h3>开始搜索</h3>
        <p>输入关键词在知识库中查找相关内容</p>
        <div class="search-tips">
          <h4>搜索提示：</h4>
          <ul>
            <li>使用具体的关键词可以获得更准确的结果</li>
            <li>可以同时搜索多个知识库</li>
            <li>支持向量相似度搜索、关键词匹配和 PageIndex 推理</li>
            <li>实时查看查询预处理、多路召回、权重计算、Reranker 精排全过程</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { Search, X, Loader, Database, FileSearch, FileText, Activity, CheckCircle, AlertCircle, Clock } from 'lucide-vue-next'
import { useRoute } from 'vue-router'
import { API_BASE } from '../config/api'

interface Dataset {
  id: string
  name: string
  description?: string
  documentCount?: number
}

interface SearchResult {
  chunkId: string
  documentId: string
  datasetId?: string
  content: string
  score: number
  metadata?: {
    filename?: string
    chunkIndex?: number
    relevanceFactors?: {
      vectorScore?: number
      keywordScore?: number
      pageIndexScore?: number
      combinedScore?: number
    }
    [key: string]: any
  }
}

interface ProgressStage {
  status: 'start' | 'complete' | 'warning' | 'skipped'
  message: string
  time?: number
  details?: any
  weights?: any
}

interface RecallMethod {
  name: string
  label: string
  status: 'start' | 'complete'
  count?: number
}

const searchQuery = ref('')
const isSearching = ref(false)
const hasSearched = ref(false)
const searchComplete = ref(false)
const datasets = ref<Dataset[]>([])
const selectedDatasets = ref<string[]>([])
const searchResults = ref<SearchResult[]>([])
const totalSearchTime = ref(0)

// 进度跟踪
const progressStages = ref<{
  preprocessing?: ProgressStage
  recall?: ProgressStage
  merge?: ProgressStage
  rerank?: ProgressStage
  filter?: ProgressStage
}>({})

const recallMethods = ref<RecallMethod[]>([])

// 获取知识库列表
const fetchDatasets = async () => {
  try {
    const response = await fetch(`${API_BASE}/datasets`)
    const data = await response.json()
    if (data.success) {
      datasets.value = data.data.datasets || []
      // 默认选择所有知识库
      selectedDatasets.value = datasets.value.map(d => d.id)
    }
  } catch (error) {
    console.error('获取知识库列表失败:', error)
  }
}

// 切换知识库选择
const toggleDataset = (datasetId: string) => {
  const index = selectedDatasets.value.indexOf(datasetId)
  if (index > -1) {
    selectedDatasets.value.splice(index, 1)
  } else {
    selectedDatasets.value.push(datasetId)
  }
}

// 重置进度状态
const resetProgress = () => {
  progressStages.value = {}
  recallMethods.value = []
  searchComplete.value = false
  totalSearchTime.value = 0
}

// 执行流式搜索
const performSearch = async () => {
  if (!searchQuery.value.trim() || selectedDatasets.value.length === 0) {
    return
  }

  isSearching.value = true
  hasSearched.value = true
  searchResults.value = []
  resetProgress()

  const startTime = Date.now()

  try {
    const response = await fetch(`${API_BASE}/search/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: searchQuery.value,
        datasetIds: selectedDatasets.value,
        options: {
          searchMode: 'hybrid',
          limit: 20
        }
      })
    })

    if (!response.ok) {
      throw new Error('搜索请求失败')
    }

    const reader = response.body?.getReader()
    const decoder = new TextDecoder()

    if (!reader) {
      throw new Error('无法读取响应流')
    }

    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (!line.trim() || line.startsWith(':')) continue

        if (line.startsWith('event:')) {
          const eventType = line.substring(6).trim()
          continue
        }

        if (line.startsWith('data:')) {
          try {
            const data = JSON.parse(line.substring(5).trim())
            handleProgressEvent(data)
          } catch (e) {
            console.error('解析事件数据失败:', e)
          }
        }
      }
    }

    totalSearchTime.value = Date.now() - startTime
    searchComplete.value = true

  } catch (error) {
    console.error('搜索失败:', error)
    searchComplete.value = true
  } finally {
    isSearching.value = false
  }
}

// 处理进度事件
const handleProgressEvent = (eventData: any) => {
  const { stage, status, message, details, weights, method, count, results } = eventData

  // 处理阶段事件
  if (stage) {
    const stageData: ProgressStage = {
      status,
      message,
      details,
      weights
    }

    if (details?.processingTime !== undefined) {
      stageData.time = details.processingTime
    } else if (details?.totalTime !== undefined) {
      stageData.time = details.totalTime
    } else if (details?.mergeTime !== undefined) {
      stageData.time = details.mergeTime
    } else if (details?.rerankTime !== undefined) {
      stageData.time = details.rerankTime
    }

    progressStages.value[stage as keyof typeof progressStages.value] = stageData
  }

  // 处理召回方法事件
  if (method) {
    const methodLabels: Record<string, string> = {
      keyword: '关键词搜索',
      pageindex: 'PageIndex 推理',
      vector: '向量相似度',
      expanded: '扩展查询'
    }

    const existingMethod = recallMethods.value.find(m => m.name === method)
    if (existingMethod) {
      existingMethod.status = status
      if (count !== undefined) {
        existingMethod.count = count
      }
    } else {
      recallMethods.value.push({
        name: method,
        label: methodLabels[method] || method,
        status,
        count
      })
    }
  }

  // 处理权重配置
  if (weights) {
    if (!progressStages.value.merge) {
      progressStages.value.merge = {
        status: 'start',
        message: '权重计算',
        weights
      }
    } else {
      progressStages.value.merge.weights = weights
    }
  }

  // 处理最终结果
  if (results) {
    searchResults.value = results
  }
}

// 清除搜索
const clearSearch = () => {
  searchQuery.value = ''
  searchResults.value = []
  hasSearched.value = false
  resetProgress()
}

onMounted(() => {
  fetchDatasets()
})
</script>

<style scoped>
.knowledge-search-view {
  height: 100%;
  overflow-y: auto;
  background: var(--bg-primary);
}

.search-container {
  max-width: 1400px;
  margin: 0 auto;
  padding: 2rem;
}

.search-header {
  margin-bottom: 2rem;
}

.title {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 0.5rem 0;
}

.subtitle {
  font-size: 1rem;
  color: var(--text-secondary);
  margin: 0;
}

.search-box {
  display: flex;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.search-input-wrapper {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 1rem;
  color: var(--text-secondary);
}

.search-input {
  width: 100%;
  padding: 0.875rem 3rem 0.875rem 3rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 1rem;
  transition: all 0.2s;
}

.search-input:focus {
  outline: none;
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(88, 166, 255, 0.1);
}

.clear-btn {
  position: absolute;
  right: 0.75rem;
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 0.25rem;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.clear-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.search-btn {
  padding: 0.875rem 2rem;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.search-btn:hover:not(:disabled) {
  background: #4a8fd9;
}

.search-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dataset-selector {
  margin-bottom: 2rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
}

.selector-label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.75rem;
}

.dataset-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.dataset-chip {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s;
}

.dataset-chip:hover {
  border-color: var(--accent-blue);
  color: var(--text-primary);
}

.dataset-chip.active {
  background: rgba(88, 166, 255, 0.1);
  border-color: var(--accent-blue);
  color: var(--accent-blue);
}

.dataset-count {
  opacity: 0.7;
  font-size: 0.8125rem;
}

/* 进度容器 */
.progress-container {
  margin-bottom: 2rem;
  padding: 1.5rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
}

.progress-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1.5rem 0;
}

.progress-icon {
  color: var(--accent-blue);
}

.progress-stage {
  margin-bottom: 1.5rem;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border-left: 3px solid var(--accent-blue);
}

.stage-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.stage-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  color: var(--text-primary);
}

.stage-time {
  font-size: 0.875rem;
  color: var(--text-secondary);
  font-family: monospace;
}

.icon-success {
  color: #10b981;
}

.icon-warning {
  color: #f59e0b;
}

.icon-muted {
  color: var(--text-secondary);
}

.spinner {
  animation: spin 1s linear infinite;
}

.spinner-small {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.stage-details {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border);
}

.detail-item {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
}

.detail-label {
  color: var(--text-secondary);
  min-width: 80px;
}

.detail-value {
  color: var(--text-primary);
  font-family: monospace;
}

.expansion-list,
.entity-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.expansion-tag,
.entity-tag {
  padding: 0.25rem 0.5rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 4px;
  font-size: 0.8125rem;
}

.recall-methods {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 0.75rem;
  margin-top: 0.75rem;
}

.recall-method {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem;
  background: var(--bg-primary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.method-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.method-name {
  font-size: 0.875rem;
  color: var(--text-primary);
}

.method-count {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--accent-blue);
}

.weights-display {
  margin-bottom: 1rem;
}

.weight-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.weight-label {
  min-width: 100px;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.weight-bar {
  flex: 1;
  height: 8px;
  background: var(--bg-primary);
  border-radius: 4px;
  overflow: hidden;
}

.weight-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent-blue), #4a8fd9);
  transition: width 0.3s ease;
}

.weight-value {
  min-width: 40px;
  text-align: right;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--accent-blue);
}

.progress-summary {
  display: flex;
  gap: 2rem;
  padding: 1rem;
  background: rgba(88, 166, 255, 0.05);
  border-radius: 6px;
  margin-top: 1rem;
}

.summary-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.summary-item strong {
  color: var(--accent-blue);
  font-size: 1rem;
}

/* 搜索结果 */
.results-container {
  margin-top: 2rem;
}

.results-header {
  margin-bottom: 1rem;
}

.results-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.results-count {
  color: var(--text-secondary);
  font-weight: 400;
}

.loading-state,
.empty-state {
  text-align: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.empty-state svg {
  color: var(--text-secondary);
  opacity: 0.5;
  margin-bottom: 1rem;
}

.empty-hint {
  font-size: 0.875rem;
  margin-top: 0.5rem;
}

.results-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.result-item {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1rem;
  transition: all 0.2s;
}

.result-item:hover {
  border-color: var(--accent-blue);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.result-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.result-filename {
  font-weight: 600;
  color: var(--text-primary);
}

.result-score {
  padding: 0.25rem 0.5rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 4px;
  font-size: 0.8125rem;
}

.result-content {
  color: var(--text-primary);
  line-height: 1.6;
  margin-bottom: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  font-size: 0.9375rem;
}

.result-factors {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  flex-wrap: wrap;
}

.factor-tag {
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.75rem;
  color: var(--text-secondary);
  font-family: monospace;
}

.result-footer {
  display: flex;
  gap: 1rem;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.initial-state {
  text-align: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.initial-icon {
  color: var(--text-secondary);
  opacity: 0.3;
  margin-bottom: 1.5rem;
}

.initial-state h3 {
  font-size: 1.5rem;
  color: var(--text-primary);
  margin: 0 0 0.5rem 0;
}

.initial-state > p {
  font-size: 1rem;
  margin-bottom: 2rem;
}

.search-tips {
  max-width: 600px;
  margin: 0 auto;
  text-align: left;
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.search-tips h4 {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 0.75rem 0;
}

.search-tips ul {
  margin: 0;
  padding-left: 1.5rem;
  font-size: 0.875rem;
  line-height: 1.8;
}

.search-tips li {
  margin-bottom: 0.5rem;
}
</style>
