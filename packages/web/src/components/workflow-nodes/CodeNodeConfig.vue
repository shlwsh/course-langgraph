<template>
  <div class="code-node-config">
    <el-form :model="config" label-width="100px" label-position="top">
      <!-- 代码语言选择 -->
      <el-form-item label="代码语言">
        <el-select v-model="config.code_language" placeholder="选择语言">
          <el-option label="Python 3" value="python3" />
          <el-option label="JavaScript" value="javascript" />
        </el-select>
      </el-form-item>

      <!-- 代码编辑器 -->
      <el-form-item label="代码">
        <el-input
          v-model="config.code"
          type="textarea"
          :rows="12"
          placeholder="输入代码..."
          style="font-family: &quot;Courier New&quot;, monospace"
        />
      </el-form-item>

      <!-- 输入变量配置 -->
      <el-form-item label="输入变量">
        <el-button @click="addVariable" size="small" type="primary"
          >添加变量</el-button
        >
        <div
          v-for="(variable, index) in config.variables"
          :key="index"
          class="variable-item"
        >
          <el-input
            v-model="variable.variable"
            placeholder="变量名"
            style="width: 150px"
          />
          <VariableSelector
            v-model="variable.value_selector"
            placeholder="选择变量"
            style="flex: 1"
          />
          <el-button
            @click="removeVariable(index)"
            size="small"
            type="danger"
            icon="Delete"
            circle
          />
        </div>
      </el-form-item>

      <!-- 输出结构定义 -->
      <el-form-item label="输出结构">
        <el-button @click="addOutput" size="small" type="primary"
          >添加输出</el-button
        >
        <div
          v-for="(key, index) in outputKeys"
          :key="index"
          class="output-item"
        >
          <el-input
            v-model="outputKeys[index]"
            placeholder="输出变量名"
            style="width: 150px"
            @change="updateOutputKey(index, $event)"
          />
          <el-select
            v-model="config.outputs[key]?.type"
            placeholder="类型"
            style="width: 120px"
          >
            <el-option label="字符串" value="string" />
            <el-option label="数字" value="number" />
            <el-option label="对象" value="object" />
            <el-option label="数组" value="array" />
          </el-select>
          <el-button
            @click="removeOutput(index)"
            size="small"
            type="danger"
            icon="Delete"
            circle
          />
        </div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import type { CodeNodeConfig } from "../../types/workflow-dsl-enhanced";
import VariableSelector from "../VariableSelector.vue";

/**
 * Code 节点配置组件
 *
 * 用于配置代码执行节点的语言、代码内容、输入变量和输出结构
 */

const props = defineProps<{
  modelValue: Partial<CodeNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<CodeNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<CodeNodeConfig>>({
  code_language: props.modelValue.code_language || "python3",
  code: props.modelValue.code || "",
  variables: props.modelValue.variables || [],
  outputs: props.modelValue.outputs || {},
});

// 输出键列表
const outputKeys = ref<string[]>(Object.keys(config.outputs || {}));

// 添加输入变量
function addVariable() {
  config.variables!.push({
    variable: "",
    value_selector: [],
  });
}

// 移除输入变量
function removeVariable(index: number) {
  config.variables!.splice(index, 1);
}

// 添加输出
function addOutput() {
  const newKey = `output_${outputKeys.value.length + 1}`;
  outputKeys.value.push(newKey);
  config.outputs![newKey] = {
    type: "string",
    children: null,
  };
}

// 移除输出
function removeOutput(index: number) {
  const key = outputKeys.value[index];
  delete config.outputs![key];
  outputKeys.value.splice(index, 1);
}

// 更新输出键
function updateOutputKey(index: number, newKey: string) {
  const oldKey = outputKeys.value[index];
  if (oldKey !== newKey && config.outputs![oldKey]) {
    config.outputs![newKey] = config.outputs![oldKey];
    delete config.outputs![oldKey];
  }
}

// 监听配置变化，向父组件发送更新
watch(
  config,
  (newConfig) => {
    emit("update:modelValue", newConfig);
  },
  { deep: true },
);
</script>

<style scoped>
.code-node-config {
  padding: 16px;
}

.variable-item,
.output-item {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  align-items: center;
}
</style>
