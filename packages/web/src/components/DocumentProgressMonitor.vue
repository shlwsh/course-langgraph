<template>
  <div class="document-progress-monitor">
    <div class="monitor-header">
      <h3>
        <el-icon><Monitor /></el-icon>
        实时处理进度
      </h3>
      <div class="header-actions">
        <el-button-group>
          <el-button
            v-for="level in logLevels"
            :key="level.value"
            :type="selectedLogLevel === level.value ? 'primary' : ''"
            size="small"
            @click="selectedLogLevel = level.value"
          >
            {{ level.label }}
          </el-button>
        </el-button-group>
        <el-button size="small" @click="clearLogs">
          <el-icon><Delete /></el-icon>
          清空日志
        </el-button>
      </div>
    </div>

    <!-- 处理阶段进度 -->
    <div class="stages-progress">
      <div
        v-for="stage in stages"
        :key="stage.key"
        :class="['stage-item', getStageClass(stage.key)]"
      >
        <div class="stage-icon">
          <el-icon v-if="stage.key === currentStage" class="is-loading">
            <Loading />
          </el-icon>
          <el-icon v-else-if="isStageCompleted(stage.key)">
            <CircleCheck />
          </el-icon>
          <el-icon v-else-if="isStageFailed(stage.key)">
            <CircleClose />
          </el-icon>
          <el-icon v-else>
            <Clock />
          </el-icon>
        </div>
        <div class="stage-info">
          <div class="stage-name">{{ stage.label }}</div>
          <div class="stage-status">{{ getStageStatus(stage.key) }}</div>
        </div>
        <div v-if="stage.key === currentStage" class="stage-progress">
          <el-progress
            :percentage="currentProgress"
            :status="progressStatus"
            :stroke-width="6"
          />
        </div>
      </div>
    </div>

    <!-- 总体进度条 -->
    <div class="overall-progress">
      <div class="progress-header">
        <span class="progress-label">总体进度</span>
        <span class="progress-percentage">{{ overallProgress }}%</span>
      </div>
      <el-progress
        :percentage="overallProgress"
        :status="overallProgressStatus"
        :stroke-width="12"
      />
      <div class="progress-info">
        <span>{{ currentStageText }}</span>
        <span v-if="estimatedTime">预计剩余: {{ estimatedTime }}</span>
      </div>
    </div>

    <!-- 实时日志输出 -->
    <div class="logs-container">
      <div class="logs-header">
        <span class="logs-title">
          <el-icon><Document /></el-icon>
          处理日志
        </span>
        <span class="logs-count">{{ filteredLogs.length }} 条</span>
      </div>
      <div ref="logsContent" class="logs-content">
        <div
          v-for="(log, index) in filteredLogs"
          :key="index"
          :class="['log-entry', `log-${log.level}`]"
        >
          <span class="log-time">{{ formatTime(log.timestamp) }}</span>
          <span :class="['log-level', `level-${log.level}`]">
            {{ log.level.toUpperCase() }}
          </span>
          <span class="log-stage" v-if="log.stage">[{{ log.stage }}]</span>
          <span class="log-message">{{ log.message }}</span>
          <div v-if="log.details" class="log-details">
            <pre>{{ formatDetails(log.details) }}</pre>
          </div>
        </div>
        <div v-if="filteredLogs.length === 0" class="logs-empty">
          <el-empty description="暂无日志" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    CircleCheck,
    CircleClose,
    Clock,
    Delete,
    Document,
    Loading,
    Monitor,
} from '@element-plus/icons-vue';
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';

/**
 * Props
 */
interface Props {
  documentId: string;
  autoConnect?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  autoConnect: true,
});

/**
 * 日志条目接口
 */
interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  stage?: string;
  message: string;
  details?: any;
}

/**
 * 处理阶段
 */
const stages = [
  { key: 'upload', label: '文件上传' },
  { key: 'ocr', label: 'OCR 提取' },
  { key: 'structured', label: '结构化处理' },
  { key: 'chunking', label: '语义分片' },
  { key: 'embedding', label: '向量嵌入' },
  { key: 'pageindex', label: 'PageIndex 构建' },
  { key: 'validation', label: '自动验证' },
];

/**
 * 日志级别
 */
const logLevels = [
  { value: 'all', label: '全部' },
  { value: 'debug', label: 'DEBUG' },
  { value: 'info', label: 'INFO' },
  { value: 'warn', label: 'WARN' },
  { value: 'error', label: 'ERROR' },
];

/**
 * 状态
 */
const currentStage = ref('');
const currentProgress = ref(0);
const overallProgress = ref(0);
const progressStatus = ref<'success' | 'exception' | undefined>(undefined);
const logs = ref<LogEntry[]>([]);
const selectedLogLevel = ref('all');
const completedStages = ref<Set<string>>(new Set());
const failedStages = ref<Set<string>>(new Set());
const logsContent = ref<HTMLElement>();
const ws = ref<WebSocket>();
const startTime = ref<number>(0);
const estimatedTotalTime = ref<number>(0);

/**
 * 计算属性
 */
const filteredLogs = computed(() => {
  if (selectedLogLevel.value === 'all') {
    return logs.value;
  }
  return logs.value.filter(log => log.level === selectedLogLevel.value);
});

const currentStageText = computed(() => {
  const stage = stages.find(s => s.key === currentStage.value);
  return stage ? stage.label : '准备中...';
});

const overallProgressStatus = computed(() => {
  if (failedStages.value.size > 0) return 'exception';
  if (overallProgress.value === 100) return 'success';
  return undefined;
});

const estimatedTime = computed(() => {
  if (!startTime.value || overallProgress.value === 0) return '';
  
  const elapsed = Date.now() - startTime.value;
  const estimated = (elapsed / overallProgress.value) * (100 - overallProgress.value);
  
  if (estimated < 60000) {
    return `${Math.ceil(estimated / 1000)} 秒`;
  } else {
    return `${Math.ceil(estimated / 60000)} 分钟`;
  }
});

/**
 * 连接 WebSocket
 */
function connectWebSocket() {
  const wsUrl = `ws://localhost:3000/api/documents/${props.documentId}/progress`;
  
  ws.value = new WebSocket(wsUrl);
  
  ws.value.onopen = () => {
    addLog('info', 'WebSocket', '已连接到进度服务器');
    startTime.value = Date.now();
  };
  
  ws.value.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      handleProgressUpdate(data);
    } catch (error) {
      console.error('解析进度数据失败:', error);
    }
  };
  
  ws.value.onerror = (error) => {
    addLog('error', 'WebSocket', 'WebSocket 连接错误', error);
  };
  
  ws.value.onclose = () => {
    addLog('info', 'WebSocket', 'WebSocket 连接已关闭');
  };
}

/**
 * 处理进度更新
 */
function handleProgressUpdate(data: any) {
  if (data.type === 'stage') {
    currentStage.value = data.stage;
    currentProgress.value = data.progress || 0;
    
    if (data.status === 'complete') {
      completedStages.value.add(data.stage);
    } else if (data.status === 'failed') {
      failedStages.value.add(data.stage);
      progressStatus.value = 'exception';
    }
    
    // 计算总体进度
    const stageIndex = stages.findIndex(s => s.key === data.stage);
    if (stageIndex >= 0) {
      overallProgress.value = Math.round(
        ((stageIndex + currentProgress.value / 100) / stages.length) * 100
      );
    }
  }
  
  if (data.type === 'log') {
    addLog(
      data.level || 'info',
      data.stage,
      data.message,
      data.details
    );
  }
  
  if (data.type === 'complete') {
    overallProgress.value = 100;
    progressStatus.value = 'success';
    addLog('info', 'Complete', '文档处理完成');
  }
  
  if (data.type === 'error') {
    progressStatus.value = 'exception';
    addLog('error', 'Error', data.message, data.details);
  }
}

/**
 * 添加日志
 */
function addLog(
  level: 'debug' | 'info' | 'warn' | 'error',
  stage: string,
  message: string,
  details?: any
) {
  logs.value.push({
    timestamp: new Date().toISOString(),
    level,
    stage,
    message,
    details,
  });
  
  // 自动滚动到底部
  nextTick(() => {
    if (logsContent.value) {
      logsContent.value.scrollTop = logsContent.value.scrollHeight;
    }
  });
}

/**
 * 清空日志
 */
function clearLogs() {
  logs.value = [];
}

/**
 * 获取阶段类名
 */
function getStageClass(stageKey: string): string {
  if (failedStages.value.has(stageKey)) return 'stage-failed';
  if (completedStages.value.has(stageKey)) return 'stage-completed';
  if (stageKey === currentStage.value) return 'stage-active';
  return 'stage-pending';
}

/**
 * 获取阶段状态
 */
function getStageStatus(stageKey: string): string {
  if (failedStages.value.has(stageKey)) return '失败';
  if (completedStages.value.has(stageKey)) return '已完成';
  if (stageKey === currentStage.value) return '进行中';
  return '等待中';
}

/**
 * 判断阶段是否完成
 */
function isStageCompleted(stageKey: string): boolean {
  return completedStages.value.has(stageKey);
}

/**
 * 判断阶段是否失败
 */
function isStageFailed(stageKey: string): boolean {
  return failedStages.value.has(stageKey);
}

/**
 * 格式化时间
 */
function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', { hour12: false });
}

/**
 * 格式化详情
 */
function formatDetails(details: any): string {
  if (typeof details === 'string') return details;
  return JSON.stringify(details, null, 2);
}

/**
 * 组件挂载
 */
onMounted(() => {
  if (props.autoConnect) {
    connectWebSocket();
  }
});

/**
 * 组件卸载
 */
onUnmounted(() => {
  if (ws.value) {
    ws.value.close();
  }
});

/**
 * 暴露方法
 */
defineExpose({
  connectWebSocket,
  clearLogs,
});
</script>

<style scoped>
.document-progress-monitor {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  height: 100%;
}

.monitor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--el-border-color);
}

.monitor-header h3 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1.25rem;
}

.header-actions {
  display: flex;
  gap: 1rem;
  align-items: center;
}

.stages-progress {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
}

.stage-item {
  padding: 1rem;
  border-radius: 8px;
  border: 2px solid var(--el-border-color);
  transition: all 0.3s;
}

.stage-item.stage-pending {
  background: var(--el-fill-color-lighter);
}

.stage-item.stage-active {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
}

.stage-item.stage-completed {
  background: var(--el-color-success-light-9);
  border-color: var(--el-color-success);
}

.stage-item.stage-failed {
  background: var(--el-color-danger-light-9);
  border-color: var(--el-color-danger);
}

.stage-icon {
  font-size: 1.5rem;
  margin-bottom: 0.5rem;
}

.stage-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.stage-name {
  font-weight: 600;
}

.stage-status {
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.stage-progress {
  margin-top: 0.5rem;
}

.overall-progress {
  padding: 1.5rem;
  background: var(--el-bg-color);
  border-radius: 8px;
}

.progress-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.progress-label {
  font-weight: 600;
}

.progress-percentage {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--el-color-primary);
}

.progress-info {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.logs-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color);
  border-radius: 8px;
  overflow: hidden;
}

.logs-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--el-border-color);
}

.logs-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
}

.logs-count {
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.logs-content {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 0.875rem;
}

.log-entry {
  display: flex;
  gap: 0.5rem;
  padding: 0.5rem;
  border-radius: 4px;
  margin-bottom: 0.25rem;
}

.log-entry:hover {
  background: var(--el-fill-color-light);
}

.log-time {
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.log-level {
  flex-shrink: 0;
  padding: 0 0.5rem;
  border-radius: 4px;
  font-weight: 600;
}

.level-debug {
  background: var(--el-color-info-light-9);
  color: var(--el-color-info);
}

.level-info {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.level-warn {
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning);
}

.level-error {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}

.log-stage {
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.log-message {
  flex: 1;
}

.log-details {
  width: 100%;
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: var(--el-fill-color-darker);
  border-radius: 4px;
  overflow-x: auto;
}

.log-details pre {
  margin: 0;
  font-size: 0.75rem;
}

.logs-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}
</style>
