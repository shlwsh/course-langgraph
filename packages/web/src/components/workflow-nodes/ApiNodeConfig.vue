<template>
  <div class="api-node-config">
    <el-form-item label="API 地址">
      <el-input
        v-model="config.url"
        placeholder="https://api.example.com/endpoint"
      />
    </el-form-item>

    <el-form-item label="HTTP 方法">
      <el-select v-model="config.method" placeholder="选择方法">
        <el-option label="GET" value="GET" />
        <el-option label="POST" value="POST" />
        <el-option label="PUT" value="PUT" />
        <el-option label="DELETE" value="DELETE" />
        <el-option label="PATCH" value="PATCH" />
      </el-select>
    </el-form-item>

    <el-form-item label="请求头">
      <el-input
        v-model="config.headers"
        type="textarea"
        :rows="3"
        placeholder='{"Content-Type": "application/json"}'
      />
      <div class="help-text">JSON 格式的请求头</div>
    </el-form-item>

    <el-form-item label="请求体">
      <el-input
        v-model="config.body"
        type="textarea"
        :rows="4"
        placeholder="请求体内容（JSON 格式）"
      />
    </el-form-item>

    <el-form-item label="超时时间">
      <el-input-number
        v-model="config.timeout"
        :min="1000"
        :max="60000"
        :step="1000"
      />
      <span class="unit-text">毫秒</span>
    </el-form-item>

    <el-alert
      title="提示"
      type="info"
      :closable="false"
      show-icon
    >
      API 调用节点会发送 HTTP 请求并返回响应数据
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
  url: props.modelValue.url || '',
  method: props.modelValue.method || 'GET',
  headers: props.modelValue.headers || '{}',
  body: props.modelValue.body || '',
  timeout: props.modelValue.timeout || 30000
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
.api-node-config {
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
