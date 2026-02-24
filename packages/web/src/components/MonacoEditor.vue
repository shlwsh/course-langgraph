<template>
  <div :class="['monaco-editor-wrapper', { 'is-fullscreen': isFullscreen }]">
    <!-- 工具栏 -->
    <div class="editor-toolbar">
      <div class="toolbar-left">
        <el-select
          v-model="currentLanguage"
          size="small"
          style="width: 120px"
          @change="handleLanguageChange"
        >
          <el-option label="TypeScript" value="typescript" />
          <el-option label="JavaScript" value="javascript" />
          <el-option label="JSON" value="json" />
          <el-option label="YAML" value="yaml" />
          <el-option label="Markdown" value="markdown" />
        </el-select>
      </div>

      <div class="toolbar-right">
        <el-button size="small" @click="handleImportFile">
          <el-icon><Upload /></el-icon>
          导入文件
        </el-button>
        <el-button size="small" @click="handleCopy">
          <el-icon><CopyDocument /></el-icon>
          复制
        </el-button>
        <el-button size="small" @click="handlePaste">
          <el-icon><DocumentCopy /></el-icon>
          粘贴
        </el-button>
        <el-button size="small" @click="handleFormat">
          <el-icon><MagicStick /></el-icon>
          格式化
        </el-button>
        <el-button size="small" @click="toggleFullscreen">
          <el-icon>
            <FullScreen v-if="!isFullscreen" />
            <Close v-else />
          </el-icon>
          {{ isFullscreen ? "退出全屏" : "全屏" }}
        </el-button>
      </div>
    </div>

    <!-- 编辑器容器 -->
    <div
      ref="editorContainer"
      class="editor-container"
      :style="{ height: currentHeight }"
    ></div>

    <!-- 隐藏的文件输入 -->
    <input
      ref="fileInput"
      type="file"
      style="display: none"
      @change="handleFileChange"
    />
  </div>
</template>

<script setup lang="ts">
import {
    Close,
    CopyDocument,
    DocumentCopy,
    FullScreen,
    MagicStick,
    Upload,
} from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import * as monaco from "monaco-editor";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";

/**
 * 组件属性
 */
interface Props {
  modelValue: string;
  language?: string;
  height?: string;
  readonly?: boolean;
  theme?: string;
}

const props = withDefaults(defineProps<Props>(), {
  language: "typescript",
  height: "600px", // 增加默认高度
  readonly: false,
  theme: "vs-dark",
});

/**
 * 组件事件
 */
interface Emits {
  (e: "update:modelValue", value: string): void;
}

const emit = defineEmits<Emits>();

/**
 * 编辑器实例
 */
let editor: monaco.editor.IStandaloneCodeEditor | null = null;

/**
 * 编辑器容器引用
 */
const editorContainer = ref<HTMLElement | null>(null);

/**
 * 文件输入引用
 */
const fileInput = ref<HTMLInputElement | null>(null);

/**
 * 当前语言
 */
const currentLanguage = ref(props.language);

/**
 * 是否全屏
 */
const isFullscreen = ref(false);

/**
 * 当前高度（计算属性）
 */
const currentHeight = computed(() => {
  if (isFullscreen.value) {
    return "calc(100vh - 60px)"; // 全屏时减去工具栏高度
  }
  return props.height;
});

/**
 * 初始化编辑器
 */
function initEditor() {
  if (!editorContainer.value) return;

  // 创建编辑器实例
  editor = monaco.editor.create(editorContainer.value, {
    value: props.modelValue,
    language: currentLanguage.value,
    theme: props.theme,
    readOnly: props.readonly,
    automaticLayout: true,
    minimap: {
      enabled: true,
    },
    scrollBeyondLastLine: false,
    fontSize: 14,
    lineNumbers: "on",
    roundedSelection: false,
    scrollbar: {
      verticalScrollbarSize: 10,
      horizontalScrollbarSize: 10,
    },
    tabSize: 2,
    insertSpaces: true,
    wordWrap: "on",
  });

  // 监听内容变化
  editor.onDidChangeModelContent(() => {
    if (editor) {
      emit("update:modelValue", editor.getValue());
    }
  });

  console.log("[MonacoEditor] 编辑器已初始化", {
    language: currentLanguage.value,
    readonly: props.readonly,
  });
}

/**
 * 监听 modelValue 变化
 */
watch(
  () => props.modelValue,
  (newValue) => {
    if (editor && editor.getValue() !== newValue) {
      editor.setValue(newValue);
    }
  },
);

/**
 * 处理语言切换
 */
function handleLanguageChange(language: string) {
  if (editor) {
    const model = editor.getModel();
    if (model) {
      monaco.editor.setModelLanguage(model, language);
      console.log("[MonacoEditor] 语言已切换", { language });
    }
  }
}

/**
 * 处理导入文件
 */
function handleImportFile() {
  fileInput.value?.click();
}

/**
 * 处理文件选择
 */
async function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];

  if (!file) return;

  try {
    const text = await file.text();
    if (editor) {
      editor.setValue(text);
      ElMessage.success("文件导入成功");
      console.log("[MonacoEditor] 文件已导入", {
        fileName: file.name,
        size: file.size,
      });
    }
  } catch (error: any) {
    ElMessage.error(`文件导入失败: ${error.message}`);
    console.error("[MonacoEditor] 文件导入失败", error);
  }

  // 清空文件输入
  target.value = "";
}

/**
 * 处理复制
 */
async function handleCopy() {
  if (!editor) return;

  try {
    const value = editor.getValue();
    await navigator.clipboard.writeText(value);
    ElMessage.success("已复制到剪贴板");
    console.log("[MonacoEditor] 内容已复制");
  } catch (error: any) {
    ElMessage.error(`复制失败: ${error.message}`);
    console.error("[MonacoEditor] 复制失败", error);
  }
}

/**
 * 处理粘贴
 */
async function handlePaste() {
  if (!editor) return;

  try {
    const text = await navigator.clipboard.readText();
    editor.setValue(text);
    ElMessage.success("已粘贴内容");
    console.log("[MonacoEditor] 内容已粘贴");
  } catch (error: any) {
    ElMessage.error(`粘贴失败: ${error.message}`);
    console.error("[MonacoEditor] 粘贴失败", error);
  }
}

/**
 * 处理格式化
 */
function handleFormat() {
  if (!editor) return;

  try {
    editor.getAction("editor.action.formatDocument")?.run();
    ElMessage.success("代码已格式化");
    console.log("[MonacoEditor] 代码已格式化");
  } catch (error: any) {
    ElMessage.error(`格式化失败: ${error.message}`);
    console.error("[MonacoEditor] 格式化失败", error);
  }
}

/**
 * 切换全屏
 */
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;

  console.log(
    "[MonacoEditor]",
    isFullscreen.value ? "进入全屏模式" : "退出全屏模式",
  );

  // 触发编辑器布局更新
  setTimeout(() => {
    editor?.layout();
  }, 100);
}

/**
 * 组件挂载
 */
onMounted(() => {
  initEditor();
});

/**
 * 组件卸载
 */
onUnmounted(() => {
  if (editor) {
    editor.dispose();
    editor = null;
    console.log("[MonacoEditor] 编辑器已销毁");
  }
});
</script>

<style scoped>
.monaco-editor-wrapper {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
  background: var(--el-bg-color);
  height: 100%; /* 确保容器有高度 */
}

/* 全屏模式 */
.monaco-editor-wrapper.is-fullscreen {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9999;
  border-radius: 0;
  margin: 0;
  height: 100vh; /* 全屏时占满视口 */
}

.editor-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.editor-container {
  flex: 1;
  position: relative;
  min-height: 0; /* 重要：允许 flex 子元素缩小 */
  overflow: hidden; /* 防止内容溢出 */
}

/* 全屏时的背景遮罩 */
.monaco-editor-wrapper.is-fullscreen::before {
  content: "";
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.95);
  z-index: -1;
}
</style>
