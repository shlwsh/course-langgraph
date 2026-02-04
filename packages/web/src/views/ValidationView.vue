<template>
  <div class="validation-container">
    <!-- 顶部状态栏 -->
    <div class="status-bar">
      <div class="status-info">
        <div class="status-icon">
          <FlaskConical :size="24" />
        </div>
        <div class="status-text">
          <h1>系统验证</h1>
          <p>文件服务与数据库索引完整性检测</p>
        </div>
      </div>

      <div class="stats-panel">
        <div class="stat-item stat-total">
          <span class="stat-value">{{ stats.total }}</span>
          <span class="stat-label">总计</span>
        </div>
        <div class="stat-divider"></div>
        <div class="stat-item stat-success">
          <span class="stat-value">{{ stats.success }}</span>
          <span class="stat-label">成功</span>
        </div>
        <div class="stat-divider"></div>
        <div class="stat-item stat-failed">
          <span class="stat-value">{{ stats.failed }}</span>
          <span class="stat-label">失败</span>
        </div>
      </div>

      <div class="action-buttons">
        <button
          @click="triggerDirectoryUpload"
          :disabled="isRunning || isUploading"
          class="action-button secondary"
        >
          <FolderOpen :size="18" />
          <span>选择目录上传</span>
        </button>
        
        <button
          @click="startValidation"
          :disabled="isRunning"
          class="action-button"
          :class="{ running: isRunning }"
        >
          <Loader2 v-if="isRunning" :size="18" class="spin-icon" />
          <Play v-else :size="18" />
          <span>{{ isRunning ? "验证中..." : "开始验证" }}</span>
        </button>
      </div>
    </div>

    <!-- 隐藏的目录选择输入 -->
    <input
      ref="directoryInputRef"
      type="file"
      webkitdirectory
      directory
      multiple
      style="display: none"
      @change="handleDirectorySelect"
    />

    <!-- 日志区域 -->
    <div class="log-area" ref="logContainerRef">
      <!-- 空状态 -->
      <div v-if="logs.length === 0" class="empty-state">
        <div class="empty-icon">
          <Activity :size="48" />
        </div>
        <p class="empty-text">点击"开始验证"启动检测流程</p>
        <p class="empty-hint">系统将自动扫描并验证所有文档</p>
      </div>

      <!-- 日志列表 -->
      <div v-else class="log-list">
        <div
          v-for="(log, index) in logs"
          :key="index"
          class="log-item"
          :class="`log-${log.type}`"
        >
          <!-- 验证结果卡片 -->
          <div v-if="log.detail?.type === 'result_summary'" class="result-card">
            <div class="card-header">
              <div class="card-title">
                <CheckCircle2 :size="20" class="success-icon" />
                <span>{{ log.detail.filename }}</span>
              </div>
              <div class="card-badge">验证通过</div>
            </div>

            <div class="card-body">
              <div class="metric-item">
                <div class="metric-icon storage-icon">
                  <Database :size="16" />
                </div>
                <div class="metric-content">
                  <div class="metric-label">存储位置</div>
                  <div class="metric-value">
                    {{
                      log.detail.storage.isRemote
                        ? "独立文件服务"
                        : "本地磁盘"
                    }}
                  </div>
                  <div class="metric-extra" v-if="log.detail.storage.isRemote">
                    Port: 8914
                  </div>
                </div>
              </div>

              <div class="metric-item">
                <div class="metric-icon chunks-icon">
                  <Layers :size="16" />
                </div>
                <div class="metric-content">
                  <div class="metric-label">向量分片</div>
                  <div class="metric-value">
                    {{ log.detail.stats.chunks }}
                    <span class="metric-unit">chunks</span>
                  </div>
                </div>
              </div>

              <div class="metric-item">
                <div class="metric-icon index-icon">
                  <FileText :size="16" />
                </div>
                <div class="metric-content">
                  <div class="metric-label">结构索引</div>
                  <div class="metric-value">
                    {{ log.detail.stats.pageIndex }}
                    <span class="metric-unit">entries</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 普通日志 -->
          <div v-else class="log-line">
            <span class="log-time">{{ formatTime(log.timestamp) }}</span>
            <div class="log-content">
              <span class="log-icon">
                <AlertCircle v-if="log.type === 'error'" :size="14" />
                <CheckCircle2 v-else-if="log.type === 'success'" :size="14" />
                <Info v-else-if="log.type === 'info'" :size="14" />
                <Minus v-else :size="14" />
              </span>
              <span class="log-message">{{ log.message }}</span>
            </div>
          </div>
        </div>
      </div>

      <div ref="scrollAnchor"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import axios from "axios";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  FileText,
  FlaskConical,
  FolderOpen,
  Info,
  Layers,
  Loader2,
  Minus,
  Play,
} from "lucide-vue-next";
import { nextTick, onUnmounted, reactive, ref } from "vue";

interface LogEntry {
  type: "log" | "info" | "success" | "error";
  message: string;
  timestamp: string;
  detail?: any;
}

const isRunning = ref(false);
const isUploading = ref(false);
const logContainerRef = ref<HTMLElement | null>(null);
const scrollAnchor = ref<HTMLElement | null>(null);
const directoryInputRef = ref<HTMLInputElement | null>(null);
const logs = ref<LogEntry[]>([]);
const stats = reactive({
  total: 0,
  success: 0,
  failed: 0,
});

let eventSource: EventSource | null = null;
const API_BASE = "http://localhost:8912/api";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("zh-CN", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function scrollToBottom() {
  nextTick(() => {
    scrollAnchor.value?.scrollIntoView({ behavior: "smooth" });
  });
}

/**
 * 触发目录选择
 */
function triggerDirectoryUpload() {
  directoryInputRef.value?.click();
}

/**
 * 处理目录选择
 */
async function handleDirectorySelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files;

  if (!files || files.length === 0) {
    return;
  }

  // 重置统计
  logs.value = [];
  stats.total = files.length;
  stats.success = 0;
  stats.failed = 0;

  isUploading.value = true;

  logs.value.push({
    type: "info",
    message: `准备上传 ${files.length} 个文件...`,
    timestamp: new Date().toISOString(),
  });

  // 首先创建或获取验证知识库
  let datasetId: string;
  try {
    const datasetName = "Validation-Directory-Upload";
    
    // 尝试查找现有知识库
    const listResponse = await axios.get(`${API_BASE}/datasets`);
    const datasets = listResponse.data?.data?.datasets || listResponse.data?.datasets || [];
    const existingDataset = datasets.find(
      (ds: any) => ds.name === datasetName
    );

    if (existingDataset) {
      datasetId = existingDataset.id;
      logs.value.push({
        type: "info",
        message: `使用现有知识库: ${datasetName}`,
        timestamp: new Date().toISOString(),
      });
    } else {
      // 创建新知识库
      const createResponse = await axios.post(`${API_BASE}/datasets`, {
        name: datasetName,
        description: "目录批量上传验证知识库",
        indexingConfig: {
          enableVector: true,
          enablePageIndex: true,
        },
      });
      datasetId = createResponse.data?.data?.id || createResponse.data?.id;
      logs.value.push({
        type: "success",
        message: `创建知识库成功: ${datasetName}`,
        timestamp: new Date().toISOString(),
      });
    }
  } catch (error: any) {
    logs.value.push({
      type: "error",
      message: `创建知识库失败: ${error.response?.data?.error || error.message}`,
      timestamp: new Date().toISOString(),
    });
    isUploading.value = false;
    return;
  }

  // 批量上传文件
  const uploadPromises: Promise<void>[] = [];
  const batchSize = 5; // 并发上传数量

  for (let i = 0; i < files.length; i += batchSize) {
    const batch = Array.from(files).slice(i, i + batchSize);
    
    for (const file of batch) {
      uploadPromises.push(uploadFile(file, datasetId));
    }

    // 等待当前批次完成
    await Promise.allSettled(uploadPromises.splice(0, batch.length));
  }

  logs.value.push({
    type: "success",
    message: `上传完成！成功: ${stats.success}, 失败: ${stats.failed}`,
    timestamp: new Date().toISOString(),
  });

  isUploading.value = false;

  // 重置输入
  if (input) {
    input.value = "";
  }
}

/**
 * 上传单个文件
 */
async function uploadFile(file: File, datasetId: string): Promise<void> {
  try {
    logs.value.push({
      type: "info",
      message: `开始上传: ${file.name} (${formatFileSize(file.size)})`,
      timestamp: new Date().toISOString(),
    });

    const formData = new FormData();
    formData.append("files", file);

    const response = await axios.post(`${API_BASE}/datasets/${datasetId}/documents`, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: 120000, // 2分钟超时
    });

    stats.success++;
    
    logs.value.push({
      type: "success",
      message: `✓ ${file.name} - 上传成功`,
      timestamp: new Date().toISOString(),
      detail: {
        type: "result_summary",
        filename: file.name,
        storage: {
          isRemote: response.data.storage?.isRemote || false,
        },
        stats: {
          chunks: response.data.stats?.chunks || 0,
          pageIndex: response.data.stats?.pageIndex || 0,
        },
      },
    });

    scrollToBottom();
  } catch (error: any) {
    stats.failed++;
    
    logs.value.push({
      type: "error",
      message: `✗ ${file.name} - 上传失败: ${error.response?.data?.error || error.message}`,
      timestamp: new Date().toISOString(),
    });

    scrollToBottom();
  }
}

/**
 * 格式化文件大小
 */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function startValidation() {
  if (isRunning.value) return;

  logs.value = [];
  stats.total = 0;
  stats.success = 0;
  stats.failed = 0;

  isRunning.value = true;
  logs.value.push({
    type: "info",
    message: "正在初始化验证服务...",
    timestamp: new Date().toISOString(),
  });

  if (eventSource) eventSource.close();

  eventSource = new EventSource(`${API_BASE}/validation/batch-uploads`);

  eventSource.onopen = () => {
    logs.value.push({
      type: "success",
      message: "服务连接成功",
      timestamp: new Date().toISOString(),
    });
  };

  eventSource.onerror = () => {
    logs.value.push({
      type: "error",
      message: "连接中断，请确保后端服务正常运行",
      timestamp: new Date().toISOString(),
    });
    isRunning.value = false;
    eventSource?.close();
  };

  eventSource.addEventListener("log", (e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data);

      // 过滤冗余日志
      if (
        data.message.includes("存储位置") ||
        data.message.includes("向量分片") ||
        data.message.includes("结构索引") ||
        data.message.includes("警告: 未使用独立文件服务")
      ) {
        return;
      }

      logs.value.push(data);

      // 更新统计
      if (data.message.includes("发现") && data.message.includes("项目")) {
        const match = data.message.match(/(\d+) 个项目/);
        if (match) stats.total = parseInt(match[1]);
      }
      if (data.type === "success" && data.message.includes("处理完成")) {
        stats.success++;
      }
      if (data.type === "error" && data.message.includes("处理失败")) {
        stats.failed++;
      }

      scrollToBottom();
    } catch (err) {
      console.error("日志解析错误:", err);
    }
  });

  eventSource.addEventListener("done", () => {
    logs.value.push({
      type: "success",
      message: "验证流程完成",
      timestamp: new Date().toISOString(),
    });
    isRunning.value = false;
    eventSource?.close();
  });
}

onUnmounted(() => {
  if (eventSource) eventSource.close();
});
</script>

<style scoped>
.validation-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  position: relative;
  overflow: hidden;
}

/* 背景装饰 */
.validation-container::before {
  content: "";
  position: absolute;
  top: -50%;
  right: -50%;
  width: 100%;
  height: 100%;
  background: radial-gradient(
    circle,
    rgba(255, 255, 255, 0.1) 0%,
    transparent 70%
  );
  animation: pulse 8s ease-in-out infinite;
}

@keyframes pulse {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.5;
  }
  50% {
    transform: scale(1.1);
    opacity: 0.8;
  }
}

/* 顶部状态栏 */
.status-bar {
  display: flex;
  align-items: center;
  gap: 2rem;
  padding: 1.5rem 2rem;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
  z-index: 10;
}

.status-info {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex: 1;
}

.status-icon {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 12px;
  color: white;
}

.status-text h1 {
  font-size: 1.25rem;
  font-weight: 600;
  color: #1a202c;
  margin: 0;
  line-height: 1.2;
}

.status-text p {
  font-size: 0.875rem;
  color: #718096;
  margin: 0.25rem 0 0 0;
}

/* 统计面板 */
.stats-panel {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  padding: 0.75rem 1.5rem;
  background: #f7fafc;
  border-radius: 12px;
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1;
}

.stat-label {
  font-size: 0.75rem;
  color: #718096;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.stat-total .stat-value {
  color: #4a5568;
}

.stat-success .stat-value {
  color: #48bb78;
}

.stat-failed .stat-value {
  color: #f56565;
}

.stat-divider {
  width: 1px;
  height: 2rem;
  background: #e2e8f0;
}

/* 操作按钮组 */
.action-buttons {
  display: flex;
  gap: 1rem;
}

/* 操作按钮 */
.action-button {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 10px;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.action-button.secondary {
  background: linear-gradient(135deg, #48bb78 0%, #38a169 100%);
  box-shadow: 0 4px 12px rgba(72, 187, 120, 0.4);
}

.action-button:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(102, 126, 234, 0.5);
}

.action-button.secondary:hover:not(:disabled) {
  box-shadow: 0 6px 20px rgba(72, 187, 120, 0.5);
}

.action-button:active:not(:disabled) {
  transform: translateY(0);
}

.action-button:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.action-button.running {
  background: linear-gradient(135deg, #4299e1 0%, #3182ce 100%);
}

.spin-icon {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

/* 日志区域 */
.log-area {
  flex: 1;
  overflow-y: auto;
  padding: 2rem;
  position: relative;
}

/* 自定义滚动条 */
.log-area::-webkit-scrollbar {
  width: 8px;
}

.log-area::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 4px;
}

.log-area::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.3);
  border-radius: 4px;
}

.log-area::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.5);
}

/* 空状态 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: white;
}

.empty-icon {
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 50%;
  margin-bottom: 1.5rem;
  backdrop-filter: blur(10px);
}

.empty-text {
  font-size: 1.125rem;
  font-weight: 500;
  margin: 0 0 0.5rem 0;
}

.empty-hint {
  font-size: 0.875rem;
  opacity: 0.8;
  margin: 0;
}

/* 日志列表 */
.log-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* 验证结果卡片 */
.result-card {
  background: white;
  border-radius: 16px;
  padding: 1.5rem;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  animation: slideUp 0.4s ease-out;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 2px solid #e2e8f0;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 1.125rem;
  font-weight: 600;
  color: #1a202c;
}

.success-icon {
  color: #48bb78;
}

.card-badge {
  padding: 0.375rem 0.875rem;
  background: linear-gradient(135deg, #48bb78 0%, #38a169 100%);
  color: white;
  border-radius: 20px;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.card-body {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
}

.metric-item {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
}

.metric-icon {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  flex-shrink: 0;
}

.storage-icon {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.chunks-icon {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
  color: white;
}

.index-icon {
  background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
  color: white;
}

.metric-content {
  flex: 1;
}

.metric-label {
  font-size: 0.75rem;
  color: #718096;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.375rem;
}

.metric-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: #1a202c;
  line-height: 1;
}

.metric-unit {
  font-size: 0.875rem;
  font-weight: 400;
  color: #a0aec0;
  margin-left: 0.25rem;
}

.metric-extra {
  font-size: 0.75rem;
  color: #667eea;
  margin-top: 0.375rem;
  font-family: "Courier New", monospace;
  font-weight: 600;
}

/* 普通日志 */
.log-line {
  display: flex;
  gap: 1rem;
  padding: 0.75rem 1rem;
  background: rgba(255, 255, 255, 0.95);
  border-radius: 10px;
  font-family: "Courier New", monospace;
  font-size: 0.875rem;
  transition: all 0.2s ease;
  animation: fadeIn 0.3s ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.log-line:hover {
  background: white;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.log-time {
  color: #a0aec0;
  font-weight: 600;
  flex-shrink: 0;
}

.log-content {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  flex: 1;
}

.log-icon {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  margin-top: 2px;
}

.log-message {
  flex: 1;
  word-break: break-word;
}

/* 日志类型样式 */
.log-error .log-icon {
  color: #f56565;
}

.log-error .log-message {
  color: #c53030;
  font-weight: 600;
}

.log-success .log-icon {
  color: #48bb78;
}

.log-success .log-message {
  color: #2f855a;
  font-weight: 500;
}

.log-info .log-icon {
  color: #4299e1;
}

.log-info .log-message {
  color: #2c5282;
}

.log-log .log-icon {
  color: #718096;
}

.log-log .log-message {
  color: #4a5568;
}

/* 响应式设计 */
@media (max-width: 1024px) {
  .card-body {
    grid-template-columns: 1fr;
  }

  .stats-panel {
    gap: 1rem;
  }
}

@media (max-width: 768px) {
  .status-bar {
    flex-wrap: wrap;
    gap: 1rem;
  }

  .stats-panel {
    order: 3;
    width: 100%;
  }

  .log-area {
    padding: 1rem;
  }
}
</style>
