<template>
  <div class="search-accuracy-tester">
    <!-- 测试输入 -->
    <div class="test-input-section">
      <h4>检索精度测试</h4>
      <div class="input-group">
        <input
          v-model="testQuery"
          type="text"
          placeholder="输入测试查询..."
          class="test-input"
          @keyup.enter="runTest"
        />
        <button
          @click="runTest"
          :disabled="!testQuery || testing"
          class="btn-test"
        >
          <Search v-if="!testing" :size="16" />
          <Loader v-else :size="16" class="spinner" />
          {{ testing ? "测试中..." : "开始测试" }}
        </button>
      </div>

      <!-- 测试选项 -->
      <div class="test-options">
        <label class="option-item">
          <input type="checkbox" v-model="options.includeMetadata" />
          <span>包含元数据</span>
        </label>
        <label class="option-item">
          <input type="checkbox" v-model="options.showScoreBreakdown" />
          <span>显示得分分解</span>
        </label>
        <label class="option-item">
          <input type="checkbox" v-model="options.measureTime" />
          <span>测量响应时间</span>
        </label>
      </div>
    </div>

    <!-- 测试结果 -->
    <div v-if="testResults.length > 0" class="test-results-section">
      <div class="results-header">
        <h4>测试结果</h4>
        <div class="results-stats">
          <span class="stat-item">
            <Clock :size="14" />
            响应时间: <strong>{{ lastResponseTime }}ms</strong>
          </span>
          <span class="stat-item">
            <FileText :size="14" />
            结果数量: <strong>{{ testResults.length }}</strong>
          </span>
          <span v-if="averageScore" class="stat-item">
            <TrendingUp :size="14" />
            平均得分: <strong>{{ averageScore.toFixed(3) }}</strong>
          </span>
        </div>
      </div>

      <!-- 结果列表 -->
      <div class="results-list">
        <div
          v-for="(result, index) in testResults"
          :key="index"
          class="result-item"
        >
          <div class="result-rank">
            <span class="rank-number">#{{ index + 1 }}</span>
            <span class="rank-score"
              >{{ (result.score * 100).toFixed(1) }}%</span
            >
          </div>

          <div class="result-content">
            <div class="result-meta">
              <FileText :size="14" />
              <span class="filename">{{
                result.metadata?.filename || "未知文件"
              }}</span>
              <span
                v-if="result.metadata?.chunkIndex !== undefined"
                class="chunk-index"
              >
                块 #{{ result.metadata.chunkIndex }}
              </span>
            </div>

            <div class="result-text">{{ result.content }}</div>

            <!-- 页面引用 -->
            <div
              v-if="result.metadata?.pageReferences?.length"
              class="result-pages"
            >
              <span class="pages-label">页面引用:</span>
              <span
                v-for="page in result.metadata.pageReferences"
                :key="page"
                class="page-tag"
              >
                第{{ page }}页
              </span>
            </div>

            <!-- 得分分解 -->
            <div
              v-if="
                options.showScoreBreakdown && result.metadata?.relevanceFactors
              "
              class="score-breakdown"
            >
              <div class="breakdown-title">得分构成:</div>
              <div class="breakdown-items">
                <div
                  v-if="
                    result.metadata.relevanceFactors.vectorScore !== undefined
                  "
                  class="breakdown-item"
                >
                  <span class="breakdown-label">向量:</span>
                  <div class="breakdown-bar">
                    <div
                      class="breakdown-fill vector"
                      :style="{
                        width:
                          result.metadata.relevanceFactors.vectorScore * 100 +
                          '%',
                      }"
                    ></div>
                  </div>
                  <span class="breakdown-value">{{
                    result.metadata.relevanceFactors.vectorScore.toFixed(3)
                  }}</span>
                </div>
                <div
                  v-if="
                    result.metadata.relevanceFactors.keywordScore !== undefined
                  "
                  class="breakdown-item"
                >
                  <span class="breakdown-label">关键词:</span>
                  <div class="breakdown-bar">
                    <div
                      class="breakdown-fill keyword"
                      :style="{
                        width:
                          result.metadata.relevanceFactors.keywordScore * 100 +
                          '%',
                      }"
                    ></div>
                  </div>
                  <span class="breakdown-value">{{
                    result.metadata.relevanceFactors.keywordScore.toFixed(3)
                  }}</span>
                </div>
                <div
                  v-if="
                    result.metadata.relevanceFactors.pageIndexScore !==
                    undefined
                  "
                  class="breakdown-item"
                >
                  <span class="breakdown-label">PageIndex:</span>
                  <div class="breakdown-bar">
                    <div
                      class="breakdown-fill pageindex"
                      :style="{
                        width:
                          result.metadata.relevanceFactors.pageIndexScore *
                            100 +
                          '%',
                      }"
                    ></div>
                  </div>
                  <span class="breakdown-value">{{
                    result.metadata.relevanceFactors.pageIndexScore.toFixed(3)
                  }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 历史测试记录 -->
    <div v-if="testHistory.length > 0" class="test-history-section">
      <div class="history-header">
        <h4>测试历史</h4>
        <button @click="clearHistory" class="btn-clear">
          <Trash2 :size="14" />
          清空
        </button>
      </div>
      <div class="history-list">
        <div
          v-for="(record, index) in testHistory"
          :key="index"
          class="history-item"
          @click="loadHistoryRecord(record)"
        >
          <div class="history-query">{{ record.query }}</div>
          <div class="history-meta">
            <span>{{ record.resultCount }} 条结果</span>
            <span>{{ record.responseTime }}ms</span>
            <span>{{ formatTime(record.timestamp) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    Clock,
    FileText,
    Loader,
    Search,
    Trash2,
    TrendingUp,
} from "lucide-vue-next";
import { computed, ref } from "vue";
import { API_BASE } from "../config/api";

interface SearchResult {
  chunkId: string;
  documentId: string;
  content: string;
  score: number;
  metadata?: {
    filename?: string;
    chunkIndex?: number;
    pageReferences?: number[];
    relevanceFactors?: {
      vectorScore?: number;
      keywordScore?: number;
      pageIndexScore?: number;
    };
  };
}

interface TestRecord {
  query: string;
  results: SearchResult[];
  responseTime: number;
  resultCount: number;
  timestamp: string;
}

interface Props {
  datasetIds?: string[];
}

const props = defineProps<Props>();

const testQuery = ref("");
const testing = ref(false);
const testResults = ref<SearchResult[]>([]);
const lastResponseTime = ref(0);
const testHistory = ref<TestRecord[]>([]);

const options = ref({
  includeMetadata: true,
  showScoreBreakdown: true,
  measureTime: true,
});

const averageScore = computed(() => {
  if (testResults.value.length === 0) return 0;
  const sum = testResults.value.reduce((acc, r) => acc + r.score, 0);
  return sum / testResults.value.length;
});

async function runTest() {
  if (!testQuery.value || testing.value) return;

  testing.value = true;
  const startTime = Date.now();

  try {
    const response = await fetch(`${API_BASE}/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: testQuery.value,
        datasetIds: props.datasetIds || [],
        options: {
          searchMode: "hybrid",
          limit: 20,
          includeMetadata: options.value.includeMetadata,
        },
      }),
    });

    const data = await response.json();

    if (data.success) {
      testResults.value = data.data.results || [];
      lastResponseTime.value = Date.now() - startTime;

      // 添加到历史记录
      testHistory.value.unshift({
        query: testQuery.value,
        results: testResults.value,
        responseTime: lastResponseTime.value,
        resultCount: testResults.value.length,
        timestamp: new Date().toISOString(),
      });

      // 限制历史记录数量
      if (testHistory.value.length > 10) {
        testHistory.value = testHistory.value.slice(0, 10);
      }
    } else {
      alert("测试失败: " + data.error);
    }
  } catch (error: any) {
    alert("测试失败: " + error.message);
  } finally {
    testing.value = false;
  }
}

function loadHistoryRecord(record: TestRecord) {
  testQuery.value = record.query;
  testResults.value = record.results;
  lastResponseTime.value = record.responseTime;
}

function clearHistory() {
  if (confirm("确定要清空测试历史吗？")) {
    testHistory.value = [];
  }
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
</script>

<style scoped>
.search-accuracy-tester {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: 1.5rem;
}

.test-input-section {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1.5rem;
}

.test-input-section h4 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.input-group {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.test-input {
  flex: 1;
  padding: 0.75rem 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.9375rem;
}

.test-input:focus {
  outline: none;
  border-color: var(--accent-blue);
}

.btn-test {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--accent-blue);
  border: none;
  border-radius: 6px;
  color: white;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-test:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-test:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.test-options {
  display: flex;
  gap: 1.5rem;
  flex-wrap: wrap;
}

.option-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.option-item input[type="checkbox"] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.test-results-section,
.test-history-section {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1.5rem;
}

.results-header,
.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.results-header h4,
.history-header h4 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.results-stats {
  display: flex;
  gap: 1.5rem;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.stat-item strong {
  color: var(--accent-blue);
  font-weight: 700;
}

.results-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.result-item {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.result-rank {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
}

.rank-number {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--accent-blue);
}

.rank-score {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.result-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.result-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.filename {
  font-weight: 600;
  color: var(--text-primary);
}

.chunk-index {
  padding: 0.125rem 0.375rem;
  background: var(--bg-primary);
  border-radius: 3px;
  font-size: 0.75rem;
}

.result-text {
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--text-primary);
}

.result-pages {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.pages-label {
  font-size: 0.75rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.page-tag {
  padding: 0.25rem 0.5rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.score-breakdown {
  padding: 0.75rem;
  background: var(--bg-primary);
  border-radius: 6px;
}

.breakdown-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.breakdown-items {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.breakdown-item {
  display: grid;
  grid-template-columns: 70px 1fr 60px;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
}

.breakdown-label {
  color: var(--text-secondary);
  font-weight: 600;
}

.breakdown-bar {
  height: 6px;
  background: var(--bg-tertiary);
  border-radius: 3px;
  overflow: hidden;
}

.breakdown-fill {
  height: 100%;
  transition: width 0.3s ease;
}

.breakdown-fill.vector {
  background: linear-gradient(90deg, #3b82f6, #60a5fa);
}

.breakdown-fill.keyword {
  background: linear-gradient(90deg, #10b981, #34d399);
}

.breakdown-fill.pageindex {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
}

.breakdown-value {
  text-align: right;
  font-family: monospace;
  color: var(--text-primary);
  font-weight: 600;
}

.btn-clear {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-clear:hover {
  border-color: #ef4444;
  color: #ef4444;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.history-item {
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
  cursor: pointer;
  transition: all 0.2s;
}

.history-item:hover {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.05);
}

.history-query {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.375rem;
}

.history-meta {
  display: flex;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}
</style>
