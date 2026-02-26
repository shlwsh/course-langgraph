<template>
  <div class="yaml-diff-viewer">
    <div class="diff-header">
      <div class="diff-label">
        <span class="label-dot dot-original"></span>
        <span>{{ originalLabel }}</span>
        <span v-if="!original" class="label-hint">（新建文件）</span>
      </div>
      <div class="diff-label">
        <span class="label-dot dot-modified"></span>
        <span>{{ modifiedLabel }}</span>
        <span v-if="hasDiff" class="label-hint label-changed">已修改</span>
      </div>
    </div>
    <div ref="diffContainer" class="diff-container"></div>
  </div>
</template>

<script setup lang="ts">
import * as monaco from "monaco-editor";
import { nextTick, onMounted, onUnmounted, ref, watch } from "vue";

interface Props {
  original: string;
  modified: string;
  height?: string;
  originalLabel?: string;
  modifiedLabel?: string;
}

const props = withDefaults(defineProps<Props>(), {
  height: "560px",
  originalLabel: "磁盘文件（已保存）",
  modifiedLabel: "当前编辑状态",
});

interface Emits {
  (e: "update:modified", value: string): void;
}

const emit = defineEmits<Emits>();

const diffContainer = ref<HTMLDivElement>();
const hasDiff = ref(false);

let diffEditor: monaco.editor.IStandaloneDiffEditor | null = null;
let originalModel: monaco.editor.ITextModel | null = null;
let modifiedModel: monaco.editor.ITextModel | null = null;

onMounted(async () => {
  // 等待 Vue DOM 渲染完成，再等对话框过渡动画结束后初始化 Monaco
  await nextTick();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      initEditor();
    });
  });
});

function initEditor() {
  if (!diffContainer.value) {
    console.warn("[WorkflowYamlDiffViewer] diffContainer 不存在");
    return;
  }

  console.log("[WorkflowYamlDiffViewer] 初始化编辑器", {
    originalLength: props.original.length,
    modifiedLength: props.modified.length,
    originalPreview: props.original.substring(0, 100),
    modifiedPreview: props.modified.substring(0, 100),
  });

  diffEditor = monaco.editor.createDiffEditor(diffContainer.value, {
    automaticLayout: true,
    theme: "vs-dark",
    renderSideBySide: true,
    ignoreTrimWhitespace: false,
    renderIndicators: true,
    enableSplitViewResizing: true,
    originalEditable: false,
    fontSize: 13,
    lineNumbers: "on",
    scrollBeyondLastLine: false,
    minimap: { enabled: false },
  });

  originalModel = monaco.editor.createModel(props.original || "", "yaml");
  modifiedModel = monaco.editor.createModel(props.modified || "", "yaml");

  diffEditor.setModel({ original: originalModel, modified: modifiedModel });

  console.log("[WorkflowYamlDiffViewer] 编辑器初始化完成", {
    originalModelValue: originalModel.getValue().length,
    modifiedModelValue: modifiedModel.getValue().length,
  });

  // 监听右侧（当前状态）内容变化
  modifiedModel.onDidChangeContent(() => {
    const val = modifiedModel!.getValue();
    emit("update:modified", val);
    hasDiff.value = val !== originalModel!.getValue();
  });

  hasDiff.value = props.original !== props.modified;
}

watch(
  () => props.original,
  (val) => {
    console.log("[WorkflowYamlDiffViewer] original 变化", {
      hasModel: !!originalModel,
      newLength: val.length,
      preview: val.substring(0, 100),
    });

    if (originalModel) {
      const currentValue = originalModel.getValue();
      if (currentValue !== val) {
        console.log("[WorkflowYamlDiffViewer] 更新 original model");
        originalModel.setValue(val || "");
        hasDiff.value = val !== modifiedModel?.getValue();
      }
    }
  },
);

watch(
  () => props.modified,
  (val) => {
    console.log("[WorkflowYamlDiffViewer] modified 变化", {
      hasModel: !!modifiedModel,
      newLength: val.length,
      preview: val.substring(0, 100),
    });

    if (modifiedModel) {
      const currentValue = modifiedModel.getValue();
      if (currentValue !== val) {
        console.log("[WorkflowYamlDiffViewer] 更新 modified model");
        modifiedModel.setValue(val || "");
        hasDiff.value = val !== originalModel?.getValue();
      }
    }
  },
);

onUnmounted(() => {
  originalModel?.dispose();
  modifiedModel?.dispose();
  diffEditor?.dispose();
  diffEditor = null;
  originalModel = null;
  modifiedModel = null;
});
</script>

<style scoped>
.yaml-diff-viewer {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #1e1e1e;
}

.diff-header {
  display: flex;
  align-items: center;
  background: #252526;
  border-bottom: 1px solid #3d3d3d;
}

.diff-label {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  font-size: 12px;
  color: #cccccc;
  font-family: monospace;
}

.diff-label:first-child {
  border-right: 1px solid #3d3d3d;
}

.label-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot-original {
  background: #6c757d;
}

.dot-modified {
  background: #3b82f6;
}

.label-hint {
  color: #6c757d;
  font-size: 11px;
}

.label-changed {
  color: #f59e0b;
}

.diff-container {
  flex: 1;
  overflow: hidden;
}
</style>
