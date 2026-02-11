<template>
  <div class="skill-editor-view">
    <!-- 顶部工具栏 -->
    <div class="editor-toolbar">
      <div class="toolbar-left">
        <button @click="goBack" class="btn-icon">
          <ArrowLeft :size="20" />
        </button>

        <div class="skill-info">
          <h1 class="skill-title">
            {{ skillDetail?.metadata.name || "加载中..." }}
          </h1>
          <span class="skill-id">{{ skillId }}</span>
        </div>

        <!-- 编辑模式切换 -->
        <div class="mode-switcher">
          <button
            @click="switchMode('text-editor')"
            :class="['mode-btn', { active: editMode === 'text-editor' }]"
            title="文本编辑器"
          >
            <Code :size="16" />
            <span>文本编辑</span>
          </button>
          <button
            @click="switchMode('workflow')"
            :class="['mode-btn', { active: editMode === 'workflow' }]"
            title="工作流设计器"
          >
            <Workflow :size="16" />
            <span>工作流</span>
          </button>
        </div>
      </div>

      <div class="toolbar-right">
        <button @click="showTestPanel = true" class="btn-action">
          <Play :size="18" />
          <span>测试</span>
        </button>

        <button
          @click="saveSkill"
          :disabled="saving"
          class="btn-action btn-primary"
        >
          <Save :size="18" />
          <span>{{ saving ? "保存中..." : "保存" }}</span>
        </button>
      </div>
    </div>

    <!-- 编辑器内容区 -->
    <div class="editor-content">
      <!-- 工作流设计器模式 -->
      <div v-if="editMode === 'workflow'" class="workflow-container">
        <WorkflowDesigner
          v-if="workflowData && workflowReady"
          :key="workflowKey"
          :workflow="workflowData"
          :skill-id="skillId"
          @save="handleWorkflowSave"
        />
        <div v-else class="workflow-loading">
          <p>正在加载工作流...</p>
        </div>
      </div>

      <!-- 文本编辑器模式 -->
      <div v-else class="text-editor-container">
        <!-- 左侧文件列表 -->
        <div class="file-sidebar">
          <div class="sidebar-header">
            <h3>文件</h3>
            <button @click="showAddFileDialog = true" class="btn-icon-small">
              <Plus :size="16" />
            </button>
          </div>

          <div class="file-list">
            <!-- SKILL.md 文件 -->
            <div
              :class="['file-item', { active: currentFile === 'SKILL.md' }]"
              @click="openFile('SKILL.md')"
            >
              <FileText :size="16" class="file-icon" />
              <span class="file-name">SKILL.md</span>
              <span
                v-if="isFileModified('SKILL.md')"
                class="file-modified-indicator"
                title="未保存"
              >
                ●
              </span>
              <span class="file-badge">文档</span>
            </div>

            <!-- 脚本文件 -->
            <div
              v-for="script in scriptFiles"
              :key="script.path"
              :class="['file-item', { active: currentFile === script.path }]"
              @click="openFile(script.path)"
            >
              <Code :size="16" class="file-icon" />
              <span class="file-name">{{ script.name }}</span>
              <span
                v-if="isFileModified(script.path)"
                class="file-modified-indicator"
                title="未保存"
              >
                ●
              </span>
              <button
                v-if="script.path !== 'scripts/process.ts'"
                @click.stop="deleteFile(script.path)"
                class="btn-delete"
              >
                <X :size="14" />
              </button>
            </div>

            <!-- 示例文件 -->
            <div v-if="exampleFiles.length > 0" class="file-section">
              <div class="section-title">示例</div>
              <div
                v-for="example in exampleFiles"
                :key="example.path"
                :class="['file-item', { active: currentFile === example.path }]"
                @click="openFile(example.path)"
              >
                <FileCode :size="16" class="file-icon" />
                <span class="file-name">{{ example.name }}</span>
                <span
                  v-if="isFileModified(example.path)"
                  class="file-modified-indicator"
                  title="未保存"
                >
                  ●
                </span>
                <button
                  @click.stop="deleteFile(example.path)"
                  class="btn-delete"
                >
                  <X :size="14" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧编辑器 -->
        <div class="editor-main">
          <!-- 兼容性状态栏 -->
          <div v-if="compatibilityResult && editMode === 'text-editor'" class="compatibility-status-bar">
            <div class="status-left">
              <el-tag
                :type="getCompatibilityStatusType(compatibilityResult.status)"
                size="small"
                effect="dark"
              >
                ● {{ getCompatibilityStatusText(compatibilityResult.status) }}
              </el-tag>
            </div>

            <div class="status-right">
              <!-- 可转换状态：显示一键转换按钮 -->
              <button
                v-if="compatibilityResult.status === 'convertible'"
                @click="convertToWorkflow"
                class="btn-convert"
              >
                <Workflow :size="16" />
                <span>一键转换为工作流格式</span>
              </button>

              <!-- 需手动适配状态：显示原因列表 -->
              <div
                v-if="compatibilityResult.status === 'manual' && compatibilityResult.reasons && compatibilityResult.reasons.length > 0"
                class="manual-reasons"
              >
                <span class="reasons-label">需手动适配原因：</span>
                <el-popover
                  placement="bottom"
                  :width="400"
                  trigger="hover"
                >
                  <template #reference>
                    <el-tag type="info" size="small">
                      {{ compatibilityResult.reasons.length }} 个问题
                    </el-tag>
                  </template>
                  <div class="reasons-list">
                    <div
                      v-for="(reason, index) in compatibilityResult.reasons"
                      :key="index"
                      class="reason-item"
                    >
                      <span class="reason-index">{{ index + 1 }}.</span>
                      <span class="reason-text">{{ reason }}</span>
                    </div>
                  </div>
                </el-popover>
              </div>
            </div>
          </div>

          <div v-if="!currentFile" class="editor-empty">
            <FileText :size="48" />
            <p>选择一个文件开始编辑</p>
          </div>

          <div v-else class="editor-container">
            <!-- 文件标签栏 -->
            <div class="file-tabs">
              <div class="tab-item active">
                <component :is="getFileIcon(currentFile)" :size="16" />
                <span>{{ getFileName(currentFile) }}</span>
              </div>

              <!-- Markdown 模式切换（仅对 SKILL.md 显示） -->
              <div
                v-if="currentFile === 'SKILL.md'"
                class="markdown-mode-switcher"
              >
                <button
                  @click="markdownMode = 'source'"
                  :class="[
                    'mode-toggle-btn',
                    { active: markdownMode === 'source' },
                  ]"
                  title="源码模式"
                >
                  <Code :size="14" />
                  <span>源码</span>
                </button>
                <button
                  @click="markdownMode = 'preview'"
                  :class="[
                    'mode-toggle-btn',
                    { active: markdownMode === 'preview' },
                  ]"
                  title="预览模式"
                >
                  <Eye :size="14" />
                  <span>预览</span>
                </button>
              </div>
            </div>

            <!-- Markdown 工具条（仅在源码模式且编辑 SKILL.md 时显示） -->
            <div
              v-if="currentFile === 'SKILL.md' && markdownMode === 'source'"
              class="markdown-toolbar"
            >
              <button
                @click="insertMarkdown('heading')"
                class="toolbar-btn"
                title="标题"
              >
                <span class="toolbar-text">H</span>
              </button>
              <button
                @click="insertMarkdown('bold')"
                class="toolbar-btn"
                title="粗体"
              >
                <Bold :size="16" />
              </button>
              <button
                @click="insertMarkdown('italic')"
                class="toolbar-btn"
                title="斜体"
              >
                <Italic :size="16" />
              </button>
              <button
                @click="insertMarkdown('strikethrough')"
                class="toolbar-btn"
                title="删除线"
              >
                <Strikethrough :size="16" />
              </button>
              <div class="toolbar-divider"></div>
              <button
                @click="insertMarkdown('ul')"
                class="toolbar-btn"
                title="无序列表"
              >
                <List :size="16" />
              </button>
              <button
                @click="insertMarkdown('ol')"
                class="toolbar-btn"
                title="有序列表"
              >
                <ListOrdered :size="16" />
              </button>
              <button
                @click="insertMarkdown('checkbox')"
                class="toolbar-btn"
                title="任务列表"
              >
                <CheckSquare :size="16" />
              </button>
              <div class="toolbar-divider"></div>
              <button
                @click="insertMarkdown('table')"
                class="toolbar-btn"
                title="表格"
              >
                <Table :size="16" />
              </button>
              <button
                @click="insertMarkdown('link')"
                class="toolbar-btn"
                title="链接"
              >
                <Link :size="16" />
              </button>
              <button
                @click="insertMarkdown('image')"
                class="toolbar-btn"
                title="图片"
              >
                <Image :size="16" />
              </button>
              <button
                @click="insertMarkdown('code')"
                class="toolbar-btn"
                title="代码块"
              >
                <Code :size="16" />
              </button>
              <button
                @click="insertMarkdown('quote')"
                class="toolbar-btn"
                title="引用"
              >
                <Quote :size="16" />
              </button>
              <div class="toolbar-divider"></div>
              <button @click="editorUndo()" class="toolbar-btn" title="撤销">
                <Undo :size="16" />
              </button>
              <button @click="editorRedo()" class="toolbar-btn" title="重做">
                <Redo :size="16" />
              </button>
            </div>

            <!-- Monaco 编辑器（源码模式） -->
            <div
              v-show="markdownMode === 'source'"
              ref="monacoEditorRef"
              class="monaco-editor"
            ></div>

            <!-- Markdown 预览（预览模式） -->
            <div
              v-if="currentFile === 'SKILL.md' && markdownMode === 'preview'"
              class="markdown-preview"
              v-html="markdownPreviewHtml"
            ></div>
          </div>
        </div>
        <!-- end text-editor-container -->
      </div>
    </div>

    <!-- 添加文件对话框 -->
    <el-dialog v-model="showAddFileDialog" title="添加文件" width="500px">
      <el-form :model="newFileForm" label-width="100px">
        <el-form-item label="文件类型">
          <el-radio-group v-model="newFileForm.type">
            <el-radio value="script">脚本文件</el-radio>
            <el-radio value="example">示例文件</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="文件名">
          <el-input
            v-model="newFileForm.name"
            placeholder="例如: helper.ts 或 example1.json"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="showAddFileDialog = false">取消</el-button>
        <el-button type="primary" @click="addNewFile">确定</el-button>
      </template>
    </el-dialog>

    <!-- 测试面板 -->
    <el-drawer
      v-model="showTestPanel"
      title="测试技能"
      direction="rtl"
      :size="testPanelWidth"
      :with-header="true"
    >
      <template #header>
        <div class="test-panel-header">
          <h3>测试技能</h3>
          <div class="resize-handle" @mousedown="startResize"></div>
        </div>
      </template>
      <SkillTestPanel
        v-if="skillDetail"
        :skill-id="skillId"
        :skill-detail="skillDetail"
      />
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from "element-plus";
import {
  ArrowLeft,
  Bold,
  CheckSquare,
  Code,
  Eye,
  FileCode,
  FileText,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  Play,
  Plus,
  Quote,
  Redo,
  Save,
  Strikethrough,
  Table,
  Undo,
  Workflow,
  X,
} from "lucide-vue-next";
import { marked } from "marked";
import * as monaco from "monaco-editor";
import { computed, h, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { getSkillDetail, updateSkill } from "../api/skills";
import SkillTestPanel from "../components/SkillTestPanel.vue";
import WorkflowDesigner from "../components/WorkflowDesigner.vue";
import type { SkillDetail } from "../types/skill";
import type { WorkflowData } from "../types/workflow";
import { codeToWorkflow, workflowToCode } from "../utils/workflow-converter";
import { detectCompatibility, getCompatibilityStatusText, getCompatibilityStatusType } from "../utils/compatibility-detector";
import type { CompatibilityResult } from "../types/workflow-dsl";
import { parseWorkflowDSL } from "../utils/workflow-dsl-parser";
import { saveDraft, loadDraft, clearDraft, cleanupExpiredDrafts } from "../utils/mode-switcher";

/**
 * 配置 Monaco Editor 环境
 * 禁用 Web Worker 以避免在 Vite 开发环境中的加载问题
 */
(self as any).MonacoEnvironment = {
  getWorker(_: any, label: string) {
    // 对于所有语言，都返回一个假的 Worker 对象
    // 这样可以避免 Monaco 尝试创建真实的 Web Worker
    return {
      postMessage: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      terminate: () => {},
      dispatchEvent: () => true,
    } as any;
  },
};

/**
 * 路由和状态
 */
const route = useRoute();
const router = useRouter();

const skillId = ref(route.params.id as string);
const skillDetail = ref<SkillDetail | null>(null);
const loading = ref(false);
const saving = ref(false);
const showTestPanel = ref(false);
const showAddFileDialog = ref(false);
const testPanelWidth = ref("500px");
const isResizing = ref(false);

/**
 * Markdown 编辑模式：source（源码）或 preview（预览）
 */
const markdownMode = ref<"source" | "preview">("source");

/**
 * 编辑模式：text-editor 或 workflow
 */
const editMode = ref<"text-editor" | "workflow">(
  (route.query.mode as string) === "workflow" ? "workflow" : "text-editor",
);

/**
 * 工作流数据
 */
const workflowData = ref<WorkflowData | null>(null);
const workflowModified = ref(false);
const workflowReady = ref(false);
const workflowKey = ref(0);

/**
 * 兼容性检测结果
 */
const compatibilityResult = ref<CompatibilityResult | null>(null);

/**
 * 自动保存定时器
 */
let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
const AUTO_SAVE_DELAY = 3000; // 3秒后自动保存

/**
 * 草稿恢复提示
 */
const showDraftRecovery = ref(false);
const draftRecoveryMode = ref<'text' | 'workflow' | null>(null);

/**
 * 文件相关状态
 */
interface FileContent {
  path: string;
  content: string;
  modified: boolean;
}

const currentFile = ref<string>("");
const fileContents = ref<Map<string, FileContent>>(new Map());

/**
 * 新文件表单
 */
const newFileForm = ref({
  type: "script" as "script" | "example",
  name: "",
});

/**
 * Monaco Editor 实例
 */
const monacoEditorRef = ref<HTMLElement | null>(null);
let editorInstance: monaco.editor.IStandaloneCodeEditor | null = null;
let isSettingContent = false; // 标志：是否正在程序设置内容

/**
 * 计算属性：脚本文件列表
 */
const scriptFiles = computed(() => {
  if (!skillDetail.value) return [];

  const files: Array<{ name: string; path: string }> = [];

  // 从 scriptFiles 获取所有脚本文件
  if (
    skillDetail.value.scriptFiles &&
    skillDetail.value.scriptFiles.length > 0
  ) {
    for (const scriptFile of skillDetail.value.scriptFiles) {
      files.push({
        name: scriptFile.name,
        path: scriptFile.path,
      });
    }
  } else {
    // 兼容旧版本：如果没有 scriptFiles，默认显示 process.ts
    files.push({
      name: "process.ts",
      path: "scripts/process.ts",
    });
  }

  // 按文件名排序，确保 process.ts 在最前面
  files.sort((a, b) => {
    if (a.name === "process.ts") return -1;
    if (b.name === "process.ts") return 1;
    return a.name.localeCompare(b.name);
  });

  return files;
});

/**
 * 计算属性：示例文件列表
 */
const exampleFiles = computed(() => {
  if (!skillDetail.value) return [];

  const files: Array<{ name: string; path: string }> = [];

  // 从 exampleFiles 获取所有示例文件
  if (
    skillDetail.value.exampleFiles &&
    skillDetail.value.exampleFiles.length > 0
  ) {
    for (const exampleFile of skillDetail.value.exampleFiles) {
      files.push({
        name: exampleFile.name,
        path: exampleFile.path,
      });
    }
  }

  return files;
});

/**
 * 计算属性：Markdown 预览 HTML
 */
const markdownPreviewHtml = computed(() => {
  if (currentFile.value !== "SKILL.md") return "";

  const fileContent = fileContents.value.get("SKILL.md");
  if (!fileContent) return "";

  try {
    // 使用 marked 将 Markdown 转换为 HTML
    return marked.parse(fileContent.content);
  } catch (error) {
    console.error("Markdown 解析错误:", error);
    return "<p>Markdown 解析失败</p>";
  }
});

/**
 * 加载技能详情
 */
async function loadSkillDetail() {
  loading.value = true;
  try {
    skillDetail.value = await getSkillDetail(skillId.value);

    // 初始化文件内容
    initializeFileContents();

    // 检查是否有草稿需要恢复
    await checkAndOfferDraftRecovery();

    // 如果是工作流模式，尝试从代码转换为工作流
    if (editMode.value === "workflow") {
      try {
        // 重置工作流状态
        workflowReady.value = false;
        workflowData.value = null;

        await convertTextToWorkflow();
      } catch (error: any) {
        ElMessage.warning(
          `无法加载为工作流模式: ${error.message}，切换到文本模式`,
        );
        editMode.value = "text-editor";
        workflowReady.value = false;
      }
    }

    // 如果是文本模式，默认打开 SKILL.md
    if (editMode.value === "text-editor") {
      openFile("SKILL.md");
    }
  } catch (error: any) {
    ElMessage.error("加载技能详情失败: " + error.message);
  } finally {
    loading.value = false;
  }
}

/**
 * 检查并提供草稿恢复选项
 */
async function checkAndOfferDraftRecovery() {
  logInfo("[SkillEditor] 检查草稿");

  // 检查文本模式草稿
  const textDraft = loadDraft(skillId.value, 'text');
  // 检查工作流模式草稿
  const workflowDraft = loadDraft(skillId.value, 'workflow');

  logInfo("[SkillEditor] 草稿检查结果", {
    hasTextDraft: !!textDraft,
    hasWorkflowDraft: !!workflowDraft,
    currentMode: editMode.value
  });

  // 根据当前模式决定恢复哪个草稿
  let draftToRecover = null;
  let draftMode: 'text' | 'workflow' | null = null;

  if (editMode.value === 'text-editor' && textDraft) {
    draftToRecover = textDraft;
    draftMode = 'text';
  } else if (editMode.value === 'workflow' && workflowDraft) {
    draftToRecover = workflowDraft;
    draftMode = 'workflow';
  }

  // 如果有草稿，提示用户恢复
  if (draftToRecover && draftMode) {
    logInfo("[SkillEditor] 发现草稿，提示用户恢复", { mode: draftMode });

    try {
      await ElMessageBox.confirm(
        `检测到未保存的${draftMode === 'text' ? '文本编辑' : '工作流设计'}草稿，是否恢复？`,
        '恢复草稿',
        {
          confirmButtonText: '恢复',
          cancelButtonText: '放弃',
          type: 'info',
        }
      );

      // 用户选择恢复
      await recoverDraft(draftMode, draftToRecover);
      ElMessage.success('草稿已恢复');
    } catch {
      // 用户选择放弃
      logInfo("[SkillEditor] 用户放弃恢复草稿");
      clearDraft(skillId.value, draftMode);
    }
  }
}

/**
 * 恢复草稿
 */
async function recoverDraft(mode: 'text' | 'workflow', draft: any) {
  logInfo("[SkillEditor] 开始恢复草稿", { mode });

  try {
    if (mode === 'text') {
      // 恢复文本模式草稿
      if (draft.fileContents) {
        // 恢复文件内容
        const recoveredFiles = new Map<string, FileContent>();
        Object.entries(draft.fileContents).forEach(([path, content]) => {
          recoveredFiles.set(path, content as FileContent);
        });
        fileContents.value = recoveredFiles;

        logInfo("[SkillEditor] 文本草稿恢复完成", {
          fileCount: recoveredFiles.size
        });

        // 如果有当前文件，重新打开
        if (draft.currentFile) {
          currentFile.value = draft.currentFile;
          await nextTick();
          openFile(draft.currentFile);
        }
      }
    } else if (mode === 'workflow') {
      // 恢复工作流模式草稿
      if (draft.workflowData) {
        workflowData.value = draft.workflowData;
        workflowReady.value = true;
        workflowKey.value = Date.now();

        logInfo("[SkillEditor] 工作流草稿恢复完成", {
          nodeCount: draft.workflowData.nodes?.length || 0
        });
      }
    }
  } catch (error: any) {
    logError("[SkillEditor] 恢复草稿失败", error);
    ElMessage.error(`恢复草稿失败: ${error.message}`);
  }
}

/**
 * 触发自动保存
 */
function triggerAutoSave() {
  // 清除之前的定时器
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
  }

  // 设置新的定时器
  autoSaveTimer = setTimeout(() => {
    performAutoSave();
  }, AUTO_SAVE_DELAY);
}

/**
 * 执行自动保存
 */
function performAutoSave() {
  try {
    if (editMode.value === 'text-editor') {
      // 保存文本模式草稿
      const draftData = {
        fileContents: Object.fromEntries(fileContents.value),
        currentFile: currentFile.value,
        timestamp: Date.now()
      };

      saveDraft(skillId.value, 'text', draftData);
      logInfo("[SkillEditor] 文本模式草稿自动保存", {
        fileCount: fileContents.value.size
      });
    } else if (editMode.value === 'workflow' && workflowData.value) {
      // 保存工作流模式草稿
      const draftData = {
        workflowData: workflowData.value,
        timestamp: Date.now()
      };

      saveDraft(skillId.value, 'workflow', draftData);
      logInfo("[SkillEditor] 工作流模式草稿自动保存", {
        nodeCount: workflowData.value.nodes.length
      });
    }
  } catch (error: any) {
    logError("[SkillEditor] 自动保存失败", error);
  }
}

/**
 * 初始化文件内容
 */
function initializeFileContents() {
  if (!skillDetail.value) return;

  // 清空现有内容
  fileContents.value.clear();

  // 1. SKILL.md 内容
  const skillMdContent = generateSkillMd();
  fileContents.value.set("SKILL.md", {
    path: "SKILL.md",
    content: skillMdContent,
    modified: false,
  });

  // 2. 所有脚本文件内容
  if (
    skillDetail.value.scriptFiles &&
    skillDetail.value.scriptFiles.length > 0
  ) {
    for (const scriptFile of skillDetail.value.scriptFiles) {
      fileContents.value.set(scriptFile.path, {
        path: scriptFile.path,
        content: scriptFile.content,
        modified: false,
      });
    }
  } else if (skillDetail.value.script) {
    // 兼容旧版本：如果没有 scriptFiles，使用 script 字段
    fileContents.value.set("scripts/process.ts", {
      path: "scripts/process.ts",
      content: skillDetail.value.script,
      modified: false,
    });
  }

  // 3. 所有示例文件内容
  if (
    skillDetail.value.exampleFiles &&
    skillDetail.value.exampleFiles.length > 0
  ) {
    for (const exampleFile of skillDetail.value.exampleFiles) {
      fileContents.value.set(exampleFile.path, {
        path: exampleFile.path,
        content: exampleFile.content,
        modified: false,
      });
    }
  }

  // 4. 检测兼容性
  updateCompatibilityStatus();
}

/**
 * 生成 SKILL.md 内容
 */
function generateSkillMd(): string {
  if (!skillDetail.value) return "";

  const metadata = skillDetail.value.metadata;
  const content = skillDetail.value.content || "";

  // 生成 YAML frontmatter
  const frontmatter = `---
name: ${metadata.name}
description: ${metadata.description}
version: ${metadata.version || "1.0.0"}
author: ${metadata.author || "Unknown"}
---`;

  return `${frontmatter}\n\n${content}`;
}

/**
 * 解析 SKILL.md 内容
 */
function parseSkillMd(content: string): { metadata: string; content: string } {
  // 匹配 YAML frontmatter: ---\n...\n---
  const frontmatterRegex = /^---\r?\n([\s\S]*?)\r?\n---\r?\n\r?\n?([\s\S]*)$/;
  const match = content.match(frontmatterRegex);

  if (match) {
    return {
      metadata: match[1].trim(),
      content: match[2].trim(),
    };
  }

  // 如果没有 frontmatter，返回空 metadata
  return {
    metadata: "",
    content: content.trim(),
  };
}

/**
 * 打开文件
 */
function openFile(filePath: string) {
  currentFile.value = filePath;

  // 如果文件内容不存在，创建默认内容
  if (!fileContents.value.has(filePath)) {
    const defaultContent = getDefaultFileContent(filePath);
    fileContents.value.set(filePath, {
      path: filePath,
      content: defaultContent,
      modified: false,
    });
  }

  // 更新编辑器内容
  const fileContent = fileContents.value.get(filePath);
  if (fileContent && editorInstance) {
    // 设置标志，表示正在程序设置内容
    isSettingContent = true;

    editorInstance.setValue(fileContent.content);

    // 设置语言模式
    const language = getFileLanguage(filePath);
    const model = editorInstance.getModel();
    if (model) {
      monaco.editor.setModelLanguage(model, language);
    }

    // 延迟重置标志，确保 setValue 触发的事件已处理完
    setTimeout(() => {
      isSettingContent = false;
    }, 100);
  }
}

/**
 * 获取文件默认内容
 */
function getDefaultFileContent(filePath: string): string {
  if (filePath === "SKILL.md") {
    return generateSkillMd();
  }

  if (filePath.endsWith(".ts")) {
    return `/**
 * ${filePath}
 */

export function example() {
  // 实现代码
}
`;
  }

  if (filePath.endsWith(".json")) {
    return "{\n  \n}\n";
  }

  return "";
}

/**
 * 获取文件语言
 */
function getFileLanguage(filePath: string): string {
  if (filePath.endsWith(".md")) return "markdown";
  if (filePath.endsWith(".ts")) return "typescript";
  if (filePath.endsWith(".js")) return "javascript";
  if (filePath.endsWith(".json")) return "json";
  if (filePath.endsWith(".yaml") || filePath.endsWith(".yml")) return "yaml";
  return "plaintext";
}

/**
 * 获取文件图标
 */
function getFileIcon(filePath: string) {
  if (filePath.endsWith(".md")) return FileText;
  if (filePath.endsWith(".ts") || filePath.endsWith(".js")) return Code;
  return FileCode;
}

/**
 * 获取文件名
 */
function getFileName(filePath: string): string {
  return filePath.split("/").pop() || filePath;
}

/**
 * 添加新文件
 */
async function addNewFile() {
  if (!newFileForm.value.name) {
    ElMessage.warning("请输入文件名");
    return;
  }

  const fileName = newFileForm.value.name;
  const filePath =
    newFileForm.value.type === "script"
      ? `scripts/${fileName}`
      : `examples/${fileName}`;

  // 检查文件是否已存在
  if (fileContents.value.has(filePath)) {
    ElMessage.warning("文件已存在");
    return;
  }

  // 创建新文件
  const defaultContent = getDefaultFileContent(filePath);
  fileContents.value.set(filePath, {
    path: filePath,
    content: defaultContent,
    modified: true,
  });

  // 打开新文件
  openFile(filePath);

  // 关闭对话框
  showAddFileDialog.value = false;
  newFileForm.value.name = "";

  ElMessage.success("文件已添加");
}

/**
 * 删除文件
 */
async function deleteFile(filePath: string) {
  try {
    await ElMessageBox.confirm(
      `确定要删除文件 "${getFileName(filePath)}" 吗？`,
      "确认删除",
      {
        confirmButtonText: "删除",
        cancelButtonText: "取消",
        type: "warning",
      },
    );

    fileContents.value.delete(filePath);

    // 如果删除的是当前文件，切换到 SKILL.md
    if (currentFile.value === filePath) {
      openFile("SKILL.md");
    }

    ElMessage.success("文件已删除");
  } catch {
    // 用户取消
  }
}

/**
 * 保存技能
 */
async function saveSkill() {
  if (saving.value) return;

  saving.value = true;
  try {
    if (editMode.value === "workflow") {
      // 工作流模式：转换工作流为代码后保存
      if (!workflowData.value) {
        throw new Error("工作流数据不存在");
      }

      const result = workflowToCode(workflowData.value);

      if (result.issues && result.issues.some((i) => i.type === "error")) {
        const errorMsg = result.issues
          .filter((i) => i.type === "error")
          .map((i) => i.message)
          .join("\n");
        throw new Error(`工作流验证失败:\n${errorMsg}`);
      }

      // 解析生成的元数据
      const { metadata, content } = parseSkillMd(result.metadata);

      // 调用 API 保存
      await updateSkill(skillId.value, {
        metadata,
        content,
        script: result.script,
      });

      workflowModified.value = false;
      
      // 清除草稿
      clearDraft(skillId.value, 'workflow');
      logInfo("[SkillEditor] 保存成功，已清除工作流模式草稿");
      
      ElMessage.success("技能保存成功");
    } else {
      // 文本编辑器模式：直接保存文件内容
      // 解析 SKILL.md
      const skillMdContent = fileContents.value.get("SKILL.md");
      if (!skillMdContent) {
        throw new Error("SKILL.md 文件不存在");
      }

      const { metadata, content } = parseSkillMd(skillMdContent.content);

      // 获取脚本内容
      const scriptContent = fileContents.value.get("scripts/process.ts");

      // 收集其他文件变更
      const files: Array<{
        path: string;
        content: string;
        action: "create" | "update" | "delete";
      }> = [];

      fileContents.value.forEach((file, filePath) => {
        // 跳过 SKILL.md 和 process.ts（已单独处理）
        if (filePath === "SKILL.md" || filePath === "scripts/process.ts") {
          return;
        }

        // 只保存修改过的文件
        if (file.modified) {
          files.push({
            path: filePath,
            content: file.content,
            action: "update", // 前端暂时都标记为 update，后端会判断是否需要创建
          });
        }
      });

      // 调用 API 保存
      await updateSkill(skillId.value, {
        metadata,
        content,
        script: scriptContent?.content,
        files: files.length > 0 ? files : undefined,
      });

      // 标记所有文件为未修改
      fileContents.value.forEach((file) => {
        file.modified = false;
      });

      // 清除草稿
      clearDraft(skillId.value, 'text');
      logInfo("[SkillEditor] 保存成功，已清除文本模式草稿");

      ElMessage.success("技能保存成功");
    }
  } catch (error: any) {
    ElMessage.error("保存失败: " + error.message);
  } finally {
    saving.value = false;
  }
}

/**
 * 初始化 Monaco Editor
 */
function initMonacoEditor() {
  if (!monacoEditorRef.value) {
    return;
  }

  // 创建编辑器实例
  editorInstance = monaco.editor.create(monacoEditorRef.value, {
    value: "",
    language: "markdown",
    theme: "vs-dark",
    automaticLayout: true,
    minimap: { enabled: true },
    fontSize: 14,
    lineNumbers: "on",
    scrollBeyondLastLine: false,
    wordWrap: "on",
    tabSize: 2,
    // 禁用需要 Web Worker 的功能
    colorDecorators: false,
    links: false,
    occurrencesHighlight: false,
    codeLens: false,
  });

  // 监听内容变化
  editorInstance.onDidChangeModelContent(() => {
    // 如果是程序设置内容，不标记为已修改
    if (isSettingContent) {
      return;
    }

    if (editorInstance && currentFile.value) {
      const content = editorInstance.getValue();
      const fileContent = fileContents.value.get(currentFile.value);

      if (fileContent) {
        fileContent.content = content;
        fileContent.modified = true;

        // 触发自动保存
        triggerAutoSave();
      }
    }
  });
}

/**
 * 检查文件是否被修改
 */
function isFileModified(filePath: string): boolean {
  const fileContent = fileContents.value.get(filePath);
  return fileContent?.modified || false;
}

/**
 * 状态快照接口
 */
interface StateSnapshot {
  mode: "text-editor" | "workflow";
  fileContents: Map<string, FileContent>;
  workflowData: WorkflowData | null;
  workflowModified: boolean;
  workflowReady: boolean;
  currentFile: string;
}

/**
 * 创建当前状态快照
 */
function createStateSnapshot(): StateSnapshot {
  logInfo("[SkillEditor] 创建状态快照", {
    mode: editMode.value,
    fileCount: fileContents.value.size,
    hasWorkflow: !!workflowData.value,
  });

  // 深拷贝文件内容
  const fileContentsClone = new Map<string, FileContent>();
  fileContents.value.forEach((file, path) => {
    fileContentsClone.set(path, {
      path: file.path,
      content: file.content,
      modified: file.modified,
    });
  });

  // 深拷贝工作流数据
  const workflowDataClone = workflowData.value
    ? JSON.parse(JSON.stringify(workflowData.value))
    : null;

  return {
    mode: editMode.value,
    fileContents: fileContentsClone,
    workflowData: workflowDataClone,
    workflowModified: workflowModified.value,
    workflowReady: workflowReady.value,
    currentFile: currentFile.value,
  };
}

/**
 * 恢复状态快照
 */
function restoreStateSnapshot(snapshot: StateSnapshot): void {
  logInfo("[SkillEditor] 恢复状态快照", {
    mode: snapshot.mode,
    fileCount: snapshot.fileContents.size,
    hasWorkflow: !!snapshot.workflowData,
  });

  // 恢复编辑模式
  editMode.value = snapshot.mode;

  // 恢复文件内容
  fileContents.value = snapshot.fileContents;

  // 恢复工作流数据
  workflowData.value = snapshot.workflowData;
  workflowModified.value = snapshot.workflowModified;
  workflowReady.value = snapshot.workflowReady;

  // 恢复当前文件
  currentFile.value = snapshot.currentFile;

  // 如果恢复到文本模式，需要更新编辑器内容
  if (snapshot.mode === "text-editor" && currentFile.value) {
    nextTick(() => {
      openFile(currentFile.value);
    });
  }

  // 如果恢复到工作流模式，需要强制刷新工作流组件
  if (snapshot.mode === "workflow" && snapshot.workflowData) {
    workflowKey.value = Date.now();
  }

  logInfo("[SkillEditor] 状态快照恢复完成");
}

/**
 * 切换编辑模式
 */
async function switchMode(mode: "text-editor" | "workflow") {
  if (mode === editMode.value) return;

  logInfo("[SkillEditor] 开始切换模式", {
    from: editMode.value,
    to: mode,
  });

  // 检查是否有未保存的更改
  const hasTextModified = Array.from(fileContents.value.values()).some(
    (f) => f.modified,
  );
  const hasWorkflowModified = workflowModified.value;
  const hasUnsavedChanges = hasTextModified || hasWorkflowModified;

  // 如果有未保存的更改，弹出确认对话框
  if (hasUnsavedChanges) {
    try {
      const action = await showSwitchConfirmDialog();
      
      if (action === 'cancel') {
        // 用户取消切换
        logInfo("[SkillEditor] 用户取消切换");
        return;
      }
      
      if (action === 'save') {
        // 保存并切换
        logInfo("[SkillEditor] 保存并切换");
        await saveSkill();
      }
      // action === 'discard' 时直接继续切换，不保存
      logInfo("[SkillEditor] 放弃更改并切换");
    } catch (error) {
      // 用户关闭对话框或发生错误
      logWarn("[SkillEditor] 切换确认对话框异常", { error });
      return;
    }
  }

  // 创建状态快照（在切换前保存当前状态）
  const snapshot = createStateSnapshot();

  try {
    if (mode === "workflow") {
      // 从文本模式切换到工作流模式
      logInfo("[SkillEditor] 切换到工作流模式");
      
      // 先重置工作流状态
      workflowReady.value = false;
      workflowData.value = null;

      await convertTextToWorkflow();

      // 确保 workflowData 已经设置好再切换模式
      if (!workflowData.value) {
        throw new Error("工作流数据初始化失败");
      }

      logInfo("[SkillEditor] 工作流数据初始化成功", {
        nodeCount: workflowData.value.nodes.length,
        edgeCount: workflowData.value.edges.length,
      });
    } else {
      // 从工作流模式切换到文本模式
      logInfo("[SkillEditor] 切换到文本模式");
      
      await convertWorkflowToText();

      // 重置工作流状态
      workflowReady.value = false;

      logInfo("[SkillEditor] 文本内容更新成功");
    }

    // 先更新 URL，避免 watch 触发时的时序问题
    await router
      .replace({
        query: { ...route.query, mode },
      })
      .catch((err) => {
        // 忽略导航错误
        if (err.name !== "NavigationDuplicated") {
          console.error("路由更新失败:", err);
        }
      });

    // 再设置编辑模式
    editMode.value = mode;

    logInfo("[SkillEditor] 模式切换成功", { mode });
    ElMessage.success(`已切换到${mode === "workflow" ? "工作流" : "文本"}模式`);
  } catch (error: any) {
    // 切换失败，恢复快照
    logError("[SkillEditor] 模式切换失败，恢复状态快照", {
      error: error.message,
      stack: error.stack,
    });

    try {
      restoreStateSnapshot(snapshot);
      
      ElMessage.error({
        message: `切换模式失败: ${error.message}`,
        duration: 5000,
        showClose: true,
      });
      
      logInfo("[SkillEditor] 状态已恢复到切换前");
    } catch (restoreError: any) {
      // 恢复快照也失败了，记录严重错误
      logError("[SkillEditor] 恢复状态快照失败", {
        error: restoreError.message,
        stack: restoreError.stack,
      });
      
      ElMessage.error({
        message: `切换失败且无法恢复状态，请刷新页面: ${error.message}`,
        duration: 0,
        showClose: true,
      });
    }
  }
}

/**
 * 显示切换确认对话框
 * @returns 'save' | 'discard' | 'cancel'
 */
function showSwitchConfirmDialog(): Promise<'save' | 'discard' | 'cancel'> {
  return new Promise((resolve, reject) => {
    ElMessageBox({
      title: '有未保存的更改',
      message: h('div', { class: 'switch-confirm-dialog' }, [
        h('p', { class: 'dialog-message' }, '切换模式前，请选择如何处理当前更改：'),
        h('div', { class: 'dialog-options' }, [
          h('div', {
            class: 'option-card option-primary',
            onClick: () => {
              ElMessageBox.close();
              resolve('save');
            }
          }, [
            h('div', { class: 'option-title' }, '保存并切换'),
            h('div', { class: 'option-description' }, '保存当前内容，然后切换到目标模式'),
            h('div', { class: 'option-arrow' }, '→')
          ]),
          h('div', {
            class: 'option-card option-secondary',
            onClick: () => {
              ElMessageBox.close();
              resolve('discard');
            }
          }, [
            h('div', { class: 'option-title' }, '放弃更改'),
            h('div', { class: 'option-description' }, '丢弃未保存的修改')
          ])
        ]),
        h('div', { class: 'dialog-cancel' }, [
          h('a', {
            class: 'cancel-link',
            onClick: () => {
              ElMessageBox.close();
              resolve('cancel');
            }
          }, '取消')
        ])
      ]),
      showConfirmButton: false,
      showCancelButton: false,
      closeOnClickModal: false,
      closeOnPressEscape: true,
      customClass: 'switch-mode-confirm-dialog'
    }).catch(() => {
      // 用户按 ESC 或点击关闭按钮
      resolve('cancel');
    });
  });
}

/**
 * 显示无 workflow 时的选项面板
 * @returns 'ai' | 'blank' | 'stay'
 */
function showNoWorkflowOptionsDialog(): Promise<'ai' | 'blank' | 'stay'> {
  return new Promise((resolve) => {
    ElMessageBox({
      title: '此技能尚未定义工作流',
      message: h('div', { class: 'no-workflow-options-dialog' }, [
        h('p', { class: 'dialog-subtitle' }, '请选择如何开始：'),
        h('div', { class: 'dialog-options' }, [
          h('div', {
            class: 'option-card option-recommended',
            onClick: () => {
              ElMessageBox.close();
              resolve('ai');
            }
          }, [
            h('div', { class: 'option-icon' }, '✦'),
            h('div', { class: 'option-content' }, [
              h('div', { class: 'option-title' }, 'AI 智能转换'),
              h('div', { class: 'option-description' }, '让 AI 分析现有代码自动生成工作流'),
              h('div', { class: 'option-time' }, '约 5-15 秒')
            ]),
            h('div', { class: 'option-arrow' }, '→'),
            h('div', { class: 'option-badge' }, '推荐')
          ]),
          h('div', {
            class: 'option-card option-normal',
            onClick: () => {
              ElMessageBox.close();
              resolve('blank');
            }
          }, [
            h('div', { class: 'option-icon' }, '⊞'),
            h('div', { class: 'option-content' }, [
              h('div', { class: 'option-title' }, '创建空白工作流'),
              h('div', { class: 'option-description' }, '从 Input → Output 最小模板开始')
            ])
          ])
        ]),
        h('div', { class: 'dialog-cancel' }, [
          h('a', {
            class: 'cancel-link',
            onClick: () => {
              ElMessageBox.close();
              resolve('stay');
            }
          }, '留在文本模式')
        ])
      ]),
      showConfirmButton: false,
      showCancelButton: false,
      closeOnClickModal: false,
      closeOnPressEscape: true,
      customClass: 'no-workflow-options-dialog'
    }).catch(() => {
      // 用户按 ESC 或点击关闭按钮
      resolve('stay');
    });
  });
}

/**
 * 创建空白工作流
 */
function createBlankWorkflow() {
  logInfo("[SkillEditor] 创建空白工作流");

  workflowData.value = {
    nodes: [
      {
        id: "node_input",
        type: "input",
        position: { x: 100, y: 100 },
        data: {
          label: "输入",
          config: { parameters: [] },
          outputs: [
            { id: "out", name: "输出", type: "object", required: true },
          ],
        },
      },
      {
        id: "node_output",
        type: "output",
        position: { x: 100, y: 300 },
        data: {
          label: "输出",
          config: { returnType: "object", returnDescription: "" },
          inputs: [{ id: "in", name: "输入", type: "any", required: true }],
        },
      },
    ],
    edges: [
      {
        id: "edge_1",
        source: "node_input",
        target: "node_output",
        sourceHandle: "out",
        targetHandle: "in",
        type: "default",
      },
    ],
    metadata: {
      version: "1.0",
      description: skillDetail.value?.metadata.description || "",
    },
  };

  logInfo("[SkillEditor] 空白工作流创建完成", {
    nodesCount: 2,
    edgesCount: 1,
  });

  // 设置工作流就绪状态并更新 key 以强制重新挂载组件
  workflowReady.value = true;
  workflowKey.value = Date.now();

  logInfo("[SkillEditor] 工作流就绪状态已设置", {
    workflowReady: workflowReady.value,
    workflowKey: workflowKey.value,
  });
}

/**
 * 将文本代码转换为工作流
 */
async function convertTextToWorkflow() {
  logInfo("[SkillEditor] 开始转换文本为工作流");

  const skillMdContent = fileContents.value.get("SKILL.md");
  const scriptContent = fileContents.value.get("scripts/process.ts");

  logInfo("[SkillEditor] 检查文件内容", {
    hasSkillMd: !!skillMdContent,
    hasScript: !!scriptContent,
    scriptLength: scriptContent?.content.trim().length || 0,
  });

  if (!skillMdContent) {
    logError("[SkillEditor] 缺少 SKILL.md 文件");
    throw new Error("缺少 SKILL.md 文件");
  }

  // 解析 SKILL.md 获取 frontmatter
  const { metadata } = parseSkillMd(skillMdContent.content);
  
  // 检测是否已有 workflow 定义
  const parseResult = parseWorkflowDSL(metadata);
  const hasWorkflow = parseResult.success && parseResult.data;

  logInfo("[SkillEditor] 检测 workflow 定义", {
    hasWorkflow,
    parseSuccess: parseResult.success,
  });

  // 如果没有 workflow 定义，显示选项面板
  if (!hasWorkflow) {
    logInfo("[SkillEditor] 没有 workflow 定义，显示选项面板");
    
    const userChoice = await showNoWorkflowOptionsDialog();
    
    logInfo("[SkillEditor] 用户选择", { choice: userChoice });
    
    if (userChoice === 'stay') {
      // 用户选择留在文本模式
      logInfo("[SkillEditor] 用户选择留在文本模式");
      throw new Error("用户取消切换到工作流模式");
    }
    
    if (userChoice === 'blank') {
      // 创建空白工作流
      logInfo("[SkillEditor] 创建空白工作流");
      createBlankWorkflow();
      return;
    }
    
    if (userChoice === 'ai') {
      // AI 智能转换
      logInfo("[SkillEditor] 开始 AI 智能转换");
      // TODO: 实现 AI 转换功能（任务 12、13）
      ElMessage.info("AI 智能转换功能即将推出，当前将创建空白工作流");
      createBlankWorkflow();
      return;
    }
  }

  // 如果已有 workflow 定义，直接使用
  if (hasWorkflow && parseResult.data) {
    logInfo("[SkillEditor] 使用现有 workflow 定义");
    // TODO: 将 DSL 转换为 WorkflowData
    // 当前先创建空白工作流
    createBlankWorkflow();
    return;
  }

  // 如果没有脚本内容或脚本内容很简单，创建一个空的工作流
  if (!scriptContent || scriptContent.content.trim().length < 50) {
    logInfo("[SkillEditor] 创建空工作流（脚本内容不足）");
    createBlankWorkflow();
    return;
  }

    workflowData.value = {
      nodes: [
        {
          id: "node_input",
          type: "input",
          position: { x: 100, y: 100 },
          data: {
            label: "输入",
            config: { parameters: [] },
            outputs: [
              { id: "out", name: "输出", type: "object", required: true },
            ],
          },
        },
        {
          id: "node_output",
          type: "output",
          position: { x: 100, y: 300 },
          data: {
            label: "输出",
            config: { returnType: "object", returnDescription: "" },
            inputs: [{ id: "in", name: "输入", type: "any", required: true }],
          },
        },
      ],
      edges: [
        {
          id: "edge_1",
          source: "node_input",
          target: "node_output",
          sourceHandle: "out",
          targetHandle: "in",
          type: "default",
        },
      ],
      metadata: {
        version: "1.0",
        description: skillDetail.value?.metadata.description || "",
      },
    };

    logInfo("[SkillEditor] 空工作流创建完成", {
      nodesCount: 2,
      edgesCount: 1,
    });
    return;
  }

  // 尝试转换现有代码为工作流
  try {
    logInfo("[SkillEditor] 开始解析 SKILL.md");
    const { metadata, content } = parseSkillMd(skillMdContent.content);

    logInfo("[SkillEditor] SKILL.md 解析完成", {
      metadataLength: metadata.length,
      contentLength: content.length,
    });

    logInfo("[SkillEditor] 调用 codeToWorkflow 转换器");
    const result = codeToWorkflow(
      `---\n${metadata}\n---\n\n${content}`,
      scriptContent.content,
    );

    logInfo("[SkillEditor] 转换器执行完成", {
      hasIssues: !!result.issues,
      issuesCount: result.issues?.length || 0,
    });

    if (result.issues && result.issues.some((i) => i.type === "error")) {
      // 如果转换失败，创建空工作流
      const errorMsg = result.issues
        .filter((i) => i.type === "error")
        .map((i) => i.message)
        .join("\n");

      logWarn("[SkillEditor] 代码转换失败，创建空工作流", {
        errorMsg,
        errorCount: result.issues.filter((i) => i.type === "error").length,
      });

      ElMessage.warning(
        `代码无法完全转换为工作流: ${errorMsg}，将创建空工作流`,
      );

      workflowData.value = {
        nodes: [
          {
            id: "node_input",
            type: "input",
            position: { x: 100, y: 100 },
            data: {
              label: "输入",
              config: { parameters: [] },
              outputs: [
                { id: "out", name: "输出", type: "object", required: true },
              ],
            },
          },
          {
            id: "node_output",
            type: "output",
            position: { x: 100, y: 300 },
            data: {
              label: "输出",
              config: { returnType: "object", returnDescription: "" },
              inputs: [{ id: "in", name: "输入", type: "any", required: true }],
            },
          },
        ],
        edges: [
          {
            id: "edge_1",
            source: "node_input",
            target: "node_output",
            sourceHandle: "out",
            targetHandle: "in",
            type: "default",
          },
        ],
        metadata: {
          version: "1.0",
          description: skillDetail.value?.metadata.description || "",
        },
      };

      logInfo("[SkillEditor] 空工作流创建完成（转换失败后）");
      return;
    }

    // 显示警告
    if (result.issues && result.issues.some((i) => i.type === "warning")) {
      const warnings = result.issues
        .filter((i) => i.type === "warning")
        .map((i) => i.message)
        .join("\n");

      logWarn("[SkillEditor] 转换过程中有警告", {
        warningCount: result.issues.filter((i) => i.type === "warning").length,
      });

      ElMessage.warning(`工作流转换警告: ${warnings}`);
    }

    // 由于 codeToWorkflow 返回的是转换后的代码字符串，而不是 WorkflowData 对象
    // 这里我们创建一个默认的工作流结构
    // TODO: 完善 codeToWorkflow 以返回实际的 WorkflowData 对象
    logInfo("[SkillEditor] 创建默认工作流结构");

    workflowData.value = {
      nodes: [
        {
          id: "node_input",
          type: "input",
          position: { x: 100, y: 100 },
          data: {
            label: "输入",
            config: { parameters: [] },
            outputs: [
              { id: "out", name: "输出", type: "object", required: true },
            ],
          },
        },
        {
          id: "node_output",
          type: "output",
          position: { x: 100, y: 300 },
          data: {
            label: "输出",
            config: { returnType: "object", returnDescription: "" },
            inputs: [{ id: "in", name: "输入", type: "any", required: true }],
          },
        },
      ],
      edges: [
        {
          id: "edge_1",
          source: "node_input",
          target: "node_output",
          sourceHandle: "out",
          targetHandle: "in",
          type: "default",
        },
      ],
      metadata: {
        version: "1.0",
        description: skillDetail.value?.metadata.description || "",
      },
    };

    logInfo("[SkillEditor] 默认工作流结构创建完成");
  } catch (error: any) {
    logError("[SkillEditor] 转换失败", error);
    ElMessage.error(`转换失败: ${error.message}，将创建空工作流`);

    // 创建空工作流
    workflowData.value = {
      nodes: [
        {
          id: "node_input",
          type: "input",
          position: { x: 100, y: 100 },
          data: {
            label: "输入",
            config: { parameters: [] },
            outputs: [
              { id: "out", name: "输出", type: "object", required: true },
            ],
          },
        },
        {
          id: "node_output",
          type: "output",
          position: { x: 100, y: 300 },
          data: {
            label: "输出",
            config: { returnType: "object", returnDescription: "" },
            inputs: [{ id: "in", name: "输入", type: "any", required: true }],
          },
        },
      ],
      edges: [
        {
          id: "edge_1",
          source: "node_input",
          target: "node_output",
          sourceHandle: "out",
          targetHandle: "in",
          type: "default",
        },
      ],
      metadata: {
        version: "1.0",
        description: skillDetail.value?.metadata.description || "",
      },
    };

    logInfo("[SkillEditor] 空工作流创建完成（异常后）");
  }

  logInfo("[SkillEditor] 工作流转换完成", {
    nodesCount: workflowData.value?.nodes.length || 0,
    edgesCount: workflowData.value?.edges.length || 0,
  });

  // 设置工作流就绪状态并更新 key 以强制重新挂载组件
  workflowReady.value = true;
  workflowKey.value = Date.now();

  logInfo("[SkillEditor] 工作流就绪状态已设置", {
    workflowReady: workflowReady.value,
    workflowKey: workflowKey.value,
  });
}

/**
 * 更新兼容性状态
 */
function updateCompatibilityStatus() {
  const skillMdContent = fileContents.value.get("SKILL.md");
  const scriptContent = fileContents.value.get("scripts/process.ts");

  if (!skillMdContent) {
    compatibilityResult.value = null;
    return;
  }

  // 解析 SKILL.md 获取 frontmatter
  const { metadata } = parseSkillMd(skillMdContent.content);

  // 检测兼容性
  compatibilityResult.value = detectCompatibility(
    metadata,
    scriptContent?.content
  );

  logInfo("[SkillEditor] 兼容性检测完成", {
    status: compatibilityResult.value.status,
    reasonsCount: compatibilityResult.value.reasons?.length || 0,
  });
}

/**
 * 一键转换为工作流格式
 */
async function convertToWorkflow() {
  try {
    logInfo("[SkillEditor] 开始一键转换为工作流");

    // 切换到工作流模式
    await switchMode("workflow");

    ElMessage.success("已转换为工作流格式");
  } catch (error: any) {
    logError("[SkillEditor] 转换失败", error);
    ElMessage.error(`转换失败: ${error.message}`);
  }
}

/**
 * 日志工具函数
 */
function logInfo(message: string, data?: any) {
  console.log(message, data || "");
}

function logWarn(message: string, data?: any) {
  console.warn(message, data || "");
}

function logError(message: string, error?: any) {
  console.error(message, error || "");
}

/**
 * 将工作流转换为文本代码
 */
async function convertWorkflowToText() {
  if (!workflowData.value) {
    throw new Error("工作流数据不存在");
  }

  const result = workflowToCode(workflowData.value);

  if (result.issues && result.issues.some((i) => i.type === "error")) {
    const errorMsg = result.issues
      .filter((i) => i.type === "error")
      .map((i) => i.message)
      .join("\n");
    throw new Error(`工作流无法转换为代码:\n${errorMsg}`);
  }

  // 更新文件内容
  const skillMdFile = fileContents.value.get("SKILL.md");
  const scriptFile = fileContents.value.get("scripts/process.ts");

  if (skillMdFile) {
    skillMdFile.content = result.metadata;
    skillMdFile.modified = true;
  }

  if (scriptFile) {
    scriptFile.content = result.script;
    scriptFile.modified = true;
  }

  // 显示警告
  if (result.issues && result.issues.some((i) => i.type === "warning")) {
    const warnings = result.issues
      .filter((i) => i.type === "warning")
      .map((i) => i.message)
      .join("\n");

    ElMessage.warning(`转换完成，但有警告:\n${warnings}`);
  }
}

/**
 * 处理工作流保存
 */
function handleWorkflowSave(workflow: WorkflowData) {
  console.log("[SkillEditor] 保存工作流", {
    nodesCount: workflow.nodes.length,
    edgesCount: workflow.edges.length,
  });

  // 更新工作流数据
  workflowData.value = workflow;
  workflowModified.value = true;

  // 触发自动保存
  triggerAutoSave();

  // 执行保存
  saveSkill();
}

/**
 * 开始调整测试面板宽度
 */
function startResize(e: MouseEvent) {
  isResizing.value = true;
  const startX = e.clientX;
  const startWidth = parseInt(testPanelWidth.value);

  function onMouseMove(e: MouseEvent) {
    if (!isResizing.value) return;

    const deltaX = startX - e.clientX;
    const newWidth = startWidth + deltaX;

    // 限制最小和最大宽度
    if (newWidth >= 300 && newWidth <= 1200) {
      testPanelWidth.value = `${newWidth}px`;
    }
  }

  function onMouseUp() {
    isResizing.value = false;
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  }

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onMouseUp);
  document.body.style.cursor = "ew-resize";
  document.body.style.userSelect = "none";
}

/**
 * Markdown 工具条功能
 */
function insertMarkdown(type: string) {
  if (!editorInstance) return;

  const selection = editorInstance.getSelection();
  const model = editorInstance.getModel();
  if (!model || !selection) return;

  const selectedText = model.getValueInRange(selection);
  let insertText = "";
  let cursorOffset = 0;

  switch (type) {
    case "heading":
      insertText = `# ${selectedText || "标题"}`;
      cursorOffset = selectedText ? 0 : -2;
      break;
    case "bold":
      insertText = `**${selectedText || "粗体文本"}**`;
      cursorOffset = selectedText ? 0 : -2;
      break;
    case "italic":
      insertText = `*${selectedText || "斜体文本"}*`;
      cursorOffset = selectedText ? 0 : -1;
      break;
    case "strikethrough":
      insertText = `~~${selectedText || "删除线文本"}~~`;
      cursorOffset = selectedText ? 0 : -2;
      break;
    case "ul":
      insertText = `- ${selectedText || "列表项"}`;
      cursorOffset = selectedText ? 0 : -3;
      break;
    case "ol":
      insertText = `1. ${selectedText || "列表项"}`;
      cursorOffset = selectedText ? 0 : -3;
      break;
    case "checkbox":
      insertText = `- [ ] ${selectedText || "任务项"}`;
      cursorOffset = selectedText ? 0 : -3;
      break;
    case "table":
      insertText = `| 列1 | 列2 | 列3 |\n| --- | --- | --- |\n| 单元格 | 单元格 | 单元格 |`;
      break;
    case "link":
      insertText = `[${selectedText || "链接文本"}](url)`;
      cursorOffset = selectedText ? -4 : -9;
      break;
    case "image":
      insertText = `![${selectedText || "图片描述"}](url)`;
      cursorOffset = selectedText ? -4 : -10;
      break;
    case "code":
      if (selectedText.includes("\n")) {
        insertText = `\`\`\`\n${selectedText || "代码"}\n\`\`\``;
        cursorOffset = selectedText ? 0 : -4;
      } else {
        insertText = `\`${selectedText || "代码"}\``;
        cursorOffset = selectedText ? 0 : -1;
      }
      break;
    case "quote":
      insertText = `> ${selectedText || "引用文本"}`;
      cursorOffset = selectedText ? 0 : -4;
      break;
  }

  // 插入文本
  editorInstance.executeEdits("markdown-toolbar", [
    {
      range: selection,
      text: insertText,
    },
  ]);

  // 调整光标位置
  if (cursorOffset !== 0) {
    const position = editorInstance.getPosition();
    if (position) {
      editorInstance.setPosition({
        lineNumber: position.lineNumber,
        column: position.column + cursorOffset,
      });
    }
  }

  editorInstance.focus();
}

/**
 * 编辑器撤销
 */
function editorUndo() {
  if (editorInstance) {
    editorInstance.trigger("keyboard", "undo", null);
    editorInstance.focus();
  }
}

/**
 * 编辑器重做
 */
function editorRedo() {
  if (editorInstance) {
    editorInstance.trigger("keyboard", "redo", null);
    editorInstance.focus();
  }
}

/**
 * 返回技能管理页面
 */
function goBack() {
  // 检查是否有未保存的修改
  const hasTextModified = Array.from(fileContents.value.values()).some(
    (f) => f.modified,
  );
  const hasWorkflowModified = workflowModified.value;

  if (hasTextModified || hasWorkflowModified) {
    ElMessageBox.confirm("有未保存的修改，确定要离开吗？", "确认离开", {
      confirmButtonText: "离开",
      cancelButtonText: "取消",
      type: "warning",
    })
      .then(() => {
        router.push("/skills");
      })
      .catch(() => {
        // 用户取消
      });
  } else {
    router.push("/skills");
  }
}

/**
 * 组件挂载
 */
onMounted(async () => {
  // 清理过期草稿
  cleanupExpiredDrafts();
  
  // 加载技能详情
  await loadSkillDetail();

  // 如果是文本模式，等待 DOM 更新后初始化编辑器
  if (editMode.value === "text-editor") {
    await nextTick();
    initMonacoEditor();

    // 编辑器初始化后，确保打开默认文件
    if (currentFile.value) {
      openFile(currentFile.value);
    }
  }
});

/**
 * 监听编辑模式变化
 */
watch(editMode, async (newMode, oldMode) => {
  if (!oldMode) return; // 跳过初始化时的触发

  if (newMode === "text-editor" && oldMode === "workflow") {
    // 从工作流切换到文本模式，需要初始化 Monaco 编辑器
    await nextTick();
    if (!editorInstance) {
      initMonacoEditor();
    }
    // 打开 SKILL.md
    openFile("SKILL.md");
    // 更新兼容性状态
    updateCompatibilityStatus();
  } else if (newMode === "workflow" && oldMode === "text-editor") {
    // 从文本模式切换到工作流，销毁 Monaco 编辑器
    if (editorInstance) {
      editorInstance.dispose();
      editorInstance = null;
    }
  }
});

/**
 * 监听当前文件变化，更新兼容性状态
 */
watch(currentFile, () => {
  if (currentFile.value === "SKILL.md" || currentFile.value === "scripts/process.ts") {
    // 延迟更新，等待内容加载完成
    setTimeout(() => {
      updateCompatibilityStatus();
    }, 100);
  }
});

/**
 * 监听工作流数据变化，触发自动保存
 */
watch(
  () => workflowData.value,
  (newData, oldData) => {
    // 只有在工作流模式下且数据确实变化时才触发自动保存
    if (editMode.value === 'workflow' && newData && oldData) {
      logInfo("[SkillEditor] 工作流数据变化，触发自动保存");
      triggerAutoSave();
    }
  },
  { deep: true }
);

/**
 * 组件卸载
 */
onUnmounted(() => {
  // 清除自动保存定时器
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }

  // 销毁编辑器实例
  if (editorInstance) {
    editorInstance.dispose();
  }
});
</script>

<style scoped>
.skill-editor-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #1a1a1a;
  overflow: hidden;
}

/* 工具栏 */
.editor-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: #3d3d3d;
  border: 1px solid #4d4d4d;
  border-radius: 8px;
  color: #f8f9fa;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon:hover {
  background: #3b82f6;
  border-color: #3b82f6;
}

.skill-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.skill-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: #f8f9fa;
}

.skill-id {
  font-size: 0.75rem;
  color: #6c757d;
  font-family: monospace;
}

.toolbar-right {
  display: flex;
  gap: 0.75rem;
}

.btn-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  background: #3d3d3d;
  border: 1px solid #4d4d4d;
  border-radius: 8px;
  color: #f8f9fa;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-action:hover:not(:disabled) {
  background: #4d4d4d;
  border-color: #3b82f6;
}

.btn-action.btn-primary {
  background: #3b82f6;
  border-color: #3b82f6;
}

.btn-action.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-action:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 编辑器内容 */
.editor-content {
  flex: 1;
  display: flex;
  overflow: hidden;
}

/* 文件侧边栏 */
.file-sidebar {
  width: 250px;
  background: #2d2d2d;
  border-right: 1px solid #3d3d3d;
  display: flex;
  flex-direction: column;
}

.sidebar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid #3d3d3d;
}

.sidebar-header h3 {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: #adb5bd;
  text-transform: uppercase;
}

.btn-icon-small {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: transparent;
  border: none;
  border-radius: 4px;
  color: #adb5bd;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon-small:hover {
  background: #3d3d3d;
  color: #f8f9fa;
}

.file-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem;
}

.file-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.file-item:hover {
  background: #3d3d3d;
}

.file-item.active {
  background: #3b82f6;
  color: white;
}

.file-icon {
  flex-shrink: 0;
  color: #6c757d;
}

.file-item.active .file-icon {
  color: white;
}

.file-name {
  flex: 1;
  font-size: 0.875rem;
  color: #f8f9fa;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-modified-indicator {
  flex-shrink: 0;
  font-size: 0.75rem;
  color: #ffc107;
  margin-left: 0.25rem;
}

.file-badge {
  font-size: 0.625rem;
  padding: 0.125rem 0.375rem;
  background: #3d3d3d;
  border-radius: 4px;
  color: #adb5bd;
}

.file-item.active .file-badge {
  background: rgba(255, 255, 255, 0.2);
  color: white;
}

.btn-delete {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  background: transparent;
  border: none;
  border-radius: 4px;
  color: #6c757d;
  cursor: pointer;
  opacity: 0;
  transition: all 0.2s;
}

.file-item:hover .btn-delete {
  opacity: 1;
}

.btn-delete:hover {
  background: #dc3545;
  color: white;
}

.file-section {
  margin-top: 1rem;
}

.section-title {
  padding: 0.5rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: #6c757d;
  text-transform: uppercase;
}

/* 编辑器主区域 */
.editor-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0; /* 确保 flex 子元素正确收缩 */
}

/* 兼容性状态栏 */
.compatibility-status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
  flex-shrink: 0;
}

.status-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.status-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.btn-convert {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border: none;
  border-radius: 6px;
  color: white;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 2px 4px rgba(102, 126, 234, 0.3);
}

.btn-convert:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 8px rgba(102, 126, 234, 0.4);
}

.btn-convert:active {
  transform: translateY(0);
}

.manual-reasons {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.reasons-label {
  font-size: 0.875rem;
  color: #adb5bd;
}

.reasons-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.reason-item {
  display: flex;
  gap: 0.5rem;
  padding: 0.5rem;
  background: #f8f9fa;
  border-radius: 4px;
  border-left: 3px solid #6c757d;
}

.reason-index {
  flex-shrink: 0;
  font-weight: 600;
  color: #6c757d;
}

.reason-text {
  flex: 1;
  font-size: 0.875rem;
  color: #495057;
  line-height: 1.5;
}

.editor-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  color: #6c757d;
}

.editor-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0; /* 确保 flex 子元素正确收缩 */
}

.file-tabs {
  display: flex;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
  padding: 0 0.5rem;
  flex-shrink: 0; /* 防止标签栏被压缩 */
}

.tab-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border-bottom: 2px solid transparent;
  color: #adb5bd;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s;
}

.tab-item.active {
  color: #3b82f6;
  border-bottom-color: #3b82f6;
}

.monaco-editor {
  flex: 1;
  min-height: 0; /* 确保编辑器正确收缩 */
  overflow: hidden; /* 移除外层滚动条 */
}

/* 模式切换器 - 药丸按钮组样式 */
.mode-switcher {
  display: flex;
  gap: 0;
  margin-left: 2rem;
  padding: 0.25rem;
  background: #2a2a2a;
  border-radius: 20px;
  border: 1px solid #404040;
}

.mode-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1.25rem;
  background: transparent;
  border: none;
  border-radius: 16px;
  color: #adb5bd;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
  white-space: nowrap;
}

.mode-btn:hover:not(.active) {
  background: rgba(255, 255, 255, 0.05);
  color: #e0e0e0;
}

.mode-btn.active {
  background: #3b82f6;
  color: white;
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
}

/* 工作流容器 */
.workflow-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #1a1a1a;
}

.workflow-loading {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #adb5bd;
  font-size: 1rem;
}

/* 文本编辑器容器 */
.text-editor-container {
  flex: 1;
  display: flex;
  overflow: hidden;
}

/* 覆盖 Element Plus Drawer 样式 */
:deep(.el-drawer) {
  background: #1a1a1a !important;
}

:deep(.el-drawer__header) {
  background: #2d2d2d !important;
  border-bottom: 1px solid #3d3d3d !important;
  color: #f8f9fa !important;
  margin-bottom: 0 !important;
  padding: 1rem 1.5rem !important;
}

:deep(.el-drawer__title) {
  color: #f8f9fa !important;
  font-size: 1rem !important;
  font-weight: 600 !important;
}

:deep(.el-drawer__body) {
  padding: 0 !important;
  background: #1a1a1a !important;
}

:deep(.el-drawer__close-btn) {
  color: #adb5bd !important;
}

:deep(.el-drawer__close-btn:hover) {
  color: #f8f9fa !important;
}

/* 测试面板头部 */
.test-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  position: relative;
}

.test-panel-header h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: #f8f9fa;
}

/* 拖动调整手柄 */
.resize-handle {
  position: absolute;
  left: -5px;
  top: -1rem;
  bottom: -1rem;
  width: 10px;
  cursor: ew-resize;
  background: transparent;
  transition: background 0.2s;
  z-index: 10;
}

.resize-handle:hover {
  background: rgba(59, 130, 246, 0.3);
}

.resize-handle::before {
  content: "";
  position: absolute;
  left: 4px;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 30px;
  background: #3d3d3d;
  border-radius: 1px;
}

.resize-handle:hover::before {
  background: #3b82f6;
}

/* Markdown 模式切换器 */
.markdown-mode-switcher {
  display: flex;
  gap: 0;
  margin-left: auto;
  background: #3d3d3d;
  border-radius: 6px;
  padding: 2px;
}

.mode-toggle-btn {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  background: transparent;
  border: none;
  border-radius: 4px;
  color: #8b949e;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.mode-toggle-btn:hover {
  background: #4d4d4d;
  color: #c9d1d9;
}

.mode-toggle-btn.active {
  background: #3b82f6;
  color: white;
}

/* Markdown 工具条 */
.markdown-toolbar {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
  flex-shrink: 0;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: none;
  border-radius: 4px;
  color: #8b949e;
  cursor: pointer;
  transition: all 0.2s;
}

.toolbar-btn:hover {
  background: #3d3d3d;
  color: #f8f9fa;
}

.toolbar-btn:active {
  background: #4d4d4d;
}

.toolbar-text {
  font-size: 1rem;
  font-weight: 700;
  font-family: "Georgia", serif;
}

.toolbar-divider {
  width: 1px;
  height: 24px;
  background: #3d3d3d;
  margin: 0 0.25rem;
}

/* Markdown 预览 */
.markdown-preview {
  flex: 1;
  overflow-y: auto;
  padding: 2rem;
  background: #1a1a1a;
  color: #c9d1d9;
  line-height: 1.6;
}

.markdown-preview h1,
.markdown-preview h2,
.markdown-preview h3,
.markdown-preview h4,
.markdown-preview h5,
.markdown-preview h6 {
  color: #f8f9fa;
  margin-top: 1.5rem;
  margin-bottom: 1rem;
  font-weight: 600;
  line-height: 1.25;
}

.markdown-preview h1 {
  font-size: 2rem;
  border-bottom: 1px solid #3d3d3d;
  padding-bottom: 0.5rem;
}

.markdown-preview h2 {
  font-size: 1.5rem;
  border-bottom: 1px solid #3d3d3d;
  padding-bottom: 0.5rem;
}

.markdown-preview h3 {
  font-size: 1.25rem;
}

.markdown-preview h4 {
  font-size: 1.125rem;
}

.markdown-preview p {
  margin-bottom: 1rem;
}

.markdown-preview a {
  color: #3b82f6;
  text-decoration: none;
}

.markdown-preview a:hover {
  text-decoration: underline;
}

.markdown-preview code {
  background: #2d2d2d;
  padding: 0.2rem 0.4rem;
  border-radius: 3px;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-size: 0.875rem;
  color: #f85149;
}

.markdown-preview pre {
  background: #2d2d2d;
  padding: 1rem;
  border-radius: 6px;
  overflow-x: auto;
  margin-bottom: 1rem;
}

.markdown-preview pre code {
  background: transparent;
  padding: 0;
  color: #c9d1d9;
}

.markdown-preview blockquote {
  border-left: 4px solid #3d3d3d;
  padding-left: 1rem;
  margin-left: 0;
  color: #8b949e;
  font-style: italic;
}

.markdown-preview ul,
.markdown-preview ol {
  margin-bottom: 1rem;
  padding-left: 2rem;
}

.markdown-preview li {
  margin-bottom: 0.5rem;
}

.markdown-preview table {
  border-collapse: collapse;
  width: 100%;
  margin-bottom: 1rem;
}

.markdown-preview table th,
.markdown-preview table td {
  border: 1px solid #3d3d3d;
  padding: 0.5rem 1rem;
  text-align: left;
}

.markdown-preview table th {
  background: #2d2d2d;
  font-weight: 600;
  color: #f8f9fa;
}

.markdown-preview table tr:nth-child(even) {
  background: #2d2d2d;
}

.markdown-preview img {
  max-width: 100%;
  height: auto;
  border-radius: 6px;
  margin: 1rem 0;
}

.markdown-preview hr {
  border: none;
  border-top: 1px solid #3d3d3d;
  margin: 2rem 0;
}

.markdown-preview input[type="checkbox"] {
  margin-right: 0.5rem;
}

/* 切换模式确认对话框样式 */
:deep(.switch-mode-confirm-dialog) {
  border-radius: 12px;
  padding: 0;
}

:deep(.switch-mode-confirm-dialog .el-message-box__header) {
  padding: 24px 24px 16px;
  border-bottom: 1px solid #e5e7eb;
}

:deep(.switch-mode-confirm-dialog .el-message-box__title) {
  font-size: 18px;
  font-weight: 600;
  color: #1f2937;
}

:deep(.switch-mode-confirm-dialog .el-message-box__content) {
  padding: 0 24px 24px;
}

.switch-confirm-dialog {
  width: 100%;
}

.dialog-message {
  margin: 0 0 20px 0;
  font-size: 14px;
  color: #6b7280;
  line-height: 1.5;
}

.dialog-options {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}

.option-card {
  position: relative;
  padding: 16px 20px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  border: 2px solid transparent;
}

.option-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.option-primary {
  background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
  color: white;
  border-color: #3b82f6;
}

.option-primary:hover {
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  box-shadow: 0 4px 16px rgba(59, 130, 246, 0.3);
}

.option-secondary {
  background: #f3f4f6;
  color: #374151;
  border-color: #e5e7eb;
}

.option-secondary:hover {
  background: #e5e7eb;
  border-color: #d1d5db;
}

.option-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 4px;
}

.option-description {
  font-size: 13px;
  opacity: 0.85;
  line-height: 1.4;
}

.option-arrow {
  position: absolute;
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 20px;
  font-weight: 300;
}

.dialog-cancel {
  text-align: center;
  padding-top: 8px;
}

.cancel-link {
  color: #6b7280;
  font-size: 14px;
  cursor: pointer;
  text-decoration: none;
  transition: color 0.2s ease;
}

.cancel-link:hover {
  color: #374151;
  text-decoration: underline;
}
</style>

/* 无 workflow 选项对话框样式 */
:deep(.no-workflow-options-dialog) {
  border-radius: 12px;
  padding: 0;
}

:deep(.no-workflow-options-dialog .el-message-box__header) {
  padding: 24px 24px 16px;
  border-bottom: 1px solid #e5e7eb;
}

:deep(.no-workflow-options-dialog .el-message-box__title) {
  font-size: 18px;
  font-weight: 600;
  color: #1f2937;
}

:deep(.no-workflow-options-dialog .el-message-box__content) {
  padding: 0 24px 24px;
}

.no-workflow-options-dialog {
  width: 100%;
}

.dialog-subtitle {
  margin: 0 0 20px 0;
  font-size: 14px;
  color: #6b7280;
  line-height: 1.5;
}

.option-recommended {
  position: relative;
  background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
  color: white;
  border-color: #8b5cf6;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
}

.option-recommended:hover {
  background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
  box-shadow: 0 4px 20px rgba(139, 92, 246, 0.4);
}

.option-recommended .option-badge {
  position: absolute;
  top: 12px;
  right: 12px;
  background: rgba(255, 255, 255, 0.25);
  color: white;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.option-normal {
  background: #f3f4f6;
  color: #374151;
  border-color: #e5e7eb;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
}

.option-normal:hover {
  background: #e5e7eb;
  border-color: #d1d5db;
}

.option-icon {
  font-size: 32px;
  line-height: 1;
  flex-shrink: 0;
}

.option-content {
  flex: 1;
}

.option-time {
  font-size: 12px;
  opacity: 0.75;
  margin-top: 4px;
}
