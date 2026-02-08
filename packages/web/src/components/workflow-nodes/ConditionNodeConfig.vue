<template>
  <div class="condition-node-config">
    <el-form-item label="条件表达式">
      <el-input
        v-model="config.condition"
        type="textarea"
        :rows="4"
        placeholder="例如: data.status === 'active'"
      />
      <div class="help-text">
        可以使用 data 访问输入数据
      </div>
    </el-form-item>

    <el-form-item label="比较操作符">
      <el-select v-model="config.operator" placeholder="选择操作符">
        <el-option label="等于 (==)" value="==" />
        <el-option label="不等于 (!=)" value="!=" />
        <el-option label="大于 (>)" value=">" />
        <el-option label="小于 (<)" value="<" />
        <el-option label="大于等于 (>=)" value=">=" />
        <el-option label="小于等于 (<=)" value="<=" />
        <el-option label="包含 (includes)" value="includes" />
        <el-option label="开始于 (startsWith)" value="startsWith" />
        <el-option label="结束于 (endsWith)" value="endsWith" />
      </el-select>
    </el-form-item>

    <el-form-item label="比较值">
      <el-input
        v-model="config.value"
        placeholder="用于比较的值"
      />
    </el-form-item>

    <el-alert
      title="提示"
      type="info"
      :closable="false"
      show-icon
    >
      条件节点会根据表达式结果分支到 true 或 false 路径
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
  condition: props.modelValue.condition || '',
  operator: props.modelValue.operator || '==',
  value: props.modelValue.value || ''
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
.condition-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.help-text {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
