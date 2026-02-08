<template>
  <div class="parallel-node-config">
    <el-form-item label="并行任务数">
      <el-input-number
        v-model="config.concurrency"
        :min="1"
        :max="10"
      />
      <div class="help-text">
        同时执行的任务数量
      </div>
    </el-form-item>

    <el-form-item label="超时时间">
      <el-input-number
        v-model="config.timeout"
        :min="1000"
        :max="300000"
        :step="1000"
      />
      <span class="unit-text">毫秒</span>
      <div class="help-text">
        所有并行任务的总超时时间
      </div>
    </el-form-item>

    <el-form-item label="失败策略">
      <el-select v-model="config.failureStrategy" placeholder="选择策略">
        <el-option label="全部失败才失败" value="all" />
        <el-option label="任一失败就失败" value="any" />
        <el-option label="忽略失败" value="ignore" />
      </el-select>
      <div class="help-text">
        当某个并行任务失败时的处理策略
      </div>
    </el-form-item>

    <el-form-item label="结果合并方式">
      <el-select v-model="config.mergeStrategy" placeholder="选择方式">
        <el-option label="数组" value="array" />
        <el-option label="对象" value="object" />
        <el-option label="自定义" value="custom" />
      </el-select>
    </el-form-item>

    <el-form-item v-if="config.mergeStrategy === 'custom'" label="合并函数">
      <el-input
        v-model="config.mergeFunction"
        type="textarea"
        :rows="4"
        placeholder="(results) => { return ... }"
      />
    </el-form-item>

    <el-alert
      title="说明"
      type="success"
      :closable="false"
    >
      并行节点会同时执行多个任务，提高处理效率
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
  concurrency: props.modelValue.concurrency || 3,
  timeout: props.modelValue.timeout || 60000,
  failureStrategy: props.modelValue.failureStrategy || 'any',
  mergeStrategy: props.modelValue.mergeStrategy || 'array',
  mergeFunction: props.modelValue.mergeFunction || ''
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
.parallel-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.help-text {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.unit-text {
  margin-left: 8px;
  font-size: 12px;
  color: #909399;
}
</style>
