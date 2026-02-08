<template>
  <div class="transform-node-config">
    <el-form-item label="转换操作">
      <el-select v-model="config.operation" placeholder="选择操作">
        <el-option label="映射 (map)" value="map" />
        <el-option label="过滤 (filter)" value="filter" />
        <el-option label="归约 (reduce)" value="reduce" />
        <el-option label="排序 (sort)" value="sort" />
        <el-option label="分组 (group)" value="group" />
      </el-select>
    </el-form-item>

    <el-form-item label="转换表达式">
      <el-input
        v-model="config.expression"
        type="textarea"
        :rows="6"
        placeholder="例如: item => item.value * 2"
      />
      <div class="help-text">
        JavaScript 表达式或函数体
      </div>
    </el-form-item>

    <el-form-item label="输出字段名">
      <el-input
        v-model="config.outputField"
        placeholder="转换结果存储的字段名"
      />
    </el-form-item>

    <el-alert
      title="示例"
      type="success"
      :closable="false"
    >
      <div>map: item => ({ ...item, doubled: item.value * 2 })</div>
      <div>filter: item => item.status === 'active'</div>
      <div>reduce: (acc, item) => acc + item.value, 0</div>
    </el-alert>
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
  operation: props.modelValue.operation || 'map',
  expression: props.modelValue.expression || '',
  outputField: props.modelValue.outputField || ''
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
.transform-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.help-text {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

:deep(.el-alert__description) {
  font-size: 12px;
  line-height: 1.6;
}

:deep(.el-alert__description div) {
  margin: 4px 0;
}
</style>
