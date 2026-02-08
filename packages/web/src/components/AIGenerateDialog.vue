<template>
  <transition name="dialog-fade">
    <div v-if="visible" class="dialog-overlay" @click="handleClose">
      <div class="dialog" @click.stop>
        <!-- 对话框头部 -->
        <div class="dialog-header">
          <h2>
            <Sparkles :size="24" />
            AI 生成 Skill
          </h2>
          <button @click="handleClose" class="close-btn">
            <X :size="20" />
          </button>
        </div>

        <!-- 对话框内容 -->
        <div class="dialog-body">
          <!-- AI 服务状态检查 -->
          <div v-if="checkingService" class="service-checking">
            <Loader2 :size="20" class="spinner" />
            <span>正在检查 AI 服务状态...</span>
          </div>

          <!-- AI 服务不可用提示 -->
          <div v-if="!checkingService && !aiServiceAvailable" class="service-unavailable">
            <AlertCircle :size="20" />
            <div>
              <div class="unavailable-title">AI 服务当前不可用</div>
              <div class="unavailable-details">
                您可以尝试以下操作：
                <ul>
                  <li>稍后重试</li>
                  <li>使用文本模式手动创建 Skill</li>
                  <li>联系管理员检查 AI 服务配置</li>
                </ul>
              </div>
              <button @click="checkServiceStatus" class="btn-retry">
                <Loader2 v-if="checkingService" :size="16" class="spinner" />
                重新检查
              </button>
            </div>
          </div>

          <!-- 描述输入 -->
          <div class="form-group">
            <label class="form-label">
              <FileText :size="18" />
              描述您想要的 Skill
              <span class="required">*</span>
            </label>
            <textarea
              v-model="description"
              class="form-textarea"
              placeholder="例如：创建一个可以查询天气信息的 Skill，接收城市名称作为参数，返回当前天气、温度和湿度信息..."
              rows="6"
              :disabled="generating"
            />
            <div class="form-hint">
              支持中英文描述，请尽可能详细地说明 Skill 的功能、输入参数和输出结果
            </div>
          </div>

          <!-- 语言选择 -->
          <div class="form-group">
            <label class="form-label">
              <Globe :size="18" />
              描述语言
            </label>
            <div class="radio-group">
              <label class="radio-label">
                <input
                  type="radio"
                  v-model="language"
                  value="zh"
                  :disabled="generating"
                />
                <span>中文</span>
              </label>
              <label class="radio-label">
                <input
                  type="radio"
                  v-model="language"
                  value="en"
                  :disabled="generating"
                />
                <span>English</span>
              </label>
            </div>
          </div>

          <!-- 参考示例（可选） -->
          <div class="form-group">
            <label class="form-label">
              <BookOpen :size="18" />
              参考示例（可选）
            </label>
            <div class="examples-container">
              <div
                v-for="(example, index) in examples"
                :key="index"
                class="example-item"
              >
                <div class="example-header">
                  <span class="example-title">示例 {{ index + 1 }}</span>
                  <button
                    @click="removeExample(index)"
                    class="btn-icon"
                    :disabled="generating"
                  >
                    <Trash2 :size="16" />
                  </button>
                </div>
                <input
                  v-model="example.description"
                  class="form-input"
                  placeholder="示例描述"
                  :disabled="generating"
                />
                <div class="example-io">
                  <div class="io-group">
                    <label>输入</label>
                    <textarea
                      v-model="example.input"
                      class="form-textarea-small"
                      placeholder='{ "city": "北京" }'
                      rows="2"
                      :disabled="generating"
                    />
                  </div>
                  <div class="io-group">
                    <label>输出</label>
                    <textarea
                      v-model="example.output"
                      class="form-textarea-small"
                      placeholder='{ "weather": "晴", "temperature": 25 }'
                      rows="2"
                      :disabled="generating"
                    />
                  </div>
                </div>
              </div>
              <button
                @click="addExample"
                class="btn-add-example"
                :disabled="generating"
              >
                <Plus :size="18" />
                添加示例
              </button>
            </div>
          </div>

          <!-- 用户偏好设置 -->
          <div class="form-group">
            <label class="form-label">
              <Settings :size="18" />
              代码偏好（可选）
            </label>
            <div class="preferences-grid">
              <div class="preference-item">
                <label>代码风格</label>
                <select v-model="preferences.codeStyle" class="form-select" :disabled="generating">
                  <option value="functional">函数式</option>
                  <option value="object-oriented">面向对象</option>
                </select>
              </div>
              <div class="preference-item">
                <label>错误处理</label>
                <select v-model="preferences.errorHandling" class="form-select" :disabled="generating">
                  <option value="throw">抛出异常</option>
                  <option value="return-error">返回错误对象</option>
                </select>
              </div>
              <div class="preference-item">
                <label class="checkbox-label">
                  <input
                    type="checkbox"
                    v-model="preferences.includeLogging"
                    :disabled="generating"
                  />
                  <span>包含日志记录</span>
                </label>
              </div>
            </div>
          </div>

          <!-- 生成进度 -->
          <div v-if="generating" class="progress-container">
            <div class="progress-header">
              <Loader2 :size="20" class="spinner" />
              <span>AI 正在生成 Skill...</span>
            </div>
            <div class="progress-steps">
              <div
                v-for="step in generationSteps"
                :key="step.step"
                :class="['progress-step', { active: step.completed }]"
              >
                <div class="step-icon">
                  <Check v-if="step.completed" :size="16" />
                  <Loader2 v-else :size="16" class="spinner" />
                </div>
                <div class="step-info">
                  <div class="step-name">{{ step.name }}</div>
                  <div class="step-details">{{ step.details }}</div>
                </div>
              </div>
            </div>
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
            </div>
          </div>

          <!-- 错误提示 -->
          <div v-if="error" class="error-message">
            <AlertCircle :size="20" />
            <div class="error-content">
              <div class="error-title">生成失败</div>
              <div class="error-details">{{ error }}</div>
              <button @click="handleRetry" class="btn-retry-error">
                <Sparkles :size="16" />
                重试
              </button>
            </div>
          </div>

          <!-- 生成结果展示 -->
          <div v-if="showResult && generatedResult" class="result-container">
            <div class="result-header">
              <div class="result-title">
                <Check :size="20" class="success-icon" />
                <span>生成成功</span>
              </div>
              <div class="result-confidence">
                置信度: {{ Math.round(generatedResult.confidence * 100) }}%
              </div>
            </div>

            <!-- 元数据预览 -->
            <div class="result-section">
              <h4>
                <FileText :size="18" />
                Skill 元数据
              </h4>
              <div class="metadata-preview">
                <div class="metadata-item">
                  <span class="metadata-label">名称:</span>
                  <span class="metadata-value">{{ generatedResult.metadata.name }}</span>
                </div>
                <div class="metadata-item">
                  <span class="metadata-label">描述:</span>
                  <span class="metadata-value">{{ generatedResult.metadata.description }}</span>
                </div>
                <div class="metadata-item">
                  <span class="metadata-label">版本:</span>
                  <span class="metadata-value">{{ generatedResult.metadata.version }}</span>
                </div>
                <div class="metadata-item">
                  <span class="metadata-label">参数:</span>
                  <span class="metadata-value">{{ generatedResult.metadata.parameters.length }} 个</span>
                </div>
              </div>
            </div>

            <!-- 代码预览 -->
            <div class="result-section">
              <h4>
                <Code :size="18" />
                生成的代码
              </h4>
              <div class="code-preview">
                <pre><code>{{ generatedResult.script }}</code></pre>
              </div>
            </div>

            <!-- 生成日志 -->
            <div v-if="generatedResult.log && generatedResult.log.length > 0" class="result-section">
              <h4>
                <FileText :size="18" />
                生成日志
              </h4>
              <div class="log-list">
                <div v-for="(log, index) in generatedResult.log" :key="index" class="log-item">
                  <div class="log-step">{{ getStepName(log.step) }}</div>
                  <div class="log-details">{{ log.details }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 对话框底部 -->
        <div class="dialog-footer">
          <button @click="handleClose" class="btn-secondary" :disabled="generating">
            取消
          </button>
          
          <!-- 生成结果时显示的按钮 -->
          <template v-if="showResult && generatedResult">
            <button @click="handleRegenerate" class="btn-secondary" :disabled="generating">
              <Sparkles :size="18" />
              重新生成
            </button>
            <button @click="handleApply" class="btn-primary">
              <Check :size="18" />
              应用到新 Skill
            </button>
          </template>
          
          <!-- 生成表单时显示的按钮 -->
          <button
            v-else
            @click="handleGenerate"
            class="btn-primary"
            :disabled="!canGenerate || generating || !aiServiceAvailable"
          >
            <Sparkles v-if="!generating" :size="18" />
            <Loader2 v-else :size="18" class="spinner" />
            {{ generating ? '生成中...' : '生成 Skill' }}
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  BookOpen,
  Check,
  FileText,
  Globe,
  Loader2,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X
} from 'lucide-vue-next';
import { computed, onMounted, ref, watch } from 'vue';
import { generateSkill, checkAIServiceStatus } from '../api/ai.ts';
import type { GenerateSkillRequest, GenerateSkillResponse } from '../types/ai.ts';

/**
 * 组件属性
 */
interface Props {
  visible: boolean;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:visible', value: boolean): void;
  (e: 'generated', result: GenerateSkillResponse): void;
  (e: 'apply', result: GenerateSkillResponse): void;
}

const emit = defineEmits<Emits>();

// 表单数据
const description = ref('');
const language = ref<'zh' | 'en'>('zh');
const examples = ref<Array<{ description: string; input: string; output: string }>>([]);
const preferences = ref({
  codeStyle: 'functional' as 'functional' | 'object-oriented',
  errorHandling: 'throw' as 'throw' | 'return-error',
  includeLogging: true
});

// 生成状态
const generating = ref(false);
const error = ref('');
const generationSteps = ref<Array<{
  step: string;
  name: string;
  details: string;
  completed: boolean;
}>>([]);
const generatedResult = ref<GenerateSkillResponse | null>(null);
const showResult = ref(false);

// AI 服务状态
const aiServiceAvailable = ref(true);
const checkingService = ref(false);

/**
 * 是否可以生成
 */
const canGenerate = computed(() => {
  return description.value.trim().length > 0;
});

/**
 * 生成进度（百分比）
 */
const progress = computed(() => {
  if (generationSteps.value.length === 0) return 0;
  const completed = generationSteps.value.filter(s => s.completed).length;
  return Math.round((completed / generationSteps.value.length) * 100);
});

/**
 * 添加示例
 */
function addExample() {
  examples.value.push({
    description: '',
    input: '',
    output: ''
  });
}

/**
 * 移除示例
 */
function removeExample(index: number) {
  examples.value.splice(index, 1);
}

/**
 * 处理生成
 */
async function handleGenerate() {
  if (!canGenerate.value || generating.value) return;

  generating.value = true;
  error.value = '';
  generationSteps.value = [];

  try {
    // 构建请求
    const request: GenerateSkillRequest = {
      description: description.value.trim(),
      language: language.value,
      examples: examples.value
        .filter(e => e.input && e.output)
        .map(e => ({
          description: e.description,
          input: tryParseJSON(e.input),
          output: tryParseJSON(e.output)
        })),
      preferences: preferences.value
    };

    // 调用 API
    const result = await generateSkill(request);

    // 更新生成步骤
    if (result.log && result.log.length > 0) {
      generationSteps.value = result.log.map((log: any) => ({
        step: log.step,
        name: getStepName(log.step),
        details: log.details,
        completed: true
      }));
    }

    // 保存生成结果并显示预览
    generatedResult.value = result;
    showResult.value = true;
    
    // 触发生成完成事件
    emit('generated', result);
  } catch (err: any) {
    // 详细的错误处理
    handleGenerationError(err);
  } finally {
    generating.value = false;
  }
}

/**
 * 处理生成错误
 */
function handleGenerationError(err: any) {
  console.error('AI 生成失败:', err);
  
  // 根据错误类型提供不同的错误信息
  if (err.message?.includes('timeout') || err.message?.includes('超时')) {
    error.value = 'AI 服务响应超时，请稍后重试。如果问题持续，请检查网络连接或联系管理员。';
  } else if (err.message?.includes('network') || err.message?.includes('网络')) {
    error.value = '网络连接失败，请检查网络连接后重试。';
  } else if (err.message?.includes('unavailable') || err.message?.includes('不可用')) {
    error.value = 'AI 服务当前不可用。您可以：\n1. 稍后重试\n2. 使用文本模式手动创建 Skill\n3. 联系管理员检查 AI 服务状态';
  } else if (err.message?.includes('invalid') || err.message?.includes('无效')) {
    error.value = '请求参数无效，请检查输入内容后重试。';
  } else {
    error.value = err.message || '生成失败，请稍后重试。如果问题持续，请联系管理员。';
  }
}

/**
 * 尝试解析 JSON
 */
function tryParseJSON(str: string): any {
  try {
    return JSON.parse(str);
  } catch {
    return str;
  }
}

/**
 * 获取步骤名称
 */
function getStepName(step: string): string {
  const stepNames: Record<string, string> = {
    analyze_requirements: '分析需求',
    generate_metadata: '生成元数据',
    generate_script: '生成脚本'
  };
  return stepNames[step] || step;
}

/**
 * 处理关闭
 */
function handleClose() {
  if (generating.value) return;
  emit('update:visible', false);
}

/**
 * 应用生成结果
 */
function handleApply() {
  if (!generatedResult.value) return;
  
  emit('apply', generatedResult.value);
  handleClose();
}

/**
 * 重新生成
 */
async function handleRegenerate() {
  showResult.value = false;
  generatedResult.value = null;
  await handleGenerate();
}

/**
 * 重置表单
 */
function resetForm() {
  description.value = '';
  language.value = 'zh';
  examples.value = [];
  preferences.value = {
    codeStyle: 'functional',
    errorHandling: 'throw',
    includeLogging: true
  };
  error.value = '';
  generationSteps.value = [];
  generatedResult.value = null;
  showResult.value = false;
}

/**
 * 检查 AI 服务状态
 */
async function checkServiceStatus() {
  checkingService.value = true;
  try {
    const status = await checkAIServiceStatus();
    aiServiceAvailable.value = status.available;
    
    if (!status.available) {
      error.value = 'AI 服务当前不可用。您可以：\n1. 稍后重试\n2. 使用文本模式手动创建 Skill\n3. 联系管理员检查 AI 服务配置';
    }
  } catch (err) {
    console.error('检查 AI 服务状态失败:', err);
    aiServiceAvailable.value = false;
    error.value = '无法连接到 AI 服务。请检查网络连接或联系管理员。';
  } finally {
    checkingService.value = false;
  }
}

/**
 * 重试生成
 */
async function handleRetry() {
  error.value = '';
  await handleGenerate();
}

/**
 * 监听对话框显示状态
 */
watch(() => props.visible, (newValue) => {
  if (newValue) {
    resetForm();
    // 检查 AI 服务状态
    checkServiceStatus();
  }
});

/**
 * 组件挂载时检查服务状态
 */
onMounted(() => {
  if (props.visible) {
    checkServiceStatus();
  }
});
</script>

<style scoped>
/* 对话框遮罩 */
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

/* 对话框 */
.dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  width: 100%;
  max-width: 800px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

/* 对话框头部 */
.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.dialog-header h2 {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
  font-size: 1.25rem;
  color: var(--text-primary);
}

.close-btn {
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

.close-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

/* 对话框内容 */
.dialog-body {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
}

/* 表单组 */
.form-group {
  margin-bottom: 1.5rem;
}

.form-group:last-child {
  margin-bottom: 0;
}

.form-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.required {
  color: #ef4444;
}

.form-textarea {
  width: 100%;
  padding: 0.75rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-family: inherit;
  resize: vertical;
  transition: all 0.2s;
}

.form-textarea:focus {
  outline: none;
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-textarea:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.form-hint {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
  line-height: 1.5;
}

/* 单选按钮组 */
.radio-group {
  display: flex;
  gap: 1rem;
}

.radio-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.radio-label input[type="radio"] {
  cursor: pointer;
}

.radio-label input[type="radio"]:disabled {
  cursor: not-allowed;
}

/* 示例容器 */
.examples-container {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.example-item {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.example-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.example-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: transparent;
  border: none;
  border-radius: 4px;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon:hover:not(:disabled) {
  background: var(--bg-tertiary);
  color: #ef4444;
}

.btn-icon:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.form-input {
  width: 100%;
  padding: 0.5rem 0.75rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.875rem;
  margin-bottom: 0.75rem;
  transition: all 0.2s;
}

.form-input:focus {
  outline: none;
  border-color: var(--accent-blue);
}

.form-input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.example-io {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.io-group label {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.form-textarea-small {
  width: 100%;
  padding: 0.5rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.75rem;
  font-family: 'Courier New', monospace;
  resize: vertical;
  transition: all 0.2s;
}

.form-textarea-small:focus {
  outline: none;
  border-color: var(--accent-blue);
}

.form-textarea-small:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-add-example {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: var(--bg-primary);
  border: 1px dashed var(--border);
  border-radius: 8px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-add-example:hover:not(:disabled) {
  border-color: var(--accent-blue);
  color: var(--accent-blue);
  background: rgba(59, 130, 246, 0.05);
}

.btn-add-example:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 偏好设置 */
.preferences-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
}

.preference-item label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.form-select {
  width: 100%;
  padding: 0.5rem 0.75rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s;
}

.form-select:focus {
  outline: none;
  border-color: var(--accent-blue);
}

.form-select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.checkbox-label input[type="checkbox"] {
  cursor: pointer;
}

.checkbox-label input[type="checkbox"]:disabled {
  cursor: not-allowed;
}

/* 生成进度 */
.progress-container {
  padding: 1.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-top: 1rem;
}

.progress-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.spinner {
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

.progress-steps {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.progress-step {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  opacity: 0.5;
  transition: opacity 0.3s;
}

.progress-step.active {
  opacity: 1;
}

.step-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: var(--bg-tertiary);
  border-radius: 50%;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.progress-step.active .step-icon {
  background: var(--accent-blue);
  color: white;
}

.step-info {
  flex: 1;
}

.step-name {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.step-details {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.progress-bar {
  height: 4px;
  background: var(--bg-tertiary);
  border-radius: 2px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--accent-blue);
  transition: width 0.3s ease;
}

/* 错误提示 */
.error-message {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
  color: #ef4444;
  margin-top: 1rem;
}

.error-content {
  flex: 1;
}

.error-title {
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.error-details {
  font-size: 0.75rem;
  opacity: 0.9;
  line-height: 1.6;
  white-space: pre-line;
  margin-bottom: 0.75rem;
}

.btn-retry-error {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 6px;
  color: #ef4444;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-retry-error:hover {
  background: rgba(239, 68, 68, 0.2);
  border-color: #ef4444;
}

/* AI 服务状态检查 */
.service-checking {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 8px;
  color: var(--accent-blue);
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
}

/* AI 服务不可用提示 */
.service-unavailable {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1.5rem;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: 8px;
  color: #f59e0b;
  margin-bottom: 1.5rem;
}

.unavailable-title {
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 0.75rem;
}

.unavailable-details {
  font-size: 0.75rem;
  line-height: 1.6;
  margin-bottom: 1rem;
}

.unavailable-details ul {
  margin: 0.5rem 0 0 1.5rem;
  padding: 0;
}

.unavailable-details li {
  margin: 0.25rem 0;
}

.btn-retry {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: 6px;
  color: #f59e0b;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-retry:hover {
  background: rgba(245, 158, 11, 0.2);
  border-color: #f59e0b;
}

/* 生成结果展示 */
.result-container {
  margin-top: 1.5rem;
  padding: 1.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}

.result-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.success-icon {
  color: #10b981;
}

.result-confidence {
  padding: 0.25rem 0.75rem;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  color: #10b981;
}

.result-section {
  margin-bottom: 1.5rem;
}

.result-section:last-child {
  margin-bottom: 0;
}

.result-section h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.75rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

/* 元数据预览 */
.metadata-preview {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 6px;
}

.metadata-item {
  display: flex;
  gap: 0.75rem;
  font-size: 0.875rem;
}

.metadata-label {
  min-width: 60px;
  font-weight: 600;
  color: var(--text-tertiary);
}

.metadata-value {
  color: var(--text-primary);
}

/* 代码预览 */
.code-preview {
  max-height: 300px;
  overflow-y: auto;
  padding: 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 6px;
}

.code-preview pre {
  margin: 0;
  font-family: 'Courier New', monospace;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-wrap: break-word;
}

.code-preview code {
  font-family: inherit;
}

/* 日志列表 */
.log-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 200px;
  overflow-y: auto;
}

.log-item {
  padding: 0.75rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 6px;
}

.log-step {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--accent-blue);
  margin-bottom: 0.25rem;
}

.log-details {
  font-size: 0.75rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

/* 对话框底部 */
.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

.btn-secondary,
.btn-primary {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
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

.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-secondary:disabled,
.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 对话框动画 */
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
