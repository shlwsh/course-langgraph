<template>
  <div class="test-parameter-form">
    <el-form label-width="120px">
      <div
        v-for="param in parameters"
        :key="`${param.nodeId}-${param.name}`"
        class="parameter-item"
      >
        <el-form-item :label="param.name" :required="param.required">
          <template #label>
            <div class="parameter-label">
              <span>{{ param.name }}</span>
              <el-tag v-if="param.required" type="danger" size="small"
                >必填</el-tag
              >
              <el-tag v-else type="info" size="small">可选</el-tag>
            </div>
            <div v-if="param.description" class="parameter-description">
              {{ param.description }}
            </div>
          </template>

          <!-- 根据参数类型渲染不同的输入控件 -->
          <el-input
            v-if="param.type === 'string'"
            v-model="localValue[param.nodeId][param.name]"
            :placeholder="`请输入${param.name}`"
            clearable
          />

          <el-input-number
            v-else-if="param.type === 'number'"
            v-model="localValue[param.nodeId][param.name]"
            :placeholder="`请输入${param.name}`"
            style="width: 100%"
          />

          <el-switch
            v-else-if="param.type === 'boolean'"
            v-model="localValue[param.nodeId][param.name]"
          />

          <!-- 使用 Monaco Editor 编辑 JSON -->
          <JsonMonacoEditor
            v-else-if="param.type === 'array' || param.type === 'object'"
            v-model="localValue[param.nodeId][param.name]"
            :height="'200px'"
          />

          <el-input
            v-else
            v-model="localValue[param.nodeId][param.name]"
            :placeholder="`请输入${param.name}`"
            clearable
          />
        </el-form-item>
      </div>

      <el-empty
        v-if="parameters.length === 0"
        description="该工作流没有定义输入参数"
      />
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import type { TestInputs } from "../../types/workflow-test";

/**
 * 组件属性
 */
interface Props {
  modelValue: TestInputs;
  parameters: any[];
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: "update:modelValue", value: TestInputs): void;
}

const emit = defineEmits<Emits>();

/**
 * 本地值
 */
const localValue = computed({
  get: () => props.modelValue,
  set: (value) => emit("update:modelValue", value),
});

/**
 * 监听参数变化，初始化本地值
 */
watch(
  () => props.parameters,
  (newParams) => {
    const inputs: TestInputs = { ...localValue.value };

    newParams.forEach((param) => {
      if (!inputs[param.nodeId]) {
        inputs[param.nodeId] = {};
      }
      if (inputs[param.nodeId][param.name] === undefined) {
        inputs[param.nodeId][param.name] = param.defaultValue || "";
      }
    });

    emit("update:modelValue", inputs);
  },
  { immediate: true },
);
</script>

<style scoped>
.test-parameter-form {
  padding: 16px;
  background: #f5f7fa;
  border-radius: 8px;
}

.parameter-item {
  margin-bottom: 16px;
}

.parameter-label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.parameter-description {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
