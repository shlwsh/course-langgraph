# 工作流测试功能设计

## 架构设计

### 1. 整体架构

```
┌─────────────────────────────────────────────────────────┐
│                   WorkflowDesigner                       │
│  ┌───────────────────────────────────────────────────┐  │
│  │              Toolbar (工具栏)                      │  │
│  │  [保存] [测试工作流] [其他按钮...]                 │  │
│  └───────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────┐  │
│  │           VueFlow Canvas (画布)                    │  │
│  │  ┌─────┐    ┌─────┐    ┌─────┐                   │  │
│  │  │Node1│───▶│Node2│───▶│Node3│                   │  │
│  │  └─────┘    └─────┘    └─────┘                   │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│            WorkflowTestDialog (测试对话框)              │
│  ┌───────────────────────────────────────────────────┐  │
│  │         TestParameterForm (参数表单)              │  │
│  │  ┌─────────────────────────────────────────────┐  │  │
│  │  │ 参数名称: [输入框]                          │  │  │
│  │  │ 参数类型: string                            │  │  │
│  │  │ 是否必填: 是                                │  │  │
│  │  └─────────────────────────────────────────────┘  │  │
│  │  [历史参数 ▼] [开始测试] [取消]                  │  │
│  └───────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────┐  │
│  │       TestResultPanel (结果面板)                  │  │
│  │  [执行结果] [节点输出] [执行日志]                │  │
│  │  ┌─────────────────────────────────────────────┐  │  │
│  │  │ 执行状态: 成功                              │  │  │
│  │  │ 总耗时: 1.2s                                │  │  │
│  │  │ 结果数据: { ... }                           │  │  │
│  │  └─────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

### 2. 组件层次结构

```
WorkflowDesigner
├── Toolbar
│   └── TestWorkflowButton
├── VueFlow
│   └── Nodes (with execution status)
└── WorkflowTestDialog
    ├── TestParameterForm
    │   ├── ParameterInput (动态生成)
    │   └── HistorySelector
    ├── ExecutionProgress
    └── TestResultPanel
        ├── ResultTab
        ├── NodeOutputTab
        └── ExecutionLogTab
```

## 详细设计

### 1. 数据结构

#### 1.1 测试输入参数

```typescript
/**
 * 测试输入参数
 */
interface TestInputs {
  [nodeId: string]: {
    [paramName: string]: any;
  };
}

/**
 * 参数定义
 */
interface ParameterDefinition {
  name: string;
  type: "string" | "number" | "boolean" | "array" | "object";
  required: boolean;
  description?: string;
  default?: any;
}

/**
 * 输入节点参数
 */
interface InputNodeParameters {
  nodeId: string;
  nodeLabel: string;
  parameters: ParameterDefinition[];
}
```

#### 1.2 测试结果

```typescript
/**
 * 节点执行结果
 */
interface NodeExecutionResult {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  status: "success" | "failed" | "skipped";
  output: any;
  error?: string;
  duration: number;
  timestamp: string;
}

/**
 * 执行日志
 */
interface ExecutionLog {
  timestamp: string;
  level: "info" | "warn" | "error";
  message: string;
  nodeId?: string;
  nodeLabel?: string;
}

/**
 * 测试结果
 */
interface TestResult {
  success: boolean;
  result: any;
  nodeOutputs: Record<string, NodeExecutionResult>;
  logs: ExecutionLog[];
  duration: number;
  error?: string;
}
```

#### 1.3 测试状态

```typescript
/**
 * 测试状态
 */
interface TestState {
  // 对话框状态
  isDialogOpen: boolean;

  // 执行状态
  isExecuting: boolean;
  executingNodeId: string | null;
  executedNodeIds: string[];
  failedNodeIds: string[];

  // 输入和结果
  testInputs: TestInputs;
  testResult: TestResult | null;

  // 历史记录
  inputHistory: TestInputs[];
}
```

### 2. API 设计

#### 2.1 测试工作流执行

```typescript
/**
 * 测试工作流执行请求
 */
interface TestWorkflowRequest {
  workflow: WorkflowDSL;
  inputs: TestInputs;
  options?: {
    timeout?: number;
    debug?: boolean;
  };
}

/**
 * 测试工作流执行响应
 */
interface TestWorkflowResponse {
  success: boolean;
  result: any;
  nodeOutputs: Record<string, NodeExecutionResult>;
  logs: ExecutionLog[];
  duration: number;
  error?: string;
}

/**
 * API 调用
 */
async function testWorkflow(
  request: TestWorkflowRequest,
): Promise<TestWorkflowResponse> {
  const response = await fetch("/api/workflows/test", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(`测试失败: ${response.statusText}`);
  }

  return response.json();
}
```

### 3. 组件设计

#### 3.1 WorkflowTestDialog 组件

```vue
<template>
  <el-dialog
    v-model="visible"
    title="测试工作流"
    width="800px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <!-- 参数输入表单 -->
    <TestParameterForm
      v-if="!testResult"
      :input-nodes="inputNodes"
      :inputs="testInputs"
      :history="inputHistory"
      @update:inputs="testInputs = $event"
      @submit="handleStartTest"
    />

    <!-- 执行进度 -->
    <ExecutionProgress
      v-if="isExecuting"
      :executing-node="executingNode"
      :progress="executionProgress"
    />

    <!-- 结果面板 -->
    <TestResultPanel
      v-if="testResult"
      :result="testResult"
      :workflow="workflow"
    />

    <template #footer>
      <el-button @click="handleClose">关闭</el-button>
      <el-button
        v-if="!isExecuting && !testResult"
        type="primary"
        :disabled="!isInputsValid"
        @click="handleStartTest"
      >
        开始测试
      </el-button>
      <el-button v-if="isExecuting" type="danger" @click="handleCancelTest">
        取消执行
      </el-button>
      <el-button v-if="testResult" @click="handleRetest"> 重新测试 </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import type { WorkflowDSL } from "../types/workflow-dsl";
import TestParameterForm from "./TestParameterForm.vue";
import ExecutionProgress from "./ExecutionProgress.vue";
import TestResultPanel from "./TestResultPanel.vue";

const props = defineProps<{
  workflow: WorkflowDSL;
}>();

const visible = defineModel<boolean>("visible", { required: true });

// 状态
const isExecuting = ref(false);
const testInputs = ref<TestInputs>({});
const testResult = ref<TestResult | null>(null);
const executingNodeId = ref<string | null>(null);

// 计算属性
const inputNodes = computed(() => {
  return extractInputNodes(props.workflow);
});

const isInputsValid = computed(() => {
  return validateInputs(testInputs.value, inputNodes.value);
});

// 方法
async function handleStartTest() {
  isExecuting.value = true;
  testResult.value = null;

  try {
    const result = await testWorkflow({
      workflow: props.workflow,
      inputs: testInputs.value,
    });

    testResult.value = result;
    saveInputHistory(testInputs.value);
  } catch (error: any) {
    ElMessage.error(`测试失败: ${error.message}`);
  } finally {
    isExecuting.value = false;
  }
}

function handleCancelTest() {
  // 取消执行逻辑
  isExecuting.value = false;
  executingNodeId.value = null;
}

function handleRetest() {
  testResult.value = null;
}

function handleClose() {
  visible.value = false;
  testResult.value = null;
  isExecuting.value = false;
}
</script>
```

#### 3.2 TestParameterForm 组件

```vue
<template>
  <div class="test-parameter-form">
    <div v-if="inputNodes.length === 0" class="empty-hint">
      <el-empty description="工作流中没有输入节点" />
    </div>

    <div v-else class="parameter-groups">
      <div
        v-for="node in inputNodes"
        :key="node.nodeId"
        class="parameter-group"
      >
        <h4>{{ node.nodeLabel }}</h4>

        <el-form :model="inputs[node.nodeId]" label-width="120px">
          <el-form-item
            v-for="param in node.parameters"
            :key="param.name"
            :label="param.name"
            :required="param.required"
          >
            <template #label>
              <span>{{ param.name }}</span>
              <el-tooltip
                v-if="param.description"
                :content="param.description"
                placement="top"
              >
                <el-icon class="param-help"><QuestionFilled /></el-icon>
              </el-tooltip>
            </template>

            <!-- 根据类型渲染不同的输入控件 -->
            <el-input
              v-if="param.type === 'string'"
              v-model="inputs[node.nodeId][param.name]"
              :placeholder="`请输入${param.name}`"
            />

            <el-input-number
              v-else-if="param.type === 'number'"
              v-model="inputs[node.nodeId][param.name]"
              :placeholder="`请输入${param.name}`"
            />

            <el-switch
              v-else-if="param.type === 'boolean'"
              v-model="inputs[node.nodeId][param.name]"
            />

            <JsonEditor
              v-else
              v-model="inputs[node.nodeId][param.name]"
              :height="150"
            />
          </el-form-item>
        </el-form>
      </div>
    </div>

    <!-- 历史参数选择 -->
    <div v-if="history.length > 0" class="history-selector">
      <el-select placeholder="选择历史参数" @change="handleSelectHistory">
        <el-option
          v-for="(item, index) in history"
          :key="index"
          :label="`历史参数 ${index + 1}`"
          :value="index"
        />
      </el-select>
    </div>
  </div>
</template>

<script setup lang="ts">
import { QuestionFilled } from "@element-plus/icons-vue";
import JsonEditor from "./JsonEditor.vue";

defineProps<{
  inputNodes: InputNodeParameters[];
  inputs: TestInputs;
  history: TestInputs[];
}>();

const emit = defineEmits<{
  "update:inputs": [inputs: TestInputs];
  submit: [];
}>();

function handleSelectHistory(index: number) {
  emit("update:inputs", history[index]);
}
</script>
```

#### 3.3 TestResultPanel 组件

```vue
<template>
  <div class="test-result-panel">
    <el-tabs v-model="activeTab">
      <!-- 执行结果标签页 -->
      <el-tab-pane label="执行结果" name="result">
        <div class="result-summary">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="执行状态">
              <el-tag :type="result.success ? 'success' : 'danger'">
                {{ result.success ? "成功" : "失败" }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="总耗时">
              {{ result.duration }}ms
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <div class="result-data">
          <h4>输出数据</h4>
          <JsonViewer :data="result.result" />
        </div>

        <div v-if="result.error" class="result-error">
          <el-alert type="error" :title="result.error" :closable="false" />
        </div>
      </el-tab-pane>

      <!-- 节点输出标签页 -->
      <el-tab-pane label="节点输出" name="nodes">
        <div class="node-outputs">
          <el-collapse>
            <el-collapse-item
              v-for="(output, nodeId) in result.nodeOutputs"
              :key="nodeId"
              :name="nodeId"
            >
              <template #title>
                <div class="node-output-title">
                  <el-tag :type="getStatusType(output.status)" size="small">
                    {{ output.status }}
                  </el-tag>
                  <span class="node-label">{{ output.nodeLabel }}</span>
                  <span class="node-duration">{{ output.duration }}ms</span>
                </div>
              </template>

              <div class="node-output-content">
                <JsonViewer :data="output.output" />

                <div v-if="output.error" class="node-error">
                  <el-alert
                    type="error"
                    :title="output.error"
                    :closable="false"
                  />
                </div>
              </div>
            </el-collapse-item>
          </el-collapse>
        </div>
      </el-tab-pane>

      <!-- 执行日志标签页 -->
      <el-tab-pane label="执行日志" name="logs">
        <div class="execution-logs">
          <div class="log-filters">
            <el-radio-group v-model="logLevel" size="small">
              <el-radio-button label="all">全部</el-radio-button>
              <el-radio-button label="info">信息</el-radio-button>
              <el-radio-button label="warn">警告</el-radio-button>
              <el-radio-button label="error">错误</el-radio-button>
            </el-radio-group>
          </div>

          <div class="log-list">
            <div
              v-for="(log, index) in filteredLogs"
              :key="index"
              :class="['log-item', `log-${log.level}`]"
            >
              <span class="log-time">{{ formatTime(log.timestamp) }}</span>
              <el-tag :type="getLogType(log.level)" size="small">
                {{ log.level }}
              </el-tag>
              <span class="log-message">{{ log.message }}</span>
              <span v-if="log.nodeLabel" class="log-node">
                [{{ log.nodeLabel }}]
              </span>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import JsonViewer from "./JsonViewer.vue";

const props = defineProps<{
  result: TestResult;
  workflow: WorkflowDSL;
}>();

const activeTab = ref("result");
const logLevel = ref("all");

const filteredLogs = computed(() => {
  if (logLevel.value === "all") {
    return props.result.logs;
  }
  return props.result.logs.filter((log) => log.level === logLevel.value);
});

function getStatusType(status: string) {
  const types: Record<string, string> = {
    success: "success",
    failed: "danger",
    skipped: "info",
  };
  return types[status] || "info";
}

function getLogType(level: string) {
  const types: Record<string, string> = {
    info: "info",
    warn: "warning",
    error: "danger",
  };
  return types[level] || "info";
}

function formatTime(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString();
}
</script>
```

### 4. 状态管理

在 `useWorkflowStore` 中添加测试相关状态：

```typescript
// stores/workflow/index.ts

export const useWorkflowStore = defineStore("workflow", () => {
  // ... 现有状态 ...

  // 测试状态
  const isTestDialogOpen = ref(false);
  const isExecuting = ref(false);
  const testInputs = ref<TestInputs>({});
  const testResult = ref<TestResult | null>(null);
  const executingNodeId = ref<string | null>(null);
  const executedNodeIds = ref<string[]>([]);
  const failedNodeIds = ref<string[]>([]);

  // 测试操作
  function openTestDialog() {
    isTestDialogOpen.value = true;
  }

  function closeTestDialog() {
    isTestDialogOpen.value = false;
    testResult.value = null;
    isExecuting.value = false;
    executingNodeId.value = null;
    executedNodeIds.value = [];
    failedNodeIds.value = [];
  }

  function setExecutingNode(nodeId: string | null) {
    executingNodeId.value = nodeId;
    if (nodeId && !executedNodeIds.value.includes(nodeId)) {
      executedNodeIds.value.push(nodeId);
    }
  }

  function setNodeFailed(nodeId: string) {
    if (!failedNodeIds.value.includes(nodeId)) {
      failedNodeIds.value.push(nodeId);
    }
  }

  return {
    // ... 现有返回 ...

    // 测试状态
    isTestDialogOpen,
    isExecuting,
    testInputs,
    testResult,
    executingNodeId,
    executedNodeIds,
    failedNodeIds,

    // 测试操作
    openTestDialog,
    closeTestDialog,
    setExecutingNode,
    setNodeFailed,
  };
});
```

### 5. 节点执行可视化

在 VueFlow 节点上添加执行状态样式：

```vue
<!-- CustomNode.vue -->
<template>
  <div
    :class="[
      'custom-node',
      `node-${data.type}`,
      {
        'node-executing': isExecuting,
        'node-executed': isExecuted,
        'node-failed': isFailed,
      },
    ]"
  >
    <!-- 节点内容 -->
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useWorkflowStore } from "../stores/workflow";

const props = defineProps<{
  id: string;
  data: any;
}>();

const workflowStore = useWorkflowStore();

const isExecuting = computed(() => {
  return workflowStore.executingNodeId === props.id;
});

const isExecuted = computed(() => {
  return workflowStore.executedNodeIds.includes(props.id);
});

const isFailed = computed(() => {
  return workflowStore.failedNodeIds.includes(props.id);
});
</script>

<style scoped>
.custom-node {
  transition: all 0.3s ease;
}

.node-executing {
  border: 2px solid #409eff;
  box-shadow: 0 0 10px rgba(64, 158, 255, 0.5);
  animation: pulse 1s infinite;
}

.node-executed {
  border: 2px solid #67c23a;
}

.node-failed {
  border: 2px solid #f56c6c;
}

@keyframes pulse {
  0%,
  100% {
    box-shadow: 0 0 10px rgba(64, 158, 255, 0.5);
  }
  50% {
    box-shadow: 0 0 20px rgba(64, 158, 255, 0.8);
  }
}
</style>
```

## 实现步骤

### 阶段 1：基础设施（P0）

1. 创建 API 接口
2. 创建基础组件结构
3. 添加状态管理

### 阶段 2：参数输入（P0）

1. 实现参数识别逻辑
2. 实现参数输入表单
3. 实现参数验证

### 阶段 3：执行和可视化（P0）

1. 实现工作流执行调用
2. 实现节点执行状态可视化
3. 实现执行进度显示

### 阶段 4：结果展示（P0）

1. 实现结果面板
2. 实现节点输出展示
3. 实现错误处理

### 阶段 5：优化和增强（P1）

1. 添加历史参数记录
2. 添加执行日志展示
3. 添加快捷键支持
4. 性能优化

## 测试计划

### 单元测试

- 参数识别逻辑测试
- 参数验证逻辑测试
- 状态管理测试

### 集成测试

- API 调用测试
- 组件交互测试

### E2E 测试

- 完整测试流程测试
- 错误场景测试
- 边界情况测试
