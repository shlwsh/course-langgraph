<template>
  <div v-if="hasError" class="error-boundary">
    <div class="error-boundary__content">
      <div class="error-boundary__icon">
        <el-icon :size="48" color="#f56c6c">
          <WarningFilled />
        </el-icon>
      </div>

      <h3 class="error-boundary__title">组件渲染出错</h3>

      <p class="error-boundary__message">
        {{ errorMessage }}
      </p>

      <div v-if="showDetails" class="error-boundary__details">
        <el-collapse>
          <el-collapse-item title="错误详情" name="1">
            <pre class="error-boundary__stack">{{ errorStack }}</pre>
          </el-collapse-item>
        </el-collapse>
      </div>

      <div class="error-boundary__actions">
        <el-button type="primary" @click="handleRetry">
          <el-icon><RefreshRight /></el-icon>
          重试
        </el-button>

        <el-button @click="handleReset">
          <el-icon><RefreshLeft /></el-icon>
          重置
        </el-button>

        <el-button
          v-if="!showDetails"
          type="info"
          text
          @click="showDetails = true"
        >
          查看详情
        </el-button>
      </div>
    </div>
  </div>

  <slot v-else></slot>
</template>

<script setup lang="ts">
import {
    RefreshLeft,
    RefreshRight,
    WarningFilled,
} from "@element-plus/icons-vue";
import { ElButton, ElCollapse, ElCollapseItem, ElIcon } from "element-plus";
import { onErrorCaptured, ref } from "vue";

/**
 * Props
 */
interface Props {
  /**
   * 错误回调
   */
  onError?: (error: Error, info: string) => void;

  /**
   * 重试回调
   */
  onRetry?: () => void;

  /**
   * 重置回调
   */
  onReset?: () => void;

  /**
   * 是否显示详细错误信息
   */
  showDetailsDefault?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  showDetailsDefault: false,
});

/**
 * State
 */
const hasError = ref(false);
const errorMessage = ref("");
const errorStack = ref("");
const showDetails = ref(props.showDetailsDefault);

/**
 * 捕获子组件错误
 */
onErrorCaptured((error: Error, instance, info: string) => {
  console.error("[ErrorBoundary] 捕获到组件错误", {
    error: error.message,
    info,
    stack: error.stack,
  });

  // 设置错误状态
  hasError.value = true;
  errorMessage.value = error.message || "未知错误";
  errorStack.value = error.stack || "";

  // 调用错误回调
  if (props.onError) {
    props.onError(error, info);
  }

  // 阻止错误继续传播
  return false;
});

/**
 * 重试
 */
function handleRetry() {
  console.log("[ErrorBoundary] 用户点击重试");

  // 清除错误状态
  hasError.value = false;
  errorMessage.value = "";
  errorStack.value = "";
  showDetails.value = props.showDetailsDefault;

  // 调用重试回调
  if (props.onRetry) {
    props.onRetry();
  }
}

/**
 * 重置
 */
function handleReset() {
  console.log("[ErrorBoundary] 用户点击重置");

  // 清除错误状态
  hasError.value = false;
  errorMessage.value = "";
  errorStack.value = "";
  showDetails.value = props.showDetailsDefault;

  // 调用重置回调
  if (props.onReset) {
    props.onReset();
  }
}
</script>

<style scoped>
.error-boundary {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 400px;
  padding: 24px;
  background-color: #fef0f0;
  border: 1px solid #fde2e2;
  border-radius: 4px;
}

.error-boundary__content {
  max-width: 600px;
  text-align: center;
}

.error-boundary__icon {
  margin-bottom: 16px;
}

.error-boundary__title {
  margin: 0 0 12px;
  font-size: 20px;
  font-weight: 600;
  color: #303133;
}

.error-boundary__message {
  margin: 0 0 24px;
  font-size: 14px;
  color: #606266;
  line-height: 1.6;
}

.error-boundary__details {
  margin-bottom: 24px;
  text-align: left;
}

.error-boundary__stack {
  margin: 0;
  padding: 12px;
  font-size: 12px;
  font-family: "Courier New", monospace;
  color: #606266;
  background-color: #f5f7fa;
  border-radius: 4px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

.error-boundary__actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}
</style>
