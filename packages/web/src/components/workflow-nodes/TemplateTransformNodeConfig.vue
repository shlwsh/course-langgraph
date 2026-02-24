<template>
  <div class="template-transform-node-config">
    <el-form :model="config" label-width="100px" label-position="top">
      <!-- 模板编辑器 -->
      <el-form-item label="模板内容">
        <el-input
          v-model="config.template"
          type="textarea"
          :rows="8"
          :placeholder="`输入模板内容，使用 {{#nodeId.variable#}} 引用变量`"
        />
        <div class="hint">
          提示：使用
          <code v-pre>{{#nodeId.variable#}}</code> 语法引用其他节点的输出变量
        </div>
      </el-form-item>

      <!-- 变量列表配置 -->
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

      <!-- 预览区域 -->
      <el-form-item label="模板预览">
        <el-card shadow="never" class="preview-card">
          <div class="preview-content">
            {{ previewTemplate }}
          </div>
        </el-card>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import type { TemplateTransformNodeConfig } from "../../types/workflow-dsl-enhanced";
import VariableSelector from "../VariableSelector.vue";

/**
 * TemplateTransform 节点配置组件
 *
 * 用于配置模板转换节点的模板内容和变量映射
 */

const props = defineProps<{
  modelValue: Partial<TemplateTransformNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<TemplateTransformNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<TemplateTransformNodeConfig>>({
  template: props.modelValue.template || "",
  variables: props.modelValue.variables || [],
});

// 添加变量
function addVariable() {
  config.variables!.push({
    variable: "",
    value_selector: [],
  });
}

// 移除变量
function removeVariable(index: number) {
  config.variables!.splice(index, 1);
}

// 模板预览
const previewTemplate = computed(() => {
  let preview = config.template || "";
  config.variables?.forEach((variable) => {
    const placeholder = `{{#${variable.value_selector.join(".")}#}}`;
    const value = `[${variable.variable}]`;
    preview = preview.replace(new RegExp(placeholder, "g"), value);
  });
  return preview || "（模板为空）";
});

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
.template-transform-node-config {
  padding: 16px;
}

.variable-item {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  align-items: center;
}

.hint {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}

.preview-card {
  background-color: #f5f7fa;
}

.preview-content {
  white-space: pre-wrap;
  word-break: break-word;
  font-family: "Courier New", monospace;
  font-size: 13px;
  color: #606266;
  min-height: 60px;
}
</style>
