<template>
  <div
    ref="editorContainer"
    class="monaco-editor-wrapper"
    :style="{ height: `${height}px` }"
  ></div>
</template>

<script setup lang="ts">
import * as monaco from "monaco-editor";
import { onMounted, onUnmounted, ref, watch } from "vue";

/**
 * 组件属性
 */
interface Props {
  modelValue: string;
  language?: string;
  height?: number;
  readonly?: boolean;
  theme?: "vs-dark" | "vs-light";
}

const props = withDefaults(defineProps<Props>(), {
  language: "javascript",
  height: 200,
  readonly: false,
  theme: "vs-dark",
});

/**
 * 组件事件
 */
interface Emits {
  (e: "update:modelValue", value: string): void;
  (e: "change", value: string): void;
}

const emit = defineEmits<Emits>();

/**
 * 编辑器容器引用
 */
const editorContainer = ref<HTMLElement | null>(null);

/**
 * 编辑器实例
 */
let editorInstance: monaco.editor.IStandaloneCodeEditor | null = null;

/**
 * 是否正在程序设置内容
 */
let isSettingContent = false;

/**
 * 初始化编辑器
 */
function initEditor() {
  if (!editorContainer.value) return;

  // 创建编辑器实例
  editorInstance = monaco.editor.create(editorContainer.value, {
    value: props.modelValue,
    language: props.language,
    theme: props.theme,
    automaticLayout: true,
    minimap: { enabled: false },
    fontSize: 13,
    lineNumbers: "on",
    scrollBeyondLastLine: false,
    wordWrap: "on",
    tabSize: 2,
    readOnly: props.readonly,
    // 禁用需要 Web Worker 的功能
    codeLens: false,
  });

  // 监听内容变化
  editorInstance.onDidChangeModelContent(() => {
    if (isSettingContent || !editorInstance) return;

    const value = editorInstance.getValue();
    emit("update:modelValue", value);
    emit("change", value);
  });
}

/**
 * 监听 modelValue 变化
 */
watch(
  () => props.modelValue,
  (newValue) => {
    if (!editorInstance) return;

    const currentValue = editorInstance.getValue();
    if (newValue !== currentValue) {
      isSettingContent = true;
      editorInstance.setValue(newValue);
      setTimeout(() => {
        isSettingContent = false;
      }, 100);
    }
  },
);

/**
 * 监听语言变化
 */
watch(
  () => props.language,
  (newLanguage) => {
    if (!editorInstance) return;

    const model = editorInstance.getModel();
    if (model) {
      monaco.editor.setModelLanguage(model, newLanguage);
    }
  },
);

/**
 * 监听主题变化
 */
watch(
  () => props.theme,
  (newTheme) => {
    if (editorInstance) {
      monaco.editor.setTheme(newTheme);
    }
  },
);

/**
 * 监听只读状态变化
 */
watch(
  () => props.readonly,
  (newReadonly) => {
    if (editorInstance) {
      editorInstance.updateOptions({ readOnly: newReadonly });
    }
  },
);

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
  if (editorInstance) {
    editorInstance.dispose();
    editorInstance = null;
  }
});
</script>

<style scoped>
.monaco-editor-wrapper {
  width: 100%;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
}
</style>
