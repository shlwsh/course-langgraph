<template>
  <div class="code-node-config">
    <!-- 代码语言选择 -->
    <div class="config-row">
      <div class="config-label">
        <el-icon><Code2 /></el-icon>
        <span>代码语言</span>
      </div>
      <el-select
        v-model="config.code_language"
        placeholder="选择语言"
        style="width: 200px"
      >
        <el-option label="Python 3" value="python3">
          <div class="language-option">
            <span class="language-icon">🐍</span>
            <span>Python 3</span>
          </div>
        </el-option>
        <el-option label="JavaScript" value="javascript">
          <div class="language-option">
            <span class="language-icon">📜</span>
            <span>JavaScript</span>
          </div>
        </el-option>
      </el-select>
    </div>

    <!-- 代码编辑器 -->
    <div class="config-row editor-row">
      <div class="config-label">
        <el-icon><FileCode /></el-icon>
        <span>代码编辑器</span>
        <el-tag size="small" type="info" class="ml-2">
          {{ getLanguageLabel(config.code_language) }}
        </el-tag>
      </div>
      <div class="editor-wrapper">
        <MonacoEditor
          v-model="config.code"
          :language="getMonacoLanguage(config.code_language)"
          height="600px"
          :readonly="false"
          theme="vs-dark"
        />
      </div>
    </div>

    <!-- 输入变量配置 -->
    <div class="config-row">
      <div class="config-label">
        <el-icon><Download /></el-icon>
        <span>输入变量</span>
        <el-button
          @click="addVariable"
          size="small"
          type="primary"
          :icon="Plus"
          class="ml-auto"
        >
          添加变量
        </el-button>
      </div>
      <div class="variables-list">
        <el-empty
          v-if="!config.variables || config.variables.length === 0"
          description="暂无输入变量"
          :image-size="80"
        />
        <TransitionGroup name="list" tag="div" v-else>
          <div
            v-for="(variable, index) in config.variables"
            :key="index"
            class="variable-card"
          >
            <div class="variable-header">
              <el-icon class="variable-icon"><Variable /></el-icon>
              <span class="variable-index">变量 {{ index + 1 }}</span>
              <el-button
                @click="removeVariable(index)"
                size="small"
                type="danger"
                :icon="Trash2"
                circle
                class="ml-auto"
              />
            </div>
            <div class="variable-body">
              <el-form-item label="变量名" class="mb-3">
                <el-input
                  v-model="variable.variable"
                  placeholder="例如: user_input"
                  clearable
                >
                  <template #prefix>
                    <el-icon><Hash /></el-icon>
                  </template>
                </el-input>
              </el-form-item>
              <el-form-item label="数据源" class="mb-0">
                <VariableSelector
                  v-model="variable.value_selector"
                  placeholder="选择数据源"
                />
              </el-form-item>
            </div>
          </div>
        </TransitionGroup>
      </div>
    </div>

    <!-- 输出结构定义 -->
    <div class="config-row">
      <div class="config-label">
        <el-icon><Upload /></el-icon>
        <span>输出结构</span>
        <el-button
          @click="addOutput"
          size="small"
          type="primary"
          :icon="Plus"
          class="ml-auto"
        >
          添加输出
        </el-button>
      </div>
      <div class="outputs-list">
        <el-empty
          v-if="outputKeys.length === 0"
          description="暂无输出定义"
          :image-size="80"
        />
        <TransitionGroup name="list" tag="div" v-else>
          <div
            v-for="(key, index) in outputKeys"
            :key="key"
            class="output-card"
          >
            <div class="output-header">
              <el-icon class="output-icon"><Box /></el-icon>
              <span class="output-index">输出 {{ index + 1 }}</span>
              <el-button
                @click="removeOutput(index)"
                size="small"
                type="danger"
                :icon="Trash2"
                circle
                class="ml-auto"
              />
            </div>
            <div class="output-body">
              <el-form-item label="输出名称" class="mb-3">
                <el-input
                  :model-value="key"
                  @update:model-value="(val) => updateOutputKey(index, val)"
                  placeholder="例如: result"
                  clearable
                >
                  <template #prefix>
                    <el-icon><Hash /></el-icon>
                  </template>
                </el-input>
              </el-form-item>
              <el-form-item label="数据类型" class="mb-0">
                <el-select
                  :model-value="config.outputs?.[key]?.type"
                  @update:model-value="(val) => updateOutputType(key, val)"
                  placeholder="选择类型"
                  style="width: 100%"
                >
                  <el-option label="字符串 (String)" value="string">
                    <div class="type-option">
                      <el-tag size="small" type="success">String</el-tag>
                      <span class="type-desc">文本数据</span>
                    </div>
                  </el-option>
                  <el-option label="数字 (Number)" value="number">
                    <div class="type-option">
                      <el-tag size="small" type="warning">Number</el-tag>
                      <span class="type-desc">数值数据</span>
                    </div>
                  </el-option>
                  <el-option label="对象 (Object)" value="object">
                    <div class="type-option">
                      <el-tag size="small" type="info">Object</el-tag>
                      <span class="type-desc">键值对数据</span>
                    </div>
                  </el-option>
                  <el-option label="数组 (Array)" value="array">
                    <div class="type-option">
                      <el-tag size="small" type="danger">Array</el-tag>
                      <span class="type-desc">列表数据</span>
                    </div>
                  </el-option>
                </el-select>
              </el-form-item>
            </div>
          </div>
        </TransitionGroup>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    Box,
    Code2,
    Download,
    FileCode,
    Hash,
    Plus,
    Trash2,
    Upload,
    Variable,
} from "lucide-vue-next";
import { reactive, ref, watch } from "vue";
import type { CodeNodeConfig } from "../../types/workflow-dsl-enhanced";
import MonacoEditor from "../MonacoEditor.vue";
import VariableSelector from "../VariableSelector.vue";

/**
 * Code 节点配置组件（增强版）
 *
 * 使用 Monaco Editor 提供更好的代码编辑体验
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

/**
 * 获取语言标签
 */
function getLanguageLabel(language: string): string {
  const labels: Record<string, string> = {
    python3: "Python 3",
    javascript: "JavaScript",
  };
  return labels[language] || language;
}

/**
 * 获取 Monaco 语言标识
 */
function getMonacoLanguage(language: string): string {
  const mapping: Record<string, string> = {
    python3: "python",
    javascript: "javascript",
  };
  return mapping[language] || "plaintext";
}

/**
 * 添加输入变量
 */
function addVariable() {
  config.variables!.push({
    variable: "",
    value_selector: [],
  });
}

/**
 * 移除输入变量
 */
function removeVariable(index: number) {
  config.variables!.splice(index, 1);
}

/**
 * 添加输出
 */
function addOutput() {
  const newKey = `output_${outputKeys.value.length + 1}`;
  outputKeys.value.push(newKey);
  config.outputs![newKey] = {
    type: "string",
    children: null,
  };
}

/**
 * 移除输出
 */
function removeOutput(index: number) {
  const key = outputKeys.value[index];
  delete config.outputs![key];
  outputKeys.value.splice(index, 1);
}

/**
 * 更新输出键
 */
function updateOutputKey(index: number, newKey: string) {
  const oldKey = outputKeys.value[index];
  if (oldKey !== newKey && config.outputs![oldKey]) {
    config.outputs![newKey] = config.outputs![oldKey];
    delete config.outputs![oldKey];
    outputKeys.value[index] = newKey;
  }
}

/**
 * 更新输出类型
 */
function updateOutputType(key: string, type: string) {
  if (config.outputs![key]) {
    config.outputs![key].type = type as any;
  }
}

/**
 * 监听配置变化，向父组件发送更新
 */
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
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 20px;
}

/* 配置行 */
.config-row {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.config-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  padding: 0 4px;
}

.config-label .el-icon {
  color: var(--el-color-primary);
}

/* 编辑器行 */
.editor-row {
  /* 移除 min-height，让内容自然流动 */
}

.editor-wrapper {
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  height: 660px; /* 固定高度：600px 编辑器 + 60px 工具栏 */
}

/* 语言选项 */
.language-option {
  display: flex;
  align-items: center;
  gap: 8px;
}

.language-icon {
  font-size: 16px;
}

/* 变量列表 */
.variables-list,
.outputs-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 变量卡片 */
.variable-card,
.output-card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
  transition: all 0.3s ease;
}

.variable-card:hover,
.output-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}

.variable-header,
.output-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.variable-icon,
.output-icon {
  color: var(--el-color-primary);
}

.variable-index,
.output-index {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.variable-body,
.output-body {
  padding: 16px;
}

/* 类型选项 */
.type-option {
  display: flex;
  align-items: center;
  gap: 8px;
}

.type-desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 工具类 */
.ml-auto {
  margin-left: auto;
}

.ml-2 {
  margin-left: 8px;
}

.mb-0 {
  margin-bottom: 0 !important;
}

.mb-3 {
  margin-bottom: 12px;
}

/* 列表动画 */
.list-enter-active,
.list-leave-active {
  transition: all 0.3s ease;
}

.list-enter-from {
  opacity: 0;
  transform: translateY(-10px);
}

.list-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

.list-move {
  transition: transform 0.3s ease;
}
</style>
