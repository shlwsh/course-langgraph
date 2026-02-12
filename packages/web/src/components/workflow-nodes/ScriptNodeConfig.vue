<template>
  <div class="script-node-config">
    <el-form-item label="脚本语言" required>
      <el-radio-group v-model="config.language">
        <el-radio-button value="typescript">TypeScript</el-radio-button>
        <el-radio-button value="javascript">JavaScript</el-radio-button>
      </el-radio-group>
    </el-form-item>

    <el-form-item label="脚本代码" required>
      <MonacoEditor
        v-model="config.code"
        :language="config.language"
        :height="300"
        @change="validateCode"
      />
      <div class="help-text">
        可使用 input 访问输入数据，使用 return 返回结果
      </div>
    </el-form-item>

    <el-form-item label="代码模板">
      <el-select
        v-model="selectedTemplate"
        placeholder="选择代码模板"
        @change="applyTemplate"
      >
        <el-option label="基础模板" value="basic" />
        <el-option label="数据转换" value="transform" />
        <el-option label="数据过滤" value="filter" />
        <el-option label="异步处理" value="async" />
      </el-select>
      <div class="help-text">选择模板快速开始编写代码</div>
    </el-form-item>

    <!-- 代码示例 -->
    <el-collapse v-model="examplesOpen">
      <el-collapse-item title="代码示例" name="examples">
        <div class="code-examples">
          <div class="example-item">
            <div class="example-title">访问输入数据</div>
            <pre class="example-code">const value = input.fieldName;</pre>
          </div>
          <div class="example-item">
            <div class="example-title">返回结果</div>
            <pre class="example-code">return { result: processedData };</pre>
          </div>
          <div class="example-item">
            <div class="example-title">异步操作</div>
            <pre class="example-code">
const data = await fetchData();
return { data };</pre
            >
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>

    <el-alert
      v-if="codeError"
      :title="codeError"
      type="error"
      :closable="false"
      show-icon
    />

    <el-alert v-else title="提示" type="info" :closable="false" show-icon>
      脚本节点会执行自定义代码并返回结果
    </el-alert>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import MonacoEditor from "../MonacoEditor.vue";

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
  language: props.modelValue.language || "typescript",
  code: props.modelValue.code || "",
});

/**
 * 选中的模板
 */
const selectedTemplate = ref("");

/**
 * 示例展开状态
 */
const examplesOpen = ref<string[]>([]);

/**
 * 代码错误
 */
const codeError = ref("");

/**
 * 代码模板
 */
const templates: Record<string, string> = {
  basic: `// 基础模板
function process(input: any) {
  // 在这里编写处理逻辑
  
  return {
    result: input
  };
}

return process(input);`,

  transform: `// 数据转换模板
function transform(input: any) {
  // 转换数据结构
  const transformed = {
    ...input,
    // 添加或修改字段
    timestamp: Date.now()
  };
  
  return transformed;
}

return transform(input);`,

  filter: `// 数据过滤模板
function filter(input: any[]) {
  // 过滤数组数据
  const filtered = input.filter(item => {
    // 定义过滤条件
    return item.status === 'active';
  });
  
  return {
    items: filtered,
    count: filtered.length
  };
}

return filter(input);`,

  async: `// 异步处理模板
async function processAsync(input: any) {
  // 执行异步操作
  // const data = await fetch('https://api.example.com/data');
  
  return {
    input,
    // data: await data.json()
  };
}

return await processAsync(input);`,
};

/**
 * 应用模板
 */
function applyTemplate() {
  if (selectedTemplate.value && templates[selectedTemplate.value]) {
    config.value.code = templates[selectedTemplate.value];
    selectedTemplate.value = "";
  }
}

/**
 * 验证代码
 */
function validateCode() {
  codeError.value = "";

  if (!config.value.code) {
    codeError.value = "代码不能为空";
    return;
  }

  // 简单的语法检查
  try {
    if (config.value.language === "typescript") {
      // TypeScript 语法检查（简化版）
      new Function("input", config.value.code);
    } else {
      // JavaScript 语法检查
      new Function("input", config.value.code);
    }
  } catch (error: any) {
    codeError.value = `语法错误: ${error.message}`;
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
.script-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.help-text {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.code-examples {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.example-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.example-title {
  font-size: 13px;
  font-weight: 500;
  color: #303133;
}

.example-code {
  margin: 0;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 4px;
  font-size: 12px;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  color: #606266;
  overflow-x: auto;
}
</style>
