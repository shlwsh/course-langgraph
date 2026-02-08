<template>
  <div class="loop-node-config">
    <el-form-item label="迭代器变量">
      <el-input
        v-model="config.iterator"
        placeholder="item"
      />
      <div class="help-text">
        循环中每个元素的变量名
      </div>
    </el-form-item>

    <el-form-item label="索引变量">
      <el-input
        v-model="config.indexVar"
        placeholder="index"
      />
      <div class="help-text">
        当前元素的索引（可选）
      </div>
    </el-form-item>

    <el-form-item label="循环条件">
      <el-input
        v-model="config.condition"
        type="textarea"
        :rows="3"
        placeholder="例如: item.status === 'active'"
      />
      <div class="help-text">
        可选的过滤条件，只处理满足条件的元素
      </div>
    </el-form-item>

    <el-form-item label="最大迭代次数">
      <el-input-number
        v-model="config.maxIterations"
        :min="1"
        :max="10000"
      />
      <div class="help-text">
        防止无限循环的安全限制
      </div>
    </el-form-item>

    <el-alert
      title="说明"
      type="success"
      :closable="false"
    >
      循环节点会遍历输入数组，对每个元素执行循环体内的操作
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
  iterator: props.modelValue.iterator || 'item',
  indexVar: props.modelValue.indexVar || 'index',
  condition: props.modelValue.condition || '',
  maxIterations: props.modelValue.maxIterations || 1000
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
.loop-node-config {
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
