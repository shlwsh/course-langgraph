<template>
  <div class="upload-timeline">
    <div class="timeline-header">
      <div class="header-left">
        <div class="file-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <div class="header-info">
          <h4>{{ filename }}</h4>
          <div class="progress-summary">
            <span class="progress-text">{{ progressText }}</span>
            <span class="progress-percentage">{{ progressPercentage }}%</span>
          </div>
        </div>
      </div>
      <span class="status-badge" :class="statusClass">
        {{ statusText }}
      </span>
    </div>

    <!-- 总体进度条 -->
    <div class="overall-progress">
      <div class="progress-bar">
        <div class="progress-fill" :style="{ width: progressPercentage + '%' }"></div>
      </div>
      <div class="progress-stats">
        <span>{{ completedStages }}/{{ totalStages }} 阶段完成</span>
        <span v-if="totalDuration > 0">总耗时: {{ formatDuration(totalDuration) }}</span>
      </div>
    </div>

    <div class="timeline-body">
      <div 
        v-for="(event, index) in events" 
        :key="index"
        class="timeline-item"
        :class="getItemClass(event)"
      >
        <div class="timeline-marker">
          <div class="marker-icon" :class="`stage-${event.stage}`">
            <svg v-if="event.status === 'complete'" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
            <svg v-else-if="event.status === 'error'" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
            <div v-else class="spinner"></div>
          </div>
          <div class="stage-number">{{ index + 1 }}</div>
        </div>

        <div class="timeline-content">
          <div class="content-header">
            <div class="header-main">
              <span class="stage-name">{{ getStageName(event.stage) }}</span>
              <span class="stage-status" :class="`status-${event.status}`">
                {{ getStatusText(event.status) }}
              </span>
            </div>
            <span class="timestamp">{{ formatTime(event.timestamp) }}</span>
          </div>
          
          <p class="message">{{ event.message }}</p>
          
          <!-- 进度信息 -->
          <div v-if="event.progress !== undefined" class="stage-progress">
            <div class="stage-progress-bar">
              <div class="stage-progress-fill" :style="{ width: event.progress + '%' }"></div>
            </div>
            <span class="stage-progress-text">{{ event.progress }}%</span>
          </div>

          <!-- 元数据信息 -->
          <div v-if="hasMetadata(event)" class="metadata-grid">
            <div v-if="event.duration" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">耗时</span>
                <span class="meta-value">{{ formatDuration(event.duration) }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.fileSize" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">文件大小</span>
                <span class="meta-value">{{ formatSize(event.metadata.fileSize) }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.fileType" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">文件类型</span>
                <span class="meta-value">{{ event.metadata.fileType }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.chunkCount" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">分块数量</span>
                <span class="meta-value">{{ event.metadata.chunkCount }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.pageCount" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">页数</span>
                <span class="meta-value">{{ event.metadata.pageCount }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.wordCount" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">字数</span>
                <span class="meta-value">{{ event.metadata.wordCount }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.filePath" class="meta-card full-width">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">存储路径</span>
                <span class="meta-value path">{{ event.metadata.filePath }}</span>
              </div>
            </div>

            <!-- 错误信息显示 -->
            <div v-if="event.metadata?.error" class="meta-card full-width error-card">
              <svg class="meta-icon error-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">错误信息</span>
                <span class="meta-value error-text">{{ event.metadata.error }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.errorType" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">错误类型</span>
                <span class="meta-value">{{ event.metadata.errorType }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.stack" class="meta-card full-width stack-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">错误堆栈</span>
                <pre class="meta-value stack-trace">{{ event.metadata.stack }}</pre>
              </div>
            </div>

            <!-- 批次处理信息 -->
            <div v-if="event.metadata?.currentBatch" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">批次进度</span>
                <span class="meta-value">{{ event.metadata.currentBatch }}/{{ event.metadata.totalBatches }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.processedChunks !== undefined" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">已处理块</span>
                <span class="meta-value">{{ event.metadata.processedChunks }}/{{ event.metadata.totalChunks }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.model" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">模型</span>
                <span class="meta-value">{{ event.metadata.model }}</span>
              </div>
            </div>

            <div v-if="event.metadata?.vectorCount" class="meta-card">
              <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
              </svg>
              <div class="meta-content">
                <span class="meta-label">向量数量</span>
                <span class="meta-value">{{ event.metadata.vectorCount }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { ProgressEvent } from '../types/upload';

interface Props {
  filename: string;
  events: ProgressEvent[];
  isComplete: boolean;
  hasError: boolean;
}

const props = defineProps<Props>();

const statusClass = computed(() => {
  if (props.hasError) return 'status-error';
  if (props.isComplete) return 'status-complete';
  return 'status-processing';
});

const statusText = computed(() => {
  if (props.hasError) return '处理失败';
  if (props.isComplete) return '处理完成';
  return '处理中...';
});

const stageNames: Record<string, string> = {
  connected: '连接建立',
  upload: '文件上传',
  save: '保存文件',
  parse: '解析文档',
  chunk: '文档分块',
  embed: '生成嵌入',
  index: '创建索引',
  complete: '处理完成',
  error: '处理错误'
};

const statusTexts: Record<string, string> = {
  start: '开始',
  progress: '进行中',
  complete: '完成',
  error: '失败'
};

// 定义处理阶段顺序
const stageOrder = ['upload', 'save', 'parse', 'chunk', 'embed', 'index', 'complete'];

const totalStages = computed(() => stageOrder.length);

const completedStages = computed(() => {
  const completedSet = new Set<string>();
  props.events.forEach(event => {
    if (event.status === 'complete' && stageOrder.includes(event.stage)) {
      completedSet.add(event.stage);
    }
  });
  return completedSet.size;
});

const progressPercentage = computed(() => {
  if (props.hasError) return 100;
  if (props.isComplete) return 100;
  return Math.round((completedStages.value / totalStages.value) * 100);
});

const progressText = computed(() => {
  if (props.hasError) return '处理失败';
  if (props.isComplete) return '所有阶段已完成';
  
  const lastEvent = props.events[props.events.length - 1];
  if (lastEvent) {
    return `正在${getStageName(lastEvent.stage)}`;
  }
  return '准备处理';
});

const totalDuration = computed(() => {
  let total = 0;
  props.events.forEach(event => {
    if (event.duration && event.status === 'complete') {
      total += event.duration;
    }
  });
  return total;
});

function getStageName(stage: string): string {
  return stageNames[stage] || stage;
}

function getStatusText(status: string): string {
  return statusTexts[status] || status;
}

function getItemClass(event: ProgressEvent): string {
  const classes = [`status-${event.status}`];
  if (event.stage === 'error') classes.push('is-error');
  if (event.stage === 'complete') classes.push('is-complete');
  return classes.join(' ');
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', { 
    hour: '2-digit', 
    minute: '2-digit', 
    second: '2-digit' 
  });
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(0);
  return `${minutes}m ${seconds}s`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

function hasMetadata(event: ProgressEvent): boolean {
  return !!(event.duration || event.metadata);
}
</script>

<style scoped>
.upload-timeline {
  background: white;
  border-radius: 12px;
  padding: 24px;
  margin-bottom: 20px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  border: 1px solid #e5e7eb;
}

.timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 20px;
  padding-bottom: 16px;
  border-bottom: 2px solid #f3f4f6;
}

.header-left {
  display: flex;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.file-icon {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
}

.file-icon svg {
  width: 24px;
  height: 24px;
}

.header-info {
  flex: 1;
  min-width: 0;
}

.header-info h4 {
  margin: 0 0 6px 0;
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.progress-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.progress-text {
  color: #6b7280;
}

.progress-percentage {
  font-weight: 600;
  color: #3b82f6;
}

.status-badge {
  flex-shrink: 0;
  padding: 6px 14px;
  border-radius: 16px;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.status-processing {
  background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
  color: #1e40af;
}

.status-complete {
  background: linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%);
  color: #065f46;
}

.status-error {
  background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
  color: #991b1b;
}

/* 总体进度条 */
.overall-progress {
  margin-bottom: 24px;
  padding: 16px;
  background: #f9fafb;
  border-radius: 8px;
}

.progress-bar {
  height: 8px;
  background: #e5e7eb;
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 8px;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #3b82f6 0%, #8b5cf6 100%);
  border-radius: 4px;
  transition: width 0.3s ease;
}

.progress-stats {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #6b7280;
}

/* 时间轴主体 */
.timeline-body {
  position: relative;
}

.timeline-body::before {
  content: '';
  position: absolute;
  left: 16px;
  top: 8px;
  bottom: 8px;
  width: 2px;
  background: linear-gradient(180deg, #e5e7eb 0%, #f3f4f6 100%);
}

.timeline-item {
  position: relative;
  display: flex;
  gap: 20px;
  margin-bottom: 28px;
}

.timeline-item:last-child {
  margin-bottom: 0;
}

.timeline-marker {
  flex-shrink: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.marker-icon {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: white;
  border: 3px solid #e5e7eb;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  transition: all 0.3s ease;
}

.marker-icon svg {
  width: 16px;
  height: 16px;
}

.status-complete .marker-icon {
  background: linear-gradient(135deg, #10b981 0%, #059669 100%);
  border-color: #10b981;
  color: white;
}

.status-error .marker-icon,
.is-error .marker-icon {
  background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
  border-color: #ef4444;
  color: white;
}

.status-start .marker-icon,
.status-progress .marker-icon {
  border-color: #3b82f6;
  background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
}

.stage-number {
  font-size: 10px;
  font-weight: 600;
  color: #9ca3af;
  background: #f3f4f6;
  width: 20px;
  height: 20px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid #3b82f6;
  border-top-color: transparent;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.timeline-content {
  flex: 1;
  min-width: 0;
  background: #f9fafb;
  border-radius: 8px;
  padding: 16px;
  border: 1px solid #e5e7eb;
}

.content-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 8px;
  gap: 12px;
}

.header-main {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.stage-name {
  font-weight: 600;
  color: #1f2937;
  font-size: 14px;
}

.stage-status {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
}

.stage-status.status-start {
  background: #dbeafe;
  color: #1e40af;
}

.stage-status.status-progress {
  background: #fef3c7;
  color: #92400e;
}

.stage-status.status-complete {
  background: #d1fae5;
  color: #065f46;
}

.stage-status.status-error {
  background: #fee2e2;
  color: #991b1b;
}

.timestamp {
  font-size: 11px;
  color: #9ca3af;
  font-weight: 500;
  flex-shrink: 0;
}

.message {
  margin: 0 0 12px 0;
  color: #4b5563;
  font-size: 13px;
  line-height: 1.5;
}

/* 阶段进度条 */
.stage-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.stage-progress-bar {
  flex: 1;
  height: 6px;
  background: #e5e7eb;
  border-radius: 3px;
  overflow: hidden;
}

.stage-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #3b82f6 0%, #8b5cf6 100%);
  border-radius: 3px;
  transition: width 0.3s ease;
}

.stage-progress-text {
  font-size: 11px;
  font-weight: 600;
  color: #3b82f6;
  min-width: 35px;
  text-align: right;
}

/* 元数据网格 */
.metadata-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}

.meta-card {
  display: flex;
  align-items: center;
  gap: 8px;
  background: white;
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid #e5e7eb;
}

.meta-card.full-width {
  grid-column: 1 / -1;
}

.meta-icon {
  width: 16px;
  height: 16px;
  color: #6b7280;
  flex-shrink: 0;
}

.meta-content {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.meta-label {
  font-size: 10px;
  color: #9ca3af;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.meta-value {
  font-size: 13px;
  color: #1f2937;
  font-weight: 600;
}

.meta-value.path {
  font-size: 11px;
  font-weight: 400;
  font-family: monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 错误信息样式 */
.error-card {
  background: #fef2f2;
  border-color: #fecaca;
}

.error-icon {
  color: #dc2626;
}

.error-text {
  color: #dc2626;
  font-weight: 500;
  word-break: break-word;
}

.stack-card {
  background: #fafafa;
  border-color: #e5e7eb;
}

.stack-trace {
  font-size: 10px;
  font-family: 'Courier New', monospace;
  color: #6b7280;
  margin: 0;
  padding: 8px;
  background: #f9fafb;
  border-radius: 4px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
  line-height: 1.4;
  max-height: 200px;
  overflow-y: auto;
}

.is-error .message {
  color: #dc2626;
  font-weight: 500;
}

.is-complete .stage-name {
  color: #059669;
}

/* 响应式 */
@media (max-width: 768px) {
  .upload-timeline {
    padding: 16px;
  }

  .metadata-grid {
    grid-template-columns: 1fr;
  }

  .timeline-content {
    padding: 12px;
  }
}
</style>
