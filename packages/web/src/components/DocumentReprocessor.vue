<template>
  <div class="document-reprocessor">
    <button
      @click="showDialog = true"
      :disabled="!canReprocess"
      class="btn-reprocess"
    >
      <RefreshCw :size="16" />
      重新处理
    </button>

    <!-- 重新处理对话框 -->
    <transition name="dialog-fade">
      <div v-if="showDialog" class="dialog-overlay" @click="closeDialog">
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h3>重新处理文档</h3>
            <button @click="closeDialog" class="btn-close">
              <X :size="20" />
            </button>
          </div>

          <div class="dialog-body">
            <!-- 文档信息 -->
            <div class="document-info">
              <FileText :size="20" />
              <div class="info-content">
                <div class="info-name">{{ document?.originalFilename }}</div>
                <div class="info-meta">
                  <span>{{ formatSize(document?.fileSize || 0) }}</span>
                  <span
                    :class="[
                      'status-badge',
                      `status-${document?.processingStatus}`,
                    ]"
                  >
                    {{ getStatusText(document?.processingStatus) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 失败原因 -->
            <div v-if="document?.processingError" class="error-info">
              <AlertCircle :size="18" />
              <div class="error-content">
                <div class="error-title">处理失败原因:</div>
                <div class="error-message">{{ document.processingError }}</div>
              </div>
            </div>

            <!-- 重新处理选项 -->
            <div class="reprocess-options">
              <h4>处理选项</h4>
              <label class="option-item">
                <input type="checkbox" v-model="options.skipSuccessful" />
                <span>跳过已成功的步骤</span>
                <span class="option-hint">（推荐）</span>
              </label>
              <label class="option-item">
                <input type="checkbox" v-model="options.forceReprocess" />
                <span>强制重新处理所有步骤</span>
              </label>
              <label class="option-item">
                <input type="checkbox" v-model="options.clearCache" />
                <span>清除缓存数据</span>
              </label>
            </div>

            <!-- 处理步骤预览 -->
            <div class="steps-preview">
              <h4>将执行的步骤</h4>
              <div class="steps-list">
                <div
                  v-for="step in processingSteps"
                  :key="step.name"
                  :class="['step-item', { 'step-skip': step.skip }]"
                >
                  <component :is="step.icon" :size="16" />
                  <span class="step-name">{{ step.name }}</span>
                  <span v-if="step.skip" class="step-badge skip">跳过</span>
                  <span v-else class="step-badge execute">执行</span>
                </div>
              </div>
            </div>

            <!-- 警告信息 -->
            <div v-if="options.forceReprocess" class="warning-info">
              <AlertTriangle :size="18" />
              <div class="warning-content">
                <strong>警告:</strong>
                强制重新处理将删除所有现有数据，包括分片、向量嵌入和 PageIndex
                条目。
              </div>
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="closeDialog" class="btn-cancel">取消</button>
            <button
              @click="startReprocess"
              :disabled="reprocessing"
              class="btn-confirm"
            >
              <Loader v-if="reprocessing" :size="16" class="spinner" />
              <RefreshCw v-else :size="16" />
              {{ reprocessing ? "处理中..." : "开始处理" }}
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- 进度监控 -->
    <transition name="progress-slide">
      <div v-if="showProgress" class="progress-panel">
        <div class="progress-header">
          <h4>处理进度</h4>
          <button @click="closeProgress" class="btn-close-progress">
            <X :size="16" />
          </button>
        </div>
        <DocumentProgressMonitor :document-id="documentId" />
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import {
    AlertCircle,
    AlertTriangle,
    BookOpen,
    CheckCircle,
    FileCode,
    FileText,
    Grid,
    Loader,
    RefreshCw,
    Upload,
    X,
    Zap,
} from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { API_BASE } from "../config/api";
import DocumentProgressMonitor from "./DocumentProgressMonitor.vue";

interface Props {
  documentId: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (e: "reprocess-started"): void;
  (e: "reprocess-complete"): void;
}>();

const document = ref<any>(null);
const showDialog = ref(false);
const showProgress = ref(false);
const reprocessing = ref(false);

const options = ref({
  skipSuccessful: true,
  forceReprocess: false,
  clearCache: false,
});

const processingSteps = computed(() => {
  const steps = [
    { name: "OCR 文本提取", icon: Upload, skip: false },
    { name: "LLM 结构化处理", icon: FileCode, skip: false },
    { name: "语义分片", icon: Grid, skip: false },
    { name: "向量嵌入", icon: Zap, skip: false },
    { name: "PageIndex 构建", icon: BookOpen, skip: false },
    { name: "自动验证", icon: CheckCircle, skip: false },
  ];

  if (options.value.skipSuccessful && !options.value.forceReprocess) {
    // 根据文档状态判断哪些步骤可以跳过
    // 这里简化处理，实际应该根据文档的处理历史判断
    return steps;
  }

  return steps;
});

const canReprocess = computed(() => {
  return (
    document.value &&
    (document.value.processingStatus === "failed" ||
      document.value.processingStatus === "completed")
  );
});

onMounted(async () => {
  await loadDocument();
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

function closeDialog() {
  showDialog.value = false;
}

function closeProgress() {
  showProgress.value = false;
}

async function startReprocess() {
  if (!confirm("确定要重新处理这个文档吗？")) return;

  reprocessing.value = true;

  try {
    const response = await fetch(
      `${API_BASE}/documents/${props.documentId}/reprocess`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skipSuccessful: options.value.skipSuccessful,
          forceReprocess: options.value.forceReprocess,
          clearCache: options.value.clearCache,
        }),
      },
    );

    const data = await response.json();

    if (data.success) {
      emit("reprocess-started");
      closeDialog();
      showProgress.value = true;

      // 监听处理完成事件
      setTimeout(() => {
        emit("reprocess-complete");
      }, 1000);
    } else {
      alert("重新处理失败: " + data.error);
    }
  } catch (error: any) {
    alert("重新处理失败: " + error.message);
  } finally {
    reprocessing.value = false;
  }
}

function getStatusText(status: string): string {
  const texts: Record<string, string> = {
    pending: "待处理",
    processing: "处理中",
    completed: "已完成",
    failed: "失败",
  };
  return texts[status] || status;
}

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
}
</script>

<style scoped>
.btn-reprocess {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--accent-blue);
  border: none;
  border-radius: 6px;
  color: white;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-reprocess:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-reprocess:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
}

.dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  max-width: 600px;
  width: 100%;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.dialog-header h3 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-close {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.375rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-close:hover {
  border-color: #ef4444;
  color: #ef4444;
}

.dialog-body {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
}

.document-info {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 8px;
  margin-bottom: 1.5rem;
}

.document-info > svg {
  color: var(--accent-blue);
  flex-shrink: 0;
}

.info-content {
  flex: 1;
}

.info-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.info-meta {
  display: flex;
  gap: 1rem;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.status-badge {
  padding: 0.125rem 0.5rem;
  border-radius: 4px;
  font-weight: 600;
}

.status-failed {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.status-completed {
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.error-info,
.warning-info {
  display: flex;
  gap: 0.75rem;
  padding: 1rem;
  border-radius: 8px;
  margin-bottom: 1.5rem;
}

.error-info {
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.error-info > svg {
  color: #ef4444;
  flex-shrink: 0;
}

.warning-info {
  background: rgba(251, 191, 36, 0.1);
  border: 1px solid rgba(251, 191, 36, 0.3);
}

.warning-info > svg {
  color: #f59e0b;
  flex-shrink: 0;
}

.error-content,
.warning-content {
  flex: 1;
}

.error-title {
  font-size: 0.8125rem;
  font-weight: 600;
  color: #ef4444;
  margin-bottom: 0.25rem;
}

.error-message {
  font-size: 0.875rem;
  color: var(--text-primary);
}

.reprocess-options,
.steps-preview {
  margin-bottom: 1.5rem;
}

.reprocess-options h4,
.steps-preview h4 {
  margin: 0 0 0.75rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.option-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.option-item input[type="checkbox"] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.option-hint {
  font-size: 0.75rem;
  color: var(--accent-blue);
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.step-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.step-item.step-skip {
  opacity: 0.5;
}

.step-item > svg {
  color: var(--accent-blue);
  flex-shrink: 0;
}

.step-name {
  flex: 1;
  font-size: 0.875rem;
  color: var(--text-primary);
}

.step-badge {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.step-badge.execute {
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
}

.step-badge.skip {
  background: var(--bg-primary);
  color: var(--text-secondary);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

.btn-cancel,
.btn-confirm {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.btn-cancel:hover {
  border-color: var(--accent-blue);
}

.btn-confirm {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.btn-confirm:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-confirm:disabled {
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

.progress-panel {
  position: fixed;
  bottom: 2rem;
  right: 2rem;
  width: 400px;
  max-height: 500px;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  z-index: 999;
  overflow: hidden;
}

.progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border);
}

.progress-header h4 {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-close-progress {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.25rem;
  background: transparent;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-close-progress:hover {
  color: var(--text-primary);
}

.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.3s ease;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}

.progress-slide-enter-active,
.progress-slide-leave-active {
  transition: all 0.3s ease;
}

.progress-slide-enter-from,
.progress-slide-leave-to {
  transform: translateY(100%);
  opacity: 0;
}
</style>
