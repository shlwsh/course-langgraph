<template>
  <div class="document-preview-view">
    <!-- 顶部导航栏 -->
    <div class="top-bar">
      <div class="breadcrumb">
        <router-link to="/knowledge">知识库</router-link>
        <span class="separator">/</span>
        <router-link :to="`/datasets/${datasetId}/documents`">文档管理</router-link>
        <span class="separator">/</span>
        <span>{{ document?.originalFilename || '文档预览' }}</span>
      </div>
      
      <div class="actions">
        <button @click="downloadDocument" class="btn-action">
          <Download :size="18" />
          <span>下载原文件</span>
        </button>
        <button @click="downloadMarkdown" class="btn-action" v-if="pageIndexMarkdown">
          <FileDown :size="18" />
          <span>下载 Markdown</span>
        </button>
        <button @click="goBack" class="btn-action">
          <ArrowLeft :size="18" />
          <span>返回</span>
        </button>
      </div>
    </div>

    <!-- 主内容区 -->
    <div class="main-content">
      <div v-if="loading" class="loading-state">
        <Loader :size="48" class="spinner" />
        <p>加载中...</p>
      </div>

      <div v-else-if="error" class="error-state">
        <AlertCircle :size="48" />
        <p>{{ error }}</p>
        <button @click="loadDocument" class="btn-retry">重试</button>
      </div>

      <div v-else class="content-container">
        <!-- 左侧：文档信息和选项卡 -->
        <div class="left-panel">
          <!-- 文档信息卡片 -->
          <div class="info-card">
            <div class="card-header">
              <FileText :size="20" />
              <h3>文档信息</h3>
            </div>
            <div class="card-body">
              <div class="info-item">
                <span class="label">文件名</span>
                <span class="value">{{ document?.originalFilename }}</span>
              </div>
              <div class="info-item">
                <span class="label">文件类型</span>
                <span class="value">{{ document?.fileType }}</span>
              </div>
              <div class="info-item">
                <span class="label">文件大小</span>
                <span class="value">{{ formatSize(document?.fileSize || 0) }}</span>
              </div>
              <div class="info-item">
                <span class="label">处理状态</span>
                <span :class="['status-badge', `status-${document?.processingStatus}`]">
                  {{ statusText[document?.processingStatus || 'pending'] }}
                </span>
              </div>
              <div class="info-item" v-if="document?.extractedMetadata?.pageCount">
                <span class="label">页数</span>
                <span class="value">{{ document.extractedMetadata.pageCount }}</span>
              </div>
              <div class="info-item" v-if="document?.extractedMetadata?.wordCount">
                <span class="label">字数</span>
                <span class="value">{{ document.extractedMetadata.wordCount }}</span>
              </div>
              <div class="info-item">
                <span class="label">块数量</span>
                <span class="value">{{ document?.chunkCount || 0 }}</span>
              </div>
              <div class="info-item">
                <span class="label">上传时间</span>
                <span class="value">{{ formatDate(document?.createdAt || '') }}</span>
              </div>
            </div>
          </div>

          <!-- 选项卡切换 -->
          <div class="tabs-card">
            <div class="tabs-header">
              <button
                v-for="tab in tabs"
                :key="tab.key"
                :class="['tab-button', { active: activeTab === tab.key }]"
                @click="activeTab = tab.key"
              >
                <component :is="tab.icon" :size="18" />
                <span>{{ tab.label }}</span>
                <span class="tab-count" v-if="tab.count !== undefined">({{ tab.count }})</span>
              </button>
            </div>
          </div>
        </div>

        <!-- 右侧：内容展示区 -->
        <div class="right-panel">
          <!-- 文档块视图 -->
          <div v-if="activeTab === 'chunks'" class="content-view">
            <div class="view-header">
              <h2>文档块列表</h2>
              <span class="count-badge">共 {{ chunks.length }} 个块</span>
            </div>
            
            <div v-if="chunks.length === 0" class="empty-state">
              <FileSearch :size="48" />
              <p>暂无文档块数据</p>
            </div>
            
            <div v-else class="chunks-list">
              <div
                v-for="chunk in chunks"
                :key="chunk.id"
                class="chunk-item"
              >
                <div class="chunk-header">
                  <span class="chunk-index">#{{ chunk.chunkIndex + 1 }}</span>
                  <span class="chunk-type">{{ chunk.chunkType }}</span>
                  <span class="chunk-tokens" v-if="chunk.tokenCount">
                    {{ chunk.tokenCount }} tokens
                  </span>
                </div>
                <div class="chunk-content">{{ chunk.content }}</div>
                <div class="chunk-meta">
                  <span>偏移: {{ chunk.startOffset }} - {{ chunk.endOffset }}</span>
                  <span>哈希: {{ chunk.contentHash.substring(0, 8) }}...</span>
                </div>
              </div>
            </div>
          </div>

          <!-- PageIndex Markdown 视图 -->
          <div v-else-if="activeTab === 'pageindex'" class="content-view">
            <div class="view-header">
              <h2>PageIndex 结构</h2>
              <span class="count-badge">共 {{ pageIndexEntries.length }} 个条目</span>
            </div>
            
            <div v-if="!pageIndexMarkdown" class="empty-state">
              <FileSearch :size="48" />
              <p>暂无 PageIndex 数据</p>
              <p class="hint">PageIndex 需要在知识库配置中启用</p>
            </div>
            
            <div v-else class="markdown-view">
              <div class="markdown-content" v-html="renderedMarkdown"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    AlertCircle,
    ArrowLeft,
    Download, FileDown,
    FileSearch,
    FileText,
    GitBranch,
    Layers,
    Loader
} from 'lucide-vue-next';
import { marked } from 'marked';
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { API_BASE } from '../config/api';

interface Document {
  id: string;
  datasetId: string;
  filename: string;
  originalFilename: string;
  fileType: string;
  fileSize: number;
  processingStatus: string;
  extractedMetadata?: {
    pageCount?: number;
    wordCount?: number;
  };
  chunkCount: number;
  createdAt: string;
}

interface Chunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  contentHash: string;
  startOffset: number;
  endOffset: number;
  chunkType: string;
  tokenCount?: number;
}

interface PageIndexEntry {
  id: string;
  documentId: string;
  sectionPath: string[];
  content: string;
  structureType: string;
  semanticTags: string[];
}

const route = useRoute();
const router = useRouter();
const documentId = computed(() => route.params.id as string);
const datasetId = computed(() => route.query.datasetId as string);

const document = ref<Document | null>(null);
const chunks = ref<Chunk[]>([]);
const pageIndexEntries = ref<PageIndexEntry[]>([]);
const pageIndexMarkdown = ref<string>('');
const loading = ref(false);
const error = ref('');
const activeTab = ref<'chunks' | 'pageindex'>('chunks');

const statusText: Record<string, string> = {
  pending: '待处理',
  processing: '处理中',
  completed: '已完成',
  failed: '失败'
};

const tabs = computed(() => [
  {
    key: 'chunks',
    label: '文档块',
    icon: Layers,
    count: chunks.value.length
  },
  {
    key: 'pageindex',
    label: 'PageIndex',
    icon: GitBranch,
    count: pageIndexEntries.value.length
  }
]);

const renderedMarkdown = computed(() => {
  if (!pageIndexMarkdown.value) return '';
  return marked(pageIndexMarkdown.value);
});

onMounted(() => {
  loadDocument();
});

async function loadDocument() {
  loading.value = true;
  error.value = '';
  
  try {
    // 加载文档信息
    const docResponse = await fetch(`${API_BASE}/documents/${documentId.value}`);
    const docData = await docResponse.json();
    
    if (!docData.success) {
      throw new Error(docData.error || '加载文档失败');
    }
    
    document.value = docData.data;
    
    // 并行加载块和 PageIndex
    await Promise.all([
      loadChunks(),
      loadPageIndex()
    ]);
  } catch (err: any) {
    error.value = err.message || '加载失败';
    console.error('加载文档失败:', err);
  } finally {
    loading.value = false;
  }
}

async function loadChunks() {
  try {
    const response = await fetch(`${API_BASE}/documents/${documentId.value}/chunks`);
    const data = await response.json();
    
    if (data.success) {
      chunks.value = data.data.chunks;
    }
  } catch (err) {
    console.error('加载文档块失败:', err);
  }
}

async function loadPageIndex() {
  try {
    const response = await fetch(`${API_BASE}/documents/${documentId.value}/pageindex`);
    const data = await response.json();
    
    if (data.success) {
      pageIndexMarkdown.value = data.data.markdown;
      pageIndexEntries.value = data.data.entries;
    }
  } catch (err) {
    console.error('加载 PageIndex 失败:', err);
  }
}

async function downloadDocument() {
  try {
    const link = document.createElement('a');
    link.href = `${API_BASE}/documents/${documentId.value}/download`;
    link.download = document.value?.originalFilename || 'document';
    link.click();
  } catch (err) {
    console.error('下载文档失败:', err);
    alert('下载失败');
  }
}

function downloadMarkdown() {
  if (!pageIndexMarkdown.value) return;
  
  const blob = new Blob([pageIndexMarkdown.value], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${document.value?.originalFilename || 'document'}_pageindex.md`;
  link.click();
  URL.revokeObjectURL(url);
}

function goBack() {
  if (datasetId.value) {
    router.push(`/datasets/${datasetId.value}/documents`);
  } else {
    router.back();
  }
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}
</script>

<style scoped>
.document-preview-view {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  overflow: hidden;
}

/* 顶部导航栏 */
.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 2rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-secondary);
}

.breadcrumb {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.breadcrumb a {
  color: var(--accent-blue);
  text-decoration: none;
}

.breadcrumb a:hover {
  text-decoration: underline;
}

.separator {
  margin: 0 0.5rem;
}

.actions {
  display: flex;
  gap: 0.75rem;
}

.btn-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-action:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
  transform: translateY(-1px);
}

/* 主内容区 */
.main-content {
  flex: 1;
  overflow: hidden;
  padding: 1.5rem 2rem;
}

.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 1rem;
  color: var(--text-secondary);
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.btn-retry {
  padding: 0.625rem 1.5rem;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
}

.content-container {
  display: flex;
  gap: 1.5rem;
  height: 100%;
}

/* 左侧面板 */
.left-panel {
  width: 320px;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  flex-shrink: 0;
}

.info-card,
.tabs-card {
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  overflow: hidden;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-tertiary);
}

.card-header h3 {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}

.card-body {
  padding: 1.5rem;
}

.info-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--border);
}

.info-item:last-child {
  border-bottom: none;
}

.info-item .label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  min-width: 80px;
}

.info-item .value {
  font-size: 0.875rem;
  color: var(--text-primary);
  text-align: right;
  flex: 1;
  word-break: break-word;
}

.status-badge {
  padding: 0.25rem 0.625rem;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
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

/* 选项卡 */
.tabs-header {
  display: flex;
  flex-direction: column;
}

.tab-button {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem 1.5rem;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  text-align: left;
}

.tab-button:last-child {
  border-bottom: none;
}

.tab-button:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.tab-button.active {
  background: var(--bg-tertiary);
  color: var(--accent-blue);
  border-left: 3px solid var(--accent-blue);
}

.tab-count {
  margin-left: auto;
  color: var(--text-secondary);
  font-size: 0.75rem;
}

/* 右侧面板 */
.right-panel {
  flex: 1;
  overflow: hidden;
}

.content-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  overflow: hidden;
}

.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-tertiary);
}

.view-header h2 {
  font-size: 1.125rem;
  font-weight: 600;
  margin: 0;
}

.count-badge {
  padding: 0.375rem 0.75rem;
  background: var(--bg-primary);
  border-radius: 12px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  color: var(--text-secondary);
}

.hint {
  font-size: 0.875rem;
  color: var(--text-tertiary);
}

/* 文档块列表 */
.chunks-list {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
}

.chunk-item {
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1rem;
  margin-bottom: 1rem;
}

.chunk-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.chunk-index {
  font-weight: 700;
  color: var(--accent-blue);
  font-size: 0.875rem;
}

.chunk-type {
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.chunk-tokens {
  margin-left: auto;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.chunk-content {
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  margin-bottom: 0.75rem;
}

.chunk-meta {
  display: flex;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

/* Markdown 视图 */
.markdown-view {
  flex: 1;
  overflow-y: auto;
  padding: 2rem;
}

.markdown-content {
  max-width: 800px;
  margin: 0 auto;
  line-height: 1.8;
  color: var(--text-primary);
}

.markdown-content :deep(h1) {
  font-size: 2rem;
  font-weight: 700;
  margin: 2rem 0 1rem;
  padding-bottom: 0.5rem;
  border-bottom: 2px solid var(--border);
}

.markdown-content :deep(h2) {
  font-size: 1.5rem;
  font-weight: 600;
  margin: 1.5rem 0 0.75rem;
}

.markdown-content :deep(h3) {
  font-size: 1.25rem;
  font-weight: 600;
  margin: 1.25rem 0 0.5rem;
}

.markdown-content :deep(p) {
  margin: 0.75rem 0;
}

.markdown-content :deep(ul),
.markdown-content :deep(ol) {
  margin: 0.75rem 0;
  padding-left: 2rem;
}

.markdown-content :deep(li) {
  margin: 0.5rem 0;
}

.markdown-content :deep(blockquote) {
  margin: 1rem 0;
  padding: 0.75rem 1rem;
  background: var(--bg-tertiary);
  border-left: 4px solid var(--accent-blue);
  color: var(--text-secondary);
}

.markdown-content :deep(code) {
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-family: monospace;
  font-size: 0.875rem;
}

.markdown-content :deep(pre) {
  margin: 1rem 0;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 8px;
  overflow-x: auto;
}

.markdown-content :deep(hr) {
  margin: 2rem 0;
  border: none;
  border-top: 1px solid var(--border);
}
</style>
