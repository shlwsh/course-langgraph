<template>
  <div class="iteration-node-config">
    <el-form :model="config" label-width="140px" label-position="top">
      <!-- 迭代器变量 -->
      <el-form-item label="迭代器变量" required>
        <el-input
          v-model="config.iterator_selector"
          placeholder="输入数组变量引用 {{#nodeId.array#}}"
        />
        <span class="param-hint">要迭代的数组变量</span>
      </el-form-item>

      <!-- 输出变量 -->
      <el-form-item label="输出变量" required>
        <el-input
          v-model="config.output_selector"
          placeholder="输入输出变量名"
        />
        <span class="param-hint">迭代结果的输出变量名</span>
      </el-form-item>

      <!-- 输出类型 -->
      <el-form-item label="输出类型">
        <el-radio-group v-model="config.output_type">
          <el-radio value="array">数组 (Array)</el-radio>
          <el-radio value="string">字符串 (String)</el-radio>
        </el-radio-group>
        <span class="param-hint">
          数组：保留每次迭代的结果<br />
          字符串：将结果连接成字符串
        </span>
      </el-form-item>

      <el-form-item v-if="config.output_type === 'string'" label="分隔符">
        <el-input
          v-model="config.separator"
          placeholder="输入分隔符（默认为换行符）"
        />
      </el-form-item>

      <!-- 并行执行 -->
      <el-divider content-position="left">执行配置</el-divider>

      <el-form-item label="并行执行">
        <el-switch v-model="config.is_parallel" />
        <span class="param-hint">启用后将并行处理数组项，提高性能</span>
      </el-form-item>

      <el-form-item v-if="config.is_parallel" label="并行度">
        <el-input-number v-model="config.parallelism" :min="1" :max="10" />
        <span class="param-hint">同时处理的最大项数</span>
      </el-form-item>

      <!-- 错误处理 -->
      <el-divider content-position="left">错误处理</el-divider>

      <el-form-item label="错误处理模式">
        <el-select
          v-model="config.error_handle_mode"
          placeholder="选择错误处理模式"
        >
          <el-option label="终止 - 遇到错误立即停止" value="terminated" />
          <el-option
            label="继续 - 跳过错误项继续执行"
            value="continue-on-error"
          />
          <el-option
            label="移除 - 移除错误项并继续"
            value="remove-abnormal-output"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="启用重试">
        <el-switch v-model="config.retry_enabled" />
      </el-form-item>

      <el-form-item v-if="config.retry_enabled" label="最大重试次数">
        <el-input-number v-model="config.max_retries" :min="1" :max="5" />
      </el-form-item>

      <el-form-item v-if="config.retry_enabled" label="重试延迟 (秒)">
        <el-input-number v-model="config.retry_delay" :min="0" :max="60" />
      </el-form-item>

      <!-- 高级选项 -->
      <el-divider content-position="left">高级选项</el-divider>

      <el-form-item label="最大迭代次数">
        <el-input-number
          v-model="config.max_iterations"
          :min="0"
          :max="10000"
        />
        <span class="param-hint">0 表示无限制</span>
      </el-form-item>

      <el-form-item label="超时时间 (秒)">
        <el-input-number v-model="config.timeout" :min="0" :max="3600" />
        <span class="param-hint">单次迭代的超时时间，0 表示无限制</span>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import {
    ElDivider,
    ElForm,
    ElFormItem,
    ElInput,
    ElInputNumber,
    ElOption,
    ElRadio,
    ElRadioGroup,
    ElSelect,
    ElSwitch,
} from "element-plus";
import { ref, watch } from "vue";

/**
 * Props
 */
interface Props {
  modelValue: any;
}

const props = defineProps<Props>();

/**
 * Emits
 */
const emit = defineEmits<{
  (e: "update:modelValue", value: any): void;
}>();

/**
 * 配置数据
 */
const config = ref({
  iterator_selector: "",
  output_selector: "",
  output_type: "array",
  separator: "\n",
  is_parallel: false,
  parallelism: 3,
  error_handle_mode: "terminated",
  retry_enabled: false,
  max_retries: 3,
  retry_delay: 1,
  max_iterations: 0,
  timeout: 0,
  ...props.modelValue,
});

/**
 * 监听配置变化
 */
watch(
  config,
  (newValue) => {
    emit("update:modelValue", newValue);
  },
  { deep: true },
);

/**
 * 监听外部变化
 */
watch(
  () => props.modelValue,
  (newValue) => {
    if (newValue) {
      config.value = { ...config.value, ...newValue };
    }
  },
  { deep: true },
);
</script>

<style scoped>
.iteration-node-config {
  padding: 16px;
  max-height: 600px;
  overflow-y: auto;
}

.param-hint {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}

:deep(.el-form-item) {
  margin-bottom: 18px;
}

:deep(.el-divider) {
  margin: 24px 0 16px;
}
</style>
