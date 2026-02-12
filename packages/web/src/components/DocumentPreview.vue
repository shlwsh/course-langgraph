<template>
  <div class="document-preview">
    <div v-if="loading" class="loading-state">
      <Loader :size="32" class="spinner" />
      <p>加载预览...</p>
    </div>

    <div v-else class="preview-container">
      <!-- 视图切换 -->
      <div class="view-selector">
        <button
          v-for="view in viewModes"
          :key="view.value"
          :class="['view-btn', { active: currentView === view.value }]"
          @click="currentView = view.value"
        >
          <component :is="view.icon" :size="16" />
          {{ view.label }}
        </button>
      </div>

      <!-- 并排视图 -->
      <div v-if="currentView === 'split'" class="split-view">
        <!-- 原始文档预览 -->
        <div class="preview-panel">
          <div class="panel-header">
            <h4>
              <FileText :size="18" />
              原始文档
            </h4>
            <button @click="downloadOriginal" class="btn-download">
              <Download :size="14" />
              下载
            </button>
          </div>
          <div class="panel-content">
            <div v-if="!originalContent" class="empty-content">
              <AlertCircle :size="32" />
              <p>原始文档不可预览</p>
              <p class="hint">{{ document?.fileType }} 格式需要下载后查看</p>
            </div>
            <div v-else class="content-display" v-html="originalContent"></div>
          </div>
        </div>

        <!-- Markdown 预览 -->
        <div class="preview-panel">
          <div class="panel-header">
            <h4>
              <FileCode :size="18" />
              结构化 Markdown
            </h4>
            <button @click="downloadMarkdown" class="btn-download">
              <Download :size="14" />
              下载
            </button>
          </div>
          <div class="panel-content">
            <div v-if="!markdownContent" class="empty-content">
              <AlertCircle :size="32" />
              <p>Markdown 文件未生成</p>
            </div>
            <div
              v-else
              class="markdown-display"
              v-html="renderMarkdown(markdownContent)"
            ></div>
          </div>
        </div>
      </div>

      <!-- 分片列表视图 -->
      <div v-if="currentView === 'chunks'" class="chunks-view">
        <div class="chunks-header">
          <h4>
            <Grid :size="18" />
            分片列表
            <span class="chunk-count">({{ chunks.length }} 个分片)</span>
          </h4>
          <div class="chunks-filters">
            <input
              v-model="chunkSearch"
              type="text"
              placeholder="搜索分片内容..."
              class="search-input"
            />
          </div>
        </div>
        <div class="chunks-list">
          <div
            v-for="(chunk, index) in filteredChunks"
            :key="chunk.id"
            class="chunk-item"
          >
            <div class="chunk-header">
              <span class="chunk-index">#{{ index + 1 }}</span>
              <span v-if="chunk.pageReferences?.length" class="chunk-pages">
                <FileText :size="12" />
                页面: {{ chunk.pageReferences.join(", ") }}
              </span>
              <span v-if="chunk.metadata?.chunkType" class="chunk-type">
                {{ getTypeText(chunk.metadata.chunkType) }}
              </span>
            </div>
            <div
              class="chunk-content"
              v-html="highlightPageReferences(chunk.content)"
            ></div>
            <div v-if="chunk.metadata?.semanticTags?.length" class="chunk-tags">
              <Tag :size="12" />
              <span
                v-for="tag in chunk.metadata.semanticTags"
                :key="tag"
                class="tag-item"
              >
                {{ tag }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Markdown 源码视图 -->
      <div v-if="currentView === 'source'" class="source-view">
        <div class="source-header">
          <h4>
            <Code :size="18" />
            Markdown 源码
          </h4>
          <button @click="copySource" class="btn-copy">
            <Copy :size="14" />
            复制
          </button>
        </div>
        <div class="source-content">
          <pre><code>{{ markdownContent }}</code></pre>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    AlertCircle,
    Code,
    Copy,
    Download,
    FileCode,
    FileText,
    Grid,
    Loader,
    Tag,
} from "lucide-vue-next";
import { marked } from "marked";
import { computed, onMounted, ref } from "vue";
import { API_BASE } from "../config/api";

interface Props {
  documentId: string;
}

const props = defineProps<Props>();

const document = ref<any>(null);
const originalContent = ref("");
const markdownContent = ref("");
const chunks = ref<any[]>([]);
const loading = ref(true);
const currentView = ref<"split" | "chunks" | "source">("split");
const chunkSearch = ref("");

const viewModes = [
  { value: "split", label: "并排对比", icon: FileText },
  { value: "chunks", label: "分片列表", icon: Grid },
  { value: "source", label: "Markdown 源码", icon: Code },
];

const filteredChunks = computed(() => {
  if (!chunkSearch.value) return chunks.value;
  const search = chunkSearch.value.toLowerCase();
  return chunks.value.filter((chunk) =>
    chunk.content.toLowerCase().includes(search),
  );
});

onMounted(async () => {
  await loadDocument();
  await loadMarkdown();
  await loadChunks();
  loading.value = false;
});

async function loadDocument() {
  try {
    const response = await fetch(`${API_BASE}/documents/${props.documentId}`);
    const data = await response.json();
    if (data.success) {
      document.value = data.data;
    }
  } catch (error) {
    console.error("加载文档失败:", error);
  }
}

async function loadMarkdown() {
  try {
    const response = await fetch(
      `${API_BASE}/documents/${props.documentId}/markdown`,
    );
    if (response.ok) {
      markdownContent.value = await response.text();
    }
  } catch (error) {
    console.error("加载 Markdown 失败:", error);
  }
}

async function loadChunks() {
  try {
    const response = await fetch(
      `${API_BASE}/documents/${props.documentId}/chunks`,
    );
    const data = await response.json();
    if (data.success) {
      chunks.value = data.data.chunks || [];
    }
  } catch (error) {
    console.error("加载分片失败:", error);
  }
}

function renderMarkdown(content: string): string {
  try {
    return marked.parse(content);
  } catch (error) {
    return content;
  }
}

function highlightPageReferences(content: string): string {
  // 高亮显示 [page:N] 标记
  return content.replace(
    /\[page:(\d+)\]/g,
    '<span class="page-ref">[第$1页]</span>',
  );
}

function getTypeText(type: string): string {
  const texts: Record<string, string> = {
    text: "段落",
    table: "表格",
    list: "列表",
    code: "代码",
    header: "标题",
  };
  return texts[type] || type;
}

async function downloadOriginal() {
  window.open(`${API_BASE}/documents/${props.documentId}/download`, "_blank");
}

async function downloadMarkdown() {
  window.open(`${API_BASE}/documents/${props.documentId}/markdown`, "_blank");
}

async function copySource() {
  try {
    await navigator.clipboard.writeText(markdownContent.value);
    alert("已复制到剪贴板");
  } catch (error) {
    alert("复制失败");
  }
}
</script>

<style scoped>
.document-preview {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.loading-state {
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
  to {
    transform: rotate(360deg);
  }
}

.preview-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.view-selector {
  display: flex;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}

.view-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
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

.view-btn:hover {
  border-color: var(--accent-blue);
  color: var(--text-primary);
}

.view-btn.active {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.split-view {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  padding: 1rem;
  overflow: hidden;
}

.preview-panel {
  display: flex;
  flex-direction: column;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border);
}

.panel-header h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-download,
.btn-copy {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-download:hover,
.btn-copy:hover {
  border-color: var(--accent-blue);
  color: var(--accent-blue);
}

.panel-content {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
}

.empty-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.empty-content .hint {
  font-size: 0.8125rem;
  margin-top: 0.5rem;
}

.content-display,
.markdown-display {
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--text-primary);
}

.markdown-display :deep(h1),
.markdown-display :deep(h2),
.markdown-display :deep(h3),
.markdown-display :deep(h4),
.markdown-display :deep(h5),
.markdown-display :deep(h6) {
  margin: 1.5rem 0 0.75rem 0;
  font-weight: 600;
  color: var(--text-primary);
}

.markdown-display :deep(p) {
  margin: 0.75rem 0;
}

.markdown-display :deep(code) {
  padding: 0.125rem 0.375rem;
  background: var(--bg-tertiary);
  border-radius: 3px;
  font-family: monospace;
  font-size: 0.875rem;
}

.markdown-display :deep(pre) {
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  overflow-x: auto;
  margin: 1rem 0;
}

.markdown-display :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 1rem 0;
}

.markdown-display :deep(th),
.markdown-display :deep(td) {
  padding: 0.5rem;
  border: 1px solid var(--border);
  text-align: left;
}

.markdown-display :deep(th) {
  background: var(--bg-tertiary);
  font-weight: 600;
}

.chunks-view,
.source-view {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chunks-header,
.source-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}

.chunks-header h4,
.source-header h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
}

.chunk-count {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  font-weight: 400;
}

.chunks-filters {
  display: flex;
  gap: 0.5rem;
}

.search-input {
  padding: 0.375rem 0.75rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-primary);
  font-size: 0.8125rem;
  width: 200px;
}

.search-input:focus {
  outline: none;
  border-color: var(--accent-blue);
}

.chunks-list {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
}

.chunk-item {
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  margin-bottom: 0.75rem;
}

.chunk-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
  flex-wrap: wrap;
}

.chunk-index {
  font-weight: 700;
  color: var(--accent-blue);
  font-size: 0.875rem;
}

.chunk-pages,
.chunk-type {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.chunk-content {
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--text-primary);
  margin-bottom: 0.75rem;
}

.chunk-content :deep(.page-ref) {
  padding: 0.125rem 0.375rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 3px;
  font-weight: 600;
  font-size: 0.8125rem;
}

.chunk-tags {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  color: var(--text-secondary);
}

.tag-item {
  padding: 0.25rem 0.5rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 4px;
  font-size: 0.75rem;
}

.source-content {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  background: var(--bg-secondary);
}

.source-content pre {
  margin: 0;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  overflow-x: auto;
}

.source-content code {
  font-family: "Courier New", monospace;
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-primary);
}
</style>
