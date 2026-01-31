<template>
  <div class="upload-timeline">
    <div class="timeline-header">
      <h4>{{ filename }}</h4>
      <span class="status-badge" :class="statusClass">
        {{ statusText }}
      </span>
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
        </div>

        <div class="timeline-content">
          <div class="content-header">
            <span class="stage-name">{{ getStageName(event.stage) }}</span>
            <span class="timestamp">{{ formatTime(event.timestamp) }}</span>
          </div>
          
          <p class="message">{{ event.message }}</p>
          
          <div v-if="event.duration" class="metadata">
            <span class="duration">耗时: {{ formatDuration(event.duration) }}</span>
          </div>

          <div v-if="event.metadata" class="metadata">
            <span v-if="event.metadata.fileSize" class="meta-item">
              大小: {{ formatSize(event.metadata.fileSize) }}
            </span>
            <span v-if="event.metadata.chunkCount" class="meta-item">
              分块: {{ event.metadata.chunkCount }}
            </span>
            <span v-if="event.metadata.pageCount" class="meta-item">
              页数: {{ event.metadata.pageCount }}
            </span>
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
  upload: '文件上传',
  save: '保存文件',
  parse: '解析文档',
  chunk: '文档分块',
  embed: '生成嵌入',
  index: '创建索引',
  complete: '处理完成',
  error: '处理错误'
};

function getStageName(stage: string): string {
  return stageNames[stage] || stage;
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
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}
</script>

<style scoped>
.upload-timeline {
  background: white;
  border-radius: 8px;
  padding: 20px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e5e7eb;
}

.timeline-header h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
}

.status-badge {
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
}

.status-processing {
  background: #dbeafe;
  color: #1e40af;
}

.status-complete {
  background: #d1fae5;
  color: #065f46;
}

.status-error {
  background: #fee2e2;
  color: #991b1b;
}

.timeline-body {
  position: relative;
}

.timeline-body::before {
  content: '';
  position: absolute;
  left: 12px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #e5e7eb;
}

.timeline-item {
  position: relative;
  display: flex;
  gap: 16px;
  margin-bottom: 24px;
}

.timeline-item:last-child {
  margin-bottom: 0;
}

.timeline-marker {
  flex-shrink: 0;
  z-index: 1;
}

.marker-icon {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: white;
  border: 2px solid #e5e7eb;
}

.marker-icon svg {
  width: 14px;
  height: 14px;
}

.status-complete .marker-icon {
  background: #10b981;
  border-color: #10b981;
  color: white;
}

.status-error .marker-icon,
.is-error .marker-icon {
  background: #ef4444;
  border-color: #ef4444;
  color: white;
}

.status-start .marker-icon,
.status-progress .marker-icon {
  border-color: #3b82f6;
}

.spinner {
  width: 12px;
  height: 12px;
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
}

.content-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.stage-name {
  font-weight: 600;
  color: #1f2937;
  font-size: 14px;
}

.timestamp {
  font-size: 12px;
  color: #6b7280;
}

.message {
  margin: 0 0 8px 0;
  color: #4b5563;
  font-size: 13px;
}

.metadata {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.meta-item,
.duration {
  font-size: 12px;
  color: #6b7280;
  background: #f3f4f6;
  padding: 2px 8px;
  border-radius: 4px;
}

.is-error .message {
  color: #dc2626;
}

.is-complete .stage-name {
  color: #059669;
}
</style>
