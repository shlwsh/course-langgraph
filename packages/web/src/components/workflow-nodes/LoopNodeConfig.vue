<template>
  <div class="loop-node-config">
    <el-form :model="config" label-width="120px" label-position="top">
      <!-- 循环条件配置 -->
      <el-form-item label="循环条件">
        <el-checkbox
          v-model="config.loop_condition!.enabled"
          label="启用循环条件"
        />
        <el-card
          v-if="config.loop_condition!.enabled"
          shadow="never"
          class="condition-config"
        >
          <el-form-item label="变量">
            <VariableSelector
              v-model="config.loop_condition!.variable_selector"
              placeholder="选择变量"
            />
          </el-form-item>

          <el-form-item label="比较运算符">
            <el-select
              v-model="config.loop_condition!.comparison_operator"
              placeholder="选择运算符"
            >
              <el-option label="等于 (=)" value="=" />
              <el-option label="不等于 (≠)" value="≠" />
              <el-option label="大于 (>)" value=">" />
              <el-option label="小于 (<)" value="<" />
              <el-option label="大于等于 (≥)" value="≥" />
              <el-option label="小于等于 (≤)" value="≤" />
              <el-option label="包含 (contains)" value="contains" />
              <el-option label="不包含 (not contains)" value="not contains" />
              <el-option label="为空 (is empty)" value="is empty" />
              <el-option label="不为空 (is not empty)" value="is not empty" />
            </el-select>
          </el-form-item>

          <el-form-item
            v-if="
              !['is empty', 'is not empty'].includes(
                config.loop_condition!.comparison_operator,
              )
            "
            label="比较值"
          >
            <el-input
              v-model="config.loop_condition!.value"
              placeholder="输入比较值"
            />
          </el-form-item>
        </el-card>
      </el-form-item>

      <!-- 最大迭代次数 -->
      <el-form-item label="最大迭代次数">
        <el-input-number v-model="config.max_iterations" :min="1" :max="1000" />
        <div class="hint">防止无限循环，建议设置合理的上限</div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type {
    LoopNodeConfig
} from "../../types/workflow-dsl-enhanced";
import VariableSelector from "../VariableSelector.vue";

/**
 * Loop 节点配置组件
 *
 * 用于配置循环节点的循环条件和最大迭代次数
 */

const props = defineProps<{
  modelValue: Partial<LoopNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<LoopNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<LoopNodeConfig>>({
  loop_condition: {
    enabled: props.modelValue.loop_condition?.enabled || false,
    variable_selector: props.modelValue.loop_condition?.variable_selector || [],
    comparison_operator:
      props.modelValue.loop_condition?.comparison_operator || "=",
    value: props.modelValue.loop_condition?.value || "",
  },
  max_iterations: props.modelValue.max_iterations || 10,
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
.loop-node-config {
  padding: 16px;
}

.condition-config {
  margin-top: 12px;
}

.hint {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}
</style>
