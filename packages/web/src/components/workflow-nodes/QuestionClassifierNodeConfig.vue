<template>
  <div class="question-classifier-node-config">
    <el-form :model="config" label-width="100px" label-position="top">
      <!-- 输入问题变量选择器 -->
      <el-form-item label="输入问题">
        <VariableSelector
          v-model="config.query_variable_selector"
          placeholder="选择输入问题变量"
        />
      </el-form-item>

      <!-- 分类列表配置 -->
      <el-form-item label="分类列表">
        <el-button @click="addClass" size="small" type="primary"
          >添加分类</el-button
        >
        <div
          v-for="(classItem, index) in config.classes"
          :key="classItem.id"
          class="class-item"
        >
          <el-card shadow="never">
            <div class="class-header">
              <el-tag type="info">分类 {{ index + 1 }}</el-tag>
              <el-button
                @click="removeClass(index)"
                size="small"
                type="danger"
                link
              >
                删除
              </el-button>
            </div>

            <el-form-item label="分类 ID">
              <el-input
                v-model="classItem.id"
                placeholder="例如: technical_support"
              />
            </el-form-item>

            <el-form-item label="分类名称">
              <el-input v-model="classItem.name" placeholder="例如: 技术支持" />
            </el-form-item>

            <el-form-item label="分类描述">
              <el-input
                v-model="classItem.description"
                type="textarea"
                :rows="3"
                placeholder="描述该分类的特征和适用场景"
              />
            </el-form-item>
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
            <div class="hint">较低的 Temperature 可以提高分类的一致性</div>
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

      <!-- 分类预览 -->
      <el-form-item label="分类预览">
        <el-card shadow="never" class="preview-card">
          <div
            v-if="config.classes && config.classes.length > 0"
            class="preview-content"
          >
            <div
              v-for="(classItem, index) in config.classes"
              :key="index"
              class="preview-item"
            >
              <el-tag :type="getTagType(index)">{{
                classItem.name || "未命名"
              }}</el-tag>
              <span class="class-id">{{ classItem.id || "无 ID" }}</span>
            </div>
          </div>
          <div v-else class="preview-empty">暂无分类配置</div>
        </el-card>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type { QuestionClassifierNodeConfig } from "../../types/workflow-dsl-enhanced";
import VariableSelector from "../VariableSelector.vue";

/**
 * QuestionClassifier 节点配置组件
 *
 * 用于配置问题分类节点的分类列表和模型配置
 */

const props = defineProps<{
  modelValue: Partial<QuestionClassifierNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<QuestionClassifierNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<QuestionClassifierNodeConfig>>({
  query_variable_selector: props.modelValue.query_variable_selector || [],
  classes: props.modelValue.classes || [],
  model: {
    provider: props.modelValue.model?.provider || "openai",
    name: props.modelValue.model?.name || "gpt-4",
    mode: "chat",
    completion_params: {
      temperature:
        props.modelValue.model?.completion_params?.temperature || 0.3,
      max_tokens: props.modelValue.model?.completion_params?.max_tokens || 1000,
    },
  },
});

// 添加分类
function addClass() {
  const newId = `class_${config.classes!.length + 1}`;
  config.classes!.push({
    id: newId,
    name: "",
    description: "",
  });
}

// 移除分类
function removeClass(index: number) {
  config.classes!.splice(index, 1);
}

// 获取标签类型（用于预览）
function getTagType(index: number): string {
  const types = ["primary", "success", "warning", "danger", "info"];
  return types[index % types.length];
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
.question-classifier-node-config {
  padding: 16px;
}

.class-item {
  margin-top: 12px;
}

.class-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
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
  padding: 8px;
}

.preview-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 0;
}

.class-id {
  font-family: "Courier New", monospace;
  font-size: 12px;
  color: #909399;
}

.preview-empty {
  padding: 20px;
  text-align: center;
  color: #909399;
  font-size: 13px;
}
</style>
