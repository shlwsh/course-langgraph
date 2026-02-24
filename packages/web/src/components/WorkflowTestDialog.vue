<template>
  <el-dialog
    v-model="visible"
    title="测试工作流"
    width="80%"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    @close="handleClose"
  >
    <div class="test-dialog-content">
      <!-- 参数输入区域 -->
      <div v-if="!testResult" class="parameter-section">
        <div class="parameter-header">
          <h3>输入参数</h3>
          <el-button
            v-if="historyInputs.length > 0"
            size="small"
            @click="showHistorySelector = !showHistorySelector"
          >
            {{ showHistorySelector ? "隐藏历史" : "历史参数" }}
          </el-button>
        </div>

        <!-- 历史参数选择器 -->
        <div v-if="showHistorySelector" class="history-selector">
          <el-select
            v-model="selectedHistoryIndex"
            placeholder="选择历史参数"
            style="width: 100%"
            @change="loadHistoryInputs"
          >
            <el-option
              v-for="(history, index) in historyInputs"
              :key="index"
              :label="formatHistoryLabel(history.timestamp)"
              :value="index"
            />
          </el-select>
        </div>

        <TestParameterForm v-model="testInputs" :parameters="inputParameters" />
      </div>

      <!-- 执行进度区域 -->
      <div v-if="isTesting" class="progress-section">
        <ExecutionProgress
          :current-node="currentExecutingNode"
          :total-nodes="totalNodes"
          :elapsed-time="elapsedTime"
        />
      </div>

      <!-- 结果展示区域 -->
      <div v-if="testResult" class="result-section">
        <TestResultPanel :result="testResult" />
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="handleClose">
          {{ isTesting ? "后台运行" : "取消" }}
        </el-button>
        <el-button v-if="isTesting" type="danger" @click="handleCancel">
          取消执行
        </el-button>
        <el-button
          v-if="!testResult && !isTesting"
          type="primary"
          :disabled="!canSubmit"
          @click="handleTest"
        >
          开始测试
        </el-button>
        <el-button v-if="testResult" type="primary" @click="handleReset">
          重新测试
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ElMessage } from "element-plus";
import { computed, ref, watch } from "vue";
import { useWorkflowStore } from "../stores/workflow";
import type { TestInputs, TestResult } from "../types/workflow-test";
import ExecutionProgress from "./workflow-test/ExecutionProgress.vue";
import TestParameterForm from "./workflow-test/TestParameterForm.vue";
import TestResultPanel from "./workflow-test/TestResultPanel.vue";

/**
 * 组件属性
 */
interface Props {
  modelValue: boolean;
  workflow: any;
}

const props = defineProps<Props>();

/**
 * 组件事件
 */
interface Emits {
  (e: "update:modelValue", value: boolean): void;
}

const emit = defineEmits<Emits>();

/**
 * Store
 */
const workflowStore = useWorkflowStore();

/**
 * 对话框可见性
 */
const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit("update:modelValue", value),
});

/**
 * 测试输入参数
 */
const testInputs = ref<TestInputs>({});

/**
 * 历史参数列表
 */
const historyInputs = ref<Array<{ timestamp: string; inputs: TestInputs }>>([]);

/**
 * 是否显示历史参数选择器
 */
const showHistorySelector = ref(false);

/**
 * 测试结果
 */
const testResult = ref<TestResult | null>(null);

/**
 * 当前测试 ID
 */
const currentTestId = ref<string | null>(null);

/**
 * 是否正在测试
 */
const isTesting = computed(() => workflowStore.isTesting);

/**
 * 当前执行的节点
 */
const currentExecutingNode = ref<string | null>(null);

/**
 * 总节点数
 */
const totalNodes = computed(() => props.workflow?.nodes?.length || 0);

/**
 * 已用时间
 */
const elapsedTime = ref(0);
let elapsedTimer: ReturnType<typeof setInterval> | null = null;

/**
 * 提取输入参数
 */
const inputParameters = computed(() => {
  if (!props.workflow || !props.workflow.nodes) return [];

  // 查找所有 input 节点
  const inputNodes = props.workflow.nodes.filter(
    (node: any) => node.type === "input",
  );

  // 提取参数定义
  const parameters: any[] = [];
  inputNodes.forEach((node: any) => {
    const config = node.config || {};
    const nodeParams = config.parameters || [];

    nodeParams.forEach((param: any) => {
      parameters.push({
        nodeId: node.id,
        nodeLabel: node.label || node.id,
        name: param.name,
        type: param.type || "string",
        description: param.description || "",
        required: param.required !== false,
        defaultValue: param.defaultValue,
      });
    });
  });

  return parameters;
});

/**
 * 选中的历史参数索引
 */
const selectedHistoryIndex = ref<number | null>(null);

/**
 * 加载历史参数
 */
function loadHistoryInputs(index: number) {
  if (index >= 0 && index < historyInputs.value.length) {
    testInputs.value = JSON.parse(
      JSON.stringify(historyInputs.value[index].inputs),
    );
    ElMessage.success("已加载历史参数");
  }
}

/**
 * 格式化历史标签
 */
function formatHistoryLabel(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * 保存参数到历史
 */
function saveToHistory() {
  const history = {
    timestamp: new Date().toISOString(),
    inputs: JSON.parse(JSON.stringify(testInputs.value)),
  };

  historyInputs.value.unshift(history);

  // 限制历史记录数量为 5 条
  if (historyInputs.value.length > 5) {
    historyInputs.value = historyInputs.value.slice(0, 5);
  }

  // 保存到 localStorage
  try {
    const storageKey = `workflow-test-history-${props.workflow.nodes[0]?.id || "default"}`;
    localStorage.setItem(storageKey, JSON.stringify(historyInputs.value));
  } catch (error) {
    console.warn("保存历史参数失败", error);
  }
}

/**
 * 从 localStorage 加载历史
 */
function loadHistory() {
  try {
    const storageKey = `workflow-test-history-${props.workflow.nodes[0]?.id || "default"}`;
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      historyInputs.value = JSON.parse(stored);
    }
  } catch (error) {
    console.warn("加载历史参数失败", error);
  }
}

/**
 * 是否可以提交
 */
const canSubmit = computed(() => {
  // 检查所有必填参数是否已填写
  return inputParameters.value.every((param) => {
    if (!param.required) return true;
    const value = testInputs.value[param.nodeId]?.[param.name];
    return value !== undefined && value !== null && value !== "";
  });
});

/**
 * 处理测试
 */
async function handleTest() {
  try {
    // 保存参数到历史
    saveToHistory();

    // 开始测试
    workflowStore.startTesting();
    elapsedTime.value = 0;

    // 清空之前的节点执行状态
    workflowStore.clearTestData();

    // 启动计时器
    elapsedTimer = setInterval(() => {
      elapsedTime.value += 100;
    }, 100);

    // 标记所有节点为待执行状态
    props.workflow.nodes.forEach((node: any) => {
      workflowStore.updateNodeExecutionStatus(node.id, "pending");
    });

    // 调用测试 API
    const response = await fetch("/api/workflows/test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        workflow: props.workflow,
        inputs: testInputs.value,
        options: {
          timeout: 60000,
        },
      }),
    });

    const result = await response.json();

    // 保存测试 ID
    currentTestId.value = result.testId;

    // 停止计时器
    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }

    // 根据节点输出更新节点状态
    if (result.nodeOutputs) {
      Object.entries(result.nodeOutputs).forEach(
        ([nodeId, output]: [string, any]) => {
          workflowStore.updateNodeExecutionStatus(
            nodeId,
            output.status === "success" ? "success" : "failed",
          );
        },
      );
    }

    // 更新测试结果
    testResult.value = result;
    workflowStore.updateTestResult(result);
    workflowStore.stopTesting();

    if (result.success) {
      ElMessage.success("工作流测试完成");
    } else {
      ElMessage.error(`工作流测试失败: ${result.error || "未知错误"}`);
    }
  } catch (error: any) {
    // 停止计时器
    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }

    workflowStore.stopTesting();
    ElMessage.error(`测试失败: ${error.message}`);
    console.error("工作流测试失败", error);
  }
}

/**
 * 处理取消
 */
async function handleCancel() {
  if (!currentTestId.value) {
    ElMessage.warning("没有正在执行的测试");
    return;
  }

  try {
    const response = await fetch(
      `/api/workflows/${currentTestId.value}/cancel`,
      {
        method: "POST",
      },
    );

    const result = await response.json();

    if (result.success) {
      ElMessage.success("已取消测试执行");

      // 停止计时器
      if (elapsedTimer) {
        clearInterval(elapsedTimer);
        elapsedTimer = null;
      }

      // 清空节点状态
      workflowStore.clearTestData();
      workflowStore.stopTesting();

      // 重置状态
      currentTestId.value = null;
    } else {
      ElMessage.error(`取消失败: ${result.error}`);
    }
  } catch (error: any) {
    ElMessage.error(`取消失败: ${error.message}`);
    console.error("取消测试失败", error);
  }
}

/**
 * 处理重置
 */
function handleReset() {
  testResult.value = null;
  currentTestId.value = null;
  workflowStore.clearTestData();
  elapsedTime.value = 0;
}

/**
 * 处理关闭
 */
function handleClose() {
  // 停止计时器
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }

  // 清空测试数据
  handleReset();
  visible.value = false;
}

/**
 * 监听对话框打开，初始化输入参数
 */
watch(visible, (newValue) => {
  if (newValue) {
    // 加载历史参数
    loadHistory();

    // 初始化输入参数
    const inputs: TestInputs = {};
    inputParameters.value.forEach((param) => {
      if (!inputs[param.nodeId]) {
        inputs[param.nodeId] = {};
      }
      inputs[param.nodeId][param.name] = param.defaultValue || "";
    });
    testInputs.value = inputs;
  }
});
</script>

<style scoped>
.test-dialog-content {
  min-height: 400px;
}

.parameter-section,
.progress-section,
.result-section {
  margin-bottom: 20px;
}

.parameter-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.parameter-section h3,
.progress-section h3,
.result-section h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.history-selector {
  margin-bottom: 16px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
