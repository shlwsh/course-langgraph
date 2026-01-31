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

    <!-- 上传进度 -->
    <div v-if="uploading" class="upload-progress">
      <div class="progress-header">
        <span>正在上传 {{ uploadProgress.current }}/{{ uploadProgress.total }}</span>
        <span>{{ uploadProgress.percent }}%</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" :style="{ width: uploadProgress.percent + '%' }"></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { validateFiles, scanFileContent, type ValidationResult } from '../utils/file-validator';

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
      alert(`成功上传 ${data.data.successful} 个文档${data.data.failed > 0 ? `，${data.data.failed} 个失败` : ''}`);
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
</style>
