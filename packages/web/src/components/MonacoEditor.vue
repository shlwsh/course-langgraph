<template>
  <div ref="editorContainer" class="monaco-editor-container"></div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import loader from '@monaco-editor/loader';
import type * as Monaco from 'monaco-editor';

/**
 * 组件属性
 */
interface Props {
  modelValue: string;
  language?: string;
  theme?: 'vs' | 'vs-dark' | 'hc-black';
  readonly?: boolean;
  options?: Monaco.editor.IStandaloneEditorConstructionOptions;
}

const props = withDefaults(defineProps<Props>(), {
  language: 'typescript',
  theme: 'vs-dark',
  readonly: false,
  options: () => ({})
});

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:modelValue', value: string): void;
  (e: 'change', value: string): void;
  (e: 'save'): void;
}

const emit = defineEmits<Emits>();

// 引用
const editorContainer = ref<HTMLElement | null>(null);
let editor: Monaco.editor.IStandaloneCodeEditor | null = null;
let monaco: typeof Monaco | null = null;

/**
 * 初始化编辑器
 */
async function initEditor() {
  if (!editorContainer.value) return;

  try {
    // 加载 Monaco Editor
    monaco = await loader.init();

    // 创建编辑器实例
    editor = monaco.editor.create(editorContainer.value, {
      value: props.modelValue,
      language: props.language,
      theme: props.theme,
      readOnly: props.readonly,
      automaticLayout: true,
      minimap: { enabled: true },
      fontSize: 14,
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      tabSize: 2,
      insertSpaces: true,
      ...props.options
    });

    // 监听内容变化
    editor.onDidChangeModelContent(() => {
      if (editor) {
        const value = editor.getValue();
        emit('update:modelValue', value);
        emit('change', value);
      }
    });

    // 监听保存快捷键 (Ctrl+S / Cmd+S)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      emit('save');
    });
  } catch (error) {
    console.error('Monaco Editor 初始化失败:', error);
  }
}

/**
 * 监听 modelValue 变化
 */
watch(() => props.modelValue, (newValue) => {
  if (editor && editor.getValue() !== newValue) {
    editor.setValue(newValue);
  }
});

/**
 * 监听语言变化
 */
watch(() => props.language, (newLanguage) => {
  if (editor && monaco) {
    const model = editor.getModel();
    if (model) {
      monaco.editor.setModelLanguage(model, newLanguage);
    }
  }
});

/**
 * 监听主题变化
 */
watch(() => props.theme, (newTheme) => {
  if (monaco) {
    monaco.editor.setTheme(newTheme);
  }
});

/**
 * 监听只读状态变化
 */
watch(() => props.readonly, (newReadonly) => {
  if (editor) {
    editor.updateOptions({ readOnly: newReadonly });
  }
});

/**
 * 暴露方法给父组件
 */
defineExpose({
  /**
   * 获取编辑器实例
   */
  getEditor: () => editor,
  
  /**
   * 获取 Monaco 实例
   */
  getMonaco: () => monaco,
  
  /**
   * 设置值
   */
  setValue: (value: string) => {
    if (editor) {
      editor.setValue(value);
    }
  },
  
  /**
   * 获取值
   */
  getValue: () => {
    return editor?.getValue() || '';
  },
  
  /**
   * 聚焦编辑器
   */
  focus: () => {
    editor?.focus();
  },
  
  /**
   * 格式化文档
   */
  format: async () => {
    if (editor) {
      await editor.getAction('editor.action.formatDocument')?.run();
    }
  }
});

onMounted(() => {
  initEditor();
});

onBeforeUnmount(() => {
  // 销毁编辑器实例
  if (editor) {
    editor.dispose();
    editor = null;
  }
});
</script>

<style scoped>
.monaco-editor-container {
  width: 100%;
  height: 100%;
  min-height: 400px;
}
</style>
