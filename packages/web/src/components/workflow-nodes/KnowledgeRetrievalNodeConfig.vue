<template>
  <div class="knowledge-retrieval-node-config">
    <el-form :model="config" label-width="120px" label-position="top">
      <!-- 查询变量选择器 -->
      <el-form-item label="查询变量">
        <VariableSelector
          v-model="config.query_variable_selector"
          placeholder="选择查询变量"
        />
      </el-form-item>

      <!-- 数据集 ID 列表 -->
      <el-form-item label="数据集">
        <el-button @click="addDataset" size="small" type="primary"
          >添加数据集</el-button
        >
        <div
          v-for="(datasetId, index) in config.dataset_ids"
          :key="index"
          class="dataset-item"
        >
          <el-input
            v-model="config.dataset_ids![index]"
            placeholder="数据集 ID"
          />
          <el-button
            @click="removeDataset(index)"
            size="small"
            type="danger"
            icon="Delete"
            circle
          />
        </div>
      </el-form-item>

      <!-- 检索模式选择 -->
      <el-form-item label="检索模式">
        <el-select v-model="config.retrieval_mode" placeholder="选择检索模式">
          <el-option label="单路检索" value="single" />
          <el-option label="多路检索" value="multiple" />
        </el-select>
      </el-form-item>

      <!-- 多路检索配置 -->
      <el-form-item
        v-if="config.retrieval_mode === 'multiple'"
        label="多路检索配置"
      >
        <el-card shadow="never">
          <el-form-item label="Top K">
            <el-input-number
              v-model="config.multiple_retrieval_config!.top_k"
              :min="1"
              :max="100"
            />
          </el-form-item>

          <el-form-item label="分数阈值">
            <el-slider
              v-model="config.multiple_retrieval_config!.score_threshold"
              :min="0"
              :max="1"
              :step="0.01"
              show-input
            />
          </el-form-item>

          <el-form-item label="重排序模型">
            <el-checkbox
              v-model="enableReranking"
              @change="toggleReranking"
              label="启用重排序"
            />
            <el-card
              v-if="enableReranking"
              shadow="never"
              class="reranking-config"
            >
              <el-form-item label="提供商">
                <el-input
                  v-model="
                    config.multiple_retrieval_config!.reranking_model!.provider
                  "
                  placeholder="例如: openai"
                />
              </el-form-item>
              <el-form-item label="模型">
                <el-input
                  v-model="
                    config.multiple_retrieval_config!.reranking_model!.model
                  "
                  placeholder="例如: gpt-3.5-turbo"
                />
              </el-form-item>
            </el-card>
          </el-form-item>
        </el-card>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import type { KnowledgeRetrievalNodeConfig } from "../../types/workflow-dsl-enhanced";
import VariableSelector from "../VariableSelector.vue";

/**
 * KnowledgeRetrieval 节点配置组件
 *
 * 用于配置知识库检索节点的查询变量、数据集、检索模式和重排序
 */

const props = defineProps<{
  modelValue: Partial<KnowledgeRetrievalNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<KnowledgeRetrievalNodeConfig>): void;
}>();

// 是否启用重排序
const enableReranking = ref(
  !!props.modelValue.multiple_retrieval_config?.reranking_model,
);

// 初始化配置
const config = reactive<Partial<KnowledgeRetrievalNodeConfig>>({
  query_variable_selector: props.modelValue.query_variable_selector || [],
  dataset_ids: props.modelValue.dataset_ids || [],
  retrieval_mode: props.modelValue.retrieval_mode || "single",
  multiple_retrieval_config: {
    top_k: props.modelValue.multiple_retrieval_config?.top_k || 3,
    score_threshold:
      props.modelValue.multiple_retrieval_config?.score_threshold || 0.5,
    reranking_model: props.modelValue.multiple_retrieval_config?.reranking_model
      ? {
          provider:
            props.modelValue.multiple_retrieval_config.reranking_model
              .provider || "",
          model:
            props.modelValue.multiple_retrieval_config.reranking_model.model ||
            "",
        }
      : undefined,
  },
});

// 添加数据集
function addDataset() {
  config.dataset_ids!.push("");
}

// 移除数据集
function removeDataset(index: number) {
  config.dataset_ids!.splice(index, 1);
}

// 切换重排序
function toggleReranking(enabled: boolean) {
  if (enabled) {
    config.multiple_retrieval_config!.reranking_model = {
      provider: "",
      model: "",
    };
  } else {
    config.multiple_retrieval_config!.reranking_model = undefined;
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
.knowledge-retrieval-node-config {
  padding: 16px;
}

.dataset-item {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  align-items: center;
}

.dataset-item .el-input {
  flex: 1;
}

.reranking-config {
  margin-top: 12px;
}
</style>
