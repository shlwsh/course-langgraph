<template>
  <div class="parameter-extractor-node-config">
    <el-form :model="config" label-width="100px" label-position="top">
      <!-- 输入文本变量选择器 -->
      <el-form-item label="输入文本">
        <VariableSelector
          v-model="config.query_variable_selector"
          placeholder="选择输入文本变量"
        />
      </el-form-item>

      <!-- 参数定义列表 -->
      <el-form-item label="参数定义">
        <el-button @click="addParameter" size="small" type="primary"
          >添加参数</el-button
        >
        <div
          v-for="(parameter, index) in config.parameters"
          :key="index"
          class="parameter-item"
        >
          <el-card shadow="never">
            <el-form-item label="参数名称">
              <el-input
                v-model="parameter.name"
                placeholder="例如: user_name"
              />
            </el-form-item>

            <el-form-item label="参数类型">
              <el-select v-model="parameter.type" placeholder="选择类型">
                <el-option label="字符串" value="string" />
                <el-option label="数字" value="number" />
                <el-option label="布尔值" value="boolean" />
                <el-option label="数组" value="array" />
                <el-option label="对象" value="object" />
              </el-select>
            </el-form-item>

            <el-form-item label="参数描述">
              <el-input
                v-model="parameter.description"
                type="textarea"
                :rows="2"
                placeholder="描述参数的用途和格式"
              />
            </el-form-item>

            <el-form-item label="是否必需">
              <el-checkbox v-model="parameter.required" label="必需参数" />
            </el-form-item>

            <el-button
              @click="removeParameter(index)"
              size="small"
              type="danger"
              style="width: 100%"
            >
              删除参数
            </el-button>
          </el-card>
        </div>
      </el-form-item>

      <!-- 模型配置 -->
      <el-form-item label="模型配置">
        <el-card shadow="never">
          <el-form-item label="提供商">
            <el-select
              v-model="config.model!.provider"
              placeholder="选择提供商"
            >
              <el-option label="OpenAI" value="openai" />
              <el-option label="Anthropic" value="anthropic" />
              <el-option label="Azure OpenAI" value="azure_openai" />
            </el-select>
          </el-form-item>

          <el-form-item label="模型">
            <el-select v-model="config.model!.name" placeholder="选择模型">
              <el-option label="GPT-4" value="gpt-4" />
              <el-option label="GPT-3.5 Turbo" value="gpt-3.5-turbo" />
              <el-option label="Claude 3 Opus" value="claude-3-opus" />
            </el-select>
          </el-form-item>

          <el-form-item label="Temperature">
            <el-slider
              v-model="config.model!.completion_params.temperature"
              :min="0"
              :max="2"
              :step="0.1"
              show-input
            />
          </el-form-item>

          <el-form-item label="Max Tokens">
            <el-input-number
              v-model="config.model!.completion_params.max_tokens"
              :min="1"
              :max="32000"
            />
          </el-form-item>
        </el-card>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type { ParameterExtractorNodeConfig } from "../../types/workflow-dsl-enhanced";
import VariableSelector from "../VariableSelector.vue";

/**
 * ParameterExtractor 节点配置组件
 *
 * 用于配置参数提取节点的参数定义和模型配置
 */

const props = defineProps<{
  modelValue: Partial<ParameterExtractorNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<ParameterExtractorNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<ParameterExtractorNodeConfig>>({
  query_variable_selector: props.modelValue.query_variable_selector || [],
  parameters: props.modelValue.parameters || [],
  model: {
    provider: props.modelValue.model?.provider || "openai",
    name: props.modelValue.model?.name || "gpt-4",
    mode: "chat",
    completion_params: {
      temperature:
        props.modelValue.model?.completion_params?.temperature || 0.7,
      max_tokens: props.modelValue.model?.completion_params?.max_tokens || 2000,
    },
  },
});

// 添加参数
function addParameter() {
  config.parameters!.push({
    name: "",
    type: "string",
    description: "",
    required: false,
  });
}

// 移除参数
function removeParameter(index: number) {
  config.parameters!.splice(index, 1);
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
.parameter-extractor-node-config {
  padding: 16px;
}

.parameter-item {
  margin-top: 12px;
}
</style>
