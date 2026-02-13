<template>
  <div class="variable-assigner-node-config">
    <el-form :model="config" label-width="100px" label-position="top">
      <!-- 变量赋值列表配置 -->
      <el-form-item label="变量赋值">
        <el-button @click="addAssignment" size="small" type="primary"
          >添加赋值</el-button
        >
        <div
          v-for="(assignment, index) in config.assignments"
          :key="index"
          class="assignment-item"
        >
          <el-input
            v-model="assignment.variable"
            placeholder="目标变量名"
            style="width: 150px"
          />
          <span class="arrow">←</span>
          <VariableSelector
            v-model="assignment.value_selector"
            placeholder="选择源变量"
            style="flex: 1"
          />
          <el-button
            @click="removeAssignment(index)"
            size="small"
            type="danger"
            icon="Delete"
            circle
          />
        </div>
      </el-form-item>

      <!-- 输出类型 -->
      <el-form-item label="输出类型">
        <el-select
          v-model="config.output_type"
          placeholder="选择输出类型（可选）"
          clearable
        >
          <el-option label="字符串" value="string" />
          <el-option label="数字" value="number" />
          <el-option label="布尔值" value="boolean" />
          <el-option label="对象" value="object" />
          <el-option label="数组" value="array" />
        </el-select>
        <div class="hint">可选配置，用于指定输出变量的类型</div>
      </el-form-item>

      <!-- 赋值预览 -->
      <el-form-item label="赋值预览">
        <el-card shadow="never" class="preview-card">
          <div
            v-if="config.assignments && config.assignments.length > 0"
            class="preview-content"
          >
            <div
              v-for="(assignment, index) in config.assignments"
              :key="index"
              class="preview-item"
            >
              <span class="variable-name">{{
                assignment.variable || "?"
              }}</span>
              <span class="arrow">←</span>
              <span class="variable-path">{{
                formatSelector(assignment.value_selector)
              }}</span>
            </div>
          </div>
          <div v-else class="preview-empty">暂无赋值配置</div>
        </el-card>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type { VariableAssignerNodeConfig } from "../../types/workflow-dsl-enhanced";
import VariableSelector from "../VariableSelector.vue";

/**
 * VariableAssigner 节点配置组件
 *
 * 用于配置变量赋值节点的赋值列表
 */

const props = defineProps<{
  modelValue: Partial<VariableAssignerNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<VariableAssignerNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<VariableAssignerNodeConfig>>({
  assignments: props.modelValue.assignments || [],
  output_type: props.modelValue.output_type || undefined,
});

// 添加赋值
function addAssignment() {
  config.assignments!.push({
    variable: "",
    value_selector: [],
  });
}

// 移除赋值
function removeAssignment(index: number) {
  config.assignments!.splice(index, 1);
}

// 格式化选择器显示
function formatSelector(selector: string[]): string {
  if (!selector || selector.length === 0) {
    return "（未选择）";
  }
  return selector.join(".");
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
.variable-assigner-node-config {
  padding: 16px;
}

.assignment-item {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  align-items: center;
}

.arrow {
  font-size: 18px;
  color: #409eff;
  font-weight: bold;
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
  gap: 8px;
  padding: 4px 0;
  font-family: "Courier New", monospace;
  font-size: 13px;
}

.variable-name {
  color: #409eff;
  font-weight: bold;
}

.variable-path {
  color: #606266;
}

.preview-empty {
  padding: 20px;
  text-align: center;
  color: #909399;
  font-size: 13px;
}
</style>
