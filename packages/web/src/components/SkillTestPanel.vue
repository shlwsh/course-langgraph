<template>
  <div class="skill-test-panel">
    <!-- 面板头部 -->
    <div class="panel-header">
      <h3>
        <Play :size="20" />
        测试技能
      </h3>
      <button
        v-if="testHistory.length > 0"
        @click="showHistory = !showHistory"
        class="btn-icon"
        title="测试历史"
      >
        <History :size="18" />
      </button>
    </div>

    <!-- 参数输入区域 -->
    <div class="panel-body">
      <!-- 自动生成的表单 -->
      <div v-if="hasParamSchema" class="param-form">
        <h4>参数输入</h4>

        <div
          v-for="(param, key) in paramSchema?.properties"
          :key="key"
          class="form-group"
        >
          <label>
            {{ param.title || key }}
            <span v-if="isRequired(key)" class="required">*</span>
          </label>

          <!-- 字符串输入 -->
          <input
            v-if="param.type === 'string' && !param.enum"
            v-model="formData[key]"
            type="text"
            :placeholder="param.description"
            class="form-input"
          />

          <!-- 数字输入 -->
          <input
            v-else-if="param.type === 'number' || param.type === 'integer'"
            v-model.number="formData[key]"
            type="number"
            :placeholder="param.description"
            :min="param.minimum"
            :max="param.maximum"
            class="form-input"
          />

          <!-- 布尔输入 -->
          <label v-else-if="param.type === 'boolean'" class="checkbox-label">
            <input
              v-model="formData[key]"
              type="checkbox"
              class="form-checkbox"
            />
            <span>{{ param.description }}</span>
          </label>

          <!-- 枚举选择 -->
          <select
            v-else-if="param.enum"
            v-model="formData[key]"
            class="form-select"
          >
            <option value="">请选择...</option>
            <option v-for="(val, idx) in param.enum" :key="idx" :value="val">
              {{ val }}
            </option>
          </select>

          <!-- 数组/对象输入 -->
          <textarea
            v-else
            v-model="formData[key]"
            rows="3"
            :placeholder="`JSON 格式: ${param.description || ''}`"
            class="form-textarea"
          ></textarea>

          <p v-if="param.description" class="form-hint">
            {{ param.description }}
          </p>
        </div>

        <!-- 示例数据填充 -->
        <div v-if="hasExamples" class="example-actions">
          <button @click="fillExample" class="btn-secondary">
            <FileCode :size="18" />
            填充示例数据
          </button>
        </div>
      </div>

      <!-- JSON 输入回退 -->
      <div v-else class="json-input">
        <div class="input-mode-switch">
          <h4>参数输入</h4>
          <el-radio-group v-model="inputMode" size="small">
            <el-radio-button value="json">JSON 格式</el-radio-button>
            <el-radio-button value="natural">自然语言</el-radio-button>
          </el-radio-group>
        </div>

        <!-- JSON 输入模式 -->
        <div v-if="inputMode === 'json'">
          <textarea
            v-model="jsonInput"
            rows="10"
            placeholder='{ "param1": "value1", "param2": "value2" }'
            class="form-textarea json-editor"
          ></textarea>
          <p class="form-hint">请输入有效的 JSON 格式参数</p>
        </div>

        <!-- 自然语言输入模式 -->
        <div v-else>
          <textarea
            v-model="naturalInput"
            rows="6"
            placeholder="例如：查询用户张三的信息，年龄大于25岁"
            class="form-textarea natural-editor"
          ></textarea>
          <p class="form-hint">
            用自然语言描述参数，系统会自动转换为 JSON 格式
          </p>

          <!-- 转换后的 JSON 预览 -->
          <div v-if="convertedJson" class="converted-preview">
            <div class="preview-header">
              <span>转换结果：</span>
              <button @click="convertedJson = ''" class="btn-icon-small">
                <X :size="14" />
              </button>
            </div>
            <pre class="preview-content">{{ convertedJson }}</pre>
          </div>
        </div>
      </div>

      <!-- 执行按钮 -->
      <div class="action-buttons">
        <button
          @click="handleTest"
          :disabled="testing"
          class="btn-primary btn-full"
        >
          <Play :size="18" />
          {{ testing ? "执行中..." : "执行测试" }}
        </button>
      </div>

      <!-- 执行日志区域 -->
      <div v-if="executionLogs.length > 0" class="logs-section">
        <div class="logs-header">
          <h4>
            <Terminal :size="20" />
            执行日志
          </h4>
          <button @click="clearLogs" class="btn-icon-small" title="清空日志">
            <Trash2 :size="16" />
          </button>
        </div>
        <div class="logs-content" ref="logsContainer">
          <div
            v-for="(log, index) in executionLogs"
            :key="index"
            :class="['log-entry', `log-${log.level}`]"
          >
            <span class="log-time">{{ formatLogTime(log.timestamp) }}</span>
            <span class="log-level">{{ log.level.toUpperCase() }}</span>
            <span class="log-message">{{ log.message }}</span>
            <pre v-if="log.data" class="log-data">{{
              formatLogData(log.data)
            }}</pre>
          </div>
        </div>
      </div>

      <!-- 结果显示区域 -->
      <div v-if="testResult" class="result-section">
        <div class="result-header">
          <h4>
            <component :is="resultIcon" :size="20" />
            执行结果
          </h4>
          <span class="result-duration">耗时: {{ testResult.duration }}ms</span>
        </div>

        <!-- 成功结果 -->
        <div v-if="testResult.success" class="result-success">
          <pre><code>{{ formatOutput(testResult.output) }}</code></pre>
        </div>

        <!-- 错误结果 -->
        <div v-else class="result-error">
          <div class="error-message">
            <strong>错误:</strong> {{ testResult.error }}
          </div>
          <div v-if="testResult.stack" class="error-stack">
            <details>
              <summary>查看堆栈跟踪</summary>
              <pre>{{ testResult.stack }}</pre>
            </details>
          </div>
        </div>
      </div>
    </div>

    <!-- 测试历史侧边栏 -->
    <transition name="slide-left">
      <div v-if="showHistory" class="history-sidebar">
        <div class="history-header">
          <h4>
            <History :size="18" />
            测试历史
          </h4>
          <button @click="showHistory = false" class="btn-icon">
            <X :size="18" />
          </button>
        </div>

        <div class="history-list">
          <div
            v-for="(item, index) in testHistory"
            :key="index"
            class="history-item"
            @click="loadHistoryItem(item)"
          >
            <div class="history-status">
              <CheckCircle
                v-if="item.success"
                :size="16"
                class="text-success"
              />
              <XCircle v-else :size="16" class="text-error" />
            </div>
            <div class="history-content">
              <div class="history-time">{{ formatTime(item.timestamp) }}</div>
              <div class="history-duration">{{ item.duration }}ms</div>
            </div>
          </div>
        </div>

        <button @click="clearHistory" class="btn-secondary btn-full">
          <Trash2 :size="18" />
          清空历史
        </button>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import {
    CheckCircle,
    FileCode,
    History,
    Play,
    Terminal,
    Trash2,
    X,
    XCircle,
} from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import type { ExecutionLog, ParameterSchema, TestResult } from "../types/skill";

/**
 * 组件属性
 */
interface Props {
  skillId: string;
  skillDetail?: any;
  paramSchema?: ParameterSchema;
  hasExamples?: boolean;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: "test", params: any): Promise<TestResult>;
}

const emit = defineEmits<Emits>();

/**
 * 测试历史项
 */
interface TestHistoryItem {
  params: any;
  result: TestResult;
  timestamp: string;
  success: boolean;
  duration: number;
}

// 状态
const testing = ref(false);
const testResult = ref<TestResult | null>(null);
const showHistory = ref(false);
const formData = ref<Record<string, any>>({});
const jsonInput = ref("{}");
const naturalInput = ref("");
const inputMode = ref<"json" | "natural">("natural");
const convertedJson = ref("");
const testHistory = ref<TestHistoryItem[]>([]);
const executionLogs = ref<ExecutionLog[]>([]);
const logsContainer = ref<HTMLElement | null>(null);
const isStreaming = ref(false);

/**
 * 是否有参数 Schema
 */
const hasParamSchema = computed(() => {
  return (
    !!props.paramSchema && Object.keys(props.paramSchema.properties).length > 0
  );
});

/**
 * 结果图标
 */
const resultIcon = computed(() => {
  return testResult.value?.success ? CheckCircle : XCircle;
});

/**
 * 检查参数是否必需
 */
function isRequired(paramName: string): boolean {
  return props.paramSchema?.required?.includes(paramName) || false;
}

/**
 * 填充示例数据
 */
function fillExample() {
  // 这里应该从示例文件加载数据
  // 暂时使用默认值
  if (props.paramSchema) {
    Object.keys(props.paramSchema.properties).forEach((key) => {
      const param = props.paramSchema!.properties[key];
      if (param.default !== undefined) {
        formData.value[key] = param.default;
      }
    });
  }
}

/**
 * 处理测试
 */
async function handleTest() {
  if (testing.value) return;

  testing.value = true;
  testResult.value = null;
  executionLogs.value = [];

  try {
    addLog("info", "开始执行技能测试");

    // 获取参数
    let params: any;

    if (hasParamSchema.value) {
      // 使用表单参数
      params = { ...formData.value };
      addLog("debug", "使用表单参数", { params });

      // 处理 JSON 字符串字段
      Object.keys(params).forEach((key) => {
        const param = props.paramSchema!.properties[key];
        if (
          (param.type === "object" || param.type === "array") &&
          typeof params[key] === "string"
        ) {
          try {
            params[key] = JSON.parse(params[key]);
            addLog("debug", `解析参数 ${key} 为 JSON`);
          } catch (e) {
            addLog("warn", `参数 ${key} 无法解析为 JSON，保持原值`);
          }
        }
      });
    } else if (inputMode.value === "natural") {
      // 自然语言模式：先转换为 JSON
      if (!naturalInput.value.trim()) {
        addLog("error", "请输入自然语言描述");
        throw new Error("请输入自然语言描述");
      }

      addLog("info", "使用 AI 将自然语言转换为 JSON 参数");
      params = await convertNaturalToJson();

      // 显示转换结果
      convertedJson.value = JSON.stringify(params, null, 2);
      addLog("info", "自然语言转换成功", { params });
    } else {
      // JSON 输入模式
      try {
        params = JSON.parse(jsonInput.value);
        addLog("debug", "使用 JSON 参数", { params });
      } catch (e: any) {
        addLog("error", "JSON 参数解析失败", { error: e.message });
        throw new Error("JSON 参数格式错误");
      }
    }

    addLog("info", "调用后端 API 执行技能（流式模式）");

    // 执行测试 - 使用流式 API
    const result = await executeSkillViaAPIStream(params);

    testResult.value = result;

    if (result.success) {
      addLog("info", "技能执行成功", { duration: result.duration });
    } else {
      addLog("error", "技能执行失败", { error: result.error });
    }

    // 保存到历史
    saveToHistory(params, result);
  } catch (error: any) {
    addLog("error", "测试执行异常", { error: error.message });

    testResult.value = {
      success: false,
      output: null,
      error: error.message || "测试执行失败",
      duration: 0,
      timestamp: new Date().toISOString(),
    };
  } finally {
    testing.value = false;
    isStreaming.value = false;
    addLog("info", "测试执行完成");
  }
}

/**
 * 将自然语言转换为 JSON 参数
 */
async function convertNaturalToJson(): Promise<any> {
  try {
    addLog("info", "调用 AI 服务转换自然语言");

    const response = await fetch(
      "http://localhost:8910/api/ai/convert-to-json",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          naturalLanguage: naturalInput.value,
          skillId: props.skillId,
          paramSchema: props.paramSchema,
        }),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      addLog("error", "AI 转换失败", {
        status: response.status,
        error: errorText,
      });
      throw new Error(`AI 转换失败: ${response.status}`);
    }

    const responseData = await response.json();
    const params = responseData.data?.params || responseData.params;

    addLog("debug", "AI 转换完成", { params });

    return params;
  } catch (error: any) {
    addLog("error", "转换异常", { error: error.message });
    throw new Error(`自然语言转换失败: ${error.message}`);
  }
}

/**
 * 通过流式 API 执行技能
 */
async function executeSkillViaAPIStream(params: any): Promise<TestResult> {
  const startTime = Date.now();
  isStreaming.value = true;

  try {
    addLog("info", "发送流式请求到 Agent 服务", {
      skillId: props.skillId,
      endpoint: `/api/skills/${props.skillId}/test-stream`,
    });

    const response = await fetch(
      `http://localhost:8910/api/skills/${props.skillId}/test-stream`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ params }),
      },
    );

    addLog("debug", "收到流式响应", { status: response.status });

    if (!response.ok) {
      const errorText = await response.text();
      addLog("error", "API 请求失败", {
        status: response.status,
        error: errorText,
      });
      throw new Error(`API 请求失败: ${response.status} ${errorText}`);
    }

    // 处理 Server-Sent Events 流
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      throw new Error("无法读取响应流");
    }

    let finalResult: any = null;
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        addLog("debug", "流式响应结束");
        break;
      }

      // 解码数据
      buffer += decoder.decode(value, { stream: true });

      // 处理完整的事件
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || ""; // 保留不完整的行

      for (const line of lines) {
        if (!line.trim() || !line.startsWith("data: ")) continue;

        const data = line.substring(6); // 移除 "data: " 前缀

        if (data === "[DONE]") {
          addLog("debug", "收到结束标记");
          continue;
        }

        try {
          const event = JSON.parse(data);

          // 处理不同类型的事件
          if (event.type === "log") {
            // 日志事件
            addLog(event.level || "info", event.message, event.data);
          } else if (event.type === "result") {
            // 结果事件
            finalResult = event.data;
            addLog("debug", "收到最终结果", { success: event.data.success });
          } else if (event.type === "error") {
            // 错误事件
            addLog("error", "执行错误", { error: event.error });
            finalResult = {
              success: false,
              error: event.error,
              stack: event.stack,
            };
          }
        } catch (parseError: any) {
          addLog("warn", "解析事件失败", {
            error: parseError.message,
            data,
          });
        }
      }
    }

    const duration = Date.now() - startTime;

    if (!finalResult) {
      throw new Error("未收到执行结果");
    }

    return {
      success: finalResult.success,
      output: finalResult.output,
      error: finalResult.error,
      stack: finalResult.stack,
      duration: finalResult.duration || duration,
      timestamp: new Date().toISOString(),
    };
  } catch (error: any) {
    const duration = Date.now() - startTime;
    addLog("error", "流式执行异常", { error: error.message });

    return {
      success: false,
      output: null,
      error: error.message,
      duration,
      timestamp: new Date().toISOString(),
    };
  } finally {
    isStreaming.value = false;
  }
}

/**
 * 添加执行日志
 */
function addLog(level: ExecutionLog["level"], message: string, data?: any) {
  executionLogs.value.push({
    timestamp: Date.now(),
    level,
    message,
    data,
  });

  // 自动滚动到底部
  nextTick(() => {
    if (logsContainer.value) {
      logsContainer.value.scrollTop = logsContainer.value.scrollHeight;
    }
  });
}

/**
 * 清空日志
 */
function clearLogs() {
  executionLogs.value = [];
}

/**
 * 格式化日志时间
 */
function formatLogTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  });
}

/**
 * 格式化日志数据
 */
function formatLogData(data: any): string {
  if (typeof data === "string") {
    return data;
  }
  return JSON.stringify(data, null, 2);
}

/**
 * 格式化输出
 */
function formatOutput(output: any): string {
  if (typeof output === "string") {
    return output;
  }
  return JSON.stringify(output, null, 2);
}

/**
 * 格式化时间
 */
function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * 保存到历史
 */
function saveToHistory(params: any, result: TestResult) {
  const item: TestHistoryItem = {
    params,
    result,
    timestamp: new Date().toISOString(),
    success: result.success,
    duration: result.duration,
  };

  testHistory.value.unshift(item);

  // 限制历史记录数量
  if (testHistory.value.length > 10) {
    testHistory.value = testHistory.value.slice(0, 10);
  }

  // 保存到 localStorage
  saveHistoryToStorage();
}

/**
 * 加载历史项
 */
function loadHistoryItem(item: TestHistoryItem) {
  if (hasParamSchema.value) {
    formData.value = { ...item.params };
  } else {
    jsonInput.value = JSON.stringify(item.params, null, 2);
  }

  testResult.value = item.result;
  showHistory.value = false;
}

/**
 * 清空历史
 */
function clearHistory() {
  testHistory.value = [];
  saveHistoryToStorage();
}

/**
 * 保存历史到 localStorage
 */
function saveHistoryToStorage() {
  const key = `skill-test-history-${props.skillId}`;
  localStorage.setItem(key, JSON.stringify(testHistory.value));
}

/**
 * 从 localStorage 加载历史
 */
function loadHistoryFromStorage() {
  const key = `skill-test-history-${props.skillId}`;
  const stored = localStorage.getItem(key);

  if (stored) {
    try {
      testHistory.value = JSON.parse(stored);
    } catch (e) {
      console.error("加载测试历史失败:", e);
    }
  }
}

/**
 * 初始化表单数据
 */
function initFormData() {
  if (props.paramSchema) {
    const data: Record<string, any> = {};

    Object.keys(props.paramSchema.properties).forEach((key) => {
      const param = props.paramSchema!.properties[key];
      data[key] = param.default !== undefined ? param.default : "";
    });

    formData.value = data;
  }
}

/**
 * 监听 paramSchema 变化
 */
watch(
  () => props.paramSchema,
  () => {
    initFormData();
  },
  { immediate: true },
);

onMounted(() => {
  loadHistoryFromStorage();
});
</script>

<style scoped>
.skill-test-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #1a1a1a;
  border: none;
  border-radius: 0;
  overflow: hidden;
  position: relative;
}

/* 面板头部 */
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
}

.panel-header h3 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1rem;
  color: #f8f9fa;
  font-weight: 600;
}

.btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: #3d3d3d;
  border: 1px solid #4d4d4d;
  border-radius: 6px;
  color: #adb5bd;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon:hover {
  border-color: #3b82f6;
  color: #3b82f6;
  background: #4d4d4d;
}

/* 面板内容 */
.panel-body {
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
}

/* 表单 */
.param-form h4,
.json-input h4 {
  margin: 0 0 1rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: #f8f9fa;
}

.form-group {
  margin-bottom: 1.5rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: #f8f9fa;
}

.required {
  color: #f85149;
  margin-left: 0.25rem;
}

.form-input,
.form-select,
.form-textarea {
  width: 100%;
  padding: 0.75rem;
  background: #2d2d2d;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  font-size: 0.875rem;
  color: #f8f9fa;
  transition: all 0.2s;
}

.form-input:focus,
.form-select:focus,
.form-textarea:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-textarea {
  resize: vertical;
  min-height: 80px;
  font-family:
    -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.json-editor {
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  background: #2d2d2d;
}

.natural-editor {
  background: #2d2d2d;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  font-size: 0.875rem;
  line-height: 1.6;
}

/* 输入模式切换 */
.input-mode-switch {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

/* 转换结果预览 */
.converted-preview {
  margin-top: 1rem;
  padding: 1rem;
  background: #2d2d2d;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
}

.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: #8b949e;
}

.preview-content {
  margin: 0;
  padding: 0.75rem;
  background: #1a1a1a;
  border-radius: 4px;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-size: 0.75rem;
  line-height: 1.5;
  color: #c9d1d9;
  overflow-x: auto;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.form-checkbox {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.form-hint {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: #8b949e;
}

/* 示例操作 */
.example-actions {
  margin-top: 1rem;
}

/* 操作按钮 */
.action-buttons {
  margin-top: 1.5rem;
}

.btn-secondary,
.btn-primary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary {
  background: #2d2d2d;
  color: #f8f9fa;
}

.btn-secondary:hover {
  background: #3d3d3d;
  border-color: #3b82f6;
  color: #3b82f6;
}

.btn-primary {
  background: #3b82f6;
  color: white;
  border-color: #3b82f6;
}

.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
  border-color: #4a8fd9;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-full {
  width: 100%;
}

/* 日志区域 */
.logs-section {
  margin-top: 1.5rem;
  padding: 1rem;
  background: #2d2d2d;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
}

.logs-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.logs-header h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: #f8f9fa;
}

.btn-icon-small {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: transparent;
  border: 1px solid #3d3d3d;
  border-radius: 4px;
  color: #8b949e;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon-small:hover {
  border-color: #3b82f6;
  color: #3b82f6;
  background: #3d3d3d;
}

.logs-content {
  max-height: 300px;
  overflow-y: auto;
  padding: 0.75rem;
  background: #1a1a1a;
  border-radius: 4px;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-size: 0.75rem;
  line-height: 1.6;
}

.log-entry {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  padding: 0.5rem;
  border-radius: 4px;
  background: #2d2d2d;
}

.log-entry:last-child {
  margin-bottom: 0;
}

.log-time {
  flex-shrink: 0;
  color: #6c757d;
  font-size: 0.7rem;
}

.log-level {
  flex-shrink: 0;
  width: 50px;
  font-weight: 600;
  text-align: center;
}

.log-info .log-level {
  color: #58a6ff;
}

.log-debug .log-level {
  color: #8b949e;
}

.log-warn .log-level {
  color: #d29922;
}

.log-error .log-level {
  color: #f85149;
}

.log-message {
  flex: 1;
  color: #c9d1d9;
}

.log-data {
  margin: 0.5rem 0 0 0;
  padding: 0.5rem;
  background: #1a1a1a;
  border-radius: 4px;
  font-size: 0.7rem;
  color: #8b949e;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

/* 结果区域 */
.result-section {
  margin-top: 1.5rem;
  padding: 1rem;
  background: #2d2d2d;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.result-header h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: #f8f9fa;
}

.result-duration {
  font-size: 0.75rem;
  color: #8b949e;
}

.result-success pre,
.result-error {
  padding: 1rem;
  background: #1a1a1a;
  border-radius: 4px;
  overflow-x: auto;
}

.result-success pre {
  margin: 0;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  color: #c9d1d9;
}

.error-message {
  color: #f85149;
  font-size: 0.875rem;
  line-height: 1.6;
}

.error-message strong {
  display: block;
  margin-bottom: 0.5rem;
}

.error-stack {
  margin-top: 1rem;
}

.error-stack details {
  cursor: pointer;
}

.error-stack summary {
  color: #8b949e;
  font-size: 0.75rem;
  padding: 0.5rem;
  background: #2d2d2d;
  border-radius: 4px;
}

.error-stack summary:hover {
  background: #3d3d3d;
}

.error-stack pre {
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: #2d2d2d;
  border-radius: 4px;
  font-size: 0.75rem;
  color: #8b949e;
  overflow-x: auto;
}

/* 历史侧边栏 */
.history-sidebar {
  position: absolute;
  top: 0;
  right: 0;
  width: 300px;
  height: 100%;
  background: #1a1a1a;
  border-left: 1px solid #3d3d3d;
  display: flex;
  flex-direction: column;
  z-index: 10;
  box-shadow: -2px 0 8px rgba(0, 0, 0, 0.3);
}

.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
}

.history-header h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: #f8f9fa;
}

.history-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem;
}

.history-item {
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem;
  background: #2d2d2d;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  margin-bottom: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
}

.history-item:hover {
  border-color: #3b82f6;
  background: #3d3d3d;
  transform: translateX(-2px);
}

.history-status {
  display: flex;
  align-items: center;
}

.text-success {
  color: #3fb950;
}

.text-error {
  color: #f85149;
}

.history-content {
  flex: 1;
}

.history-time {
  font-size: 0.75rem;
  color: #c9d1d9;
  margin-bottom: 0.25rem;
}

.history-duration {
  font-size: 0.75rem;
  color: #8b949e;
}

/* 动画 */
.slide-left-enter-active,
.slide-left-leave-active {
  transition: transform 0.3s ease;
}

.slide-left-enter-from {
  transform: translateX(100%);
}

.slide-left-leave-to {
  transform: translateX(100%);
}

/* 滚动条样式 */
.panel-body::-webkit-scrollbar,
.logs-content::-webkit-scrollbar,
.history-list::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.panel-body::-webkit-scrollbar-thumb,
.logs-content::-webkit-scrollbar-thumb,
.history-list::-webkit-scrollbar-thumb {
  background: #3d3d3d;
  border-radius: 3px;
}

.panel-body::-webkit-scrollbar-thumb:hover,
.logs-content::-webkit-scrollbar-thumb:hover,
.history-list::-webkit-scrollbar-thumb:hover {
  background: #4d4d4d;
}

.panel-body::-webkit-scrollbar-track,
.logs-content::-webkit-scrollbar-track,
.history-list::-webkit-scrollbar-track {
  background: #1a1a1a;
}
</style>
