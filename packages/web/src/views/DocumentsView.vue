<template>
  <div class="documents-view">
    <div class="header">
      <div class="breadcrumb">
        <router-link to="/knowledge">知识库</router-link>
        <span class="separator">/</span>
        <span>{{ dataset?.name || '加载中...' }}</span>
      </div>
      <div class="actions">
        <input 
          ref="fileInput"
          type="file" 
          multiple
          accept=".txt,.md,.json,.pdf,.docx"
          @change="handleFileSelect"
          style="display: none"
        />
        <button @click="triggerFileUpload" class="btn-primary">
          上传文档
        </button>
      </div>
    </div>

    <!-- 拖拽上传区域 -->
    <div 
      class="upload-zone"
      :class="{ 'upload-zone-active': isDragging }"
      @drop.prevent="handleDrop"
      @dragover.prevent="handleDragOver"
      @dragenter.prevent="handleDragEnter"
      @dragleave.prevent="handleDragLeave"
      @click="triggerFileUpload"
    >
      <div class="upload-zone-content">
        <svg class="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
        <p class="upload-text">拖拽文件到此处或点击上传</p>
        <p class="upload-hint">支持 .txt, .md, .json, .pdf, .docx 等格式</p>
      </div>
    </div>

    <!-- 知识库信息 -->
    <div v-if="dataset" class="dataset-info">
      <h2>{{ dataset.name }}</h2>
      <p class="description">{{ dataset.description || '暂无描述' }}</p>
      <div class="stats">
        <span>文档数: {{ dataset.documentCount }}</span>
        <span>总大小: {{ formatSize(dataset.totalSize) }}</span>
        <span>访问级别: {{ accessLevelText[dataset.accessLevel] }}</span>
      </div>
    </div>

    <!-- 上传进度时间轴 -->
    <transition-group name="progress-list" tag="div" v-if="uploadProgressList.length > 0" class="upload-progress-section">
      <div key="header" class="progress-section-header">
        <div class="header-title">
          <svg class="header-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
          <h3>处理进度</h3>
          <span class="progress-count">{{ uploadProgressList.length }} 个任务</span>
        </div>
        <div class="header-actions">
          <button @click="clearCompletedProgress" class="btn-small btn-secondary">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            清除已完成
          </button>
        </div>
      </div>
      <UploadTimeline
        v-for="progress in uploadProgressList"
        :key="progress.documentId"
        :filename="progress.filename"
        :events="progress.events"
        :is-complete="progress.isComplete"
        :has-error="progress.hasError"
      />
    </transition-group>

    <!-- 文档列表 -->
    <div class="documents-section">
      <div class="section-header">
        <h3>文档列表</h3>
        <div v-if="selectedDocuments.length > 0" class="batch-actions">
          <span class="selected-count">已选择 {{ selectedDocuments.length }} 个文档</span>
          <button @click="batchDelete" class="btn-small btn-danger">批量删除</button>
          <button @click="clearSelection" class="btn-small">取消选择</button>
        </div>
      </div>
      
      <div v-if="loading" class="loading">加载中...</div>
      
      <div v-else-if="documents.length === 0" class="empty">
        暂无文档，拖拽文件到上方区域或点击按钮上传
      </div>

      <div v-else class="documents-table">
        <table>
          <thead>
            <tr>
              <th width="40">
                <input 
                  type="checkbox" 
                  :checked="isAllSelected"
                  @change="toggleSelectAll"
                />
              </th>
              <th>文件名</th>
              <th>类型</th>
              <th>大小</th>
              <th>状态</th>
              <th>上传时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="doc in documents" :key="doc.id" :class="{ 'row-selected': isSelected(doc.id) }">
              <td>
                <input 
                  type="checkbox" 
                  :checked="isSelected(doc.id)"
                  @change="toggleSelect(doc.id)"
                />
              </td>
              <td>{{ doc.originalFilename }}</td>
              <td>{{ doc.fileType }}</td>
              <td>{{ formatSize(doc.fileSize) }}</td>
              <td>
                <span :class="['status', `status-${doc.processingStatus}`]">
                  {{ statusText[doc.processingStatus] }}
                </span>
              </td>
              <td>{{ formatDate(doc.createdAt) }}</td>
              <td>
                <button 
                  v-if="doc.processingStatus === 'failed'"
                  @click="reprocessDocument(doc.id)" 
                  class="btn-small"
                >
                  重新处理
                </button>
                <button 
                  @click="deleteDocument(doc.id)" 
                  class="btn-small btn-danger"
                >
                  删除
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { validateFiles, scanFileContent, type ValidationResult } from '../utils/file-validator';
import UploadTimeline from '../components/UploadTimeline.vue';
import { createSSEClient, type SSEClient } from '../utils/sse-client';
import type { ProgressEvent, UploadProgress } from '../types/upload';

interface Dataset {
  id: string;
  name: string;
  description?: string;
  accessLevel: string;
  documentCount: number;
  totalSize: number;
}

interface Document {
  id: string;
  datasetId: string;
  filename: string;
  originalFilename: string;
  fileType: string;
  fileSize: number;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  processingError?: string;
  createdAt: string;
  processedAt?: string;
}

const route = useRoute();
const router = useRouter();
const datasetId = computed(() => route.params.id as string);

const dataset = ref<Dataset | null>(null);
const documents = ref<Document[]>([]);
const loading = ref(false);
const uploading = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);
const selectedDocuments = ref<string[]>([]);

const uploadProgress = ref({
  current: 0,
  total: 0,
  percent: 0
});

// 进度时间轴相关
const uploadProgressList = ref<UploadProgress[]>([]);
const sseClients = new Map<string, SSEClient>();

const API_BASE = 'http://localhost:3000/api';

const accessLevelText: Record<string, string> = {
  private: '私有',
  team: '团队',
  public: '公开'
};

const statusText: Record<string, string> = {
  pending: '待处理',
  processing: '处理中',
  completed: '已完成',
  failed: '失败'
};

const isAllSelected = computed(() => {
  return documents.value.length > 0 && selectedDocuments.value.length === documents.value.length;
});

onMounted(() => {
  loadDataset();
  loadDocuments();
});

onUnmounted(() => {
  // 清理所有 SSE 连接
  sseClients.forEach(client => client.close());
  sseClients.clear();
});

async function loadDataset() {
  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}`);
    const data = await response.json();
    if (data.success) {
      dataset.value = data.data;
    } else {
      alert('加载知识库失败: ' + data.error);
      router.push('/knowledge');
    }
  } catch (error) {
    console.error('加载知识库失败:', error);
    alert('加载知识库失败');
    router.push('/knowledge');
  }
}

async function loadDocuments() {
  loading.value = true;
  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}/documents`);
    const data = await response.json();
    if (data.success) {
      documents.value = data.data.documents;
    }
  } catch (error) {
    console.error('加载文档列表失败:', error);
  } finally {
    loading.value = false;
  }
}

function triggerFileUpload() {
  fileInput.value?.click();
}

// 拖拽处理
function handleDragEnter(e: DragEvent) {
  isDragging.value = true;
}

function handleDragLeave(e: DragEvent) {
  isDragging.value = false;
}

function handleDragOver(e: DragEvent) {
  isDragging.value = true;
}

function handleDrop(e: DragEvent) {
  isDragging.value = false;
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    uploadFiles(files);
  }
}

async function handleFileSelect(event: Event) {
  const target = event.target as HTMLInputElement;
  const files = target.files;
  if (!files || files.length === 0) return;
  
  await uploadFiles(files);
  
  if (fileInput.value) {
    fileInput.value.value = '';
  }
}

async function uploadFiles(files: FileList) {
  // 转换为数组
  const fileArray = Array.from(files);
  
  // 1. 验证文件
  const validation = validateFiles(fileArray);
  if (!validation.valid) {
    alert(validation.error);
    return;
  }
  
  // 2. 显示警告（如果有）
  if (validation.warnings && validation.warnings.length > 0) {
    const proceed = confirm(
      `检测到以下警告:\n${validation.warnings.join('\n')}\n\n是否继续上传？`
    );
    if (!proceed) return;
  }
  
  // 3. 内容扫描（仅扫描文本文件）
  for (const file of fileArray) {
    const scanResult = await scanFileContent(file);
    if (!scanResult.valid) {
      alert(`文件 ${file.name} 安全扫描失败: ${scanResult.error}`);
      return;
    }
  }

  uploading.value = true;
  uploadProgress.value = {
    current: 0,
    total: files.length,
    percent: 0
  };

  const formData = new FormData();
  for (let i = 0; i < files.length; i++) {
    formData.append('files', files[i]);
  }

  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}/documents`, {
      method: 'POST',
      body: formData
    });

    const data = await response.json();
    
    if (data.success) {
      // 为每个成功上传的文档建立 SSE 连接
      const uploadedDocs = data.data.documents || [];
      console.log('📤 上传成功，准备建立 SSE 连接', {
        uploadedCount: uploadedDocs.length,
        documents: uploadedDocs.map((d: any) => ({ id: d.id, filename: d.originalFilename }))
      });
      
      for (let i = 0; i < uploadedDocs.length; i++) {
        const doc = uploadedDocs[i];
        const file = fileArray[i];
        if (doc && file) {
          console.log('🔗 建立 SSE 连接', { documentId: doc.id, filename: file.name });
          connectToProgress(doc.id, file.name);
        }
      }
      
      await loadDocuments();
      await loadDataset();
    } else {
      alert('上传失败: ' + data.error);
    }
  } catch (error) {
    console.error('上传文档失败:', error);
    alert('上传失败');
  } finally {
    uploading.value = false;
    uploadProgress.value = { current: 0, total: 0, percent: 0 };
  }
}

// 连接到文档处理进度 SSE
function connectToProgress(documentId: string, filename: string) {
  console.log('🚀 开始连接 SSE', { documentId, filename });
  
  // 创建进度记录
  const progress: UploadProgress = {
    documentId,
    filename,
    events: [],
    currentStage: 'upload',
    isComplete: false,
    hasError: false
  };
  uploadProgressList.value.push(progress);
  console.log('📋 进度记录已创建', { progressListLength: uploadProgressList.value.length });

  // 建立 SSE 连接
  const sseUrl = `${API_BASE}/documents/${documentId}/progress`;
  console.log('🔌 SSE URL:', sseUrl);
  
  const client = createSSEClient(
    sseUrl,
    {
      onMessage: (event: ProgressEvent) => {
        console.log('📨 收到进度事件', event);
        handleProgressEvent(documentId, event);
      },
      onError: (error) => {
        console.error('❌ SSE 连接错误:', error);
      },
      onOpen: () => {
        console.log('✅ SSE 连接已建立', documentId);
      },
      onClose: () => {
        console.log('🔌 SSE 连接关闭:', documentId);
        sseClients.delete(documentId);
      }
    }
  );

  sseClients.set(documentId, client);
  console.log('💾 SSE 客户端已保存', { clientsCount: sseClients.size });
}

// 处理进度事件
function handleProgressEvent(documentId: string, event: ProgressEvent) {
  console.log('⚙️ 处理进度事件', { documentId, stage: event.stage, status: event.status });
  
  const progress = uploadProgressList.value.find(p => p.documentId === documentId);
  if (!progress) {
    console.warn('⚠️ 未找到进度记录', documentId);
    return;
  }

  // 添加事件到列表
  progress.events.push(event);
  progress.currentStage = event.stage;
  console.log('📝 事件已添加', { eventsCount: progress.events.length, currentStage: progress.currentStage });

  // 更新完成和错误状态
  if (event.stage === 'complete') {
    progress.isComplete = true;
    console.log('✅ 文档处理完成', documentId);
    // 关闭 SSE 连接
    const client = sseClients.get(documentId);
    if (client) {
      client.close();
      sseClients.delete(documentId);
    }
    // 刷新文档列表
    loadDocuments();
    // 3秒后自动移除已完成的进度
    setTimeout(() => {
      autoRemoveCompletedProgress(documentId);
    }, 3000);
  } else if (event.stage === 'error') {
    progress.hasError = true;
    console.log('❌ 文档处理失败', documentId);
    // 关闭 SSE 连接
    const client = sseClients.get(documentId);
    if (client) {
      client.close();
      sseClients.delete(documentId);
    }
    // 刷新文档列表
    loadDocuments();
    // 失败的进度保留更长时间（10秒），让用户有时间查看错误
    setTimeout(() => {
      autoRemoveCompletedProgress(documentId);
    }, 10000);
  }
}

// 自动移除已完成的进度
function autoRemoveCompletedProgress(documentId: string) {
  const index = uploadProgressList.value.findIndex(p => p.documentId === documentId);
  if (index > -1) {
    const progress = uploadProgressList.value[index];
    if (progress.isComplete || progress.hasError) {
      console.log('🗑️ 自动移除已完成的进度', documentId);
      uploadProgressList.value.splice(index, 1);
    }
  }
}

// 清除已完成的进度
function clearCompletedProgress() {
  uploadProgressList.value = uploadProgressList.value.filter(
    p => !p.isComplete && !p.hasError
  );
}

// 批量选择
function isSelected(id: string): boolean {
  return selectedDocuments.value.includes(id);
}

function toggleSelect(id: string) {
  const index = selectedDocuments.value.indexOf(id);
  if (index > -1) {
    selectedDocuments.value.splice(index, 1);
  } else {
    selectedDocuments.value.push(id);
  }
}

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedDocuments.value = [];
  } else {
    selectedDocuments.value = documents.value.map(doc => doc.id);
  }
}

function clearSelection() {
  selectedDocuments.value = [];
}

async function batchDelete() {
  if (!confirm(`确定要删除选中的 ${selectedDocuments.value.length} 个文档吗？`)) return;

  const deletePromises = selectedDocuments.value.map(id => 
    fetch(`${API_BASE}/documents/${id}`, { method: 'DELETE' })
  );

  try {
    await Promise.all(deletePromises);
    alert('批量删除成功');
    selectedDocuments.value = [];
    await loadDocuments();
    await loadDataset();
  } catch (error) {
    console.error('批量删除失败:', error);
    alert('批量删除失败');
  }
}

async function deleteDocument(id: string) {
  if (!confirm('确定要删除这个文档吗？')) return;

  try {
    const response = await fetch(`${API_BASE}/documents/${id}`, {
      method: 'DELETE'
    });

    const data = await response.json();
    
    if (data.success) {
      await loadDocuments();
      await loadDataset();
    } else {
      alert('删除失败: ' + data.error);
    }
  } catch (error) {
    console.error('删除文档失败:', error);
    alert('删除失败');
  }
}

async function reprocessDocument(id: string) {
  try {
    const response = await fetch(`${API_BASE}/documents/${id}/reprocess`, {
      method: 'POST'
    });

    const data = await response.json();
    
    if (data.success) {
      alert('已启动重新处理');
      await loadDocuments();
    } else {
      alert('重新处理失败: ' + data.error);
    }
  } catch (error) {
    console.error('重新处理失败:', error);
    alert('重新处理失败');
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
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN');
}
</script>

<style scoped>
.documents-view {
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.breadcrumb {
  font-size: 14px;
  color: #666;
}

.breadcrumb a {
  color: #007bff;
  text-decoration: none;
}

.breadcrumb a:hover {
  text-decoration: underline;
}

.separator {
  margin: 0 8px;
}

/* 拖拽上传区域 */
.upload-zone {
  border: 2px dashed #ddd;
  border-radius: 8px;
  padding: 40px;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s;
  margin-bottom: 30px;
  background: #fafafa;
}

.upload-zone:hover {
  border-color: #007bff;
  background: #f0f8ff;
}

.upload-zone-active {
  border-color: #007bff;
  background: #e3f2fd;
  transform: scale(1.02);
}

.upload-zone-content {
  pointer-events: none;
}

.upload-icon {
  width: 48px;
  height: 48px;
  color: #007bff;
  margin-bottom: 15px;
}

.upload-text {
  font-size: 16px;
  color: #333;
  margin: 0 0 8px 0;
}

.upload-hint {
  font-size: 14px;
  color: #888;
  margin: 0;
}

.dataset-info {
  background: #f8f9fa;
  padding: 20px;
  border-radius: 8px;
  margin-bottom: 30px;
}

.dataset-info h2 {
  margin: 0 0 10px 0;
}

.description {
  color: #666;
  margin-bottom: 15px;
}

.stats {
  display: flex;
  gap: 20px;
  font-size: 14px;
  color: #888;
}

.documents-section {
  margin-top: 30px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.section-header h3 {
  margin: 0;
}

.batch-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.selected-count {
  font-size: 14px;
  color: #666;
}

.documents-table {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  background: white;
  border-radius: 8px;
  overflow: hidden;
}

th, td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #ddd;
}

th {
  background: #f8f9fa;
  font-weight: 600;
}

.row-selected {
  background: #f0f8ff;
}

.status {
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.status-pending {
  background: #fff3cd;
  color: #856404;
}

.status-processing {
  background: #cfe2ff;
  color: #084298;
}

.status-completed {
  background: #d1e7dd;
  color: #0f5132;
}

.status-failed {
  background: #f8d7da;
  color: #842029;
}

.btn-primary, .btn-small, .btn-danger {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.btn-primary {
  background: #007bff;
  color: white;
}

.btn-primary:hover {
  background: #0056b3;
}

.btn-small {
  padding: 4px 12px;
  font-size: 12px;
  background: #f8f9fa;
  color: #333;
  margin-right: 5px;
}

.btn-small:hover {
  background: #e9ecef;
}

.btn-danger {
  background: #dc3545;
  color: white;
}

.btn-danger:hover {
  background: #c82333;
}

.upload-progress {
  position: fixed;
  bottom: 20px;
  right: 20px;
  background: white;
  padding: 20px;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.15);
  min-width: 300px;
  z-index: 1000;
}

.progress-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 14px;
}

.progress-bar {
  height: 8px;
  background: #e9ecef;
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: #007bff;
  transition: width 0.3s;
}

.loading, .empty {
  text-align: center;
  padding: 40px;
  color: #666;
}

/* 上传进度时间轴 */
.upload-progress-section {
  margin: 30px 0;
  padding: 24px;
  background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%);
  border-radius: 12px;
  border: 1px solid #e5e7eb;
}

.progress-section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-icon {
  width: 24px;
  height: 24px;
  color: #6b7280;
}

.progress-section-header h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #1f2937;
}

.progress-count {
  padding: 4px 10px;
  background: white;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  color: #6b7280;
  border: 1px solid #e5e7eb;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.btn-secondary {
  display: flex;
  align-items: center;
  gap: 6px;
  background: white;
  border: 1px solid #d1d5db;
}

.btn-secondary:hover {
  background: #f9fafb;
  border-color: #9ca3af;
}

.btn-secondary svg {
  width: 14px;
  height: 14px;
}

/* 进度列表过渡动画 */
.progress-list-enter-active,
.progress-list-leave-active {
  transition: all 0.5s ease;
}

.progress-list-enter-from {
  opacity: 0;
  transform: translateY(-20px);
}

.progress-list-leave-to {
  opacity: 0;
  transform: translateX(30px);
}

.progress-list-move {
  transition: transform 0.5s ease;
}

</style>
