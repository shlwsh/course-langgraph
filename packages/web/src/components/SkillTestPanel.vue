<template>
  <div class="skill-test-panel">
    <!-- 面板头部 -->
    <div class="panel-header">
      <h3>
        <Play :size="20" />
        测试技能
      </h3>
      <button
        v-if="testHistory.length > 0"
        @click="showHistory = !showHistory"
        class="btn-icon"
        title="测试历史"
      >
        <History :size="18" />
      </button>
    </div>

    <!-- 参数输入区域 -->
    <div class="panel-body">
      <!-- 自动生成的表单 -->
      <div v-if="hasParamSchema" class="param-form">
        <h4>参数输入</h4>
        
        <div
          v-for="(param, key) in paramSchema?.properties"
          :key="key"
          class="form-group"
        >
          <label>
            {{ param.title || key }}
            <span v-if="isRequired(key)" class="required">*</span>
          </label>
          
          <!-- 字符串输入 -->
          <input
            v-if="param.type === 'string' && !param.enum"
            v-model="formData[key]"
            type="text"
            :placeholder="param.description"
            class="form-input"
          />
          
          <!-- 数字输入 -->
          <input
            v-else-if="param.type === 'number' || param.type === 'integer'"
            v-model.number="formData[key]"
            type="number"
            :placeholder="param.description"
            :min="param.minimum"
            :max="param.maximum"
            class="form-input"
          />
          
          <!-- 布尔输入 -->
          <label v-else-if="param.type === 'boolean'" class="checkbox-label">
            <input
              v-model="formData[key]"
              type="checkbox"
              class="form-checkbox"
            />
            <span>{{ param.description }}</span>
          </label>
          
          <!-- 枚举选择 -->
          <select
            v-else-if="param.enum"
            v-model="formData[key]"
            class="form-select"
          >
            <option value="">请选择...</option>
            <option v-for="(val, idx) in param.enum" :key="idx" :value="val">
              {{ val }}
            </option>
          </select>
          
          <!-- 数组/对象输入 -->
          <textarea
            v-else
            v-model="formData[key]"
            rows="3"
            :placeholder="`JSON 格式: ${param.description || ''}`"
            class="form-textarea"
          ></textarea>
          
          <p v-if="param.description" class="form-hint">{{ param.description }}</p>
        </div>

        <!-- 示例数据填充 -->
        <div v-if="hasExamples" class="example-actions">
          <button @click="fillExample" class="btn-secondary">
            <FileCode :size="18" />
            填充示例数据
          </button>
        </div>
      </div>

      <!-- JSON 输入回退 -->
      <div v-else class="json-input">
        <h4>参数输入 (JSON 格式)</h4>
        <textarea
          v-model="jsonInput"
          rows="10"
          placeholder='{ "param1": "value1", "param2": "value2" }'
          class="form-textarea json-editor"
        ></textarea>
        <p class="form-hint">请输入有效的 JSON 格式参数</p>
      </div>

      <!-- 执行按钮 -->
      <div class="action-buttons">
        <button
          @click="handleTest"
          :disabled="testing"
          class="btn-primary btn-full"
        >
          <Play :size="18" />
          {{ testing ? '执行中...' : '执行测试' }}
        </button>
      </div>

      <!-- 结果显示区域 -->
      <div v-if="testResult" class="result-section">
        <div class="result-header">
          <h4>
            <component :is="resultIcon" :size="20" />
            执行结果
          </h4>
          <span class="result-duration">耗时: {{ testResult.duration }}ms</span>
        </div>

        <!-- 成功结果 -->
        <div v-if="testResult.success" class="result-success">
          <pre><code>{{ formatOutput(testResult.output) }}</code></pre>
        </div>

        <!-- 错误结果 -->
        <div v-else class="result-error">
          <div class="error-message">
            <strong>错误:</strong> {{ testResult.error }}
          </div>
        </div>
      </div>
    </div>

    <!-- 测试历史侧边栏 -->
    <transition name="slide-left">
      <div v-if="showHistory" class="history-sidebar">
        <div class="history-header">
          <h4>
            <History :size="18" />
            测试历史
          </h4>
          <button @click="showHistory = false" class="btn-icon">
            <X :size="18" />
          </button>
        </div>

        <div class="history-list">
          <div
            v-for="(item, index) in testHistory"
            :key="index"
            class="history-item"
            @click="loadHistoryItem(item)"
          >
            <div class="history-status">
              <CheckCircle v-if="item.success" :size="16" class="text-success" />
              <XCircle v-else :size="16" class="text-error" />
            </div>
            <div class="history-content">
              <div class="history-time">{{ formatTime(item.timestamp) }}</div>
              <div class="history-duration">{{ item.duration }}ms</div>
            </div>
          </div>
        </div>

        <button @click="clearHistory" class="btn-secondary btn-full">
          <Trash2 :size="18" />
          清空历史
        </button>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import {
  CheckCircle,
  FileCode,
  History,
  Play,
  Trash2,
  X,
  XCircle
} from 'lucide-vue-next';
import { computed, onMounted, ref, watch } from 'vue';
import type { ParameterSchema, TestResult } from '../types/skill';

/**
 * 组件属性
 */
interface Props {
  skillId: string;
  paramSchema?: ParameterSchema;
  hasExamples?: boolean;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: 'test', params: any): Promise<TestResult>;
}

const emit = defineEmits<Emits>();

/**
 * 测试历史项
 */
interface TestHistoryItem {
  params: any;
  result: TestResult;
  timestamp: string;
  success: boolean;
  duration: number;
}

// 状态
const testing = ref(false);
const testResult = ref<TestResult | null>(null);
const showHistory = ref(false);
const formData = ref<Record<string, any>>({});
const jsonInput = ref('{}');
const testHistory = ref<TestHistoryItem[]>([]);

/**
 * 是否有参数 Schema
 */
const hasParamSchema = computed(() => {
  return !!props.paramSchema && Object.keys(props.paramSchema.properties).length > 0;
});

/**
 * 结果图标
 */
const resultIcon = computed(() => {
  return testResult.value?.success ? CheckCircle : XCircle;
});

/**
 * 检查参数是否必需
 */
function isRequired(paramName: string): boolean {
  return props.paramSchema?.required?.includes(paramName) || false;
}

/**
 * 填充示例数据
 */
function fillExample() {
  // 这里应该从示例文件加载数据
  // 暂时使用默认值
  if (props.paramSchema) {
    Object.keys(props.paramSchema.properties).forEach(key => {
      const param = props.paramSchema!.properties[key];
      if (param.default !== undefined) {
        formData.value[key] = param.default;
      }
    });
  }
}

/**
 * 处理测试
 */
async function handleTest() {
  if (testing.value) return;
  
  testing.value = true;
  testResult.value = null;
  
  try {
    // 获取参数
    let params: any;
    
    if (hasParamSchema.value) {
      params = { ...formData.value };
      
      // 处理 JSON 字符串字段
      Object.keys(params).forEach(key => {
        const param = props.paramSchema!.properties[key];
        if ((param.type === 'object' || param.type === 'array') && typeof params[key] === 'string') {
          try {
            params[key] = JSON.parse(params[key]);
          } catch (e) {
            // 保持原值
          }
        }
      });
    } else {
      params = JSON.parse(jsonInput.value);
    }
    
    // 执行测试
    const result = await emit('test', params);
    testResult.value = result;
    
    // 保存到历史
    saveToHistory(params, result);
  } catch (error: any) {
    testResult.value = {
      success: false,
      output: null,
      error: error.message || '测试执行失败',
      duration: 0,
      timestamp: new Date().toISOString()
    };
  } finally {
    testing.value = false;
  }
}

/**
 * 格式化输出
 */
function formatOutput(output: any): string {
  if (typeof output === 'string') {
    return output;
  }
  return JSON.stringify(output, null, 2);
}

/**
 * 格式化时间
 */
function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

/**
 * 保存到历史
 */
function saveToHistory(params: any, result: TestResult) {
  const item: TestHistoryItem = {
    params,
    result,
    timestamp: new Date().toISOString(),
    success: result.success,
    duration: result.duration
  };
  
  testHistory.value.unshift(item);
  
  // 限制历史记录数量
  if (testHistory.value.length > 10) {
    testHistory.value = testHistory.value.slice(0, 10);
  }
  
  // 保存到 localStorage
  saveHistoryToStorage();
}

/**
 * 加载历史项
 */
function loadHistoryItem(item: TestHistoryItem) {
  if (hasParamSchema.value) {
    formData.value = { ...item.params };
  } else {
    jsonInput.value = JSON.stringify(item.params, null, 2);
  }
  
  testResult.value = item.result;
  showHistory.value = false;
}

/**
 * 清空历史
 */
function clearHistory() {
  testHistory.value = [];
  saveHistoryToStorage();
}

/**
 * 保存历史到 localStorage
 */
function saveHistoryToStorage() {
  const key = `skill-test-history-${props.skillId}`;
  localStorage.setItem(key, JSON.stringify(testHistory.value));
}

/**
 * 从 localStorage 加载历史
 */
function loadHistoryFromStorage() {
  const key = `skill-test-history-${props.skillId}`;
  const stored = localStorage.getItem(key);
  
  if (stored) {
    try {
      testHistory.value = JSON.parse(stored);
    } catch (e) {
      console.error('加载测试历史失败:', e);
    }
  }
}

/**
 * 初始化表单数据
 */
function initFormData() {
  if (props.paramSchema) {
    const data: Record<string, any> = {};
    
    Object.keys(props.paramSchema.properties).forEach(key => {
      const param = props.paramSchema!.properties[key];
      data[key] = param.default !== undefined ? param.default : '';
    });
    
    formData.value = data;
  }
}

/**
 * 监听 paramSchema 变化
 */
watch(() => props.paramSchema, () => {
  initFormData();
}, { immediate: true });

onMounted(() => {
  loadHistoryFromStorage();
});
</script>

<style scoped>
.skill-test-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  position: relative;
}

/* 面板头部 */
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border);
}

.panel-header h3 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon:hover {
  border-color: var(--accent-blue);
  color: var(--accent-blue);
}

/* 面板内容 */
.panel-body {
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
}

/* 表单 */
.param-form h4,
.json-input h4 {
  margin: 0 0 1rem 0;
  font-size: 0.875rem;
  color: var(--text-primary);
}

.form-group {
  margin-bottom: 1.5rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.required {
  color: #ef4444;
  margin-left: 0.25rem;
}

.form-input,
.form-select,
.form-textarea {
  width: 100%;
  padding: 0.75rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  color: var(--text-primary);
  transition: all 0.2s;
}

.form-input:focus,
.form-select:focus,
.form-textarea:focus {
  outline: none;
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-textarea {
  resize: vertical;
  min-height: 80px;
}

.json-editor {
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.form-checkbox {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.form-hint {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

/* 示例操作 */
.example-actions {
  margin-top: 1rem;
}

/* 操作按钮 */
.action-buttons {
  margin-top: 1.5rem;
}

.btn-secondary,
.btn-primary {
  display: flex;
  align-items: center;
  justify-content: center;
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

.btn-secondary:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-full {
  width: 100%;
}

/* 结果区域 */
.result-section {
  margin-top: 1.5rem;
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.result-header h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-primary);
}

.result-duration {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.result-success pre,
.result-error {
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  overflow-x: auto;
}

.result-success pre {
  margin: 0;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--text-primary);
}

.error-message {
  color: #ef4444;
  font-size: 0.875rem;
  line-height: 1.6;
}

.error-message strong {
  display: block;
  margin-bottom: 0.5rem;
}

/* 历史侧边栏 */
.history-sidebar {
  position: absolute;
  top: 0;
  right: 0;
  width: 300px;
  height: 100%;
  background: var(--bg-secondary);
  border-left: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  z-index: 10;
}

.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border);
}

.history-header h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-primary);
}

.history-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem;
}

.history-item {
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  margin-bottom: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
}

.history-item:hover {
  border-color: var(--accent-blue);
  transform: translateX(-2px);
}

.history-status {
  display: flex;
  align-items: center;
}

.text-success {
  color: #10b981;
}

.text-error {
  color: #ef4444;
}

.history-content {
  flex: 1;
}

.history-time {
  font-size: 0.75rem;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.history-duration {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

/* 动画 */
.slide-left-enter-active,
.slide-left-leave-active {
  transition: transform 0.3s ease;
}

.slide-left-enter-from {
  transform: translateX(100%);
}

.slide-left-leave-to {
  transform: translateX(100%);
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
