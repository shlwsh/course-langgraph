<template>
  <div class="llm-node-config-enhanced">
    <!-- 模型配置区域 -->
    <div class="config-section">
      <div class="section-header">
        <el-icon><Cpu /></el-icon>
        <span>模型配置</span>
      </div>
      <div class="section-body">
        <el-form :model="config" label-position="top">
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="模型提供商">
                <el-select
                  v-model="config.provider"
                  placeholder="选择提供商"
                  style="width: 100%"
                  @change="handleProviderChange"
                >
                  <el-option label="OpenAI" value="openai">
                    <div class="provider-option">
                      <span class="provider-icon">🤖</span>
                      <span>OpenAI</span>
                    </div>
                  </el-option>
                  <el-option label="Anthropic" value="anthropic">
                    <div class="provider-option">
                      <span class="provider-icon">🧠</span>
                      <span>Anthropic</span>
                    </div>
                  </el-option>
                  <el-option label="Azure OpenAI" value="azure_openai">
                    <div class="provider-option">
                      <span class="provider-icon">☁️</span>
                      <span>Azure OpenAI</span>
                    </div>
                  </el-option>
                  <el-option label="本地模型 (Ollama)" value="ollama">
                    <div class="provider-option">
                      <span class="provider-icon">🦙</span>
                      <span>Ollama</span>
                    </div>
                  </el-option>
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="模型名称">
                <el-select
                  v-model="config.model_name"
                  placeholder="选择模型"
                  filterable
                  style="width: 100%"
                >
                  <el-option
                    v-for="model in availableModels"
                    :key="model.value"
                    :label="model.label"
                    :value="model.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="模式">
            <el-radio-group v-model="config.mode">
              <el-radio value="chat">💬 对话模式</el-radio>
              <el-radio value="completion">📝 补全模式</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-form>
      </div>
    </div>

    <!-- 完成参数区域 -->
    <div class="config-section">
      <div class="section-header">
        <el-icon><Setting /></el-icon>
        <span>完成参数</span>
      </div>
      <div class="section-body">
        <el-form :model="config" label-position="top">
          <el-form-item label="温度 (Temperature)">
            <div class="param-control">
              <el-slider
                v-model="config.temperature"
                :min="0"
                :max="2"
                :step="0.1"
                show-input
                style="flex: 1"
              />
            </div>
            <span class="param-hint">控制输出的随机性，值越高越随机</span>
          </el-form-item>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="最大令牌数">
                <el-input-number
                  v-model="config.max_tokens"
                  :min="1"
                  :max="32000"
                  :step="100"
                  style="width: 100%"
                />
                <span class="param-hint">生成文本的最大长度</span>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="Top P">
                <el-slider
                  v-model="config.top_p"
                  :min="0"
                  :max="1"
                  :step="0.01"
                  show-input
                />
                <span class="param-hint">核采样参数</span>
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="频率惩罚">
                <el-slider
                  v-model="config.frequency_penalty"
                  :min="0"
                  :max="2"
                  :step="0.1"
                  show-input
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="存在惩罚">
                <el-slider
                  v-model="config.presence_penalty"
                  :min="0"
                  :max="2"
                  :step="0.1"
                  show-input
                />
              </el-form-item>
            </el-col>
          </el-row>
        </el-form>
      </div>
    </div>

    <!-- 提示词模板区域 -->
    <div class="config-section">
      <div class="section-header">
        <el-icon><ChatDotRound /></el-icon>
        <span>提示词模板</span>
      </div>
      <div class="section-body">
        <el-tabs v-model="activePromptTab" type="card">
          <el-tab-pane label="系统提示词" name="system">
            <MonacoEditor
              v-model="config.system_prompt"
              language="markdown"
              height="300px"
              :readonly="false"
              theme="vs-dark"
            />
            <div class="prompt-hint">
              💡 提示：使用
              <code v-pre>{{#nodeId.variable#}}</code> 引用其他节点的变量
            </div>
          </el-tab-pane>
          <el-tab-pane label="用户提示词" name="user">
            <MonacoEditor
              v-model="config.user_prompt"
              language="markdown"
              height="300px"
              :readonly="false"
              theme="vs-dark"
            />
            <div class="prompt-hint">
              💡 提示：使用
              <code v-pre>{{#nodeId.variable#}}</code> 引用其他节点的变量
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>
    </div>

    <!-- 记忆配置区域 -->
    <div class="config-section">
      <div class="section-header">
        <el-icon><Clock /></el-icon>
        <span>记忆配置</span>
      </div>
      <div class="section-body">
        <el-form :model="config" label-position="top">
          <el-form-item label="启用记忆">
            <el-switch v-model="config.memory_enabled" />
            <span class="param-hint">保留对话历史</span>
          </el-form-item>

          <el-form-item v-if="config.memory_enabled" label="记忆窗口大小">
            <el-input-number
              v-model="config.memory_window"
              :min="1"
              :max="50"
              style="width: 200px"
            />
            <span class="param-hint">保留最近 N 轮对话</span>
          </el-form-item>
        </el-form>
      </div>
    </div>

    <!-- 上下文配置区域 -->
    <div class="config-section">
      <div class="section-header">
        <el-icon><Document /></el-icon>
        <span>上下文配置</span>
        <el-button
          size="small"
          type="primary"
          :icon="Plus"
          class="ml-auto"
          @click="handleAddContext"
        >
          添加上下文
        </el-button>
      </div>
      <div class="section-body">
        <el-empty
          v-if="config.context.length === 0"
          description="暂无上下文变量"
          :image-size="80"
        />
        <TransitionGroup name="list" tag="div" v-else>
          <div
            v-for="(ctx, index) in config.context"
            :key="index"
            class="context-card"
          >
            <div class="context-header">
              <el-icon class="context-icon"><Key /></el-icon>
              <span class="context-index">上下文 {{ Number(index) + 1 }}</span>
              <el-button
                @click="handleRemoveContext(Number(index))"
                size="small"
                type="danger"
                :icon="Delete"
                circle
                class="ml-auto"
              />
            </div>
            <div class="context-body">
              <el-form-item label="变量名" class="mb-2">
                <el-input v-model="ctx.key" placeholder="例如: user_query" />
              </el-form-item>
              <el-form-item label="变量引用" class="mb-0">
                <el-input
                  v-model="ctx.value"
                  placeholder="例如: {{#input_1.text#}}"
                />
              </el-form-item>
            </div>
          </div>
        </TransitionGroup>
      </div>
    </div>

    <!-- 视觉配置区域 -->
    <div class="config-section">
      <div class="section-header">
        <el-icon><Picture /></el-icon>
        <span>视觉配置</span>
      </div>
      <div class="section-body">
        <el-form :model="config" label-position="top">
          <el-form-item label="启用视觉">
            <el-switch v-model="config.vision_enabled" />
            <span class="param-hint"
              >支持图像输入的模型（如 GPT-4 Vision）</span
            >
          </el-form-item>

          <el-form-item v-if="config.vision_enabled" label="图像详细程度">
            <el-radio-group v-model="config.vision_detail">
              <el-radio value="auto">🔄 自动</el-radio>
              <el-radio value="low">📉 低</el-radio>
              <el-radio value="high">📈 高</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    ChatDotRound,
    Clock,
    Cpu,
    Delete,
    Document,
    Key,
    Picture,
    Plus,
    Setting,
} from "@element-plus/icons-vue";
import { computed, reactive, ref, watch } from "vue";
import MonacoEditor from "../MonacoEditor.vue";

/**
 * LLM 节点配置组件（增强版）
 *
 * 使用 Monaco Editor 编辑提示词，提供更好的编辑体验
 */

const props = defineProps<{
  modelValue: any;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: any): void;
}>();

/**
 * 配置数据
 */
const config = reactive({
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
 * 当前提示词标签页
 */
const activePromptTab = ref("system");

/**
 * 可用模型列表
 */
const availableModels = computed(() => {
  const modelMap: Record<string, Array<{ label: string; value: string }>> = {
    openai: [
      { label: "GPT-4 Turbo", value: "gpt-4-turbo" },
      { label: "GPT-4", value: "gpt-4" },
      { label: "GPT-3.5 Turbo", value: "gpt-3.5-turbo" },
    ],
    anthropic: [
      { label: "Claude 3 Opus", value: "claude-3-opus-20240229" },
      { label: "Claude 3 Sonnet", value: "claude-3-sonnet-20240229" },
      { label: "Claude 3 Haiku", value: "claude-3-haiku-20240307" },
    ],
    azure_openai: [
      { label: "GPT-4", value: "gpt-4" },
      { label: "GPT-3.5 Turbo", value: "gpt-3.5-turbo" },
    ],
    ollama: [
      { label: "Llama 2", value: "llama2" },
      { label: "Mistral", value: "mistral" },
      { label: "Qwen", value: "qwen" },
      { label: "DeepSeek", value: "deepseek-coder" },
    ],
  };

  return modelMap[config.provider] || [];
});

/**
 * 提供商变更处理
 */
function handleProviderChange() {
  const models = availableModels.value;
  if (models.length > 0) {
    config.model_name = models[0].value;
  }

  console.log("[LLMNodeConfig] 提供商变更", {
    provider: config.provider,
    model: config.model_name,
  });
}

/**
 * 添加上下文
 */
function handleAddContext() {
  config.context.push({ key: "", value: "" });
  console.log("[LLMNodeConfig] 添加上下文");
}

/**
 * 移除上下文
 */
function handleRemoveContext(index: number) {
  config.context.splice(index, 1);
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
      Object.assign(config, newValue);
    }
  },
  { deep: true },
);
</script>

<style scoped>
.llm-node-config-enhanced {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 20px;
}

/* 配置区块 */
.config-section {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 20px;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.section-header .el-icon {
  color: var(--el-color-primary);
}

.section-body {
  padding: 20px;
}

/* 提供商选项 */
.provider-option {
  display: flex;
  align-items: center;
  gap: 8px;
}

.provider-icon {
  font-size: 16px;
}

/* 参数控制 */
.param-control {
  display: flex;
  align-items: center;
  gap: 12px;
}

.param-hint {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 提示词提示 */
.prompt-hint {
  margin-top: 12px;
  padding: 12px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.prompt-hint code {
  padding: 2px 6px;
  background: var(--el-fill-color);
  border-radius: 3px;
  font-family: "Courier New", monospace;
  font-size: 12px;
}

/* 上下文卡片 */
.context-card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 12px;
  transition: all 0.3s ease;
}

.context-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}

.context-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.context-icon {
  color: var(--el-color-primary);
}

.context-index {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.context-body {
  padding: 16px;
}

/* 工具类 */
.ml-auto {
  margin-left: auto;
}

.mb-0 {
  margin-bottom: 0 !important;
}

.mb-2 {
  margin-bottom: 8px;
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
