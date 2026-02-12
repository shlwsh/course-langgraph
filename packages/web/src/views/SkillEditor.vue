<template>
  <div class="skill-editor-view">
    <!-- 顶部工具栏 -->
    <div class="editor-toolbar">
      <div class="toolbar-left">
        <div class="skill-info">
          <h1 class="skill-title">
            {{ skillDetail?.metadata.name || "加载中..." }}
          </h1>
          <span class="skill-id">{{ skillId }}</span>
        </div>
      </div>

      <div class="toolbar-right">
        <button @click="refreshSkill" class="btn-action" title="刷新页面内容">
          <RefreshCw :size="18" />
          <span>刷新</span>
        </button>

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

        <button @click="goBack" class="btn-action" title="退出编辑器">
          <LogOut :size="18" />
          <span>退出</span>
        </button>
      </div>
    </div>

    <!-- 编辑器内容区 -->
    <div class="editor-content">
      <!-- 文本编辑器容器 -->
      <div class="text-editor-container">
        <!-- 左侧文件列表 -->
        <div class="file-sidebar">
          <div class="sidebar-header">
            <h3>文件</h3>
            <button @click="showAddFileDialog = true" class="btn-icon-small">
              <Plus :size="16" />
            </button>
          </div>

          <div class="file-list">
            <!-- 调试信息（开发时可见） -->
            <!-- <div style="padding: 0.5rem; font-size: 0.75rem; color: #6c757d;">
              Debug: hasWorkflowFile={{ hasWorkflowFile }}, 
              fileContents.size={{ fileContents.size }}
            </div> -->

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

            <!-- workflow.yaml 文件 -->
            <div
              v-if="hasWorkflowFile"
              :class="[
                'file-item workflow-file',
                { active: currentFile === 'workflow.yaml' },
              ]"
              @click="openFile('workflow.yaml')"
            >
              <Workflow :size="16" class="file-icon" />
              <span class="file-name">workflow.yaml</span>
              <span
                v-if="isFileModified('workflow.yaml')"
                class="file-modified-indicator"
                title="未保存"
              >
                ●
              </span>
              <span class="file-badge">工作流</span>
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

              <!-- 工作流模式切换（仅对 workflow.yaml 显示） -->
              <div
                v-if="currentFile === 'workflow.yaml'"
                class="markdown-mode-switcher"
              >
                <button
                  @click="workflowEditMode = 'source'"
                  :class="[
                    'mode-toggle-btn',
                    { active: workflowEditMode === 'source' },
                  ]"
                  title="源码模式"
                >
                  <Code :size="14" />
                  <span>源码</span>
                </button>
                <button
                  @click="switchToVisualMode()"
                  :class="[
                    'mode-toggle-btn',
                    { active: workflowEditMode === 'visual' },
                  ]"
                  title="设计模式"
                >
                  <Eye :size="14" />
                  <span>设计</span>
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
              <div class="toolbar-divider"></div>
              <button
                @click="convertToWorkflow()"
                class="toolbar-btn toolbar-btn-primary"
                title="使用 AI 智能转换为工作流格式"
              >
                <Workflow :size="16" />
                <span>智能转换工作流</span>
              </button>
            </div>

            <!-- Monaco 编辑器（源码模式） -->
            <div
              v-show="
                (currentFile === 'SKILL.md' && markdownMode === 'source') ||
                (currentFile === 'workflow.yaml' &&
                  workflowEditMode === 'source') ||
                (currentFile !== 'SKILL.md' && currentFile !== 'workflow.yaml')
              "
              ref="monacoEditorRef"
              class="monaco-editor"
            ></div>

            <!-- Markdown 预览（预览模式） -->
            <div
              v-if="currentFile === 'SKILL.md' && markdownMode === 'preview'"
              class="markdown-preview"
              v-html="markdownPreviewHtml"
            ></div>

            <!-- 工作流可视化编辑器 -->
            <div
              v-if="
                currentFile === 'workflow.yaml' && workflowEditMode === 'visual'
              "
              class="workflow-visual-editor"
            >
              <WorkflowDesigner
                v-if="workflowData && workflowReady"
                :key="workflowKey"
                :workflow="workflowData"
                :skill-id="skillId"
                @save="handleWorkflowSave"
              />
              <div v-else-if="!workflowData" class="workflow-loading">
                <p>工作流数据为空，请先在源码模式中创建工作流</p>
              </div>
              <div v-else class="workflow-loading">
                <p>正在加载工作流...</p>
              </div>
            </div>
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
            <el-radio value="workflow">工作流文件</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="文件名">
          <el-input
            v-model="newFileForm.name"
            :placeholder="
              newFileForm.type === 'workflow'
                ? '例如: workflow.yaml'
                : '例如: helper.ts 或 example1.json'
            "
          />
          <div v-if="newFileForm.type === 'workflow'" class="form-tip">
            工作流文件必须以 .yaml 结尾
          </div>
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
import { ElLoading, ElMessage, ElMessageBox } from "element-plus";
import {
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
  LogOut,
  Play,
  Plus,
  Quote,
  Redo,
  RefreshCw,
  Save,
  Strikethrough,
  Table,
  Undo,
  Workflow,
  X,
} from "lucide-vue-next";
import { marked } from "marked";
import * as monaco from "monaco-editor";
import {
  computed,
  nextTick,
  onActivated,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { getSkillDetail, updateSkill } from "../api/skills";
import SkillTestPanel from "../components/SkillTestPanel.vue";
import WorkflowDesigner from "../components/WorkflowDesigner.vue";
import type { SkillDetail } from "../types/skill";
import type { CompatibilityResult, WorkflowDSL } from "../types/workflow-dsl";
import { detectCompatibility } from "../utils/compatibility-detector";
import {
  cleanupExpiredDrafts,
  clearDraft,
  saveDraft,
} from "../utils/mode-switcher";
import { parseWorkflowDSL } from "../utils/workflow-dsl-parser";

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
 * 工作流数据（使用 WorkflowDSL 格式）
 */
const workflowData = ref<WorkflowDSL | null>(null);
const workflowModified = ref(false);
const workflowReady = ref(false);
const workflowKey = ref(0);

/**
 * 工作流编辑模式：source（源码）或 visual（可视化）
 */
const workflowEditMode = ref<"source" | "visual">("source");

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
  type: "script" as "script" | "example" | "workflow",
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
 * 计算属性：是否有工作流文件
 */
const hasWorkflowFile = computed(() => {
  return (
    skillDetail.value?.workflowFile?.exists ||
    fileContents.value.has("workflow.yaml")
  );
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
    logInfo("[SkillEditor] 开始加载技能详情", { skillId: skillId.value });

    // 清除所有草稿缓存，确保从数据库读取最新数据
    clearDraft(skillId.value, "text");
    clearDraft(skillId.value, "workflow");
    logInfo("[SkillEditor] 已清除草稿缓存，将从数据库读取最新数据");

    skillDetail.value = await getSkillDetail(skillId.value);

    // 初始化文件内容
    initializeFileContents();

    logInfo("[SkillEditor] 技能详情加载完成");

    // 默认打开 SKILL.md
    openFile("SKILL.md");
  } catch (error: any) {
    ElMessage.error("加载技能详情失败: " + error.message);
  } finally {
    loading.value = false;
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
    // 保存文本模式草稿
    const draftData = {
      fileContents: Object.fromEntries(fileContents.value),
      currentFile: currentFile.value,
      timestamp: Date.now(),
    };

    saveDraft(skillId.value, "text", draftData);
    logInfo("[SkillEditor] 草稿自动保存", {
      fileCount: fileContents.value.size,
    });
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

  // 4. 工作流文件内容
  if (skillDetail.value.workflowFile && skillDetail.value.workflowFile.exists) {
    fileContents.value.set("workflow.yaml", {
      path: "workflow.yaml",
      content: skillDetail.value.workflowFile.content,
      modified: false,
    });

    logInfo("[SkillEditor] 工作流文件已加载", {
      filename: skillDetail.value.workflowFile.name,
      contentLength: skillDetail.value.workflowFile.content.length,
    });
  }

  // 5. 检测兼容性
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

  logInfo("[SkillEditor] 打开文件", { filePath });

  // 如果文件内容不存在，创建默认内容
  if (!fileContents.value.has(filePath)) {
    const defaultContent = getDefaultFileContent(filePath);
    fileContents.value.set(filePath, {
      path: filePath,
      content: defaultContent,
      modified: false,
    });

    logInfo("[SkillEditor] 创建默认文件内容", {
      filePath,
      contentLength: defaultContent.length,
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

      logInfo("[SkillEditor] 设置编辑器语言", {
        filePath,
        language,
      });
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

  if (filePath.endsWith(".yaml") && filePath.includes("workflow")) {
    // 工作流文件的默认内容
    return `version: "1.0"
source: workflow
variables: {}
nodes:
  - id: input_1
    type: input
    label: 输入
    position:
      x: 100
      y: 100
    config:
      parameters:
        - name: input
          type: string
          description: 输入参数
          required: true
  - id: output_1
    type: output
    label: 输出
    position:
      x: 100
      y: 300
    config:
      returnType: object
      returnDescription: 处理结果
edges:
  - id: edge_1
    source: input_1
    target: output_1
    type: data
`;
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
  let filePath: string;

  // 根据文件类型确定路径
  if (newFileForm.value.type === "workflow") {
    // 工作流文件固定为 workflow.yaml
    filePath = "workflow.yaml";

    // 验证文件名必须以 .yaml 结尾
    if (!fileName.endsWith(".yaml")) {
      ElMessage.warning("工作流文件名必须以 .yaml 结尾");
      return;
    }

    // 检查是否已有工作流文件
    if (hasWorkflowFile.value) {
      ElMessage.warning("已存在工作流文件，一个 Skill 只能有一个工作流文件");
      return;
    }
  } else if (newFileForm.value.type === "script") {
    filePath = `scripts/${fileName}`;
  } else {
    filePath = `examples/${fileName}`;
  }

  // 检查文件是否已存在
  if (fileContents.value.has(filePath)) {
    ElMessage.warning("文件已存在");
    return;
  }

  // 创建新文件
  logInfo("[SkillEditor] 开始创建新文件", {
    filePath,
    type: newFileForm.value.type,
  });

  // 如果是工作流文件，创建空的工作流结构并直接进入设计模式
  if (newFileForm.value.type === "workflow") {
    logInfo("[SkillEditor] 创建工作流文件，准备进入设计模式");

    // 创建一个空的工作流结构（只包含基本字段，不包含节点）
    const emptyWorkflow: WorkflowDSL = {
      version: "1.0",
      source: "workflow",
      variables: {},
      nodes: [],
      edges: [],
    };

    // 转换为 YAML
    const yaml = await import("js-yaml");
    const yamlContent = yaml.dump(emptyWorkflow, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });

    // 创建文件（内容为空的工作流结构）
    fileContents.value.set(filePath, {
      path: filePath,
      content: yamlContent,
      modified: true,
    });

    logInfo("[SkillEditor] 工作流文件已创建（空结构）", {
      filePath,
      contentLength: yamlContent.length,
    });

    // 更新 skillDetail
    if (skillDetail.value) {
      skillDetail.value.workflowFile = {
        name: "workflow.yaml",
        path: "workflow.yaml",
        content: yamlContent,
        exists: true,
      };
      logInfo("[SkillEditor] 已更新 skillDetail.workflowFile");
    }

    // 关闭对话框
    showAddFileDialog.value = false;
    newFileForm.value.name = "";
    newFileForm.value.type = "script";

    // 等待 DOM 更新
    await nextTick();

    // 设置工作流数据为空结构
    workflowData.value = emptyWorkflow;

    // 直接切换到可视化模式
    logInfo("[SkillEditor] 准备切换到可视化模式");
    await switchToVisualMode();

    ElMessage.success("工作流文件已创建，正在初始化设计器...");
  } else {
    // 非工作流文件，使用默认内容
    const defaultContent = getDefaultFileContent(filePath);
    fileContents.value.set(filePath, {
      path: filePath,
      content: defaultContent,
      modified: true,
    });

    logInfo("[SkillEditor] 新文件已创建", {
      filePath,
      type: newFileForm.value.type,
      fileContentsSize: fileContents.value.size,
    });

    // 打开新文件
    await nextTick();
    openFile(filePath);

    // 关闭对话框
    showAddFileDialog.value = false;
    newFileForm.value.name = "";
    newFileForm.value.type = "script";

    ElMessage.success("文件已添加");
  }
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
 * 切换到可视化模式
 */
async function switchToVisualMode() {
  await switchWorkflowEditMode("visual");
}

/**
 * 创建工作流临时文件
 * 从 workflow.yaml 复制内容到 workflow.yaml.tmp
 */
async function createWorkflowTempFile() {
  const workflowFile = fileContents.value.get("workflow.yaml");
  if (!workflowFile) {
    logWarn("[SkillEditor] workflow.yaml 文件不存在，无法创建临时文件");
    return false;
  }

  // 删除旧的临时文件（如果存在）
  if (fileContents.value.has("workflow.yaml.tmp")) {
    fileContents.value.delete("workflow.yaml.tmp");
    logInfo("[SkillEditor] 已删除旧的临时文件");
  }

  // 创建新的临时文件
  fileContents.value.set("workflow.yaml.tmp", {
    path: "workflow.yaml.tmp",
    content: workflowFile.content,
    modified: false, // 临时文件不标记为已修改
  });

  logInfo("[SkillEditor] 已创建工作流临时文件", {
    contentLength: workflowFile.content.length,
  });

  return true;
}

/**
 * 同步工作流数据到临时文件
 * 将 workflowData 转换为 YAML 并更新到 workflow.yaml.tmp
 */
async function syncWorkflowToTempFile() {
  if (!workflowData.value) {
    logWarn("[SkillEditor] 工作流数据为空，无法同步到临时文件");
    return;
  }

  try {
    const yaml = await import("js-yaml");
    const yamlContent = yaml.dump(workflowData.value, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });

    const tempFile = fileContents.value.get("workflow.yaml.tmp");
    if (tempFile) {
      tempFile.content = yamlContent;
      logInfo("[SkillEditor] 已同步工作流数据到临时文件", {
        nodeCount: workflowData.value.nodes.length,
        edgeCount: workflowData.value.edges.length,
        contentLength: yamlContent.length,
      });
    } else {
      logWarn("[SkillEditor] 临时文件不存在，无法同步");
    }
  } catch (error: any) {
    logError("[SkillEditor] 同步工作流到临时文件失败", error);
  }
}

/**
 * 提交临时文件到原始文件
 * 将 workflow.yaml.tmp 的内容覆盖到 workflow.yaml
 */
async function commitTempFileToOriginal() {
  const tempFile = fileContents.value.get("workflow.yaml.tmp");
  const workflowFile = fileContents.value.get("workflow.yaml");

  if (!tempFile) {
    logWarn("[SkillEditor] 临时文件不存在，无法提交");
    return false;
  }

  if (!workflowFile) {
    logWarn("[SkillEditor] 原始文件不存在，无法提交");
    return false;
  }

  // 将临时文件内容覆盖到原始文件
  workflowFile.content = tempFile.content;
  workflowFile.modified = true;

  logInfo("[SkillEditor] 已将临时文件内容提交到原始文件", {
    contentLength: tempFile.content.length,
  });

  return true;
}

/**
 * 清理工作流临时文件
 */
function cleanupWorkflowTempFile() {
  if (fileContents.value.has("workflow.yaml.tmp")) {
    fileContents.value.delete("workflow.yaml.tmp");
    logInfo("[SkillEditor] 已清理工作流临时文件");
  }
}

/**
 * 切换工作流编辑模式（源码 ↔ 可视化）
 */
async function switchWorkflowEditMode(mode: "source" | "visual") {
  if (mode === workflowEditMode.value) return;

  try {
    logInfo("[SkillEditor] 切换工作流编辑模式", {
      from: workflowEditMode.value,
      to: mode,
    });

    if (mode === "visual") {
      // 源码 → 可视化

      // 1. 创建临时文件
      const tempFileCreated = await createWorkflowTempFile();
      if (!tempFileCreated) {
        ElMessage.error("无法创建工作流临时文件");
        return;
      }

      // 2. 从临时文件读取内容
      const tempFile = fileContents.value.get("workflow.yaml.tmp");
      if (!tempFile) {
        ElMessage.error("临时文件不存在");
        return;
      }

      const yamlContent = tempFile.content;
      if (!yamlContent) {
        ElMessage.error("工作流文件内容为空");
        return;
      }

      // 3. 解析 YAML 为工作流 DSL
      const parseResult = parseWorkflowDSL(yamlContent);

      // 显示警告信息（如果有）
      if (parseResult.warnings && parseResult.warnings.length > 0) {
        const warningMsg = parseResult.warnings
          .map((w) => w.message)
          .join("\n");
        logWarn("[SkillEditor] 工作流解析警告", parseResult.warnings);
        ElMessage.warning({
          message: `工作流解析警告:\n${warningMsg}`,
          duration: 5000,
          showClose: true,
        });
      }

      if (!parseResult.success || !parseResult.data) {
        const errorMsg =
          parseResult.errors?.map((e) => e.message).join("\n") || "未知错误";
        ElMessage.error({
          message: `工作流格式错误，无法切换到可视化模式:\n${errorMsg}`,
          duration: 5000,
          showClose: true,
        });
        logError("[SkillEditor] 工作流解析失败", parseResult.errors);
        return;
      }

      // 4. 设置工作流数据
      workflowData.value = parseResult.data;

      workflowEditMode.value = "visual";
      workflowReady.value = false; // 先设为 false，等待数据准备完成

      // 等待 DOM 更新
      await nextTick();

      // 延迟设置 ready 状态，确保 WorkflowDesigner 完全准备好
      setTimeout(() => {
        workflowReady.value = true;
        workflowKey.value++;
        logInfo("[SkillEditor] 切换到可视化模式成功", {
          nodeCount: workflowData.value?.nodes.length || 0,
          edgeCount: workflowData.value?.edges.length || 0,
        });
      }, 100);
    } else {
      // 可视化 → 源码
      if (!workflowData.value) {
        ElMessage.error("工作流数据为空");
        return;
      }

      // 1. 同步工作流数据到临时文件
      await syncWorkflowToTempFile();

      // 2. 从临时文件读取内容
      const tempFile = fileContents.value.get("workflow.yaml.tmp");
      if (!tempFile) {
        ElMessage.error("临时文件不存在");
        return;
      }

      const yamlContent = tempFile.content;

      // 3. 更新原始文件内容（但不标记为已修改，等用户保存时再提交）
      const workflowFile = fileContents.value.get("workflow.yaml");
      if (workflowFile) {
        workflowFile.content = yamlContent;
        // 注意：这里不设置 modified = true，因为还在编辑中
      }

      workflowEditMode.value = "source";

      // 4. 更新编辑器内容
      if (editorInstance && currentFile.value === "workflow.yaml") {
        isSettingContent = true;
        editorInstance.setValue(yamlContent);
        await nextTick();
        isSettingContent = false;
      }

      logInfo("[SkillEditor] 切换到源码模式成功");
    }
  } catch (error: any) {
    logError("[SkillEditor] 模式切换失败", error);
    ElMessage.error(`模式切换失败: ${error.message}`);
  }
}

/**
 * 保存技能
 */
async function saveSkill() {
  if (saving.value) return;

  saving.value = true;
  try {
    // 1. 如果在可视化模式，先将临时文件提交到原始文件
    if (workflowEditMode.value === "visual") {
      const committed = await commitTempFileToOriginal();
      if (committed) {
        logInfo("[SkillEditor] 已将工作流临时文件提交到原始文件");
      }
    }

    // 2. 解析 SKILL.md
    const skillMdContent = fileContents.value.get("SKILL.md");
    if (!skillMdContent) {
      throw new Error("SKILL.md 文件不存在");
    }

    let { metadata, content } = parseSkillMd(skillMdContent.content);

    // 获取脚本内容
    const scriptContent = fileContents.value.get("scripts/process.ts");

    // 收集其他文件变更
    const files: Array<{
      path: string;
      content: string;
      action: "create" | "update" | "delete";
    }> = [];

    // 检查工作流文件
    let workflowFileParam: any = undefined;
    const workflowFile = fileContents.value.get("workflow.yaml");
    let needUpdateMetadata = false;

    if (workflowFile && workflowFile.modified) {
      // 判断是创建还是更新
      const isNewFile = !skillDetail.value?.workflowFile?.exists;
      const action = isNewFile ? "create" : "update";

      workflowFileParam = {
        action,
        content: workflowFile.content,
        filename: "workflow.yaml",
      };

      logInfo("[SkillEditor] 工作流文件已修改，将保存", {
        action,
        contentLength: workflowFile.content.length,
        isNewFile,
      });

      // 如果是新创建的工作流文件，需要在 SKILL.md 的 metadata 中添加引用
      if (isNewFile && !metadata.includes("workflowFile:")) {
        metadata = metadata.trim() + "\nworkflowFile: workflow.yaml";
        needUpdateMetadata = true;
        logInfo("[SkillEditor] 将在 SKILL.md 中添加 workflowFile 引用");
      }
    }

    fileContents.value.forEach((file, filePath) => {
      // 跳过 SKILL.md、process.ts 和 workflow.yaml（已单独处理）
      if (
        filePath === "SKILL.md" ||
        filePath === "scripts/process.ts" ||
        filePath === "workflow.yaml"
      ) {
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
      workflowFile: workflowFileParam,
    });

    // 标记所有文件为未修改
    fileContents.value.forEach((file) => {
      file.modified = false;
    });

    // 如果更新了 metadata，需要更新 SKILL.md 的内容
    if (needUpdateMetadata && skillMdContent) {
      const updatedSkillMd = `---\n${metadata}\n---\n\n${content}`;
      skillMdContent.content = updatedSkillMd;
      logInfo("[SkillEditor] 已更新 SKILL.md 内容");
    }

    // 重新加载技能详情以更新 workflowFile 状态
    if (workflowFileParam) {
      logInfo("[SkillEditor] 重新加载技能详情以更新工作流文件状态");
      const updatedSkill = await getSkillDetail(skillId.value);

      // 更新 skillDetail
      if (skillDetail.value) {
        skillDetail.value.workflowFile = updatedSkill.workflowFile;
        logInfo("[SkillEditor] 工作流文件状态已更新", {
          exists: updatedSkill.workflowFile?.exists,
          name: updatedSkill.workflowFile?.name,
        });
      }
    }

    // 清除草稿
    clearDraft(skillId.value, "text");
    logInfo("[SkillEditor] 保存成功，已清除草稿");

    ElMessage.success("技能保存成功");
  } catch (error: any) {
    logError("[SkillEditor] 保存失败", error);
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
    scriptContent?.content,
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

    // 获取当前 SKILL.md 内容
    const skillMdFile = fileContents.value.get("SKILL.md");
    if (!skillMdFile) {
      ElMessage.error("SKILL.md 文件不存在");
      return;
    }

    // 解析现有内容，检查是否已有工作流定义
    const { metadata: existingMetadata } = parseSkillMd(skillMdFile.content);

    // 检查是否已经包含工作流定义
    if (existingMetadata.includes("workflow:")) {
      logInfo("[SkillEditor] 检测到已有工作流定义");

      // 提示用户已符合工作流规范
      ElMessageBox.alert(
        "当前 Skill 已包含工作流定义，符合工作流规范。\n\n" +
          "您可以直接切换到工作流模式进行可视化编辑。\n\n" +
          "如需重新生成工作流定义，请先删除现有的 workflow 字段。",
        "无须转换",
        {
          confirmButtonText: "知道了",
          type: "info",
        },
      );
      return;
    }

    // 显示加载提示
    const loadingInstance = ElLoading.service({
      lock: true,
      text: "正在使用 AI 智能转换...",
      background: "rgba(0, 0, 0, 0.7)",
    });

    try {
      // 调用 AI 服务进行转换
      const { convertSkillToWorkflow } = await import("../api/ai");

      const result = await convertSkillToWorkflow(
        skillId.value,
        "zh",
        (step: string, progress: number) => {
          loadingInstance.setText(`${step}... ${progress}%`);
          logInfo("[SkillEditor] 转换进度", { step, progress });
        },
      );

      logInfo("[SkillEditor] AI 转换完成", {
        workflowLength: result.workflow.length,
        unsupportedCount: result.unsupportedPatterns.length,
      });

      // 解析现有内容
      const { metadata: existingMetadata, content: existingContent } =
        parseSkillMd(skillMdFile.content);

      // 将工作流 YAML 添加到 metadata 中
      // 保留原有的 metadata，只添加 workflow 字段
      const updatedMetadata = `${existingMetadata.trim()}\nworkflow: |\n${result.workflow
        .split("\n")
        .map((line) => "  " + line)
        .join("\n")}`;

      // 重新组合 SKILL.md 内容（保留原有内容）
      const updatedSkillMd = `---\n${updatedMetadata}\n---\n\n${existingContent}`;

      // 更新文件内容（标记为已修改，但不自动保存）
      skillMdFile.content = updatedSkillMd;
      skillMdFile.modified = true;

      // 如果当前正在编辑 SKILL.md，更新编辑器内容
      if (currentFile.value === "SKILL.md" && editorInstance) {
        isSettingContent = true;
        editorInstance.setValue(updatedSkillMd);
        setTimeout(() => {
          isSettingContent = false;
        }, 100);
        logInfo("[SkillEditor] 编辑器内容已更新");
      }

      logInfo("[SkillEditor] SKILL.md 已更新，等待用户保存");

      // 构建提示消息
      let message = "AI 智能转换完成！已在 SKILL.md 中添加工作流定义。\n\n";
      message += "修改内容：\n";
      message += "- 在 metadata 中添加了 workflow 字段\n";
      message += `- 工作流包含 ${(result.workflow.match(/- id:/g) || []).length} 个节点\n`;

      if (result.unsupportedPatterns.length > 0) {
        message += `\n⚠️ 检测到 ${result.unsupportedPatterns.length} 个不支持的模式：\n`;
        result.unsupportedPatterns.forEach((pattern, index) => {
          message += `${index + 1}. ${pattern}\n`;
        });
        message += "\n建议手动检查和调整这些部分。";
      }

      message += "\n\n请检查修改内容，确认无误后保存。";
      message += "\n保存后可切换到工作流模式进行可视化编辑。";

      // 显示详细提示
      ElMessageBox.alert(message, "转换完成", {
        confirmButtonText: "确定",
        type: result.unsupportedPatterns.length > 0 ? "warning" : "success",
        dangerouslyUseHTMLString: false,
      });
    } finally {
      loadingInstance.close();
    }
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
 * 处理工作流保存
 * 注意：这里的"保存"是指在可视化编辑器中的保存操作
 * 实际上是同步到临时文件，真正保存到磁盘需要用户点击"保存技能"按钮
 */
async function handleWorkflowSave(workflow: WorkflowDSL) {
  logInfo("[SkillEditor] 工作流设计器触发保存", {
    nodesCount: workflow.nodes.length,
    edgesCount: workflow.edges.length,
  });

  try {
    // 更新工作流数据
    workflowData.value = workflow;
    workflowModified.value = true;

    // 同步到临时文件
    await syncWorkflowToTempFile();

    // 同时更新原始文件的内容（但不标记为已修改）
    const yaml = await import("js-yaml");
    const yamlContent = yaml.dump(workflow, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });

    const workflowFile = fileContents.value.get("workflow.yaml");
    if (workflowFile) {
      workflowFile.content = yamlContent;
      // 注意：这里不设置 modified = true，因为还在编辑中
      logInfo("[SkillEditor] 工作流内容已同步到内存");
    }

    // 触发自动保存草稿
    triggerAutoSave();

    ElMessage.success("工作流已保存到临时文件");
  } catch (error: any) {
    logError("[SkillEditor] 工作流同步失败", error);
    ElMessage.error(`工作流同步失败: ${error.message}`);
  }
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
 * 刷新页面内容
 */
async function refreshSkill() {
  logInfo("[SkillEditor] 开始刷新页面内容");

  try {
    // 检查是否有未保存的修改
    const hasTextModified = Array.from(fileContents.value.values()).some(
      (f) => f.modified,
    );
    const hasWorkflowModified = workflowModified.value;

    if (hasTextModified || hasWorkflowModified) {
      // 有未保存的修改，询问用户
      await ElMessageBox.confirm(
        "有未保存的修改，刷新将丢失这些修改。确定要刷新吗？",
        "确认刷新",
        {
          confirmButtonText: "刷新",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
    }

    // 彻底清除所有缓存和状态
    if (skillId.value) {
      logInfo("[SkillEditor] 清除所有缓存", { skillId: skillId.value });

      // 清除草稿缓存
      clearDraft(skillId.value, "text");
      clearDraft(skillId.value, "workflow");

      // 清除视口状态缓存
      const viewportKey = `skill_viewport_${skillId.value}`;
      localStorage.removeItem(viewportKey);

      // 清除最后编辑模式缓存
      const modeKey = `skill_last_mode_${skillId.value}`;
      localStorage.removeItem(modeKey);

      logInfo("[SkillEditor] 所有缓存已清除");
    }

    // 清空当前状态
    fileContents.value.clear();
    currentFile.value = "SKILL.md";
    workflowData.value = null;
    workflowModified.value = false;
    skillDetail.value = null;
    // hasWorkflowFile 是计算属性，会自动更新

    // 销毁并重建编辑器实例
    if (editorInstance) {
      logInfo("[SkillEditor] 销毁旧的编辑器实例");
      editorInstance.dispose();
      editorInstance = null;
    }

    // 重新加载技能详情
    logInfo("[SkillEditor] 重新加载技能详情");
    await loadSkillDetail();

    // 等待 DOM 更新后重新初始化编辑器
    await nextTick();
    logInfo("[SkillEditor] 重新初始化编辑器");
    initMonacoEditor();

    // 编辑器初始化后，打开默认文件
    await nextTick();
    if (currentFile.value) {
      openFile(currentFile.value);
    }

    ElMessage.success("页面内容已刷新");
    logInfo("[SkillEditor] 页面内容刷新完成");
  } catch (error: any) {
    if (error !== "cancel") {
      logError("[SkillEditor] 刷新页面失败", error);
      ElMessage.error(`刷新失败: ${error.message}`);
    }
  }
}

/**
 * 返回技能管理页面
 */
function goBack() {
  logInfo("[SkillEditor] 准备退出编辑器");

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
        // 清除所有缓存和状态
        cleanupBeforeExit();
        router.push("/skills");
      })
      .catch(() => {
        // 用户取消
        logInfo("[SkillEditor] 用户取消退出");
      });
  } else {
    // 清除所有缓存和状态
    cleanupBeforeExit();
    router.push("/skills");
  }
}

/**
 * 退出前清理
 */
function cleanupBeforeExit() {
  logInfo("[SkillEditor] 开始清理退出前的资源");

  // 清理工作流临时文件
  cleanupWorkflowTempFile();

  // 清除自动保存定时器
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }

  // 清除所有草稿缓存
  if (skillId.value) {
    logInfo("[SkillEditor] 清除草稿缓存", { skillId: skillId.value });
    clearDraft(skillId.value, "text");
    clearDraft(skillId.value, "workflow");

    // 清除视口状态缓存
    const viewportKey = `skill_viewport_${skillId.value}`;
    localStorage.removeItem(viewportKey);
    logInfo("[SkillEditor] 清除视口状态缓存", { key: viewportKey });
  }

  // 清空所有状态
  fileContents.value.clear();
  currentFile.value = "SKILL.md";
  workflowData.value = null;
  workflowModified.value = false;
  skillDetail.value = null;
  // hasWorkflowFile 是计算属性，会自动更新

  // 销毁编辑器实例
  if (editorInstance) {
    logInfo("[SkillEditor] 销毁 Monaco 编辑器实例");
    editorInstance.dispose();
    editorInstance = null;
  }

  logInfo("[SkillEditor] 退出前清理完成");
}

/**
 * 组件挂载
 */
onMounted(async () => {
  logInfo("[SkillEditor] 组件挂载");

  // 清理过期草稿
  cleanupExpiredDrafts();

  // 加载技能详情
  await loadSkillDetail();

  // 等待 DOM 更新后初始化编辑器
  await nextTick();
  initMonacoEditor();

  // 编辑器初始化后，确保打开默认文件
  if (currentFile.value) {
    openFile(currentFile.value);
  }
});

/**
 * 组件激活（从 keep-alive 缓存中恢复）
 */
onActivated(async () => {
  logInfo("[SkillEditor] 组件激活（从缓存恢复）", {
    skillId: skillId.value,
    routeSkillId: route.params.id,
  });

  // 检查是否切换到了不同的 skill
  const routeSkillId = route.params.id as string;
  if (routeSkillId && routeSkillId !== skillId.value) {
    logInfo("[SkillEditor] 检测到 skill 切换，重新加载", {
      oldSkillId: skillId.value,
      newSkillId: routeSkillId,
    });

    // 清除旧的缓存
    if (skillId.value) {
      clearDraft(skillId.value, "text");
      clearDraft(skillId.value, "workflow");
    }

    // 清空当前状态
    fileContents.value.clear();
    currentFile.value = "SKILL.md";
    workflowData.value = null;
    workflowModified.value = false;
    skillDetail.value = null;

    // 重新加载新的技能详情
    await loadSkillDetail();

    // 等待 DOM 更新后重新初始化编辑器
    await nextTick();
    if (editorInstance) {
      // 编辑器已存在，只需更新内容
      if (currentFile.value) {
        openFile(currentFile.value);
      }
    } else {
      // 编辑器不存在，重新初始化
      initMonacoEditor();
      if (currentFile.value) {
        openFile(currentFile.value);
      }
    }
  } else {
    logInfo("[SkillEditor] 相同 skill，保持当前状态");
  }
});

/**
 * 监听当前文件变化，更新兼容性状态
 */
watch(currentFile, () => {
  if (
    currentFile.value === "SKILL.md" ||
    currentFile.value === "scripts/process.ts"
  ) {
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
    // 工作流数据变化时触发自动保存
    if (newData && oldData) {
      logInfo("[SkillEditor] 工作流数据变化，触发自动保存");
      triggerAutoSave();
    }
  },
  { deep: true },
);

/**
 * 组件卸载
 */
onUnmounted(() => {
  logInfo("[SkillEditor] 组件卸载，清理资源");
  cleanupBeforeExit();
  logInfo("[SkillEditor] 组件卸载完成");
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

/* 移除了 mode-switcher 相关样式 */

/* 工作流可视化编辑器 */
.workflow-visual-editor {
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

.toolbar-btn-primary {
  width: auto;
  padding: 0 12px;
  gap: 6px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #ffffff;
  font-weight: 500;
}

.toolbar-btn-primary:hover {
  background: linear-gradient(135deg, #5568d3 0%, #6a3f8f 100%);
  color: #ffffff;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.toolbar-btn-primary:active {
  background: linear-gradient(135deg, #4a5bc4 0%, #5d3680 100%);
  transform: translateY(0);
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
</style>
