<template>
  <div class="skill-editor">
    <!-- 顶部工具栏 -->
    <div class="editor-toolbar">
      <div class="toolbar-left">
        <h2 class="editor-title">
          <Edit2 :size="20" />
          编辑技能: {{ skillName }}
        </h2>
        <span v-if="hasUnsavedChanges" class="unsaved-indicator">
          <AlertCircle :size="16" />
          未保存
        </span>
      </div>

      <div class="toolbar-actions">
        <!-- 模式切换按钮组 -->
        <div class="mode-switch">
          <button
            @click="switchToTextMode"
            :class="['mode-btn', { active: currentMode === 'text' }]"
            title="文本编辑模式"
          >
            <Code :size="18" />
            文本模式
          </button>
          <button
            @click="switchToWorkflowMode"
            :class="['mode-btn', { active: currentMode === 'workflow' }]"
            title="Workflow 可视化设计模式"
          >
            <GitBranch :size="18" />
            Workflow 模式
          </button>
        </div>

        <div class="toolbar-divider"></div>

        <button
          @click="handleFormat"
          class="btn-action"
          title="格式化代码 (Shift+Alt+F)"
          v-if="currentMode === 'text'"
        >
          <Code :size="18" />
          格式化
        </button>
        <button
          @click="handleUndo"
          :disabled="!canUndo"
          class="btn-action"
          title="撤销 (Ctrl+Z)"
        >
          <Undo :size="18" />
        </button>
        <button
          @click="handleRedo"
          :disabled="!canRedo"
          class="btn-action"
          title="重做 (Ctrl+Shift+Z)"
        >
          <Redo :size="18" />
        </button>
        <button
          @click="handleSave"
          :disabled="!hasUnsavedChanges || saving"
          class="btn-action btn-primary"
        >
          <Save :size="18" />
          {{ saving ? "保存中..." : "保存" }}
        </button>
        <button @click="handleClose" class="btn-action">
          <X :size="18" />
          关闭
        </button>
      </div>
    </div>

    <!-- 验证器 -->
    <div class="validation-section" v-if="currentMode === 'text'">
      <SkillValidator
        :validation-result="validationResult"
        :validating="validating"
        @error-click="handleErrorClick"
      />
    </div>

    <!-- 格式校验状态栏 -->
    <div v-if="currentMode === 'text'" class="format-validation-status-bar">
      <div class="status-left">
        <!-- 兼容性状态标签 -->
        <div
          class="compatibility-status"
          :class="`status-${compatibilityStatus}`"
        >
          <span class="status-dot"></span>
          <span class="status-text">{{ compatibilityStatusText }}</span>
        </div>
      </div>

      <div class="status-right">
        <!-- 校验状态 -->
        <div v-if="formatValidating" class="validation-loading">
          <span class="loading-spinner"></span>
          <span>校验中...</span>
        </div>
        <div v-else-if="formatValidationResult">
          <!-- 有错误或警告 -->
          <div
            v-if="
              formatValidationResult.errors.length > 0 ||
              formatValidationResult.warnings.length > 0
            "
            class="validation-issues"
          >
            <span
              v-if="formatValidationResult.errors.length > 0"
              class="error-count"
            >
              <X :size="14" />
              {{ formatValidationResult.errors.length }} 错误
            </span>
            <span
              v-if="formatValidationResult.warnings.length > 0"
              class="warning-count"
            >
              <AlertCircle :size="14" />
              {{ formatValidationResult.warnings.length }} 警告
            </span>

            <!-- 快速修复按钮 -->
            <div
              v-if="formatValidationResult.fixable.length > 0"
              class="quick-fix-actions"
            >
              <button @click="showFixPreview = true" class="btn-quick-fix">
                <span class="fix-icon">🔧</span>
                快速修复({{ formatValidationResult.fixable.length }})
              </button>
              <button
                @click="applyAllFixes"
                class="btn-fix-all"
                title="一键应用所有修复"
              >
                全部修复
              </button>
            </div>
          </div>
          <!-- 无错误 -->
          <div v-else class="validation-success">
            <span class="success-icon">✓</span>
            <span>校验通过</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 文本编辑模式 -->
    <div v-if="currentMode === 'text'" class="editor-panels">
      <!-- 左侧面板：SKILL.md -->
      <div class="editor-panel" :style="{ width: `${leftPanelWidth}%` }">
        <div class="panel-header">
          <FileText :size="18" />
          <span>SKILL.md</span>
          <span class="panel-language">Markdown</span>
        </div>
        <div class="panel-content">
          <MonacoEditor
            ref="markdownEditor"
            v-model="markdownContent"
            language="markdown"
            :theme="editorTheme"
            @change="handleMarkdownChange"
            @save="handleSave"
          />
        </div>
      </div>

      <!-- 分隔条 -->
      <div class="panel-divider" @mousedown="startResize">
        <div class="divider-handle">
          <GripVertical :size="16" />
        </div>
      </div>

      <!-- 右侧面板：process.ts -->
      <div class="editor-panel" :style="{ width: `${100 - leftPanelWidth}%` }">
        <div class="panel-header">
          <Code :size="18" />
          <span>process.ts</span>
          <span class="panel-language">TypeScript</span>
        </div>
        <div class="panel-content">
          <MonacoEditor
            ref="scriptEditor"
            v-model="scriptContent"
            language="typescript"
            :theme="editorTheme"
            @change="handleScriptChange"
            @save="handleSave"
          />
        </div>
      </div>
    </div>

    <!-- Workflow 设计模式 -->
    <div v-else-if="currentMode === 'workflow'" class="workflow-container">
      <WorkflowDesigner
        v-if="workflowData"
        :workflow="workflowData"
        @save="handleWorkflowSave"
        @change="handleWorkflowChange"
      />
      <div v-else class="workflow-empty">
        <p>工作流数据为空</p>
      </div>
    </div>

    <!-- 离开确认对话框 -->
    <transition name="dialog-fade">
      <div v-if="showLeaveDialog" class="dialog-overlay" @click="cancelLeave">
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h2>
              <AlertCircle :size="24" />
              未保存的更改
            </h2>
          </div>
          <div class="dialog-body">
            <p>您有未保存的更改，确定要离开吗？</p>
          </div>
          <div class="dialog-footer">
            <button @click="cancelLeave" class="btn-secondary">取消</button>
            <button @click="leaveWithoutSave" class="btn-danger">不保存</button>
            <button @click="saveAndLeave" class="btn-primary">
              保存并离开
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- 模式切换确认对话框 -->
    <transition name="dialog-fade">
      <div
        v-if="showModeSwitchDialog"
        class="dialog-overlay"
        @click="cancelModeSwitch"
      >
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h2>
              <AlertCircle :size="24" />
              切换编辑模式
            </h2>
          </div>
          <div class="dialog-body">
            <p v-if="hasUnsavedChanges">
              您有未保存的更改，切换模式前需要先保存。
            </p>
            <p v-else-if="modeSwitchWarning">{{ modeSwitchWarning }}</p>
            <p v-else>
              确定要切换到
              {{ pendingMode === "text" ? "文本" : "Workflow" }} 模式吗？
            </p>
          </div>
          <div class="dialog-footer">
            <button @click="cancelModeSwitch" class="btn-secondary">
              取消
            </button>
            <button
              v-if="hasUnsavedChanges"
              @click="saveAndSwitchMode"
              class="btn-primary"
            >
              保存并切换
            </button>
            <button v-else @click="confirmModeSwitch" class="btn-primary">
              确定切换
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- 快速修复预览对话框 -->
    <transition name="dialog-fade">
      <div
        v-if="showFixPreview"
        class="dialog-overlay"
        @click="showFixPreview = false"
      >
        <div class="fix-preview-dialog" @click.stop>
          <div class="dialog-header">
            <h2>
              <span class="fix-icon">🔧</span>
              快速修复预览
            </h2>
            <button @click="showFixPreview = false" class="btn-close">
              <X :size="20" />
            </button>
          </div>

          <div class="fix-preview-body">
            <div
              v-if="
                formatValidationResult &&
                formatValidationResult.fixable.length > 0
              "
              class="fix-list"
            >
              <div
                v-for="(fix, index) in formatValidationResult.fixable"
                :key="index"
                class="fix-item"
              >
                <div class="fix-item-header">
                  <div class="fix-item-title">
                    <span class="fix-number">{{ index + 1 }}</span>
                    <span class="fix-description">{{ fix.description }}</span>
                  </div>
                  <button
                    @click="applySingleFix(index)"
                    class="btn-apply-fix"
                    title="应用此修复"
                  >
                    应用
                  </button>
                </div>

                <div class="fix-item-error">
                  <span class="error-label">错误:</span>
                  <span class="error-message">{{
                    formatValidationResult.errors[fix.errorIndex]?.message
                  }}</span>
                </div>

                <div
                  v-if="fix.patch.oldText || fix.patch.newText"
                  class="fix-diff"
                >
                  <div v-if="fix.patch.oldText" class="diff-old">
                    <span class="diff-label">- 删除</span>
                    <pre>{{ fix.patch.oldText }}</pre>
                  </div>
                  <div v-if="fix.patch.newText" class="diff-new">
                    <span class="diff-label">+ 添加</span>
                    <pre>{{ fix.patch.newText }}</pre>
                  </div>
                </div>
              </div>
            </div>

            <div v-else class="no-fixes">
              <p>没有可用的自动修复建议</p>
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="showFixPreview = false" class="btn-secondary">
              取消
            </button>
            <button
              v-if="
                formatValidationResult &&
                formatValidationResult.fixable.length > 0
              "
              @click="applyAllFixesFromPreview"
              class="btn-primary"
            >
              全部应用
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from "element-plus";
import {
    AlertCircle,
    Code,
    Edit2,
    FileText,
    GitBranch,
    GripVertical,
    Redo,
    Save,
    Undo,
    X,
} from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { validateSkill } from "../api/skills";
import type { ValidationError, ValidationResult } from "../types/skill";
import type { WorkflowData } from "../types/workflow";
import type {
    CompatibilityStatus,
    FormatValidationResult,
} from "../types/workflow-dsl";
import {
    detectCompatibility,
    getCompatibilityStatusText,
} from "../utils/compatibility-detector";
import { registerWorkflowCompletionProvider } from "../utils/workflow-completion-provider";
import { codeToWorkflow, workflowToCode } from "../utils/workflow-converter";
import {
    applyFix,
    validateWorkflowFormat,
} from "../utils/workflow-format-validator";
import { registerWorkflowSnippets } from "../utils/workflow-snippets";
import MonacoEditor from "./MonacoEditor.vue";
import SkillValidator from "./SkillValidator.vue";
import WorkflowDesigner from "./WorkflowDesigner.vue";

/**
 * 编辑模式
 */
type EditorMode = "text" | "workflow";

/**
 * 组件属性
 */
interface Props {
  skillId: string;
  skillName: string;
  initialMarkdown: string;
  initialScript: string;
  initialWorkflow?: WorkflowData;
  theme?: "vs" | "vs-dark" | "hc-black";
}

const props = withDefaults(defineProps<Props>(), {
  theme: "vs-dark",
});

/**
 * 组件事件
 */
interface Emits {
  (
    e: "save",
    data: { metadata: string; script: string; workflow?: WorkflowData },
  ): void;
  (e: "close"): void;
}

const emit = defineEmits<Emits>();

// 编辑器引用
const markdownEditor = ref<InstanceType<typeof MonacoEditor> | null>(null);
const scriptEditor = ref<InstanceType<typeof MonacoEditor> | null>(null);

// 当前编辑模式
const currentMode = ref<EditorMode>("text");
const pendingMode = ref<EditorMode | null>(null);
const showModeSwitchDialog = ref(false);
const modeSwitchWarning = ref("");

// 编辑器内容
const markdownContent = ref(props.initialMarkdown);
const scriptContent = ref(props.initialScript);
const workflowData = ref<WorkflowData | null>(props.initialWorkflow || null);

// 原始内容（用于检测变更）
const originalMarkdown = ref(props.initialMarkdown);
const originalScript = ref(props.initialScript);
const originalWorkflow = ref<WorkflowData | null>(
  props.initialWorkflow || null,
);

// 编辑器状态
const saving = ref(false);
const showLeaveDialog = ref(false);
const editorTheme = ref(props.theme);

// 面板宽度（百分比）
const leftPanelWidth = ref(50);
const isResizing = ref(false);

// 撤销/重做状态
const canUndo = ref(false);
const canRedo = ref(false);

// 验证状态
const validating = ref(false);
const validationResult = ref<ValidationResult | null>(null);
let validationDebounceTimer: number | null = null;

// 格式校验状态
const formatValidating = ref(false);
const formatValidationResult = ref<FormatValidationResult | null>(null);
let formatValidationDebounceTimer: number | null = null;

// 快速修复状态
const showFixPreview = ref(false);

// 兼容性检测状态
const compatibilityStatus = ref<CompatibilityStatus>("legacy");
const compatibilityStatusText = computed(() =>
  getCompatibilityStatusText(compatibilityStatus.value),
);

// 草稿自动保存
const DRAFT_KEY_PREFIX = "skill-editor-draft-";
let autoSaveDraftTimer: number | null = null;

/**
 * 是否有未保存的更改
 */
const hasUnsavedChanges = computed(() => {
  if (currentMode.value === "text") {
    return (
      markdownContent.value !== originalMarkdown.value ||
      scriptContent.value !== originalScript.value
    );
  } else {
    return (
      JSON.stringify(workflowData.value) !==
      JSON.stringify(originalWorkflow.value)
    );
  }
});

/**
 * 切换到文本模式
 */
function switchToTextMode() {
  if (currentMode.value === "text") return;

  pendingMode.value = "text";

  // 检查是否有未保存的更改
  if (hasUnsavedChanges.value) {
    modeSwitchWarning.value = "";
    showModeSwitchDialog.value = true;
    return;
  }

  // 如果当前是 Workflow 模式，需要转换为代码
  if (currentMode.value === "workflow" && workflowData.value) {
    performWorkflowToTextConversion();
  } else {
    currentMode.value = "text";
  }
}

/**
 * 切换到 Workflow 模式
 */
function switchToWorkflowMode() {
  if (currentMode.value === "workflow") return;

  pendingMode.value = "workflow";

  // 检查是否有未保存的更改
  if (hasUnsavedChanges.value) {
    modeSwitchWarning.value = "";
    showModeSwitchDialog.value = true;
    return;
  }

  // 检查 Skill 是否支持转换为 Workflow
  performTextToWorkflowConversion();
}

/**
 * 执行 Workflow 到文本的转换
 */
function performWorkflowToTextConversion() {
  if (!workflowData.value) {
    ElMessage.error("Workflow 数据为空");
    return;
  }

  try {
    const result = workflowToCode(workflowData.value);

    if (result.issues && result.issues.length > 0) {
      const errors = result.issues.filter((i) => i.type === "error");
      if (errors.length > 0) {
        ElMessage.error(`转换失败: ${errors[0].message}`);
        return;
      }

      // 显示警告
      const warnings = result.issues.filter((i) => i.type === "warning");
      if (warnings.length > 0) {
        ElMessage.warning(`转换成功，但有 ${warnings.length} 个警告`);
      }
    }

    // 更新文本内容
    markdownContent.value = result.metadata;
    scriptContent.value = result.script;

    currentMode.value = "text";
    ElMessage.success("已切换到文本模式");
  } catch (error: any) {
    ElMessage.error(`转换失败: ${error.message}`);
  }
}

/**
 * 执行文本到 Workflow 的转换
 */
function performTextToWorkflowConversion() {
  try {
    const result = codeToWorkflow(markdownContent.value, scriptContent.value);

    if (result.issues && result.issues.length > 0) {
      const errors = result.issues.filter((i) => i.type === "error");
      if (errors.length > 0) {
        modeSwitchWarning.value = errors[0].message;
        showModeSwitchDialog.value = true;
        return;
      }

      // 显示警告
      const warnings = result.issues.filter((i) => i.type === "warning");
      if (warnings.length > 0) {
        modeSwitchWarning.value = `转换成功，但有 ${warnings.length} 个警告。是否继续切换？`;
        showModeSwitchDialog.value = true;
        return;
      }
    }

    // 解析 Workflow 数据
    // 注意：codeToWorkflow 返回的是转换结果，需要从中提取 workflow
    // 这里需要重新解析，因为 codeToWorkflow 返回的是代码
    // 我们需要从原始代码中提取 workflow 数据

    // 检查 metadata 中是否有 workflow 标记
    const hasWorkflowSource =
      markdownContent.value.includes("workflow") ||
      markdownContent.value.includes("auto-generated");

    if (!hasWorkflowSource) {
      modeSwitchWarning.value =
        "此 Skill 由文本模式创建，无法转换为 Workflow。建议继续使用文本模式编辑。";
      showModeSwitchDialog.value = true;
      return;
    }

    // 尝试构建 Workflow 数据
    // 这里简化处理，实际应该从转换结果中提取
    workflowData.value = {
      nodes: [],
      edges: [],
      metadata: {
        version: "1.0",
        description: "",
      },
    };

    currentMode.value = "workflow";
    ElMessage.success("已切换到 Workflow 模式");
  } catch (error: any) {
    modeSwitchWarning.value = `转换失败: ${error.message}`;
    showModeSwitchDialog.value = true;
  }
}

/**
 * 取消模式切换
 */
function cancelModeSwitch() {
  showModeSwitchDialog.value = false;
  pendingMode.value = null;
  modeSwitchWarning.value = "";
}

/**
 * 确认模式切换
 */
function confirmModeSwitch() {
  showModeSwitchDialog.value = false;

  if (pendingMode.value === "text") {
    if (currentMode.value === "workflow" && workflowData.value) {
      performWorkflowToTextConversion();
    } else {
      currentMode.value = "text";
    }
  } else if (pendingMode.value === "workflow") {
    currentMode.value = "workflow";
  }

  pendingMode.value = null;
  modeSwitchWarning.value = "";
}

/**
 * 保存并切换模式
 */
async function saveAndSwitchMode() {
  await handleSave();
  showModeSwitchDialog.value = false;

  if (pendingMode.value) {
    if (pendingMode.value === "text") {
      switchToTextMode();
    } else {
      switchToWorkflowMode();
    }
  }
}

/**
 * 处理 Workflow 保存
 */
function handleWorkflowSave(workflow: WorkflowData) {
  workflowData.value = workflow;

  // 转换为代码
  const result = workflowToCode(workflow);
  markdownContent.value = result.metadata;
  scriptContent.value = result.script;

  // 触发保存
  handleSave();
}

/**
 * 处理 Workflow 变化
 */
function handleWorkflowChange(workflow: WorkflowData) {
  workflowData.value = workflow;

  // 自动保存草稿
  saveDraft();
}

/**
 * 保存草稿到 localStorage
 */
function saveDraft() {
  if (autoSaveDraftTimer) {
    clearTimeout(autoSaveDraftTimer);
  }

  autoSaveDraftTimer = window.setTimeout(() => {
    const draftKey = `${DRAFT_KEY_PREFIX}${props.skillId}`;
    const draft = {
      mode: currentMode.value,
      markdown: markdownContent.value,
      script: scriptContent.value,
      workflow: workflowData.value,
      timestamp: Date.now(),
    };

    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch (error) {
      console.error("保存草稿失败:", error);
    }
  }, 1000);
}

/**
 * 恢复草稿
 */
function restoreDraft() {
  const draftKey = `${DRAFT_KEY_PREFIX}${props.skillId}`;

  try {
    const draftStr = localStorage.getItem(draftKey);
    if (draftStr) {
      const draft = JSON.parse(draftStr);

      // 检查草稿是否比当前内容新
      const draftAge = Date.now() - draft.timestamp;
      if (draftAge < 24 * 60 * 60 * 1000) {
        // 24小时内的草稿
        // 询问用户是否恢复
        if (confirm("检测到未保存的草稿，是否恢复？")) {
          currentMode.value = draft.mode;
          markdownContent.value = draft.markdown;
          scriptContent.value = draft.script;
          workflowData.value = draft.workflow;

          ElMessage.success("已恢复草稿");
        }
      }
    }
  } catch (error) {
    console.error("恢复草稿失败:", error);
  }
}

/**
 * 清除草稿
 */
function clearDraft() {
  const draftKey = `${DRAFT_KEY_PREFIX}${props.skillId}`;
  try {
    localStorage.removeItem(draftKey);
  } catch (error) {
    console.error("清除草稿失败:", error);
  }
}

/**
 * 组件属性
 */
interface Props {
  skillId: string;
  skillName: string;
  initialMarkdown: string;
  initialScript: string;
  theme?: "vs" | "vs-dark" | "hc-black";
}

const props = withDefaults(defineProps<Props>(), {
  theme: "vs-dark",
});

/**
 * 组件事件
 */
interface Emits {
  (e: "save", data: { metadata: string; script: string }): void;
  (e: "close"): void;
}

const emit = defineEmits<Emits>();

// 编辑器引用
const markdownEditor = ref<InstanceType<typeof MonacoEditor> | null>(null);
const scriptEditor = ref<InstanceType<typeof MonacoEditor> | null>(null);

// 编辑器内容
const markdownContent = ref(props.initialMarkdown);
const scriptContent = ref(props.initialScript);

// 原始内容（用于检测变更）
const originalMarkdown = ref(props.initialMarkdown);
const originalScript = ref(props.initialScript);

// 编辑器状态
const saving = ref(false);
const showLeaveDialog = ref(false);
const editorTheme = ref(props.theme);

// 面板宽度（百分比）
const leftPanelWidth = ref(50);
const isResizing = ref(false);

// 撤销/重做状态
const canUndo = ref(false);
const canRedo = ref(false);

// 验证状态
const validating = ref(false);
const validationResult = ref<ValidationResult | null>(null);
let validationDebounceTimer: number | null = null;

/**
 * 是否有未保存的更改
 */
const hasUnsavedChanges = computed(() => {
  return (
    markdownContent.value !== originalMarkdown.value ||
    scriptContent.value !== originalScript.value
  );
});

/**
 * 处理 Markdown 内容变化
 */
function handleMarkdownChange() {
  updateUndoRedoState();
  scheduleValidation();
  scheduleFormatValidation(); // 添加格式校验
  saveDraft();
}

/**
 * 处理脚本内容变化
 */
function handleScriptChange() {
  updateUndoRedoState();
  scheduleValidation();
  saveDraft();
}

/**
 * 安排验证（防抖）
 */
function scheduleValidation() {
  if (validationDebounceTimer) {
    clearTimeout(validationDebounceTimer);
  }

  validationDebounceTimer = window.setTimeout(() => {
    performValidation();
  }, 500);
}

/**
 * 执行验证
 */
async function performValidation() {
  validating.value = true;

  try {
    const result = await validateSkill({
      metadata: markdownContent.value,
      script: scriptContent.value,
    });

    validationResult.value = result;
  } catch (error) {
    console.error("验证失败:", error);
    validationResult.value = null;
  } finally {
    validating.value = false;
  }
}

/**
 * 安排格式校验（防抖 300ms）
 */
function scheduleFormatValidation() {
  if (formatValidationDebounceTimer) {
    clearTimeout(formatValidationDebounceTimer);
  }

  formatValidationDebounceTimer = window.setTimeout(() => {
    performFormatValidation();
  }, 300);
}

/**
 * 执行格式校验
 */
function performFormatValidation() {
  formatValidating.value = true;

  try {
    // 校验 YAML 格式
    const result = validateWorkflowFormat(markdownContent.value);
    formatValidationResult.value = result;

    // 将校验结果标记到 Monaco Editor
    updateMonacoMarkers(result);

    // 执行兼容性检测
    const compatResult = detectCompatibility(
      markdownContent.value,
      scriptContent.value,
    );
    compatibilityStatus.value = compatResult.status;

    console.log("格式校验完成", {
      valid: result.valid,
      errorCount: result.errors.length,
      warningCount: result.warnings.length,
      compatibilityStatus: compatResult.status,
    });
  } catch (error: any) {
    console.error("格式校验失败:", error);
    formatValidationResult.value = null;
    compatibilityStatus.value = "legacy";
  } finally {
    formatValidating.value = false;
  }
}

/**
 * 更新 Monaco Editor 的 markers（错误和警告标记）
 */
function updateMonacoMarkers(result: FormatValidationResult) {
  const editor = markdownEditor.value?.getEditor();
  const monaco = markdownEditor.value?.getMonaco();

  if (!editor || !monaco) {
    return;
  }

  const model = editor.getModel();
  if (!model) {
    return;
  }

  // 清除旧的 markers
  monaco.editor.setModelMarkers(model, "workflow-format", []);

  // 创建新的 markers
  const markers: any[] = [];

  // 添加错误标记（红色波浪线）
  result.errors.forEach((error) => {
    const marker = {
      severity: monaco.MarkerSeverity.Error,
      message: error.message,
      startLineNumber: error.line || 1,
      startColumn: error.column || 1,
      endLineNumber: error.line || 1,
      endColumn: error.column ? error.column + 10 : 100,
    };
    markers.push(marker);
  });

  // 添加警告标记（黄色波浪线）
  result.warnings.forEach((warning) => {
    const marker = {
      severity: monaco.MarkerSeverity.Warning,
      message: warning.message,
      startLineNumber: warning.line || 1,
      startColumn: 1,
      endLineNumber: warning.line || 1,
      endColumn: 100,
    };
    markers.push(marker);
  });

  // 设置 markers
  monaco.editor.setModelMarkers(model, "workflow-format", markers);

  console.log("Monaco markers 已更新", {
    markerCount: markers.length,
    errors: result.errors.length,
    warnings: result.warnings.length,
  });
}

/**
 * 应用单个修复
 */
function applySingleFix(fixIndex: number) {
  try {
    const fixedContent = applyFix(markdownContent.value, fixIndex);
    markdownContent.value = fixedContent;

    // 关闭预览面板
    showFixPreview.value = false;

    // 重新校验
    performFormatValidation();

    ElMessage.success("修复已应用");
  } catch (error: any) {
    console.error("应用修复失败:", error);
    ElMessage.error(`应用修复失败: ${error.message}`);
  }
}

/**
 * 应用所有修复（从状态栏按钮）
 */
function applyAllFixes() {
  try {
    const fixedContent = applyFix(markdownContent.value, -1);
    markdownContent.value = fixedContent;

    // 重新校验
    performFormatValidation();

    ElMessage.success("所有修复已应用");
  } catch (error: any) {
    console.error("应用修复失败:", error);
    ElMessage.error(`应用修复失败: ${error.message}`);
  }
}

/**
 * 应用所有修复（从预览面板）
 */
function applyAllFixesFromPreview() {
  applyAllFixes();
  showFixPreview.value = false;
}

/**
 * 处理错误点击
 */
function handleErrorClick(error: ValidationError) {
  // 如果错误有行号，跳转到对应位置
  if (error.line) {
    const editor =
      error.field === "script" ? scriptEditor.value : markdownEditor.value;
    const monacoEditor = editor?.getEditor();

    if (monacoEditor) {
      monacoEditor.revealLineInCenter(error.line);
      monacoEditor.setPosition({ lineNumber: error.line, column: 1 });
      monacoEditor.focus();
    }
  }
}

/**
 * 更新撤销/重做状态
 */
function updateUndoRedoState() {
  const mdEditor = markdownEditor.value?.getEditor();
  const tsEditor = scriptEditor.value?.getEditor();

  if (mdEditor) {
    const model = mdEditor.getModel();
    if (model) {
      canUndo.value = model.canUndo();
      canRedo.value = model.canRedo();
    }
  }

  if (tsEditor) {
    const model = tsEditor.getModel();
    if (model) {
      canUndo.value = canUndo.value || model.canUndo();
      canRedo.value = canRedo.value || model.canRedo();
    }
  }
}

/**
 * 处理格式化
 */
async function handleFormat() {
  const activeEditor = document.activeElement?.closest(".editor-panel");

  if (
    activeEditor?.querySelector(".monaco-editor-container") ===
    markdownEditor.value?.$el
  ) {
    await markdownEditor.value?.format();
  } else {
    await scriptEditor.value?.format();
  }
}

/**
 * 处理撤销
 */
function handleUndo() {
  const mdEditor = markdownEditor.value?.getEditor();
  const tsEditor = scriptEditor.value?.getEditor();

  // 获取当前焦点的编辑器
  const activeEditor = document.activeElement?.closest(".editor-panel");

  if (
    activeEditor?.querySelector(".monaco-editor-container") ===
    markdownEditor.value?.$el
  ) {
    mdEditor?.trigger("keyboard", "undo", null);
  } else {
    tsEditor?.trigger("keyboard", "undo", null);
  }

  updateUndoRedoState();
}

/**
 * 处理重做
 */
function handleRedo() {
  const mdEditor = markdownEditor.value?.getEditor();
  const tsEditor = scriptEditor.value?.getEditor();

  // 获取当前焦点的编辑器
  const activeEditor = document.activeElement?.closest(".editor-panel");

  if (
    activeEditor?.querySelector(".monaco-editor-container") ===
    markdownEditor.value?.$el
  ) {
    mdEditor?.trigger("keyboard", "redo", null);
  } else {
    tsEditor?.trigger("keyboard", "redo", null);
  }

  updateUndoRedoState();
}

/**
 * 处理保存
 */
async function handleSave() {
  if (!hasUnsavedChanges.value || saving.value) return;

  // 如果是 Workflow 模式，先转换为代码
  if (currentMode.value === "workflow" && workflowData.value) {
    const result = workflowToCode(workflowData.value);
    markdownContent.value = result.metadata;
    scriptContent.value = result.script;
  }

  // 保存前验证
  if (!validationResult.value || !validationResult.value.valid) {
    validating.value = true;
    await performValidation();
    validating.value = false;

    if (!validationResult.value || !validationResult.value.valid) {
      ElMessage.error("验证失败，无法保存。请修复错误后重试。");
      return;
    }
  }

  saving.value = true;
  try {
    emit("save", {
      metadata: markdownContent.value,
      script: scriptContent.value,
      workflow: workflowData.value || undefined,
    });

    // 更新原始内容
    originalMarkdown.value = markdownContent.value;
    originalScript.value = scriptContent.value;
    originalWorkflow.value = workflowData.value;

    // 清除草稿
    clearDraft();

    ElMessage.success("保存成功");
  } catch (error) {
    console.error("保存失败:", error);
    ElMessage.error("保存失败");
  } finally {
    saving.value = false;
  }
}

/**
 * 处理关闭
 */
function handleClose() {
  if (hasUnsavedChanges.value) {
    showLeaveDialog.value = true;
  } else {
    emit("close");
  }
}

/**
 * 取消离开
 */
function cancelLeave() {
  showLeaveDialog.value = false;
}

/**
 * 不保存直接离开
 */
function leaveWithoutSave() {
  showLeaveDialog.value = false;
  emit("close");
}

/**
 * 保存并离开
 */
async function saveAndLeave() {
  await handleSave();
  showLeaveDialog.value = false;
  emit("close");
}

/**
 * 开始调整面板大小
 */
function startResize(event: MouseEvent) {
  isResizing.value = true;
  const startX = event.clientX;
  const startWidth = leftPanelWidth.value;
  const containerWidth =
    (event.target as HTMLElement).parentElement?.offsetWidth || 1;

  function onMouseMove(e: MouseEvent) {
    if (!isResizing.value) return;

    const deltaX = e.clientX - startX;
    const deltaPercent = (deltaX / containerWidth) * 100;
    const newWidth = Math.max(20, Math.min(80, startWidth + deltaPercent));

    leftPanelWidth.value = newWidth;
  }

  function onMouseUp() {
    isResizing.value = false;
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
  }

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onMouseUp);
}

/**
 * 监听主题变化
 */
watch(
  () => props.theme,
  (newTheme) => {
    editorTheme.value = newTheme;
  },
);

/**
 * 监听浏览器关闭/刷新
 */
function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (hasUnsavedChanges.value) {
    event.preventDefault();
    event.returnValue = "";
  }
}

onMounted(async () => {
  window.addEventListener("beforeunload", handleBeforeUnload);

  // 等待 Monaco Editor 初始化
  await new Promise((resolve) => setTimeout(resolve, 100));

  // 注册工作流补全和片段（仅在编辑 SKILL.md 时激活）
  const mdEditor = markdownEditor.value?.getEditor();
  const monacoInstance = markdownEditor.value?.getMonaco();

  if (mdEditor && monacoInstance) {
    // 注册补全提供器
    registerWorkflowCompletionProvider(monacoInstance);

    // 注册代码片段
    registerWorkflowSnippets(monacoInstance);
  }

  // 初始验证
  performValidation();
  // 初始格式校验和兼容性检测
  performFormatValidation();
  // 尝试恢复草稿
  restoreDraft();
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
  // 清理防抖定时器
  if (validationDebounceTimer) {
    clearTimeout(validationDebounceTimer);
  }
  // 清理格式校验定时器
  if (formatValidationDebounceTimer) {
    clearTimeout(formatValidationDebounceTimer);
  }
  // 清理自动保存定时器
  if (autoSaveDraftTimer) {
    clearTimeout(autoSaveDraftTimer);
  }
});
</script>

<style scoped>
.skill-editor {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
}

/* 工具栏 */
.editor-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  gap: 1rem;
  flex-wrap: wrap;
}

/* 模式切换 */
.mode-switch {
  display: flex;
  background: var(--bg-tertiary);
  border-radius: 8px;
  padding: 4px;
  gap: 4px;
}

.mode-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.mode-btn:hover {
  background: var(--bg-primary);
  color: var(--text-primary);
}

.mode-btn.active {
  background: var(--accent-blue);
  color: white;
  box-shadow: 0 2px 4px rgba(59, 130, 246, 0.3);
}

.toolbar-divider {
  width: 1px;
  height: 32px;
  background: var(--border);
}

/* 验证区域 */
.validation-section {
  padding: 0 1.5rem 1rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}

/* 格式校验状态栏 */
.format-validation-status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1.5rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  font-size: 0.875rem;
}

.status-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.status-right {
  display: flex;
  align-items: center;
  gap: 1rem;
}

/* 兼容性状态 */
.compatibility-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.75rem;
  border-radius: 6px;
  font-weight: 600;
  transition: all 0.2s;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

/* 已支持 - 绿色 */
.compatibility-status.status-supported {
  background: rgba(34, 197, 94, 0.1);
  color: #22c55e;
}

.compatibility-status.status-supported .status-dot {
  background: #22c55e;
  box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2);
}

/* 可转换 - 黄色 */
.compatibility-status.status-convertible {
  background: rgba(234, 179, 8, 0.1);
  color: #eab308;
}

.compatibility-status.status-convertible .status-dot {
  background: #eab308;
  box-shadow: 0 0 0 2px rgba(234, 179, 8, 0.2);
}

/* 需手动适配 - 灰色 */
.compatibility-status.status-manual {
  background: rgba(107, 114, 128, 0.1);
  color: #6b7280;
}

.compatibility-status.status-manual .status-dot {
  background: #6b7280;
  box-shadow: 0 0 0 2px rgba(107, 114, 128, 0.2);
}

/* 旧格式 - 灰色 */
.compatibility-status.status-legacy {
  background: rgba(107, 114, 128, 0.1);
  color: #6b7280;
}

.compatibility-status.status-legacy .status-dot {
  background: #6b7280;
  box-shadow: 0 0 0 2px rgba(107, 114, 128, 0.2);
}

/* 校验加载状态 */
.validation-loading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-secondary);
}

.loading-spinner {
  width: 14px;
  height: 14px;
  border: 2px solid var(--border);
  border-top-color: var(--accent-blue);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 校验问题 */
.validation-issues {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.error-count,
.warning-count {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-weight: 600;
}

.error-count {
  color: #ef4444;
}

.warning-count {
  color: #f59e0b;
}

/* 校验成功 */
.validation-success {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #22c55e;
  font-weight: 600;
}

.success-icon {
  font-size: 1rem;
  font-weight: bold;
}

/* 快速修复按钮 */
.quick-fix-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-left: 1rem;
  padding-left: 1rem;
  border-left: 1px solid var(--border);
}

.btn-quick-fix,
.btn-fix-all {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-quick-fix {
  background: rgba(59, 130, 246, 0.1);
  color: #3b82f6;
  border-color: rgba(59, 130, 246, 0.3);
}

.btn-quick-fix:hover {
  background: #3b82f6;
  color: white;
  border-color: #3b82f6;
}

.btn-fix-all {
  background: rgba(34, 197, 94, 0.1);
  color: #22c55e;
  border-color: rgba(34, 197, 94, 0.3);
}

.btn-fix-all:hover {
  background: #22c55e;
  color: white;
  border-color: #22c55e;
}

.fix-icon {
  font-size: 1rem;
}

/* 修复预览对话框 */
.fix-preview-dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  width: 100%;
  max-width: 800px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.fix-preview-dialog .dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.fix-preview-dialog .dialog-header h2 {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
  font-size: 1.25rem;
  color: var(--text-primary);
}

.btn-close {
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

.btn-close:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.fix-preview-body {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
}

.fix-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.fix-item {
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1rem;
  transition: all 0.2s;
}

.fix-item:hover {
  border-color: var(--accent-blue);
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.1);
}

.fix-item-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 0.75rem;
}

.fix-item-title {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  flex: 1;
}

.fix-number {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: var(--accent-blue);
  color: white;
  border-radius: 50%;
  font-size: 0.75rem;
  font-weight: 700;
  flex-shrink: 0;
}

.fix-description {
  color: var(--text-primary);
  font-weight: 600;
  line-height: 1.5;
}

.btn-apply-fix {
  padding: 0.375rem 0.875rem;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}

.btn-apply-fix:hover {
  background: #4a8fd9;
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
}

.fix-item-error {
  display: flex;
  gap: 0.5rem;
  padding: 0.75rem;
  background: rgba(239, 68, 68, 0.05);
  border-left: 3px solid #ef4444;
  border-radius: 4px;
  margin-bottom: 0.75rem;
  font-size: 0.875rem;
}

.error-label {
  color: #ef4444;
  font-weight: 600;
  flex-shrink: 0;
}

.error-message {
  color: var(--text-secondary);
  line-height: 1.5;
}

.fix-diff {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-family: "Monaco", "Menlo", "Ubuntu Mono", monospace;
  font-size: 0.8125rem;
}

.diff-old,
.diff-new {
  display: flex;
  flex-direction: column;
  border-radius: 6px;
  overflow: hidden;
}

.diff-label {
  padding: 0.375rem 0.75rem;
  font-weight: 600;
  font-size: 0.75rem;
  letter-spacing: 0.025em;
}

.diff-old .diff-label {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.diff-new .diff-label {
  background: rgba(34, 197, 94, 0.1);
  color: #22c55e;
}

.diff-old pre,
.diff-new pre {
  margin: 0;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  overflow-x: auto;
  line-height: 1.5;
}

.diff-old pre {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.05);
}

.diff-new pre {
  color: #22c55e;
  background: rgba(34, 197, 94, 0.05);
}

.no-fixes {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 3rem;
  color: var(--text-secondary);
  text-align: center;
}

.no-fixes p {
  margin: 0;
  font-size: 0.875rem;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.editor-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.unsaved-indicator {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.75rem;
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.btn-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-action:hover:not(:disabled) {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-action:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-action.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-action.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
}

/* 编辑器面板 */
.editor-panels {
  flex: 1;
  display: flex;
  overflow: hidden;
}

/* Workflow 容器 */
.workflow-container {
  flex: 1;
  overflow: hidden;
  background: var(--bg-primary);
}

.editor-panel {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
}

.panel-language {
  margin-left: auto;
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.panel-content {
  flex: 1;
  overflow: hidden;
}

/* 分隔条 */
.panel-divider {
  width: 8px;
  background: var(--bg-secondary);
  border-left: 1px solid var(--border);
  border-right: 1px solid var(--border);
  cursor: col-resize;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}

.panel-divider:hover {
  background: var(--accent-blue);
}

.divider-handle {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-tertiary);
}

.panel-divider:hover .divider-handle {
  color: white;
}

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
}

.dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  width: 100%;
  max-width: 500px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.dialog-header {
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

.dialog-body {
  padding: 1.5rem;
}

.dialog-body p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.6;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

.btn-secondary,
.btn-danger {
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

.btn-secondary:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-danger {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  border-color: rgba(239, 68, 68, 0.3);
}

.btn-danger:hover {
  background: #ef4444;
  color: white;
  border-color: #ef4444;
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
