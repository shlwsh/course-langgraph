<template>
  <div class="skill-validator">
    <!-- 验证状态指示器 -->
    <div class="validation-status" :class="statusClass">
      <component :is="statusIcon" :size="18" />
      <span>{{ statusText }}</span>
      <button
        v-if="validationResult && !validationResult.valid"
        @click="showErrors = !showErrors"
        class="btn-toggle"
      >
        {{ showErrors ? '隐藏' : '显示' }}错误
      </button>
    </div>

    <!-- 错误列表 -->
    <transition name="slide-down">
      <div v-if="showErrors && validationResult && !validationResult.valid" class="errors-panel">
        <div class="errors-header">
          <AlertCircle :size="18" />
          <h3>验证错误 ({{ validationResult.errors.length }})</h3>
        </div>
        
        <div class="errors-list">
          <div
            v-for="(error, index) in validationResult.errors"
            :key="index"
            class="error-item"
            @click="handleErrorClick(error)"
          >
            <div class="error-icon">
              <XCircle :size="16" />
            </div>
            <div class="error-content">
              <div class="error-field">{{ error.field }}</div>
              <div class="error-message">{{ error.message }}</div>
              <div v-if="error.line" class="error-location">
                行 {{ error.line }}
              </div>
            </div>
          </div>
        </div>

        <!-- 警告列表 -->
        <div v-if="validationResult.warnings.length > 0" class="warnings-section">
          <div class="warnings-header">
            <AlertTriangle :size="18" />
            <h3>警告 ({{ validationResult.warnings.length }})</h3>
          </div>
          
          <div class="warnings-list">
            <div
              v-for="(warning, index) in validationResult.warnings"
              :key="index"
              class="warning-item"
            >
              <div class="warning-icon">
                <AlertTriangle :size="16" />
              </div>
              <div class="warning-content">
                <div class="warning-field">{{ warning.field }}</div>
                <div class="warning-message">{{ warning.message }}</div>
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
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Loader,
  XCircle
} from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import type { ValidationResult, ValidationError } from '../types/skill';

/**
 * 组件属性
 */
interface Props {
  validationResult: ValidationResult | null;
  validating?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  validating: false
});

/**
 * 组件事件
 */
interface Emits {
  (e: 'error-click', error: ValidationError): void;
}

const emit = defineEmits<Emits>();

// 状态
const showErrors = ref(false);

/**
 * 验证状态类名
 */
const statusClass = computed(() => {
  if (props.validating) return 'status-validating';
  if (!props.validationResult) return 'status-idle';
  return props.validationResult.valid ? 'status-valid' : 'status-invalid';
});

/**
 * 状态图标
 */
const statusIcon = computed(() => {
  if (props.validating) return Loader;
  if (!props.validationResult) return AlertCircle;
  return props.validationResult.valid ? CheckCircle : XCircle;
});

/**
 * 状态文本
 */
const statusText = computed(() => {
  if (props.validating) return '验证中...';
  if (!props.validationResult) return '未验证';
  if (props.validationResult.valid) {
    const warningCount = props.validationResult.warnings.length;
    return warningCount > 0 ? `验证通过 (${warningCount} 个警告)` : '验证通过';
  }
  return `验证失败 (${props.validationResult.errors.length} 个错误)`;
});

/**
 * 处理错误点击
 */
function handleErrorClick(error: ValidationError) {
  emit('error-click', error);
}

/**
 * 监听验证结果变化
 */
watch(() => props.validationResult, (newResult) => {
  if (newResult && !newResult.valid) {
    showErrors.value = true;
  }
});
</script>

<style scoped>
.skill-validator {
  display: flex;
  flex-direction: column;
}

/* 验证状态 */
.validation-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  transition: all 0.2s;
}

.status-idle {
  color: var(--text-secondary);
}

.status-validating {
  color: var(--accent-blue);
  border-color: var(--accent-blue);
}

.status-validating svg {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.status-valid {
  color: #10b981;
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

.status-invalid {
  color: #ef4444;
  border-color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}

.btn-toggle {
  margin-left: auto;
  padding: 0.25rem 0.75rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-primary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-toggle:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

/* 错误面板 */
.errors-panel {
  margin-top: 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}

.errors-header,
.warnings-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border);
  color: var(--text-primary);
}

.errors-header h3,
.warnings-header h3 {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
}

/* 错误列表 */
.errors-list,
.warnings-list {
  max-height: 300px;
  overflow-y: auto;
}

.error-item,
.warning-item {
  display: flex;
  gap: 0.75rem;
  padding: 1rem;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  transition: all 0.2s;
}

.error-item:last-child,
.warning-item:last-child {
  border-bottom: none;
}

.error-item:hover {
  background: rgba(239, 68, 68, 0.05);
}

.warning-item:hover {
  background: rgba(245, 158, 11, 0.05);
}

.error-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  border-radius: 6px;
  flex-shrink: 0;
}

.warning-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: rgba(245, 158, 11, 0.1);
  color: #f59e0b;
  border-radius: 6px;
  flex-shrink: 0;
}

.error-content,
.warning-content {
  flex: 1;
  min-width: 0;
}

.error-field,
.warning-field {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-tertiary);
  margin-bottom: 0.25rem;
}

.error-message,
.warning-message {
  font-size: 0.875rem;
  color: var(--text-primary);
  line-height: 1.5;
  word-break: break-word;
}

.error-location {
  margin-top: 0.25rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
  font-family: monospace;
}

/* 警告区域 */
.warnings-section {
  margin-top: 1rem;
  border-top: 1px solid var(--border);
}

.warnings-header {
  color: #f59e0b;
}

/* 动画 */
.slide-down-enter-active,
.slide-down-leave-active {
  transition: all 0.3s ease;
}

.slide-down-enter-from {
  opacity: 0;
  transform: translateY(-10px);
}

.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* CSS 变量 */
:root {
  --bg-primary: #ffffff;
  --bg-secondary: #f8f9fa;
  --bg-tertiary: #e9ecef;
  --text-primary: #212529;
  --text-secondary: #6c757d;
  --text-tertiary: #adb5bd;
  --border: #dee2e6;
  --accent-blue: #3b82f6;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-primary: #1a1a1a;
    --bg-secondary: #2d2d2d;
    --bg-tertiary: #3d3d3d;
    --text-primary: #f8f9fa;
    --text-secondary: #adb5bd;
    --text-tertiary: #6c757d;
    --border: #495057;
    --accent-blue: #3b82f6;
  }
}
</style>
