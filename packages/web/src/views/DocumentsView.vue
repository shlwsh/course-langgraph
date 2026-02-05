<template>
  <div class="documents-management-view">
    <!-- 顶部功能栏 -->
    <div class="top-toolbar">
      <div class="breadcrumb">
        <router-link to="/knowledge">知识库</router-link>
        <span class="separator">/</span>
        <span>{{ dataset?.name || "加载中..." }}</span>
      </div>

      <div class="toolbar-actions">
        <button @click="triggerFileUpload" class="btn-action btn-primary">
          <Upload :size="18" />
          <span>上传文档</span>
        </button>

        <button
          @click="batchReprocess"
          :disabled="selectedDocuments.length === 0"
          class="btn-action"
          title="批量重新处理选中的文档"
        >
          <RefreshCw :size="18" />
          <span>批量处理</span>
        </button>

        <button
          @click="batchDelete"
          :disabled="selectedDocuments.length === 0"
          class="btn-action btn-danger"
          title="批量删除选中的文档"
        >
          <Trash2 :size="18" />
          <span>批量删除</span>
        </button>

        <button
          @click="downloadDocuments"
          :disabled="selectedDocuments.length === 0"
          class="btn-action"
          title="下载选中的文档"
        >
          <Download :size="18" />
          <span>下载文档</span>
        </button>

        <div class="toolbar-divider"></div>

        <button
          @click="refreshDocuments"
          class="btn-action btn-icon-only"
          title="刷新列表"
        >
          <RotateCw :size="18" />
        </button>

        <button
          @click="toggleSelectAll"
          class="btn-action btn-icon-only"
          :title="isAllSelected ? '取消全选' : '全选'"
        >
          <CheckSquare v-if="isAllSelected" :size="18" />
          <Square v-else :size="18" />
        </button>
      </div>
    </div>

    <!-- 主内容区域：左右分栏 -->
    <div class="main-content">
      <!-- 左侧：文档列表 -->
      <div class="left-panel">
        <div class="panel-header">
          <h2 class="panel-title">
            <FileText :size="20" />
            文档列表
            <span class="doc-count">{{ documents.length }} 个文档</span>
          </h2>
          <div v-if="selectedDocuments.length > 0" class="selection-info">
            <span class="selected-count"
              >已选择 {{ selectedDocuments.length }} 个文档</span
            >
          </div>
        </div>

        <div class="documents-list-container">
          <div v-if="loading" class="loading-state">
            <Loader :size="32" class="spinner" />
            <p>加载中...</p>
          </div>

          <div v-else-if="documents.length === 0" class="empty-state">
            <FileSearch :size="48" />
            <p>暂无文档</p>
            <p class="empty-hint">请在右侧上传文档</p>
          </div>

          <div v-else class="documents-list">
            <div
              v-for="doc in documents"
              :key="doc.id"
              :class="[
                'document-item',
                { 'item-selected': isSelected(doc.id) },
              ]"
            >
              <div class="doc-checkbox">
                <input
                  type="checkbox"
                  :checked="isSelected(doc.id)"
                  @change="toggleSelect(doc.id)"
                />
              </div>

              <div class="doc-icon">
                <FileText :size="24" />
              </div>

              <div class="doc-info">
                <div class="doc-name">{{ doc.originalFilename }}</div>
                <div class="doc-meta">
                  <span class="meta-item">
                    <span class="meta-label">类型:</span>
                    {{ doc.fileType }}
                  </span>
                  <span class="meta-item">
                    <span class="meta-label">大小:</span>
                    {{ formatSize(doc.fileSize) }}
                  </span>
                  <span class="meta-item">
                    <span class="meta-label">上传:</span>
                    {{ formatDate(doc.createdAt) }}
                  </span>
                </div>
              </div>

              <div class="doc-status">
                <span
                  :class="[
                    'status-badge',
                    `status-${doc.processingStatus}`,
                    { 'status-clickable': doc.processingStatus === 'failed' },
                  ]"
                  @click="
                    doc.processingStatus === 'failed'
                      ? showErrorDialog(doc)
                      : null
                  "
                  :title="
                    doc.processingStatus === 'failed' ? '点击查看错误详情' : ''
                  "
                >
                  <CheckCircle
                    v-if="doc.processingStatus === 'completed'"
                    :size="14"
                  />
                  <AlertCircle
                    v-else-if="doc.processingStatus === 'failed'"
                    :size="14"
                  />
                  <Loader
                    v-else-if="doc.processingStatus === 'processing'"
                    :size="14"
                    class="spinner-small"
                  />
                  <Clock v-else :size="14" />
                  {{ statusText[doc.processingStatus] }}
                </span>
              </div>

              <div class="doc-actions">
                <button
                  @click="previewDocument(doc.id)"
                  class="btn-icon"
                  title="预览"
                >
                  <Eye :size="16" />
                </button>
                <button
                  v-if="
                    doc.processingStatus === 'failed' ||
                    doc.processingStatus === 'completed'
                  "
                  @click="reprocessDocument(doc.id)"
                  class="btn-icon"
                  title="重新处理"
                >
                  <RefreshCw :size="16" />
                </button>
                <button
                  @click="deleteDocument(doc.id)"
                  class="btn-icon btn-danger"
                  title="删除"
                >
                  <Trash2 :size="16" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧面板切换按钮 -->
      <button
        v-if="!rightPanelVisible"
        @click="rightPanelVisible = true"
        class="panel-toggle-btn panel-toggle-show"
        title="显示右侧面板"
      >
        <ChevronLeft :size="20" />
      </button>

      <!-- 右侧：选项卡面板 -->
      <transition name="panel-slide">
        <div v-if="rightPanelVisible" class="right-panel">
          <div class="panel-tabs-header">
            <div class="tabs-nav">
              <button
                :class="['tab-btn', { 'tab-active': activeTab === 'info' }]"
                @click="activeTab = 'info'"
              >
                <Database :size="16" />
                <span>知识库信息</span>
              </button>
              <button
                :class="['tab-btn', { 'tab-active': activeTab === 'upload' }]"
                @click="activeTab = 'upload'"
              >
                <Upload :size="16" />
                <span>上传文档</span>
              </button>
              <button
                :class="['tab-btn', { 'tab-active': activeTab === 'progress' }]"
                @click="activeTab = 'progress'"
              >
                <Activity :size="16" />
                <span>处理进度</span>
                <span v-if="uploadProgressList.length > 0" class="tab-badge">{{
                  uploadProgressList.length
                }}</span>
              </button>
            </div>
            <button
              @click="rightPanelVisible = false"
              class="panel-close-btn"
              title="隐藏右侧面板"
            >
              <ChevronRight :size="18" />
            </button>
          </div>

          <div class="panel-tabs-content">
            <!-- 知识库信息选项卡 -->
            <div v-show="activeTab === 'info'" class="tab-content">
              <div class="dataset-info-card">
                <div class="card-body">
                  <div class="info-item">
                    <span class="info-label">名称</span>
                    <span class="info-value">{{ dataset?.name || "-" }}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">描述</span>
                    <span class="info-value">{{
                      dataset?.description || "暂无描述"
                    }}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">文档数</span>
                    <span class="info-value">{{
                      dataset?.documentCount || 0
                    }}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">总大小</span>
                    <span class="info-value">{{
                      formatSize(dataset?.totalSize || 0)
                    }}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">访问级别</span>
                    <span class="info-value">{{
                      accessLevelText[dataset?.accessLevel || "private"]
                    }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 上传文档选项卡 -->
            <div v-show="activeTab === 'upload'" class="tab-content">
              <div class="upload-card">
                <div class="card-body">
                  <input
                    ref="fileInput"
                    type="file"
                    multiple
                    accept=".txt,.md,.json,.pdf,.docx"
                    @change="handleFileSelect"
                    style="display: none"
                  />

                  <div
                    class="upload-zone"
                    :class="{ 'upload-zone-active': isDragging }"
                    @drop.prevent="handleDrop"
                    @dragover.prevent="handleDragOver"
                    @dragenter.prevent="handleDragEnter"
                    @dragleave.prevent="handleDragLeave"
                    @click="triggerFileUpload"
                  >
                    <UploadCloud :size="48" class="upload-icon" />
                    <p class="upload-text">拖拽文件到此处</p>
                    <p class="upload-hint">或点击选择文件</p>
                    <div class="upload-formats">
                      <span class="format-tag">.txt</span>
                      <span class="format-tag">.md</span>
                      <span class="format-tag">.json</span>
                      <span class="format-tag">.pdf</span>
                      <span class="format-tag">.docx</span>
                    </div>
                  </div>

                  <button @click="triggerFileUpload" class="btn-upload">
                    <Upload :size="16" />
                    选择文件上传
                  </button>
                </div>
              </div>
            </div>

            <!-- 处理进度选项卡 -->
            <div v-show="activeTab === 'progress'" class="tab-content">
              <div
                v-if="uploadProgressList.length === 0"
                class="empty-progress"
              >
                <Activity :size="48" />
                <p>暂无处理任务</p>
              </div>
              <div v-else class="progress-list">
                <UploadTimeline
                  v-for="progress in uploadProgressList"
                  :key="progress.documentId"
                  :filename="progress.filename"
                  :events="progress.events"
                  :is-complete="progress.isComplete"
                  :has-error="progress.hasError"
                />
              </div>
            </div>
          </div>
        </div>
      </transition>
    </div>

    <!-- 错误详情对话框 -->
    <transition name="dialog-fade">
      <div
        v-if="errorDialogVisible"
        class="error-dialog-overlay"
        @click="closeErrorDialog"
      >
        <div class="error-dialog" @click.stop>
          <div class="error-dialog-header">
            <div class="error-dialog-title">
              <AlertCircle :size="24" />
              <h3>错误详情</h3>
            </div>
            <button @click="closeErrorDialog" class="error-dialog-close">
              <X :size="20" />
            </button>
          </div>

          <div class="error-dialog-body">
            <div class="error-info-section">
              <div class="error-info-item">
                <span class="error-info-label">文件名:</span>
                <span class="error-info-value">{{
                  errorDialogData?.filename
                }}</span>
              </div>
              <div v-if="errorDialogData?.error" class="error-info-item">
                <span class="error-info-label">错误信息:</span>
                <div class="error-info-value error-message">
                  {{ errorDialogData.error }}
                </div>
              </div>
            </div>

            <div
              v-if="
                errorDialogData?.events && errorDialogData.events.length > 0
              "
              class="error-events-section"
            >
              <h4>处理事件</h4>
              <div class="error-events-list">
                <div
                  v-for="(event, index) in errorDialogData.events"
                  :key="index"
                  :class="['error-event-item', `event-${event.status}`]"
                >
                  <div class="event-header">
                    <span class="event-stage">{{
                      getStageText(event.stage)
                    }}</span>
                    <span class="event-status">{{ event.status }}</span>
                    <span class="event-time">{{
                      formatTime(event.timestamp)
                    }}</span>
                  </div>
                  <div class="event-message">{{ event.message }}</div>
                  <div v-if="event.metadata?.error" class="event-error">
                    <strong>错误:</strong> {{ event.metadata.error }}
                  </div>
                  <div v-if="event.metadata?.stack" class="event-stack">
                    <strong>堆栈:</strong>
                    <pre>{{ event.metadata.stack }}</pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import {
    Activity,
    AlertCircle,
    CheckCircle,
    CheckSquare,
    ChevronLeft,
    ChevronRight,
    Clock,
    Database,
    Download,
    Eye,
    FileSearch,
    FileText,
    Loader,
    RefreshCw,
    RotateCw,
    Square,
    Trash2,
    Upload,
    UploadCloud,
    X,
} from "lucide-vue-next";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import UploadTimeline from "../components/UploadTimeline.vue";
import { API_BASE } from "../config/api";
import type { ProgressEvent, UploadProgress } from "../types/upload";
import { scanFileContent, validateFiles } from "../utils/file-validator";
import { createSSEClient, type SSEClient } from "../utils/sse-client";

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
  processingStatus: "pending" | "processing" | "completed" | "failed";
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
const fileInput = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);
const selectedDocuments = ref<string[]>([]);
const progressExpanded = ref(true);
const rightPanelVisible = ref(true);
const activeTab = ref<"info" | "upload" | "progress">("info");
const errorDialogVisible = ref(false);
const errorDialogData = ref<{
  filename: string;
  error: string;
  events: ProgressEvent[];
} | null>(null);

const uploadProgressList = ref<UploadProgress[]>([]);
const sseClients = new Map<string, SSEClient>();

const accessLevelText: Record<string, string> = {
  private: "私有",
  team: "团队",
  public: "公开",
};

const statusText: Record<string, string> = {
  pending: "待处理",
  processing: "处理中",
  completed: "已完成",
  failed: "失败",
};

onMounted(() => {
  loadDataset();
  loadDocuments();
});

onUnmounted(() => {
  sseClients.forEach((client) => client.close());
  sseClients.clear();
});

async function loadDataset() {
  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}`);
    const data = await response.json();
    if (data.success) {
      dataset.value = data.data;
    } else {
      alert("加载知识库失败: " + data.error);
      router.push("/knowledge");
    }
  } catch (error) {
    console.error("加载知识库失败:", error);
    alert("加载知识库失败");
    router.push("/knowledge");
  }
}

async function loadDocuments() {
  loading.value = true;
  try {
    const response = await fetch(
      `${API_BASE}/datasets/${datasetId.value}/documents`,
    );
    const data = await response.json();
    if (data.success) {
      documents.value = data.data.documents;
    }
  } catch (error) {
    console.error("加载文档列表失败:", error);
  } finally {
    loading.value = false;
  }
}

function triggerFileUpload() {
  fileInput.value?.click();
}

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
    fileInput.value.value = "";
  }
}

async function uploadFiles(files: FileList) {
  const fileArray = Array.from(files);

  const validation = validateFiles(fileArray);
  if (!validation.valid) {
    alert(validation.error);
    return;
  }

  if (validation.warnings && validation.warnings.length > 0) {
    const proceed = confirm(
      `检测到以下警告:\n${validation.warnings.join("\n")}\n\n是否继续上传？`,
    );
    if (!proceed) return;
  }

  for (const file of fileArray) {
    const scanResult = await scanFileContent(file);
    if (!scanResult.valid) {
      alert(`文件 ${file.name} 安全扫描失败: ${scanResult.error}`);
      return;
    }
  }

  // 计算文件校验和
  console.log('📊 开始计算文件校验和...');
  const checksums: Record<string, string> = {};
  
  try {
    for (const file of fileArray) {
      const checksum = await calculateFileChecksum(file);
      checksums[file.name] = checksum;
      console.log(`✅ ${file.name}: ${checksum.substring(0, 16)}...`);
    }
  } catch (error: any) {
    console.error('❌ 计算校验和失败:', error);
    alert('计算文件校验和失败: ' + error.message);
    return;
  }

  const formData = new FormData();
  // 使用 fileArray 而不是 files，确保使用相同的文件对象
  for (let i = 0; i < fileArray.length; i++) {
    formData.append("files", fileArray[i]);
  }
  
  // 添加校验和
  formData.append("checksums", JSON.stringify(checksums));
  
  // 验证：再次读取文件并计算校验和
  console.log('🔍 验证：再次计算校验和...');
  for (const file of fileArray) {
    const verifyChecksum = await calculateFileChecksum(file);
    if (verifyChecksum === checksums[file.name]) {
      console.log(`  ✅ ${file.name} 校验和一致`);
    } else {
      console.error(`  ❌ ${file.name} 校验和不一致!`);
      console.error(`     第一次: ${checksums[file.name].substring(0, 16)}...`);
      console.error(`     第二次: ${verifyChecksum.substring(0, 16)}...`);
      alert(`文件 ${file.name} 校验和不一致，请重新选择文件`);
      return;
    }
  }

  try {
    console.log('🚀 发送上传请求...', {
      url: `${API_BASE}/datasets/${datasetId.value}/documents`,
      fileCount: files.length,
      checksumCount: Object.keys(checksums).length,
    });

    const response = await fetch(
      `${API_BASE}/datasets/${datasetId.value}/documents`,
      {
        method: "POST",
        body: formData,
      },
    );

    console.log('📡 收到响应', {
      status: response.status,
      statusText: response.statusText,
      ok: response.ok,
    });

    const data = await response.json();
    console.log('📦 响应数据', data);

    if (data.success) {
      const uploadedDocs = data.data.documents || [];
      console.log("📤 上传成功", { 
        uploadedCount: uploadedDocs.length,
        documents: uploadedDocs.map((d: any) => ({ id: d.id, name: d.originalFilename }))
      });

      for (let i = 0; i < uploadedDocs.length; i++) {
        const doc = uploadedDocs[i];
        const file = fileArray[i];
        if (doc && file) {
          connectToProgress(doc.id, file.name);
        }
      }

      await loadDocuments();
      await loadDataset();

      // 自动切换到进度选项卡
      activeTab.value = "progress";
      rightPanelVisible.value = true;
    } else {
      console.error('❌ 上传失败', { error: data.error });
      alert("上传失败: " + data.error);
    }
  } catch (error: any) {
    console.error("❌ 上传文档失败:", error);
    console.error("错误详情:", {
      message: error.message,
      stack: error.stack,
    });
    alert("上传失败: " + error.message);
  }
}

/**
 * 计算文件的 SHA-256 校验和
 */
async function calculateFileChecksum(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

function connectToProgress(documentId: string, filename: string) {
  const progress: UploadProgress = {
    documentId,
    filename,
    events: [],
    currentStage: "upload",
    isComplete: false,
    hasError: false,
  };
  uploadProgressList.value.push(progress);

  const sseUrl = `${API_BASE}/documents/${documentId}/progress`;
  const client = createSSEClient(sseUrl, {
    onMessage: (event: ProgressEvent) => {
      handleProgressEvent(documentId, event);
    },
    onError: (error) => {
      console.error("❌ SSE 连接错误:", error);
    },
    onOpen: () => {
      console.log("✅ SSE 连接已建立", documentId);
    },
    onClose: () => {
      console.log("🔌 SSE 连接关闭:", documentId);
      sseClients.delete(documentId);
    },
  });

  sseClients.set(documentId, client);
}

function handleProgressEvent(documentId: string, event: ProgressEvent) {
  const progress = uploadProgressList.value.find(
    (p) => p.documentId === documentId,
  );
  if (!progress) return;

  progress.events.push(event);
  progress.currentStage = event.stage;

  if (event.stage === "complete") {
    progress.isComplete = true;
    const client = sseClients.get(documentId);
    if (client) {
      client.close();
      sseClients.delete(documentId);
    }
    loadDocuments();
    // 不再自动移除已完成的进度
  } else if (event.stage === "error") {
    progress.hasError = true;
    const client = sseClients.get(documentId);
    if (client) {
      client.close();
      sseClients.delete(documentId);
    }
    loadDocuments();
    // 不再自动移除失败的进度
  }
}

function clearCompletedProgress() {
  uploadProgressList.value = uploadProgressList.value.filter(
    (p) => !p.isComplete && !p.hasError,
  );
}

function toggleProgressExpand() {
  progressExpanded.value = !progressExpanded.value;
}

function truncateFilename(filename: string, maxLength: number = 20): string {
  if (filename.length <= maxLength) return filename;
  const ext = filename.split(".").pop() || "";
  const nameWithoutExt = filename.substring(
    0,
    filename.length - ext.length - 1,
  );
  const truncated = nameWithoutExt.substring(0, maxLength - ext.length - 4);
  return `${truncated}...${ext}`;
}

function getStageText(stage: string): string {
  const stageMap: Record<string, string> = {
    upload: "上传中",
    parse: "解析中",
    chunk: "分块中",
    embed: "向量化",
    index: "索引中",
    complete: "已完成",
    error: "失败",
  };
  return stageMap[stage] || stage;
}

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

function clearSelection() {
  selectedDocuments.value = [];
}

function toggleSelectAll() {
  if (selectedDocuments.value.length === documents.value.length) {
    selectedDocuments.value = [];
  } else {
    selectedDocuments.value = documents.value.map((doc) => doc.id);
  }
}

const isAllSelected = computed(() => {
  return (
    documents.value.length > 0 &&
    selectedDocuments.value.length === documents.value.length
  );
});

async function batchReprocess() {
  if (selectedDocuments.value.length === 0) return;

  if (
    !confirm(
      `确定要重新处理选中的 ${selectedDocuments.value.length} 个文档吗？`,
    )
  )
    return;

  try {
    // 为每个选中的文档发起重新处理请求
    const reprocessPromises = selectedDocuments.value.map(async (id) => {
      const response = await fetch(`${API_BASE}/documents/${id}/reprocess`, {
        method: "POST",
      });
      const data = await response.json();

      if (data.success) {
        // 建立 SSE 连接监听进度
        const doc = documents.value.find((d) => d.id === id);
        if (doc) {
          connectToProgress(id, doc.originalFilename);
        }
      }

      return data;
    });

    await Promise.all(reprocessPromises);
    alert(`已启动 ${selectedDocuments.value.length} 个文档的重新处理`);
    selectedDocuments.value = [];
    await loadDocuments();
  } catch (error) {
    console.error("批量重新处理失败:", error);
    alert("批量重新处理失败");
  }
}

async function downloadDocuments() {
  if (selectedDocuments.value.length === 0) return;

  try {
    // 为每个选中的文档创建下载链接
    for (const docId of selectedDocuments.value) {
      const doc = documents.value.find((d) => d.id === docId);
      if (!doc) continue;

      // 创建下载链接
      const downloadUrl = `${API_BASE}/documents/${docId}/download`;

      // 创建隐藏的 a 标签触发下载
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = doc.originalFilename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // 添加延迟避免浏览器阻止多个下载
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    alert(`已开始下载 ${selectedDocuments.value.length} 个文档`);
  } catch (error) {
    console.error("下载文档失败:", error);
    alert("下载文档失败");
  }
}

async function refreshDocuments() {
  await loadDocuments();
  await loadDataset();
}

async function batchDelete() {
  if (!confirm(`确定要删除选中的 ${selectedDocuments.value.length} 个文档吗？`))
    return;

  const deletePromises = selectedDocuments.value.map((id) =>
    fetch(`${API_BASE}/documents/${id}`, { method: "DELETE" }),
  );

  try {
    await Promise.all(deletePromises);
    alert("批量删除成功");
    selectedDocuments.value = [];
    await loadDocuments();
    await loadDataset();
  } catch (error) {
    console.error("批量删除失败:", error);
    alert("批量删除失败");
  }
}

async function deleteDocument(id: string) {
  if (!confirm("确定要删除这个文档吗？")) return;

  try {
    const response = await fetch(`${API_BASE}/documents/${id}`, {
      method: "DELETE",
    });

    const data = await response.json();

    if (data.success) {
      await loadDocuments();
      await loadDataset();
    } else {
      alert("删除失败: " + data.error);
    }
  } catch (error) {
    console.error("删除文档失败:", error);
    alert("删除失败");
  }
}

async function reprocessDocument(id: string) {
  if (!confirm("确定要重新处理这个文档吗？")) return;

  try {
    const response = await fetch(`${API_BASE}/documents/${id}/reprocess`, {
      method: "POST",
    });

    const data = await response.json();

    if (data.success) {
      alert("已启动重新处理");

      // 找到文档并建立 SSE 连接监听进度
      const doc = documents.value.find((d) => d.id === id);
      if (doc) {
        connectToProgress(id, doc.originalFilename);
      }

      await loadDocuments();
    } else {
      alert("重新处理失败: " + data.error);
    }
  } catch (error) {
    console.error("重新处理失败:", error);
    alert("重新处理失败");
  }
}

function previewDocument(id: string) {
  router.push({
    path: `/documents/${id}/preview`,
    query: { datasetId: datasetId.value },
  });
}

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function showErrorDialog(doc: Document) {
  const progress = uploadProgressList.value.find(
    (p) => p.documentId === doc.id,
  );
  errorDialogData.value = {
    filename: doc.originalFilename,
    error: doc.processingError || "未知错误",
    events: progress?.events || [],
  };
  errorDialogVisible.value = true;
}

function closeErrorDialog() {
  errorDialogVisible.value = false;
  errorDialogData.value = null;
}
</script>

<style scoped>
.documents-management-view {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  overflow: hidden;
}

/* 顶部功能栏 */
.top-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 2rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-secondary);
  gap: 1rem;
}

.breadcrumb {
  font-size: 0.875rem;
  color: var(--text-secondary);
  flex-shrink: 0;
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

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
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
  white-space: nowrap;
}

.btn-action:hover:not(:disabled) {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.btn-action:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-action.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-action.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
  border-color: #4a8fd9;
}

.btn-action.btn-danger {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.btn-action.btn-danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.2);
  border-color: #ef4444;
}

.btn-action.btn-icon-only {
  padding: 0.625rem;
}

.btn-action.btn-icon-only span {
  display: none;
}

.toolbar-divider {
  width: 1px;
  height: 24px;
  background: var(--border);
  margin: 0 0.25rem;
}

/* 主内容区域 */
.main-content {
  flex: 1;
  display: flex;
  gap: 1.5rem;
  padding: 1.5rem 2rem;
  overflow: hidden;
  position: relative;
}

/* 面板切换按钮 */
.panel-toggle-btn {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  z-index: 10;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 8px 0 0 8px;
  padding: 1rem 0.5rem;
  cursor: pointer;
  box-shadow: -2px 0 8px rgba(0, 0, 0, 0.1);
  transition: all 0.3s;
}

.panel-toggle-btn:hover {
  padding-right: 0.75rem;
}

.panel-toggle-show {
  right: 0;
}

/* 左侧面板 */
.left-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-tertiary);
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.doc-count {
  padding: 0.25rem 0.625rem;
  background: var(--bg-primary);
  border-radius: 12px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.selection-info {
  display: flex;
  align-items: center;
}

.selected-count {
  font-size: 0.875rem;
  color: var(--accent-blue);
  padding: 0.375rem 0.75rem;
  background: rgba(88, 166, 255, 0.1);
  border-radius: 6px;
  font-weight: 600;
}

/* 文档列表容器 */
.documents-list-container {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
}

.documents-list {
  padding: 0.75rem;
}

.document-item {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 0.75rem;
  transition: all 0.2s;
}

.document-item:hover {
  border-color: var(--accent-blue);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.item-selected {
  background: rgba(88, 166, 255, 0.05);
  border-color: var(--accent-blue);
}

.doc-checkbox {
  flex-shrink: 0;
}

.doc-checkbox input[type="checkbox"] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.doc-icon {
  flex-shrink: 0;
  color: var(--accent-blue);
}

.doc-info {
  flex: 1;
  min-width: 0;
}

.doc-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.375rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.doc-meta {
  display: flex;
  gap: 1rem;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.meta-item {
  display: flex;
  gap: 0.25rem;
}

.meta-label {
  font-weight: 500;
}

.doc-status {
  flex-shrink: 0;
}

.status-badge {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  border-radius: 6px;
  font-size: 0.8125rem;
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

.status-clickable {
  cursor: pointer;
  transition: all 0.2s;
}

.status-clickable:hover {
  background: rgba(239, 68, 68, 0.2);
  transform: scale(1.05);
}

.doc-actions {
  display: flex;
  gap: 0.5rem;
  flex-shrink: 0;
}

/* 右侧面板 */
.right-panel {
  width: 420px;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  overflow: hidden;
}

/* 选项卡头部 */
.panel-tabs-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 2px solid var(--border);
  background: var(--bg-tertiary);
}

.tabs-nav {
  display: flex;
  gap: 0.5rem;
  flex: 1;
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  background: transparent;
  border: none;
  border-radius: 8px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
}

.tab-btn:hover {
  background: var(--bg-primary);
  color: var(--text-primary);
}

.tab-btn.tab-active {
  background: var(--accent-blue);
  color: white;
}

.tab-badge {
  padding: 0.125rem 0.5rem;
  background: rgba(255, 255, 255, 0.3);
  border-radius: 10px;
  font-size: 0.75rem;
  font-weight: 700;
  min-width: 20px;
  text-align: center;
}

.tab-active .tab-badge {
  background: rgba(255, 255, 255, 0.3);
}

.panel-close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}

.panel-close-btn:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
  color: var(--accent-blue);
}

/* 选项卡内容 */
.panel-tabs-content {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
}

.tab-content {
  padding: 1.5rem;
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 空进度状态 */
.empty-progress {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.empty-progress svg {
  margin-bottom: 1rem;
  opacity: 0.5;
}

.empty-progress p {
  margin: 0;
  font-size: 0.9375rem;
}

/* 进度列表 */
.progress-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* 面板滑动动画 */
.panel-slide-enter-active,
.panel-slide-leave-active {
  transition: all 0.3s ease;
}

.panel-slide-enter-from,
.panel-slide-leave-to {
  transform: translateX(100%);
  opacity: 0;
}

.dataset-info-card,
.upload-card {
  background: transparent;
  border-radius: 0;
  border: none;
  overflow: visible;
}

.card-header {
  display: none;
}

.card-body {
  padding: 0;
}

/* 知识库信息 */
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

.info-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  min-width: 80px;
}

.info-value {
  font-size: 0.875rem;
  color: var(--text-primary);
  text-align: right;
  flex: 1;
  word-break: break-word;
}

/* 上传区域 */
.upload-zone {
  border: 2px dashed var(--border);
  border-radius: 8px;
  padding: 2rem 1.5rem;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s;
  background: var(--bg-tertiary);
  margin-bottom: 1rem;
}

.upload-zone:hover {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.05);
}

.upload-zone-active {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.1);
  transform: scale(1.02);
}

.upload-icon {
  color: var(--accent-blue);
  margin-bottom: 1rem;
}

.upload-text {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 0.375rem 0;
}

.upload-hint {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  margin: 0 0 1rem 0;
}

.upload-formats {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.format-tag {
  padding: 0.25rem 0.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.75rem;
  font-family: monospace;
  color: var(--text-secondary);
}

.btn-upload {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-upload:hover {
  background: #4a8fd9;
}

/* 按钮样式 */
.btn-icon,
.btn-icon-small {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon:hover,
.btn-icon-small:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-icon-small {
  padding: 0.375rem;
}

.btn-danger {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.btn-danger:hover {
  background: rgba(239, 68, 68, 0.2);
  border-color: #ef4444;
}

/* 底部进度条 - 已移除 */

/* 加载和空状态 */
.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.loading-state p,
.empty-state p {
  margin: 0.5rem 0 0 0;
  font-size: 0.9375rem;
}

.empty-hint {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  opacity: 0.7;
}

.spinner {
  animation: spin 1s linear infinite;
}

.spinner-small {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 过渡动画 */
.progress-slide-enter-active,
.progress-slide-leave-active {
  transition: transform 0.3s ease;
}

.progress-slide-enter-from,
.progress-slide-leave-to {
  transform: translateY(100%);
}

.progress-expand-enter-active,
.progress-expand-leave-active {
  transition: all 0.3s ease;
}

.progress-expand-enter-from,
.progress-expand-leave-to {
  max-height: 0;
  opacity: 0;
}

/* 错误对话框 */
.error-dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 2rem;
}

.error-dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  max-width: 800px;
  width: 100%;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.error-dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem 2rem;
  border-bottom: 2px solid var(--border);
  background: var(--bg-tertiary);
}

.error-dialog-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: #ef4444;
}

.error-dialog-title h3 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
}

.error-dialog-close {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.error-dialog-close:hover {
  background: var(--bg-primary);
  border-color: #ef4444;
  color: #ef4444;
}

.error-dialog-body {
  flex: 1;
  overflow-y: auto;
  padding: 2rem;
}

.error-info-section {
  background: var(--bg-tertiary);
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
  border: 1px solid var(--border);
}

.error-info-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.error-info-item:last-child {
  margin-bottom: 0;
}

.error-info-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.error-info-value {
  font-size: 0.9375rem;
  color: var(--text-primary);
}

.error-message {
  padding: 1rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 6px;
  color: #ef4444;
  font-weight: 500;
  word-break: break-word;
}

.error-events-section h4 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.error-events-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.error-event-item {
  background: var(--bg-tertiary);
  border-radius: 8px;
  padding: 1rem;
  border: 1px solid var(--border);
}

.error-event-item.event-error {
  border-color: rgba(239, 68, 68, 0.3);
  background: rgba(239, 68, 68, 0.05);
}

.event-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
  flex-wrap: wrap;
}

.event-stage {
  font-weight: 600;
  color: var(--text-primary);
  font-size: 0.9375rem;
}

.event-status {
  padding: 0.25rem 0.625rem;
  background: var(--bg-primary);
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.event-error .event-status {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.event-time {
  margin-left: auto;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.event-message {
  font-size: 0.875rem;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
}

.event-error,
.event-stack {
  margin-top: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-primary);
  border-radius: 6px;
  font-size: 0.8125rem;
}

.event-error {
  color: #ef4444;
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.event-stack {
  border: 1px solid var(--border);
}

.event-stack pre {
  margin: 0.5rem 0 0 0;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  overflow-x: auto;
  font-size: 0.75rem;
  font-family: "Courier New", monospace;
  color: var(--text-secondary);
  line-height: 1.4;
}

.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.3s ease;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}

.dialog-fade-enter-active .error-dialog,
.dialog-fade-leave-active .error-dialog {
  transition: transform 0.3s ease;
}

.dialog-fade-enter-from .error-dialog,
.dialog-fade-leave-to .error-dialog {
  transform: scale(0.9);
}

/* 滚动条样式 */
.documents-list-container::-webkit-scrollbar,
.progress-bar-content::-webkit-scrollbar {
  width: 8px;
}

.documents-list-container::-webkit-scrollbar-track,
.progress-bar-content::-webkit-scrollbar-track {
  background: var(--bg-tertiary);
}

.documents-list-container::-webkit-scrollbar-thumb,
.progress-bar-content::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 4px;
}

.documents-list-container::-webkit-scrollbar-thumb:hover,
.progress-bar-content::-webkit-scrollbar-thumb:hover {
  background: var(--text-secondary);
}
</style>
