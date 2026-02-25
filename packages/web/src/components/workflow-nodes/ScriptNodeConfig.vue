<template>
  <div class="script-node-config">
    <el-form-item label="脚本语言" required>
      <el-radio-group v-model="config.language">
        <el-radio-button value="typescript">TypeScript</el-radio-button>
        <el-radio-button value="javascript">JavaScript</el-radio-button>
      </el-radio-group>
    </el-form-item>

    <el-form-item label="脚本代码" required>
      <!-- 助手工具栏 -->
      <div class="editor-assist-bar">
        <span class="assist-label">代码辅助：</span>
        <CodeAssistant
          node-type="script"
          :language="config.language"
          :current-code="config.code"
          @insert="handleInsertCode"
        />
      </div>
      <MonacoEditor
        v-model="config.code"
        :language="config.language"
        height="300px"
        @change="validateCode"
      />
      <div class="help-text">
        可使用 input 访问输入数据，使用 return 返回结果
      </div>
    </el-form-item>

    <!-- 数据预览区/验证执行 -->
    <el-collapse v-model="previewOpen">
      <el-collapse-item title="运行预览 (验证)" name="preview">
        <div class="preview-section">
          <div class="preview-panel">
            <div class="preview-title">输入示例 (模拟 input 对象)</div>
            <el-input
              v-model="sampleInput"
              type="textarea"
              :rows="4"
              placeholder='{"items": [{"id": 1, "value": 10}]}'
            />
          </div>

          <div class="preview-panel">
            <div class="preview-title">输出结果</div>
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
          运行测试
        </el-button>
      </el-collapse-item>
    </el-collapse>

    <!-- 保留一个简单的快捷模板选择（备用） -->
    <el-form-item label="快捷模板">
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
import { ElMessage } from "element-plus";
import { ref, watch } from "vue";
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
  language: props.modelValue.language || "typescript",
  code: props.modelValue.code || "",
});

/**
 * 选中的模板
 */
const selectedTemplate = ref("");

/**
 * 插入代码到编辑器（追加或替换）
 */
function handleInsertCode(code: string) {
  if (config.value.code?.trim()) {
    config.value.code = config.value.code + "\n" + code;
  } else {
    config.value.code = code;
  }
}

/**
 * 示例展开状态
 */
const examplesOpen = ref<string[]>([]);

/**
 * 代码错误
 */
const codeError = ref("");

/**
 * 预览运行相关
 */
const previewOpen = ref<string[]>(["preview"]);
const sampleInput = ref(
  '{"items": [{"id": 1, "value": 10}, {"id": 2, "value": 20}]}',
);
const previewOutput = ref("");
const previewing = ref(false);

/**
 * 运行预览
 */
async function runPreview() {
  previewing.value = true;
  previewOutput.value = "";

  try {
    const parsedInput = JSON.parse(sampleInput.value);
    const code = config.value.code || "";

    // 使用 AsyncFunction 模拟沙箱环境运行脚本
    const AsyncFunction = Object.getPrototypeOf(
      async function () {},
    ).constructor;
    const fn = new AsyncFunction("input", code);

    // 捕获 console.log
    const logs: any[] = [];
    const mockConsole = {
      log: (...args: any[]) => logs.push(args),
      warn: (...args: any[]) => logs.push(args),
      error: (...args: any[]) => logs.push(args),
    };

    // 使用原始 console 绑定避免外部错误，但为了简单起见，这里直接覆盖全局，或者更好的方式是通过函数参数传入。
    // 但是原 fn 只接 input，我们可以借助 Function 包裹
    const fnWithConsole = new AsyncFunction("input", "console", code);

    const result = await fnWithConsole(parsedInput, mockConsole);

    let outputStr =
      result !== undefined ? JSON.stringify(result, null, 2) : "undefined";
    if (logs.length > 0) {
      outputStr +=
        "\n\n--- 控制台日志 ---\n" +
        logs.map((l) => JSON.stringify(l)).join("\n");
    }

    previewOutput.value = outputStr;
  } catch (error: any) {
    previewOutput.value = `错误: ${error.message}`;
    ElMessage.error("预览执行失败");
  } finally {
    previewing.value = false;
  }
}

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

.preview-section {
  display: flex;
  gap: 16px;
  margin-bottom: 12px;
}

.preview-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preview-title {
  font-size: 13px;
  font-weight: 500;
  color: #606266;
  margin-top: 8px;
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
