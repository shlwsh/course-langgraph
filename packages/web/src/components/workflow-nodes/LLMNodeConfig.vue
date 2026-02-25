<template>
  <LLMNodeConfigEnhanced v-model="config" />
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import LLMNodeConfigEnhanced from "./LLMNodeConfigEnhanced.vue";

/**
 * LLM 节点配置组件
 *
 * 使用增强版组件提供更好的编辑体验
 */

const props = defineProps<{
  modelValue: any;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: any): void;
}>();

const config = reactive({
  ...props.modelValue,
});

watch(
  config,
  (newValue) => {
    emit("update:modelValue", newValue);
  },
  { deep: true },
);

watch(
  () => props.modelValue,
  (newValue) => {
    if (newValue) {
      Object.assign(config, newValue);
    }
  },
  { deep: true },
);
</script>
