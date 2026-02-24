<template>
  <div class="json-viewer">
    <MonacoEditor
      :model-value="formattedJson"
      language="json"
      :height="height"
      :readonly="true"
      theme="vs"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import MonacoEditor from "../MonacoEditor.vue";

/**
 * 组件属性
 */
interface Props {
  data: any;
  height?: string;
}

const props = withDefaults(defineProps<Props>(), {
  height: "400px",
});

/**
 * 格式化的 JSON
 */
const formattedJson = computed(() => {
  try {
    return JSON.stringify(props.data, null, 2);
  } catch (error) {
    return String(props.data);
  }
});
</script>

<style scoped>
.json-viewer {
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  overflow: hidden;
}
</style>
