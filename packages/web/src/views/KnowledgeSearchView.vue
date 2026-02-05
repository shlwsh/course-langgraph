<template>
  <div class="knowledge-search-view">
    <div class="search-container">
      <div class="search-header">
        <h1 class="title">知识库检索</h1>
        <p class="subtitle">在所有知识库中搜索相关内容 - 支持 LLM 智能加工</p>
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
          <button v-if="searchQuery" @click="clearSearch" class="clear-btn" title="清除">
            <X :size="16" />
          </button>
        </div>
        <button @click="performSearch" :disabled="!searchQuery || isSearching" class="search-btn">
          <Loader v-if="isSearching" :size="16" class="spinner" />
          <span v-else>搜索</span>
        </button>
      </div>

      <!-- LLM 处理选项 -->
      <div class="llm-option">
        <label class="checkbox-label">
          <input type="checkbox" v-model="enableLLMProcessing" />
          <Sparkles :size="16" class="sparkle-icon" />
          <span>启用 LLM 智能加工（生成更易读的结果摘要）</span>
        </label>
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

      <!-- LLM 处理结果 -->
      <div v-if="llmProcessedResult && enableLLMProcessing" class="llm-result-container">
        <div class="llm-header">
          <Sparkles :size="20" class="llm-icon" />
          <h2 class="llm-title">智能摘要</h2>
        </div>

        <div class="llm-content">
          <!-- 总结 -->
          <div class="llm-section">
            <h3 class="section-title">📝 概述</h3>
            <p class="llm-summary">{{ llmProcessedResult.summary }}</p>
          </div>

          <!-- 关键要点 -->
          <div class="llm-section">
            <h3 class="section-title">💡 关键要点</h3>
            <ul class="key-points-list">
              <li v-for="(point, index) in llmProcessedResult.keyPoints" :key="index">
                {{ point }}
              </li>
            </ul>
          </div>

          <!-- 详细回答 -->
          <div class="llm-section">
            <h3 class="section-title">📖 详细回答</h3>
            <div class="llm-answer">{{ llmProcessedResult.answer }}</div>
          </div>

          <!-- 信息来源 -->
          <div class="llm-section">
            <h3 class="section-title">📚 信息来源</h3>
            <div class="sources-list">
              <div v-for="(source, index) in llmProcessedResult.sources" :key="index" class="source-item">
                <FileText :size="14" />
                <span class="source-filename">{{ source.filename }}</span>
                <span class="source-relevance">{{ source.relevance }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- LLM 处理中状态 -->
      <div v-if="isLLMProcessing" class="llm-processing">
        <Loader :size="24" class="spinner" />
        <p>正在使用 LLM 智能加工结果...</p>
      </div>

      <!-- 原始搜索结果（可折叠） -->
      <div v-if="hasSearched && searchResults.length > 0" class="results-container">
        <div class="results-header">
          <div class="results-title-row">
            <h2 class="results-title">
              原始搜索结果
              <span class="results-count">({{ searchResults.length }} 条)</span>
            </h2>
            <button @click="toggleRawResults" class="toggle-btn">
              <ChevronDown v-if="showRawResults" :size="16" />
              <ChevronRight v-else :size="16" />
              <span>{{ showRawResults ? '收起' : '展开' }}</span>
            </button>
          </div>
        </div>

        <div v-show="showRawResults" class="results-list">
          <div v-for="result in searchResults" :key="result.chunkId" class="result-item">
            <div class="result-header">
              <div class="result-meta">
                <FileText :size="16" />
                <span class="result-filename">{{ result.metadata?.filename || '未知文件' }}</span>
                <span class="result-score">相似度: {{ (result.score * 100).toFixed(1) }}%</span>
              </div>
            </div>
            <div class="result-content">{{ result.content }}</div>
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

      <!-- 空状态 -->
      <div v-else-if="hasSearched && searchResults.length === 0 && searchComplete" class="empty-state">
        <FileSearch :size="48" />
        <p>未找到相关内容</p>
        <p class="empty-hint">尝试使用不同的关键词或选择其他知识库</p>
      </div>

      <!-- 初始状态 -->
      <div v-else-if="!hasSearched" class="initial-state">
        <Search :size="64" class="initial-icon" />
        <h3>开始搜索</h3>
        <p>输入关键词在知识库中查找相关内容</p>
        <div class="search-tips">
          <h4>搜索提示：</h4>
          <ul>
            <li>使用具体的关键词可以获得更准确的结果</li>
            <li>可以同时搜索多个知识库</li>
            <li>启用 LLM 智能加工可获得更易读的结果摘要</li>
            <li>原始搜索结果可以折叠隐藏，保持界面整洁</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { 
  Search, X, Loader, Database, FileSearch, FileText, 
  Sparkles, ChevronDown, ChevronRight 
} from 'lucide-vue-next'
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

interface LLMProcessedResult {
  summary: string
  keyPoints: string[]
  sources: Array<{
    filename: string
    relevance: string
  }>
  answer: string
}

const searchQuery = ref('')
const isSearching = ref(false)
const hasSearched = ref(false)
const searchComplete = ref(false)
const datasets = ref<Dataset[]>([])
const selectedDatasets = ref<string[]>([])
const searchResults = ref<SearchResult[]>([])
const enableLLMProcessing = ref(true)
const isLLMProcessing = ref(false)
const llmProcessedResult = ref<LLMProcessedResult | null>(null)
const showRawResults = ref(false)

// 获取知识库列表
const fetchDatasets = async () => {
  try {
    const response = await fetch(`${API_BASE}/datasets`)
    const data = await response.json()
    if (data.success) {
      datasets.value = data.data.datasets || []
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

// 切换原始结果显示
const toggleRawResults = () => {
  showRawResults.value = !showRawResults.value
}

// 执行搜索
const performSearch = async () => {
  if (!searchQuery.value.trim() || selectedDatasets.value.length === 0) {
    return
  }

  isSearching.value = true
  hasSearched.value = true
  searchResults.value = []
  searchComplete.value = false
  llmProcessedResult.value = null
  isLLMProcessing.value = false

  try {
    const response = await fetch(`${API_BASE}/search/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: searchQuery.value,
        datasetIds: selectedDatasets.value,
        options: {
          searchMode: 'hybrid',
          limit: 20,
          enableLLMProcessing: enableLLMProcessing.value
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

    searchComplete.value = true

  } catch (error) {
    console.error('搜索失败:', error)
    searchComplete.value = true
  } finally {
    isSearching.value = false
    isLLMProcessing.value = false
  }
}

// 处理进度事件
const handleProgressEvent = (eventData: any) => {
  const { results, processed } = eventData

  // 处理搜索结果
  if (results) {
    searchResults.value = results
  }

  // 处理 LLM 加工结果
  if (processed) {
    llmProcessedResult.value = processed
    isLLMProcessing.value = false
  }

  // LLM 开始处理
  if (eventData.message === '开始 LLM 处理') {
    isLLMProcessing.value = true
  }
}

// 清除搜索
const clearSearch = () => {
  searchQuery.value = ''
  searchResults.value = []
  hasSearched.value = false
  searchComplete.value = false
  llmProcessedResult.value = null
  isLLMProcessing.value = false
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
  margin-bottom: 1rem;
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

/* LLM 选项 */
.llm-option {
  margin-bottom: 1.5rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  color: var(--text-primary);
  font-size: 0.9375rem;
}

.checkbox-label input[type="checkbox"] {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.sparkle-icon {
  color: var(--accent-blue);
}

/* 知识库选择器 */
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

/* LLM 处理结果 */
.llm-result-container {
  margin-bottom: 2rem;
  padding: 1.5rem;
  background: linear-gradient(135deg, rgba(88, 166, 255, 0.05) 0%, rgba(88, 166, 255, 0.02) 100%);
  border-radius: 12px;
  border: 2px solid rgba(88, 166, 255, 0.3);
  box-shadow: 0 4px 12px rgba(88, 166, 255, 0.1);
}

.llm-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.llm-icon {
  color: var(--accent-blue);
  animation: sparkle 2s ease-in-out infinite;
}

@keyframes sparkle {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.7; transform: scale(1.1); }
}

.llm-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.llm-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.llm-section {
  background: var(--bg-secondary);
  padding: 1.25rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.section-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1rem 0;
}

.llm-summary {
  color: var(--text-primary);
  line-height: 1.8;
  font-size: 1rem;
  margin: 0;
}

.key-points-list {
  margin: 0;
  padding-left: 1.5rem;
  color: var(--text-primary);
  line-height: 1.8;
}

.key-points-list li {
  margin-bottom: 0.75rem;
}

.llm-answer {
  color: var(--text-primary);
  line-height: 1.8;
  font-size: 1rem;
  white-space: pre-wrap;
}

.sources-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.source-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.source-filename {
  flex: 1;
  font-weight: 600;
  color: var(--text-primary);
}

.source-relevance {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.llm-processing {
  text-align: center;
  padding: 2rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  margin-bottom: 2rem;
}

.llm-processing p {
  margin-top: 1rem;
  color: var(--text-secondary);
}

/* 搜索结果容器 */
.results-container {
  margin-bottom: 2rem;
}

.results-header {
  margin-bottom: 1rem;
}

.results-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.results-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.results-count {
  color: var(--text-secondary);
  font-weight: 400;
}

.toggle-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s;
}

.toggle-btn:hover {
  background: var(--bg-tertiary);
  border-color: var(--accent-blue);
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

/* 空状态和初始状态 */
.empty-state,
.initial-state {
  text-align: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.empty-state svg,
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

.empty-hint {
  font-size: 0.875rem;
  margin-top: 0.5rem;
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

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
