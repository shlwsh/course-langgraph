<template>
  <div class="ifelse-node-config">
    <el-form :model="config" label-width="120px" label-position="top">
      <!-- 逻辑运算符 -->
      <el-form-item label="逻辑运算符">
        <el-radio-group v-model="config.logical_operator">
          <el-radio value="and">AND (所有条件都满足)</el-radio>
          <el-radio value="or">OR (任一条件满足)</el-radio>
        </el-radio-group>
      </el-form-item>

      <!-- 条件列表 -->
      <el-divider content-position="left">条件列表</el-divider>

      <el-button type="primary" size="small" @click="handleAddCondition">
        <el-icon><Plus /></el-icon>
        添加条件
      </el-button>

      <div
        v-for="(condition, index) in config.conditions"
        :key="index"
        class="condition-item"
      >
        <div class="condition-header">
          <span class="condition-index">条件 {{ index + 1 }}</span>
          <el-button
            type="danger"
            size="small"
            text
            @click="handleRemoveCondition(index)"
          >
            <el-icon><Delete /></el-icon>
            删除
          </el-button>
        </div>

        <el-form-item label="变量">
          <el-input
            v-model="condition.variable_selector"
            placeholder="输入变量引用 {{#nodeId.variable#}}"
          />
        </el-form-item>

        <el-form-item label="比较运算符">
          <el-select
            v-model="condition.comparison_operator"
            placeholder="选择运算符"
          >
            <el-option label="等于 (=)" value="equals" />
            <el-option label="不等于 (≠)" value="not_equals" />
            <el-option label="包含" value="contains" />
            <el-option label="不包含" value="not_contains" />
            <el-option label="开始于" value="starts_with" />
            <el-option label="结束于" value="ends_with" />
            <el-option label="大于 (>)" value="greater_than" />
            <el-option label="小于 (<)" value="less_than" />
            <el-option label="大于等于 (≥)" value="greater_than_or_equal" />
            <el-option label="小于等于 (≤)" value="less_than_or_equal" />
            <el-option label="为空" value="is_empty" />
            <el-option label="不为空" value="is_not_empty" />
            <el-option label="为 null" value="is_null" />
            <el-option label="不为 null" value="is_not_null" />
          </el-select>
        </el-form-item>

        <el-form-item
          v-if="!isUnaryOperator(condition.comparison_operator)"
          label="比较值"
        >
          <el-input
            v-model="condition.value"
            placeholder="输入比较值或变量引用"
          />
        </el-form-item>
      </div>

      <!-- 分支情况 -->
      <el-divider content-position="left">分支情况</el-divider>

      <el-form-item label="True 分支">
        <el-input
          v-model="config.true_case_label"
          placeholder="True 分支标签（可选）"
        />
      </el-form-item>

      <el-form-item label="False 分支">
        <el-input
          v-model="config.false_case_label"
          placeholder="False 分支标签（可选）"
        />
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
    ElOption,
    ElRadio,
    ElRadioGroup,
    ElSelect,
} from "element-plus";
import { ref, watch } from "vue";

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
 * 条件接口
 */
interface Condition {
  variable_selector: string;
  comparison_operator: string;
  value: string;
}

/**
 * 配置数据
 */
const config = ref({
  logical_operator: "and",
  conditions: [] as Condition[],
  true_case_label: "",
  false_case_label: "",
  ...props.modelValue,
});

// 确保至少有一个条件
if (config.value.conditions.length === 0) {
  config.value.conditions.push({
    variable_selector: "",
    comparison_operator: "equals",
    value: "",
  });
}

/**
 * 判断是否为一元运算符（不需要比较值）
 */
function isUnaryOperator(operator: string): boolean {
  return ["is_empty", "is_not_empty", "is_null", "is_not_null"].includes(
    operator,
  );
}

/**
 * 添加条件
 */
function handleAddCondition() {
  config.value.conditions.push({
    variable_selector: "",
    comparison_operator: "equals",
    value: "",
  });

  console.log("[IfElseNodeConfig] 添加条件", {
    count: config.value.conditions.length,
  });
}

/**
 * 移除条件
 */
function handleRemoveCondition(index: number) {
  if (config.value.conditions.length > 1) {
    config.value.conditions.splice(index, 1);
    console.log("[IfElseNodeConfig] 移除条件", { index });
  } else {
    console.warn("[IfElseNodeConfig] 至少需要保留一个条件");
  }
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
      // 确保至少有一个条件
      if (config.value.conditions.length === 0) {
        config.value.conditions.push({
          variable_selector: "",
          comparison_operator: "equals",
          value: "",
        });
      }
    }
  },
  { deep: true },
);
</script>

<style scoped>
.ifelse-node-config {
  padding: 16px;
  max-height: 600px;
  overflow-y: auto;
}

.condition-item {
  margin-top: 16px;
  padding: 16px;
  background-color: #f5f7fa;
  border-radius: 4px;
}

.condition-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.condition-index {
  font-weight: 600;
  color: #303133;
}

:deep(.el-form-item) {
  margin-bottom: 16px;
}

:deep(.el-divider) {
  margin: 24px 0 16px;
}
</style>
