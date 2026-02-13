<template>
  <div class="llm-node-config">
    <el-form :model="config" label-width="120px" label-position="top">
      <!-- 模型选择 -->
      <el-form-item label="模型提供商">
        <el-select
          v-model="config.provider"
          placeholder="选择提供商"
          @change="handleProviderChange"
        >
          <el-option label="OpenAI" value="openai" />
          <el-option label="Anthropic" value="anthropic" />
          <el-option label="Azure OpenAI" value="azure_openai" />
          <el-option label="本地模型" value="ollama" />
        </el-select>
      </el-form-item>

      <el-form-item label="模型名称">
        <el-select
          v-model="config.model_name"
          placeholder="选择模型"
          filterable
        >
          <el-option
            v-for="model in availableModels"
            :key="model.value"
            :label="model.label"
            :value="model.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="模式">
        <el-radio-group v-model="config.mode">
          <el-radio value="chat">对话模式</el-radio>
          <el-radio value="completion">补全模式</el-radio>
        </el-radio-group>
      </el-form-item>

      <!-- 完成参数 -->
      <el-divider content-position="left">完成参数</el-divider>

      <el-form-item label="温度 (Temperature)">
        <el-slider
          v-model="config.temperature"
          :min="0"
          :max="2"
          :step="0.1"
          show-input
          :input-size="'small'"
        />
        <span class="param-hint">控制输出的随机性，值越高越随机</span>
      </el-form-item>

      <el-form-item label="最大令牌数 (Max Tokens)">
        <el-input-number
          v-model="config.max_tokens"
          :min="1"
          :max="32000"
          :step="100"
        />
        <span class="param-hint">生成文本的最大长度</span>
      </el-form-item>

      <el-form-item label="Top P">
        <el-slider
          v-model="config.top_p"
          :min="0"
          :max="1"
          :step="0.01"
          show-input
          :input-size="'small'"
        />
        <span class="param-hint">核采样参数，控制输出多样性</span>
      </el-form-item>

      <el-form-item label="频率惩罚 (Frequency Penalty)">
        <el-slider
          v-model="config.frequency_penalty"
          :min="0"
          :max="2"
          :step="0.1"
          show-input
          :input-size="'small'"
        />
      </el-form-item>

      <el-form-item label="存在惩罚 (Presence Penalty)">
        <el-slider
          v-model="config.presence_penalty"
          :min="0"
          :max="2"
          :step="0.1"
          show-input
          :input-size="'small'"
        />
      </el-form-item>

      <!-- 提示词模板 -->
      <el-divider content-position="left">提示词模板</el-divider>

      <el-form-item label="系统提示词">
        <el-input
          v-model="config.system_prompt"
          type="textarea"
          :rows="4"
          placeholder="输入系统提示词，支持变量引用 {{#nodeId.variable#}}"
        />
      </el-form-item>

      <el-form-item label="用户提示词">
        <el-input
          v-model="config.user_prompt"
          type="textarea"
          :rows="6"
          placeholder="输入用户提示词，支持变量引用 {{#nodeId.variable#}}"
        />
      </el-form-item>

      <!-- 记忆配置 -->
      <el-divider content-position="left">记忆配置</el-divider>

      <el-form-item label="启用记忆">
        <el-switch v-model="config.memory_enabled" />
      </el-form-item>

      <el-form-item v-if="config.memory_enabled" label="记忆窗口大小">
        <el-input-number v-model="config.memory_window" :min="1" :max="50" />
        <span class="param-hint">保留最近 N 轮对话</span>
      </el-form-item>

      <!-- 上下文配置 -->
      <el-divider content-position="left">上下文配置</el-divider>

      <el-form-item label="上下文变量">
        <el-button size="small" @click="handleAddContext">
          <el-icon><Plus /></el-icon>
          添加上下文
        </el-button>
      </el-form-item>

      <div
        v-for="(ctx, index) in config.context"
        :key="index"
        class="context-item"
      >
        <el-input v-model="ctx.key" placeholder="变量名" style="width: 30%" />
        <el-input
          v-model="ctx.value"
          placeholder="变量引用 {{#nodeId.variable#}}"
          style="width: 60%; margin-left: 8px"
        />
        <el-button
          type="danger"
          size="small"
          text
          @click="handleRemoveContext(index)"
        >
          <el-icon><Delete /></el-icon>
        </el-button>
      </div>

      <!-- 视觉配置 -->
      <el-divider content-position="left">视觉配置</el-divider>

      <el-form-item label="启用视觉">
        <el-switch v-model="config.vision_enabled" />
        <span class="param-hint">支持图像输入的模型</span>
      </el-form-item>

      <el-form-item v-if="config.vision_enabled" label="图像详细程度">
        <el-radio-group v-model="config.vision_detail">
          <el-radio value="auto">自动</el-radio>
          <el-radio value="low">低</el-radio>
          <el-radio value="high">高</el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { Delete, Plus } from "@element-plus/icons-vue";
import {
    ElButton,
    ElDivider,
    ElForm,
    ElFormItem,
    ElIcon,
    ElInput,
    ElInputNumber,
    ElOption,
    ElRadio,
    ElRadioGroup,
    ElSelect,
    ElSlider,
    ElSwitch,
} from "element-plus";
import { computed, ref, watch } from "vue";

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
  provider: "openai",
  model_name: "gpt-4",
  mode: "chat",
  temperature: 0.7,
  max_tokens: 2000,
  top_p: 1,
  frequency_penalty: 0,
  presence_penalty: 0,
  system_prompt: "",
  user_prompt: "",
  memory_enabled: false,
  memory_window: 10,
  context: [] as Array<{ key: string; value: string }>,
  vision_enabled: false,
  vision_detail: "auto",
  ...props.modelValue,
});

/**
 * 可用模型列表
 */
const availableModels = computed(() => {
  const modelMap: Record<string, Array<{ label: string; value: string }>> = {
    openai: [
      { label: "GPT-4", value: "gpt-4" },
      { label: "GPT-4 Turbo", value: "gpt-4-turbo" },
      { label: "GPT-3.5 Turbo", value: "gpt-3.5-turbo" },
    ],
    anthropic: [
      { label: "Claude 3 Opus", value: "claude-3-opus" },
      { label: "Claude 3 Sonnet", value: "claude-3-sonnet" },
      { label: "Claude 3 Haiku", value: "claude-3-haiku" },
    ],
    azure_openai: [
      { label: "GPT-4", value: "gpt-4" },
      { label: "GPT-3.5 Turbo", value: "gpt-3.5-turbo" },
    ],
    ollama: [
      { label: "Llama 2", value: "llama2" },
      { label: "Mistral", value: "mistral" },
      { label: "Qwen", value: "qwen" },
    ],
  };

  return modelMap[config.value.provider] || [];
});

/**
 * 提供商变更处理
 */
function handleProviderChange() {
  // 重置模型名称
  const models = availableModels.value;
  if (models.length > 0) {
    config.value.model_name = models[0].value;
  }

  console.log("[LLMNodeConfig] 提供商变更", {
    provider: config.value.provider,
    model: config.value.model_name,
  });
}

/**
 * 添加上下文
 */
function handleAddContext() {
  config.value.context.push({ key: "", value: "" });
  console.log("[LLMNodeConfig] 添加上下文");
}

/**
 * 移除上下文
 */
function handleRemoveContext(index: number) {
  config.value.context.splice(index, 1);
  console.log("[LLMNodeConfig] 移除上下文", { index });
}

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
.llm-node-config {
  padding: 16px;
  max-height: 600px;
  overflow-y: auto;
}

.param-hint {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}

.context-item {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
}

:deep(.el-form-item) {
  margin-bottom: 18px;
}

:deep(.el-divider) {
  margin: 24px 0 16px;
}
</style>
