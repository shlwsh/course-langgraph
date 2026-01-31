<template>
  <div class="knowledge-search-view">
    <div class="search-container">
      <div class="search-header">
        <h1 class="title">知识库检索</h1>
        <p class="subtitle">在所有知识库中搜索相关内容</p>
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

        <div v-if="isSearching" class="loading-state">
          <Loader :size="32" class="spinner" />
          <p>正在搜索...</p>
        </div>

        <div v-else-if="searchResults.length === 0" class="empty-state">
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
            <div class="result-footer">
              <span class="result-dataset">{{ getDatasetName(result.datasetId) }}</span>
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
            <li>支持向量相似度搜索和关键词匹配</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { Search, X, Loader, Database, FileSearch, FileText } from 'lucide-vue-next'

interface Dataset {
  id: string
  name: string
  description?: string
  documentCount?: number
}

interface SearchResult {
  chunkId: string
  documentId: string
  datasetId: string
  content: string
  score: number
  metadata?: {
    filename?: string
    chunkIndex?: number
    [key: string]: any
  }
}

const searchQuery = ref('')
const isSearching = ref(false)
const hasSearched = ref(false)
const datasets = ref<Dataset[]>([])
const selectedDatasets = ref<string[]>([])
const searchResults = ref<SearchResult[]>([])

// 获取知识库列表
const fetchDatasets = async () => {
  try {
    const response = await fetch('/api/datasets')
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

// 执行搜索
const performSearch = async () => {
  if (!searchQuery.value.trim() || selectedDatasets.value.length === 0) {
    return
  }

  isSearching.value = true
  hasSearched.value = true
  searchResults.value = []

  try {
    // 对每个选中的知识库执行搜索
    const searchPromises = selectedDatasets.value.map(async (datasetId) => {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery.value,
          datasetIds: [datasetId],
          limit: 10,
          searchType: 'hybrid'
        })
      })
      const data = await response.json()
      return data.success ? data.data.results || [] : []
    })

    const results = await Promise.all(searchPromises)
    searchResults.value = results.flat().sort((a, b) => b.score - a.score)
  } catch (error) {
    console.error('搜索失败:', error)
  } finally {
    isSearching.value = false
  }
}

// 清除搜索
const clearSearch = () => {
  searchQuery.value = ''
  searchResults.value = []
  hasSearched.value = false
}

// 获取知识库名称
const getDatasetName = (datasetId: string) => {
  const dataset = datasets.value.find(d => d.id === datasetId)
  return dataset?.name || '未知知识库'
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
  max-width: 1200px;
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

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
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
  max-width: 500px;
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
