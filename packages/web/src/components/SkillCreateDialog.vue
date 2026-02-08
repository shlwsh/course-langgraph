<template>
  <transition name="dialog-fade">
    <div v-if="modelValue" class="dialog-overlay" @click="handleClose">
      <div class="dialog" @click.stop>
        <!-- 对话框头部 -->
        <div class="dialog-header">
          <h2>
            <Plus :size="24" />
            创建新技能
          </h2>
          <button @click="handleClose" class="dialog-close">
            <X :size="20" />
          </button>
        </div>

        <!-- 对话框内容 -->
        <div class="dialog-body">
          <!-- 步骤指示器 -->
          <div class="steps">
            <div :class="['step', { active: currentStep === 1 }]">
              <div class="step-number">1</div>
              <div class="step-label">基本信息</div>
            </div>
            <div class="step-divider"></div>
            <div :class="['step', { active: currentStep === 2 }]">
              <div class="step-number">2</div>
              <div class="step-label">创建方式</div>
            </div>
            <div class="step-divider"></div>
            <div :class="['step', { active: currentStep === 3 }]">
              <div class="step-number">3</div>
              <div class="step-label">预览确认</div>
            </div>
          </div>

          <!-- 步骤 1: 基本信息 -->
          <div v-if="currentStep === 1" class="step-content">
            <div class="form-group">
              <label>技能 ID *</label>
              <input
                v-model="form.id"
                type="text"
                placeholder="例如: my-skill"
                class="form-input"
                :class="{ error: idError }"
                @input="validateId"
              />
              <p v-if="idError" class="form-error">{{ idError }}</p>
              <p v-else class="form-hint">
                使用 kebab-case 格式（小写字母、数字和连字符），例如: my-new-skill
              </p>
            </div>

            <div class="form-group">
              <label>技能名称 *</label>
              <input
                v-model="form.name"
                type="text"
                placeholder="例如: 我的技能"
                class="form-input"
              />
            </div>

            <div class="form-group">
              <label>描述</label>
              <textarea
                v-model="form.description"
                rows="4"
                placeholder="简要描述这个技能的功能..."
                class="form-textarea"
              ></textarea>
            </div>
          </div>

          <!-- 步骤 2: 创建方式 -->
          <div v-if="currentStep === 2" class="step-content">
            <div class="creation-methods">
              <div
                :class="['method-card', { selected: form.method === 'text-editor' }]"
                @click="form.method = 'text-editor'"
              >
                <div class="method-icon">
                  <FileText :size="32" />
                </div>
                <h3>文本编辑器</h3>
                <p>使用代码编辑器创建技能</p>
              </div>

              <div
                :class="['method-card', { selected: form.method === 'workflow' }]"
                @click="form.method = 'workflow'"
              >
                <div class="method-icon">
                  <Workflow :size="32" />
                </div>
                <h3>Workflow 设计器</h3>
                <p>通过可视化方式设计技能流程</p>
              </div>

              <div
                :class="['method-card', { selected: form.method === 'template' }]"
                @click="form.method = 'template'"
              >
                <div class="method-icon">
                  <Copy :size="32" />
                </div>
                <h3>从模板创建</h3>
                <p>使用预定义的模板快速创建</p>
              </div>

              <div
                :class="['method-card', { selected: form.method === 'ai' }]"
                @click="form.method = 'ai'"
              >
                <div class="method-icon">
                  <Sparkles :size="32" />
                </div>
                <h3>AI 生成</h3>
                <p>通过 AI 智能生成技能代码</p>
              </div>
            </div>

            <!-- 模板选择 -->
            <div v-if="form.method === 'template'" class="template-section">
              <h3>选择模板</h3>
              <div class="template-list">
                <div
                  v-for="template in templates"
                  :key="template.id"
                  :class="['template-item', { selected: form.templateId === template.id }]"
                  @click="form.templateId = template.id"
                >
                  <div class="template-header">
                    <FileCode :size="20" />
                    <span>{{ template.name }}</span>
                  </div>
                  <p>{{ template.description }}</p>
                </div>
              </div>
            </div>
          </div>

          <!-- 步骤 3: 预览 -->
          <div v-if="currentStep === 3" class="step-content">
            <div class="preview-section">
              <h3>创建预览</h3>
              
              <div class="preview-info">
                <div class="info-item">
                  <span class="info-label">技能 ID:</span>
                  <code>{{ form.id }}</code>
                </div>
                <div class="info-item">
                  <span class="info-label">技能名称:</span>
                  <span>{{ form.name }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">描述:</span>
                  <span>{{ form.description || '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">创建方式:</span>
                  <span>{{ getMethodLabel(form.method) }}</span>
                </div>
                <div v-if="form.method === 'template'" class="info-item">
                  <span class="info-label">模板:</span>
                  <span>{{ selectedTemplate?.name }}</span>
                </div>
              </div>

              <div class="preview-description">
                <h4>下一步操作:</h4>
                <p v-if="form.method === 'text-editor'">
                  创建后将跳转到文本编辑器，您可以使用 Monaco Editor 编写技能代码。
                </p>
                <p v-else-if="form.method === 'workflow'">
                  创建后将跳转到 Workflow 设计器，您可以通过可视化方式设计技能流程。
                </p>
                <p v-else-if="form.method === 'template'">
                  创建后将基于选择的模板生成技能文件，您可以在编辑器中进一步修改。
                </p>
                <p v-else-if="form.method === 'ai'">
                  创建后将使用 AI 智能生成技能代码，您可以在编辑器中查看和修改生成的代码。
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- 对话框底部 -->
        <div class="dialog-footer">
          <button
            v-if="currentStep > 1"
            @click="currentStep--"
            class="btn-secondary"
          >
            上一步
          </button>
          
          <button
            v-if="currentStep < 3"
            @click="handleNext"
            :disabled="!canProceed"
            class="btn-primary"
          >
            下一步
          </button>
          
          <button
            v-if="currentStep === 3"
            @click="handleCreate"
            :disabled="creating"
            class="btn-primary"
          >
            <Plus :size="18" />
            {{ creating ? '创建中...' : '创建技能' }}
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import {
  Code,
  Copy,
  FileCode,
  FileText,
  Plus,
  Sparkles,
  Workflow,
  X
} from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';

/**
 * 组件属性
 */
interface Props {
  modelValue: boolean;
}

defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'create', data: CreateSkillData): void;
}

const emit = defineEmits<Emits>();

/**
 * 创建技能数据
 */
interface CreateSkillData {
  id: string;
  name: string;
  description: string;
  method: 'text-editor' | 'workflow' | 'template' | 'ai';
  templateId?: string;
}

/**
 * 模板定义
 */
interface Template {
  id: string;
  name: string;
  description: string;
}

// 状态
const currentStep = ref(1);
const creating = ref(false);
const idError = ref('');

// 表单数据
const form = ref<CreateSkillData>({
  id: '',
  name: '',
  description: '',
  method: 'text-editor',
  templateId: undefined
});

// 模板列表
const templates = ref<Template[]>([
  {
    id: 'basic',
    name: '基础模板',
    description: '包含基本的技能结构和示例代码'
  },
  {
    id: 'api-call',
    name: 'API 调用模板',
    description: '用于调用外部 API 的技能模板'
  },
  {
    id: 'data-transform',
    name: '数据转换模板',
    description: '用于数据处理和转换的技能模板'
  }
]);

/**
 * 选中的模板
 */
const selectedTemplate = computed(() => {
  return templates.value.find(t => t.id === form.value.templateId);
});

/**
 * 是否可以继续
 */
const canProceed = computed(() => {
  if (currentStep.value === 1) {
    return form.value.id && form.value.name && !idError.value;
  }
  if (currentStep.value === 2) {
    if (form.value.method === 'template') {
      return !!form.value.templateId;
    }
    return true;
  }
  return true;
});

/**
 * 验证 ID 格式
 */
function validateId() {
  const id = form.value.id;
  
  if (!id) {
    idError.value = '';
    return;
  }
  
  // 检查 kebab-case 格式
  const kebabCaseRegex = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
  
  if (!kebabCaseRegex.test(id)) {
    idError.value = 'ID 必须使用 kebab-case 格式（小写字母、数字和连字符）';
    return;
  }
  
  // 检查长度
  if (id.length < 3) {
    idError.value = 'ID 长度至少为 3 个字符';
    return;
  }
  
  if (id.length > 50) {
    idError.value = 'ID 长度不能超过 50 个字符';
    return;
  }
  
  idError.value = '';
}

/**
 * 处理下一步
 */
function handleNext() {
  if (!canProceed.value) return;
  currentStep.value++;
}

/**
 * 处理创建
 */
async function handleCreate() {
  if (creating.value) return;
  
  creating.value = true;
  try {
    emit('create', { ...form.value });
  } finally {
    creating.value = false;
  }
}

/**
 * 处理关闭
 */
function handleClose() {
  emit('update:modelValue', false);
}

/**
 * 获取创建方式标签
 */
function getMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    'text-editor': '文本编辑器',
    'workflow': 'Workflow 设计器',
    'template': '从模板创建',
    'ai': 'AI 生成'
  };
  return labels[method] || method;
}

/**
 * 重置表单
 */
function resetForm() {
  currentStep.value = 1;
  form.value = {
    id: '',
    name: '',
    description: '',
    method: 'text-editor',
    templateId: undefined
  };
  idError.value = '';
}

/**
 * 监听对话框显示状态
 */
watch(() => emit, (show) => {
  if (!show) {
    resetForm();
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
  max-width: 700px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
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
  color: var(--text-primary);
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
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

/* 步骤指示器 */
.steps {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 2rem;
}

.step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.step-number {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  background: var(--bg-tertiary);
  border: 2px solid var(--border);
  border-radius: 50%;
  color: var(--text-secondary);
  font-weight: 600;
  transition: all 0.2s;
}

.step.active .step-number {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.step-label {
  font-size: 0.75rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.step.active .step-label {
  color: var(--text-primary);
}

.step-divider {
  width: 60px;
  height: 2px;
  background: var(--border);
  margin: 0 1rem;
}

/* 步骤内容 */
.step-content {
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 表单 */
.form-group {
  margin-bottom: 1.5rem;
}

.form-group:last-child {
  margin-bottom: 0;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.form-input,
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
.form-textarea:focus {
  outline: none;
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-input.error {
  border-color: #ef4444;
}

.form-textarea {
  resize: vertical;
  min-height: 100px;
}

.form-hint {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.form-error {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: #ef4444;
}

/* 创建方式 */
.creation-methods {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
  margin-bottom: 2rem;
}

.method-card {
  padding: 1.5rem;
  background: var(--bg-primary);
  border: 2px solid var(--border);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s;
  text-align: center;
}

.method-card:hover {
  border-color: var(--accent-blue);
  transform: translateY(-2px);
}

.method-card.selected {
  border-color: var(--accent-blue);
  background: rgba(59, 130, 246, 0.05);
}

.method-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin: 0 auto 1rem;
  background: var(--bg-tertiary);
  border-radius: 12px;
  color: var(--accent-blue);
}

.method-card.selected .method-icon {
  background: var(--accent-blue);
  color: white;
}

.method-card h3 {
  margin: 0 0 0.5rem 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.method-card p {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

/* 模板区域 */
.template-section h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.template-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.template-item {
  padding: 1rem;
  background: var(--bg-primary);
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.template-item:hover {
  border-color: var(--accent-blue);
}

.template-item.selected {
  border-color: var(--accent-blue);
  background: rgba(59, 130, 246, 0.05);
}

.template-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  color: var(--text-primary);
  font-weight: 600;
}

.template-item p {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

/* 预览区域 */
.preview-section h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.preview-info {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 1.5rem;
}

.info-item {
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--border);
}

.info-item:last-child {
  border-bottom: none;
}

.info-label {
  min-width: 100px;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-tertiary);
}

.info-item code {
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-family: monospace;
  font-size: 0.875rem;
  color: var(--accent-blue);
}

.preview-description {
  padding: 1rem;
  background: rgba(59, 130, 246, 0.05);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 8px;
}

.preview-description h4 {
  margin: 0 0 0.75rem 0;
  font-size: 0.875rem;
  color: var(--text-primary);
}

.preview-description p {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.6;
}

/* 按钮 */
.btn-secondary,
.btn-primary {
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
