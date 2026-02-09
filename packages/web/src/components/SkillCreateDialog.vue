<template>
  <transition name="dialog-fade">
    <div
      v-if="modelValue"
      class="dialog-overlay"
      @click.self="handleOverlayClick"
    >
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

        <!-- 对话框内容 - 单页表单 -->
        <div class="dialog-body">
          <!-- 基本信息 -->
          <div class="form-section">
            <h3 class="section-title">基本信息</h3>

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
                使用 kebab-case 格式（小写字母、数字和连字符）
              </p>
            </div>

            <div class="form-row">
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
                <label>创建方式 *</label>
                <select v-model="form.method" class="form-select">
                  <option value="text-editor">文本编辑器</option>
                  <option value="workflow">工作流设计器</option>
                  <option value="template">从模板创建</option>
                  <option value="ai">AI 生成</option>
                </select>
              </div>
            </div>

            <div class="form-group">
              <label>描述</label>
              <textarea
                v-model="form.description"
                rows="3"
                placeholder="简要描述这个技能的功能..."
                class="form-textarea"
              ></textarea>
            </div>
          </div>

          <!-- 模板选择（仅在选择模板方式时显示） -->
          <div v-if="form.method === 'template'" class="form-section">
            <h3 class="section-title">选择模板</h3>
            <div class="template-grid">
              <div
                v-for="template in templates"
                :key="template.id"
                :class="[
                  'template-card',
                  { selected: form.templateId === template.id },
                ]"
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

          <!-- 创建方式说明 -->
          <div class="form-section">
            <div class="method-hint">
              <div class="hint-icon">
                <component :is="getMethodIcon(form.method)" :size="20" />
              </div>
              <div class="hint-content">
                <strong>{{ getMethodLabel(form.method) }}</strong>
                <p>{{ getMethodDescription(form.method) }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- 对话框底部 -->
        <div class="dialog-footer">
          <button @click="handleClose" class="btn-secondary">取消</button>
          <button
            @click="handleCreate"
            :disabled="!canCreate || creating"
            class="btn-primary"
          >
            <Plus :size="18" />
            {{ creating ? "创建中..." : "创建技能" }}
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import {
    Copy,
    FileCode,
    FileText,
    Plus,
    Sparkles,
    Workflow,
    X,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";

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
  (e: "update:modelValue", value: boolean): void;
  (e: "create", data: CreateSkillData): void;
}

const emit = defineEmits<Emits>();

/**
 * 创建技能数据
 */
interface CreateSkillData {
  id: string;
  name: string;
  description: string;
  method: "text-editor" | "workflow" | "template" | "ai";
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
const creating = ref(false);
const idError = ref("");

// 表单数据
const form = ref<CreateSkillData>({
  id: "",
  name: "",
  description: "",
  method: "text-editor",
  templateId: undefined,
});

// 模板列表
const templates = ref<Template[]>([
  {
    id: "basic",
    name: "基础模板",
    description: "包含基本的技能结构和示例代码",
  },
  {
    id: "api-call",
    name: "API 调用模板",
    description: "用于调用外部 API 的技能模板",
  },
  {
    id: "data-transform",
    name: "数据转换模板",
    description: "用于数据处理和转换的技能模板",
  },
]);

/**
 * 是否可以创建
 */
const canCreate = computed(() => {
  // 必填字段检查
  if (!form.value.id || !form.value.name || idError.value) {
    return false;
  }

  // 如果选择模板方式，必须选择模板
  if (form.value.method === "template" && !form.value.templateId) {
    return false;
  }

  return true;
});

/**
 * 验证 ID 格式
 */
function validateId() {
  const id = form.value.id;

  if (!id) {
    idError.value = "";
    return;
  }

  // 检查 kebab-case 格式
  const kebabCaseRegex = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

  if (!kebabCaseRegex.test(id)) {
    idError.value = "ID 必须使用 kebab-case 格式（小写字母、数字和连字符）";
    return;
  }

  // 检查长度
  if (id.length < 3) {
    idError.value = "ID 长度至少为 3 个字符";
    return;
  }

  if (id.length > 50) {
    idError.value = "ID 长度不能超过 50 个字符";
    return;
  }

  idError.value = "";
}

/**
 * 处理创建
 */
async function handleCreate() {
  if (creating.value || !canCreate.value) return;

  console.log("[SkillCreateDialog] 开始创建技能", form.value);

  creating.value = true;
  try {
    emit("create", { ...form.value });
    // 注意：不在这里重置 creating，由父组件关闭对话框时重置
  } catch (error) {
    console.error("[SkillCreateDialog] 创建失败", error);
    // 如果出错，重置状态
    creating.value = false;
  }
}

/**
 * 处理关闭
 */
function handleClose() {
  console.log("[SkillCreateDialog] 关闭对话框");
  emit("update:modelValue", false);
}

/**
 * 处理点击遮罩层
 * 不关闭对话框，保持模态状态
 */
function handleOverlayClick() {
  // 点击遮罩层时不关闭对话框
  console.log("[SkillCreateDialog] 点击遮罩层，对话框保持打开状态");
}

/**
 * 获取创建方式图标
 */
function getMethodIcon(method: string) {
  const icons: Record<string, any> = {
    "text-editor": FileText,
    workflow: Workflow,
    template: Copy,
    ai: Sparkles,
  };
  return icons[method] || FileText;
}

/**
 * 获取创建方式标签
 */
function getMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    "text-editor": "文本编辑器",
    workflow: "工作流设计器",
    template: "从模板创建",
    ai: "AI 生成",
  };
  return labels[method] || method;
}

/**
 * 获取创建方式描述
 */
function getMethodDescription(method: string): string {
  const descriptions: Record<string, string> = {
    "text-editor":
      "创建后将跳转到文本编辑器，您可以使用 Monaco Editor 编写技能代码。",
    workflow: "创建后将跳转到工作流设计器，您可以通过可视化方式设计技能流程。",
    template:
      "创建后将基于选择的模板生成技能文件，您可以在编辑器中进一步修改。",
    ai: "创建后将使用 AI 智能生成技能代码，您可以在编辑器中查看和修改生成的代码。",
  };
  return descriptions[method] || "";
}

/**
 * 重置表单
 */
function resetForm() {
  creating.value = false;
  form.value = {
    id: "",
    name: "",
    description: "",
    method: "text-editor",
    templateId: undefined,
  };
  idError.value = "";
  console.log("[SkillCreateDialog] 表单已重置");
}

/**
 * 监听对话框显示状态
 */
watch(
  () => emit,
  (show) => {
    if (!show) {
      resetForm();
    }
  },
);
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
  z-index: 9999;
  padding: 2rem;
  backdrop-filter: blur(4px);
}

.dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  width: 100%;
  max-width: 600px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  position: relative;
  z-index: 10000;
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

/* 表单区域 */
.form-section {
  margin-bottom: 1.5rem;
}

.form-section:last-child {
  margin-bottom: 0;
}

.section-title {
  margin: 0 0 1rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.form-group {
  margin-bottom: 1rem;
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

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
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

.form-input.error {
  border-color: #ef4444;
}

.form-textarea {
  resize: vertical;
  min-height: 80px;
  font-family: inherit;
}

.form-select {
  cursor: pointer;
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

/* 模板网格 */
.template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0.75rem;
}

.template-card {
  padding: 1rem;
  background: var(--bg-primary);
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.template-card:hover {
  border-color: var(--accent-blue);
  transform: translateY(-2px);
}

.template-card.selected {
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
  font-size: 0.875rem;
}

.template-card p {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-secondary);
  line-height: 1.4;
}

/* 创建方式提示 */
.method-hint {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  background: rgba(59, 130, 246, 0.05);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 8px;
}

.hint-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: var(--accent-blue);
  border-radius: 8px;
  color: white;
  flex-shrink: 0;
}

.hint-content {
  flex: 1;
}

.hint-content strong {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 0.875rem;
  color: var(--text-primary);
}

.hint-content p {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-secondary);
  line-height: 1.5;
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
