<template>
  <div class="output-node-config">
    <el-form-item label="返回类型">
      <el-select v-model="config.returnType" placeholder="选择返回类型">
        <el-option label="字符串" value="string" />
        <el-option label="数字" value="number" />
        <el-option label="布尔值" value="boolean" />
        <el-option label="对象" value="object" />
        <el-option label="数组" value="array" />
        <el-option label="任意类型" value="any" />
      </el-select>
    </el-form-item>

    <el-form-item label="返回描述">
      <el-input
        v-model="config.returnDescription"
        type="textarea"
        :rows="3"
        placeholder="描述返回值的含义和结构"
      />
    </el-form-item>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';

/**
 * 组件属性
 */
interface Props {
  modelValue: Record<string, any>;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:modelValue', value: Record<string, any>): void;
}

const emit = defineEmits<Emits>();

/**
 * 配置
 */
const config = ref({
  returnType: props.modelValue.returnType || 'object',
  returnDescription: props.modelValue.returnDescription || ''
});

/**
 * 监听配置变化
 */
watch(
  config,
  (newConfig) => {
    emit('update:modelValue', newConfig);
  },
  { deep: true }
);
</script>

<style scoped>
.output-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>
