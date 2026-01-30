<template>
  <div class="search-view">
    <div class="search-header">
      <h1>知识库搜索</h1>
    </div>

    <!-- 搜索框 -->
    <div class="search-box">
      <input 
        v-model="searchQuery"
        @keyup.enter="performSearch"
        placeholder="输入搜索关键词..."
        class="search-input"
      />
      <button @click="performSearch" class="search-btn" :disabled="searching">
        {{ searching ? '搜索中...' : '搜索' }}
      </button>
    </div>

    <!-- 搜索选项 -->
    <div class="search-options">
      <label>
        <input type="checkbox" v-model="options.includeContent" />
        包含内容
      </label>
      <label>
        <input type="checkbox" v-model="options.highlightQuery" />
        高亮显示
      </label>
      <select v-model="options.searchMode">
        <option value="hybrid">混合搜索</option>
        <option value="keyword">关键词搜索</option>
        <option value="vector">向量搜索</option>
        <option value="pageindex">PageIndex搜索</option>
      </select>
    </div>

    <!-- 搜索结果 -->
    <div v-if="searchResults" class="search-results">
      <div class="results-header">
        <span>找到 {{ searchResults.totalResults }} 个结果</span>
        <span class="search-time">耗时: {{ searchResults.searchTime }}ms</span>
      </div>

      <div v-if="searchResults.results.length === 0" class="no-results">
        没有找到相关结果
      </div>

      <div v-else class="results-list">
        <div 
          v-for="result in searchResults.results" 
          :key="result.chunkId"
          class="result-item"
        >
          <div class="result-header">
            <span class="result-score">相关度: {{ (result.score * 100).toFixed(1) }}%</span>
            <span class="result-filename">{{ result.metadata.filename || '未知文件' }}</span>
          </div>
          <div 
            class="result-content"
            v-html="result.highlightedContent || result.content"
          ></div>
          <div class="result-meta">
            <span v-if="result.metadata.pageindexPath">
              路径: {{ result.metadata.pageindexPath.join(' > ') }}
            </span>
            <span>块索引: {{ result.metadata.chunkIndex }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 流式搜索结果 -->
    <div v-if="streamingResults.length > 0" class="streaming-results">
      <h3>实时结果</h3>
      <div class="results-list">
        <div 
          v-for="(result, index) in streamingResults" 
          :key="index"
          class="result-item"
        >
          <div class="result-content">{{ result.content }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

interface SearchResult {
  query: string;
  totalResults: number;
  results: Array<{
    documentId: string;
    chunkId: string;
    score: number;
    content: string;
    highlightedContent?: string;
    metadata: {
      filename: string;
      fileType: string;
      chunkIndex: number;
      pageindexPath?: string[];
    };
  }>;
  searchTime: number;
  searchId: string;
}

const searchQuery = ref('');
const searching = ref(false);
const searchResults = ref<SearchResult | null>(null);
const streamingResults = ref<any[]>([]);

const options = ref({
  includeContent: true,
  highlightQuery: true,
  searchMode: 'hybrid'
});

const API_BASE = 'http://localhost:3000/api';

async function performSearch() {
  if (!searchQuery.value.trim()) return;

  searching.value = true;
  searchResults.value = null;

  try {
    const payload = {
      query: searchQuery.value,
      datasetIds: [], // 可以从 URL 参数或选择器获取
      options: {
        limit: 20,
        includeContent: options.value.includeContent,
        highlightQuery: options.value.highlightQuery,
        searchMode: options.value.searchMode
      }
    };

    const response = await fetch(`${API_BASE}/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    
    if (data.success) {
      searchResults.value = data.data;
    } else {
      alert(data.error || '搜索失败');
    }
  } catch (error) {
    console.error('搜索失败:', error);
    alert('搜索失败');
  } finally {
    searching.value = false;
  }
}

async function performStreamSearch() {
  if (!searchQuery.value.trim()) return;

  searching.value = true;
  streamingResults.value = [];

  try {
    const payload = {
      query: searchQuery.value,
      datasetIds: [],
      options: {
        limit: 20,
        searchMode: options.value.searchMode
      }
    };

    const response = await fetch(`${API_BASE}/search/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) return;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = JSON.parse(line.slice(6));
          
          if (data.type === 'result') {
            streamingResults.value.push(data.data);
          } else if (data.type === 'complete') {
            console.log('搜索完成:', data.data);
          } else if (data.type === 'error') {
            console.error('搜索错误:', data.data);
          }
        }
      }
    }
  } catch (error) {
    console.error('流式搜索失败:', error);
    alert('搜索失败');
  } finally {
    searching.value = false;
  }
}
</script>

<style scoped>
.search-view {
  padding: 20px;
  max-width: 1000px;
  margin: 0 auto;
}

.search-header {
  margin-bottom: 30px;
}

.search-box {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
}

.search-input {
  flex: 1;
  padding: 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 16px;
}

.search-btn {
  padding: 12px 24px;
  background: #007bff;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}

.search-btn:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.search-options {
  display: flex;
  gap: 20px;
  margin-bottom: 30px;
  padding: 15px;
  background: #f8f9fa;
  border-radius: 4px;
}

.search-options label {
  display: flex;
  align-items: center;
  gap: 5px;
}

.search-options select {
  padding: 5px 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.results-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 20px;
  padding-bottom: 10px;
  border-bottom: 2px solid #007bff;
}

.search-time {
  color: #666;
  font-size: 14px;
}

.results-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.result-item {
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 20px;
  background: white;
}

.result-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
}

.result-score {
  background: #007bff;
  color: white;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
}

.result-filename {
  color: #666;
  font-size: 14px;
}

.result-content {
  margin-bottom: 10px;
  line-height: 1.6;
}

.result-content :deep(mark) {
  background: #ffeb3b;
  padding: 2px 4px;
  border-radius: 2px;
}

.result-meta {
  display: flex;
  gap: 15px;
  font-size: 12px;
  color: #888;
}

.no-results {
  text-align: center;
  padding: 40px;
  color: #666;
}
</style>
