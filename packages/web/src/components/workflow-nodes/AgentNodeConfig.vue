<template>
  <div class="agent-node-config">
    <el-form :model="config" label-width="100px" label-position="top">
      <!-- Agent 策略 -->
      <el-form-item label="Agent 策略">
        <el-select v-model="config.strategy" placeholder="选择策略">
          <el-option label="Function Call" value="function_call" />
          <el-option label="ReAct" value="react" />
        </el-select>
      </el-form-item>

      <!-- 模型配置 -->
      <el-form-item label="模型配置">
        <el-card shadow="never">
          <el-form-item label="提供商">
            <el-select v-model="config.model.provider" placeholder="选择提供商">
              <el-option label="OpenAI" value="openai" />
              <el-option label="Anthropic" value="anthropic" />
              <el-option label="Azure OpenAI" value="azure_openai" />
            </el-select>
          </el-form-item>

          <el-form-item label="模型">
            <el-select v-model="config.model.name" placeholder="选择模型">
              <el-option label="GPT-4" value="gpt-4" />
              <el-option label="GPT-3.5 Turbo" value="gpt-3.5-turbo" />
              <el-option label="Claude 3 Opus" value="claude-3-opus" />
            </el-select>
          </el-form-item>

          <el-form-item label="Temperature">
            <el-slider
              v-model="config.model.completion_params.temperature"
              :min="0"
              :max="2"
              :step="0.1"
              show-input
            />
          </el-form-item>

          <el-form-item label="Max Tokens">
            <el-input-number
              v-model="config.model.completion_params.max_tokens"
              :min="1"
              :max="32000"
            />
          </el-form-item>
        </el-card>
      </el-form-item>

      <!-- 工具列表 -->
      <el-form-item label="工具列表">
        <el-button @click="addTool" size="small" type="primary"
          >添加工具</el-button
        >
        <div
          v-for="(tool, index) in config.tools"
          :key="index"
          class="tool-item"
        >
          <el-input v-model="config.tools[index]" placeholder="工具名称" />
          <el-button
            @click="removeTool(index)"
            size="small"
            type="danger"
            icon="Delete"
            circle
          />
        </div>
      </el-form-item>

      <!-- 最大迭代次数 -->
      <el-form-item label="最大迭代次数">
        <el-input-number v-model="config.max_iterations" :min="1" :max="20" />
      </el-form-item>

      <!-- 提示词 -->
      <el-form-item label="系统提示词">
        <el-input
          v-model="config.prompt"
          type="textarea"
          :rows="4"
          placeholder="输入 Agent 的系统提示词"
        />
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type { AgentNodeConfig } from "../../types/workflow-dsl-enhanced";

/**
 * Agent 节点配置组件
 *
 * 用于配置 Agent 节点的策略、工具列表和迭代限制
 */

const props = defineProps<{
  modelValue: Partial<AgentNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<AgentNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<AgentNodeConfig>>({
  strategy: props.modelValue.strategy || "function_call",
  tools: props.modelValue.tools || [],
  max_iterations: props.modelValue.max_iterations || 5,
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
  prompt: props.modelValue.prompt || "",
});

// 添加工具
function addTool() {
  config.tools!.push("");
}

// 移除工具
function removeTool(index: number) {
  config.tools!.splice(index, 1);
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
.agent-node-config {
  padding: 16px;
}

.tool-item {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  align-items: center;
}

.tool-item .el-input {
  flex: 1;
}
</style>
