<template>
  <div class="transform-node-config">
    <el-form-item label="转换操作" required>
      <el-radio-group v-model="config.operation" class="operation-selector">
        <el-radio-button value="map">映射 (Map)</el-radio-button>
        <el-radio-button value="filter">过滤 (Filter)</el-radio-button>
        <el-radio-button value="reduce">归约 (Reduce)</el-radio-button>
        <el-radio-button value="custom">自定义</el-radio-button>
      </el-radio-group>
    </el-form-item>

    <el-form-item label="转换表达式" required>
      <!-- 助手工具栏 -->
      <div class="editor-assist-bar">
        <span class="assist-label">代码辅助：</span>
        <CodeAssistant
          node-type="transform"
          language="javascript"
          :current-code="config.expression"
          @insert="handleInsertCode"
        />
      </div>
      <MonacoEditor
        v-model="config.expression"
        language="javascript"
        height="220px"
        @change="validateExpression"
      />
      <div class="help-text">
        {{ operationHint }}
      </div>
    </el-form-item>

    <!-- 数据预览区 -->
    <el-collapse v-model="previewOpen">
      <el-collapse-item title="数据预览" name="preview">
        <div class="preview-section">
          <div class="preview-panel">
            <div class="preview-title">输入示例</div>
            <el-input
              v-model="sampleInput"
              type="textarea"
              :rows="4"
              placeholder='[{"id": 1, "value": 10}, {"id": 2, "value": 20}]'
            />
          </div>

          <div class="preview-panel">
            <div class="preview-title">输出预览</div>
            <el-input
              :model-value="previewOutput"
              type="textarea"
              :rows="4"
              readonly
            />
          </div>
        </div>

        <el-button
          type="primary"
          size="small"
          @click="runPreview"
          :loading="previewing"
        >
          运行预览
        </el-button>
      </el-collapse-item>
    </el-collapse>

    <el-alert
      v-if="expressionError"
      :title="expressionError"
      type="error"
      :closable="false"
      show-icon
    />

    <el-alert v-else title="操作示例" type="success" :closable="false">
      <div v-html="operationExample"></div>
    </el-alert>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from "element-plus";
import { computed, ref, watch } from "vue";
import MonacoEditor from "../MonacoEditor.vue";
import CodeAssistant from "./CodeAssistant.vue";

/**
 * 组件属性
 */
interface Props {
  modelValue: Record<string, any>;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: "update:modelValue", value: Record<string, any>): void;
}

const emit = defineEmits<Emits>();

/**
 * 配置
 */
const config = ref({
  operation: props.modelValue.operation || "map",
  expression: props.modelValue.expression || "",
  outputField: props.modelValue.outputField || "",
});

/**
 * 表达式错误
 */
const expressionError = ref("");

/**
 * 预览相关
 */
const previewOpen = ref<string[]>([]);
const sampleInput = ref('[{"id": 1, "value": 10}, {"id": 2, "value": 20}]');
const previewOutput = ref("");
const previewing = ref(false);

/**
 * 操作提示
 */
const operationHint = computed(() => {
  switch (config.value.operation) {
    case "map":
      return "映射函数：item => 返回转换后的项";
    case "filter":
      return "过滤函数：item => 返回 true 保留，false 过滤";
    case "reduce":
      return "归约函数：(accumulator, item) => 返回累积值";
    case "custom":
      return "自定义函数：完整的 JavaScript 代码";
    default:
      return "";
  }
});

/**
 * 操作示例
 */
const operationExample = computed(() => {
  switch (config.value.operation) {
    case "map":
      return `
        <div><strong>映射示例：</strong></div>
        <div>item => ({ ...item, doubled: item.value * 2 })</div>
        <div>item => item.name.toUpperCase()</div>
      `;
    case "filter":
      return `
        <div><strong>过滤示例：</strong></div>
        <div>item => item.status === 'active'</div>
        <div>item => item.value > 10</div>
      `;
    case "reduce":
      return `
        <div><strong>归约示例：</strong></div>
        <div>(acc, item) => acc + item.value</div>
        <div>(acc, item) => ({ ...acc, [item.id]: item })</div>
      `;
    case "custom":
      return `
        <div><strong>自定义示例：</strong></div>
        <div>const result = data.map(x => x * 2);</div>
        <div>return result.filter(x => x > 10);</div>
      `;
    default:
      return "";
  }
});

/**
 * 插入代码到编辑器（追加或替换）
 */
function handleInsertCode(code: string) {
  if (config.value.expression?.trim()) {
    config.value.expression = config.value.expression + "\n" + code;
  } else {
    config.value.expression = code;
  }
}

/**
 * 验证表达式
 */
function validateExpression() {
  expressionError.value = "";

  if (!config.value.expression) {
    expressionError.value = "表达式不能为空";
    return;
  }

  try {
    // 简单的语法检查
    if (config.value.operation === "custom") {
      new Function("data", config.value.expression);
    } else {
      new Function(
        "item",
        "index",
        "array",
        `return ${config.value.expression}`,
      );
    }
  } catch (error: any) {
    expressionError.value = `语法错误: ${error.message}`;
  }
}

/**
 * 运行预览
 */
async function runPreview() {
  previewing.value = true;
  previewOutput.value = "";

  try {
    const parsedInput = JSON.parse(sampleInput.value);

    let result;
    const expr = config.value.expression || "";

    // 判断是否为代码块模式 (含 return, const等) 或选择 custom 操作
    const isCodeMode =
      config.value.operation === "custom" ||
      expr.includes("return ") ||
      expr.includes("const ") ||
      expr.includes("let ") ||
      expr.includes("var ") ||
      expr.trim().split("\n").length > 1;

    if (isCodeMode) {
      // 模拟代码执行环境，如同后端 executeCode
      const AsyncFunction = Object.getPrototypeOf(
        async function () {},
      ).constructor;
      const fn = new AsyncFunction("input", expr);
      result = await fn(parsedInput);
    } else {
      // 传统的单行表达式 array 操作
      if (!Array.isArray(parsedInput)) {
        throw new Error(
          "对于 map/filter/reduce 的简单表达式操作，输入示例必须是数组！如果想对对象做复杂操作，请插入代码片段或切换到 自定义 操作。",
        );
      }
      switch (config.value.operation) {
        case "map":
          result = parsedInput.map(eval(`(item, index, array) => ${expr}`));
          break;
        case "filter":
          result = parsedInput.filter(eval(`(item, index, array) => ${expr}`));
          break;
        case "reduce":
          result = parsedInput.reduce(eval(`${expr}`), undefined);
          break;
      }
    }

    previewOutput.value = JSON.stringify(result, null, 2);
  } catch (error: any) {
    previewOutput.value = `错误: ${error.message}`;
    ElMessage.error("预览失败");
  } finally {
    previewing.value = false;
  }
}

/**
 * 监听配置变化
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
.transform-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.operation-selector {
  width: 100%;
}

.operation-selector :deep(.el-radio-button) {
  flex: 1;
}

.preview-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 16px;
}

.preview-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preview-title {
  font-weight: 600;
  font-size: 13px;
  color: #303133;
}

.help-text {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

:deep(.el-alert__description) {
  font-size: 12px;
  line-height: 1.8;
}

:deep(.el-alert__description div) {
  margin: 4px 0;
}

.editor-assist-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  padding: 6px 8px;
  background: linear-gradient(135deg, #f9fafb, #f3f4f6);
  border: 1px solid #e5e7eb;
  border-radius: 6px;
}

.assist-label {
  font-size: 12px;
  color: #6b7280;
  font-weight: 500;
  white-space: nowrap;
}
</style>
