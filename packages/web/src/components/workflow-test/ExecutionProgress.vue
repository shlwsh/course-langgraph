<template>
  <div class="execution-progress">
    <div class="progress-header">
      <h3>执行进度</h3>
      <div class="progress-stats">
        <span>已用时间: {{ formattedElapsedTime }}</span>
      </div>
    </div>

    <div class="progress-content">
      <el-progress
        :percentage="progressPercentage"
        :status="progressStatus"
        :stroke-width="20"
      />

      <div v-if="currentNode" class="current-node">
        <span class="label">当前执行:</span>
        <span class="value">{{ currentNode }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";

/**
 * 组件属性
 */
interface Props {
  currentNode: string | null;
  totalNodes: number;
  elapsedTime: number;
}

const props = defineProps<Props>();

/**
 * 进度百分比
 */
const progressPercentage = computed(() => {
  if (props.totalNodes === 0) return 0;
  // 简单计算：假设每个节点平均执行时间相同
  // 实际应该根据已执行节点数计算
  return Math.min(100, (props.elapsedTime / 60000) * 100);
});

/**
 * 进度状态
 */
const progressStatus = computed(() => {
  if (progressPercentage.value === 100) return "success";
  return undefined;
});

/**
 * 格式化已用时间
 */
const formattedElapsedTime = computed(() => {
  const seconds = Math.floor(props.elapsedTime / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes > 0) {
    return `${minutes}分${remainingSeconds}秒`;
  }
  return `${remainingSeconds}秒`;
});
</script>

<style scoped>
.execution-progress {
  padding: 20px;
  background: #f5f7fa;
  border-radius: 8px;
}

.progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.progress-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.progress-stats {
  font-size: 14px;
  color: #606266;
}

.progress-content {
  margin-top: 16px;
}

.current-node {
  margin-top: 16px;
  padding: 12px;
  background: white;
  border-radius: 4px;
  font-size: 14px;
}

.current-node .label {
  color: #909399;
  margin-right: 8px;
}

.current-node .value {
  color: #303133;
  font-weight: 500;
}
</style>
