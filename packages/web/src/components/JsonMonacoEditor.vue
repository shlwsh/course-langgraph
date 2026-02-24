<template>
  <div class="json-monaco-editor">
    <MonacoEditor
      v-model="localValue"
      language="json"
      :height="height"
      :readonly="readonly"
      :theme="theme"
      @update:modelValue="handleUpdate"
    />
    <div v-if="validationError" class="validation-error">
      <el-alert type="error" :closable="false">
        <template #title>
          <span>JSON 格式错误</span>
        </template>
        {{ validationError }}
      </el-alert>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import MonacoEditor from "./MonacoEditor.vue";

/**
 * 组件属性
 */
interface Props {
  modelValue: any;
  height?: string;
  readonly?: boolean;
  theme?: string;
}

const props = withDefaults(defineProps<Props>(), {
  height: "400px",
  readonly: false,
  theme: "vs-dark",
});

/**
 * 组件事件
 */
interface Emits {
  (e: "update:modelValue", value: any): void;
}

const emit = defineEmits<Emits>();

/**
 * 本地值（字符串格式）
 */
const localValue = ref("");

/**
 * 验证错误
 */
const validationError = ref("");

/**
 * 初始化本地值
 */
function initLocalValue() {
  try {
    if (typeof props.modelValue === "string") {
      localValue.value = props.modelValue;
    } else {
      localValue.value = JSON.stringify(props.modelValue, null, 2);
    }
    validationError.value = "";
  } catch (error: any) {
    console.error("[JsonMonacoEditor] 初始化失败", error);
    validationError.value = error.message;
  }
}

/**
 * 监听 modelValue 变化
 */
watch(
  () => props.modelValue,
  () => {
    initLocalValue();
  },
  { immediate: true },
);

/**
 * 处理更新
 */
function handleUpdate(value: string) {
  try {
    // 验证 JSON 格式
    const parsed = JSON.parse(value);
    validationError.value = "";
    emit("update:modelValue", parsed);
    console.log("[JsonMonacoEditor] JSON 已更新");
  } catch (error: any) {
    validationError.value = error.message;
    console.warn("[JsonMonacoEditor] JSON 格式错误", error.message);
  }
}
</script>

<style scoped>
.json-monaco-editor {
  position: relative;
}

.validation-error {
  margin-top: 8px;
}
</style>
