<template>
  <transition name="dialog-fade">
    <div v-if="modelValue" class="dialog-overlay" @click="handleClose">
      <div class="dialog" @click.stop>
        <!-- 对话框头部 -->
        <div class="dialog-header">
          <h2>
            <AlertTriangle :size="24" />
            删除技能
          </h2>
          <button @click="handleClose" class="dialog-close">
            <X :size="20" />
          </button>
        </div>

        <!-- 对话框内容 -->
        <div class="dialog-body">
          <div class="warning-message">
            <AlertCircle :size="48" />
            <p>您确定要删除这个技能吗？</p>
          </div>

          <div v-if="skill" class="skill-info">
            <div class="info-row">
              <span class="info-label">技能 ID:</span>
              <code>{{ skill.id }}</code>
            </div>
            <div class="info-row">
              <span class="info-label">技能名称:</span>
              <span>{{ skill.name }}</span>
            </div>
            <div v-if="skill.description" class="info-row">
              <span class="info-label">描述:</span>
              <span>{{ skill.description }}</span>
            </div>
          </div>

          <div class="delete-notice">
            <h4>删除说明:</h4>
            <ul>
              <li>技能文件将被移动到 <code>.trash</code> 目录</li>
              <li>技能将从数据库缓存中移除</li>
              <li>此操作可以通过恢复 <code>.trash</code> 目录中的文件来撤销</li>
            </ul>
          </div>

          <!-- 错误信息 -->
          <div v-if="error" class="error-message">
            <XCircle :size="20" />
            <span>{{ error }}</span>
          </div>
        </div>

        <!-- 对话框底部 -->
        <div class="dialog-footer">
          <button @click="handleClose" class="btn-secondary" :disabled="deleting">
            取消
          </button>
          <button @click="handleDelete" class="btn-danger" :disabled="deleting">
            <Trash2 :size="18" />
            {{ deleting ? '删除中...' : '确认删除' }}
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  AlertTriangle,
  Trash2,
  X,
  XCircle
} from 'lucide-vue-next';
import { ref, watch } from 'vue';
import type { SkillBrief } from '../types/skill';

/**
 * 组件属性
 */
interface Props {
  modelValue: boolean;
  skill: SkillBrief | null;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'delete', skillId: string): void;
}

const emit = defineEmits<Emits>();

// 状态
const deleting = ref(false);
const error = ref('');

/**
 * 处理删除
 */
async function handleDelete() {
  if (!props.skill || deleting.value) return;
  
  deleting.value = true;
  error.value = '';
  
  try {
    emit('delete', props.skill.id);
  } catch (err: any) {
    error.value = err.message || '删除失败';
    deleting.value = false;
  }
}

/**
 * 处理关闭
 */
function handleClose() {
  if (deleting.value) return;
  emit('update:modelValue', false);
}

/**
 * 重置状态
 */
function resetState() {
  deleting.value = false;
  error.value = '';
}

/**
 * 监听对话框显示状态
 */
watch(() => props.modelValue, (show) => {
  if (show) {
    resetState();
  }
});
</script>

<style scoped>
/* 对话框 */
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
  width: 100%;
  max-width: 500px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.dialog-header h2 {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
  font-size: 1.25rem;
  color: #ef4444;
}

.dialog-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.dialog-close:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.dialog-body {
  padding: 1.5rem;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

/* 警告信息 */
.warning-message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 1.5rem;
  background: rgba(239, 68, 68, 0.05);
  border: 1px solid rgba(239, 68, 68, 0.2);
  border-radius: 8px;
  margin-bottom: 1.5rem;
  color: #ef4444;
  text-align: center;
}

.warning-message p {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

/* 技能信息 */
.skill-info {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 1.5rem;
}

.info-row {
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--border);
}

.info-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.info-row:first-child {
  padding-top: 0;
}

.info-label {
  min-width: 80px;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-tertiary);
}

.info-row code {
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-family: monospace;
  font-size: 0.875rem;
  color: var(--accent-blue);
}

.info-row span {
  font-size: 0.875rem;
  color: var(--text-primary);
}

/* 删除说明 */
.delete-notice {
  padding: 1rem;
  background: rgba(245, 158, 11, 0.05);
  border: 1px solid rgba(245, 158, 11, 0.2);
  border-radius: 8px;
  margin-bottom: 1rem;
}

.delete-notice h4 {
  margin: 0 0 0.75rem 0;
  font-size: 0.875rem;
  color: #f59e0b;
}

.delete-notice ul {
  margin: 0;
  padding-left: 1.5rem;
}

.delete-notice li {
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 0.5rem;
}

.delete-notice li:last-child {
  margin-bottom: 0;
}

.delete-notice code {
  padding: 0.125rem 0.375rem;
  background: var(--bg-tertiary);
  border-radius: 3px;
  font-family: monospace;
  font-size: 0.8125rem;
}

/* 错误信息 */
.error-message {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
  color: #ef4444;
  font-size: 0.875rem;
}

/* 按钮 */
.btn-secondary,
.btn-danger {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.btn-secondary:hover:not(:disabled) {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-danger {
  background: #ef4444;
  color: white;
  border-color: #ef4444;
}

.btn-danger:hover:not(:disabled) {
  background: #dc2626;
  border-color: #dc2626;
}

.btn-secondary:disabled,
.btn-danger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 动画 */
.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.2s;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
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
