<template>
  <el-dialog
    v-model="visible"
    title="转换为工作流格式"
    width="600px"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    @close="handleClose"
  >
    <div class="convert-dialog">
      <!-- 进度显示 -->
      <div class="progress-section">
        <el-progress
          :percentage="progress"
          :status="progressStatus"
          :stroke-width="12"
        />
        <div class="current-step">{{ currentStep }}</div>
      </div>

      <!-- 步骤列表 -->
      <div class="steps-section">
        <el-steps :active="activeStepIndex" direction="vertical" finish-status="success">
          <el-step
            v-for="(step, index) in steps"
            :key="index"
            :title="step.title"
            :description="step.description"
            :status="getStepStatus(index)"
          />
        </el-steps>
      </div>

      <!-- 错误信息 -->
      <el-alert
        v-if="errorMessage"
        type="error"
        :title="errorMessage"
        :closable="false"
        show-icon
        class="error-alert"
      />

      <!-- 不支持的模式警告 -->
      <el-alert
        v-if="unsupportedPatterns.length > 0"
        type="warning"
        title="检测到不支持的代码模式"
        :closable="false"
        show-icon
        class="warning-alert"
      >
        <ul class="unsupported-list">
          <li v-for="(pattern, index) in unsupportedPatterns" :key="index">
            {{ pattern }}
          </li>
        </ul>
      </el-alert>
    </div>

    <template #footer>
      <el-button
        v-if="!isConverting && !isCompleted"
        @click="handleClose"
      >
        取消
      </el-button>
      <el-button
        v-if="isConverting"
        type="danger"
        @click="handleCancel"
      >
        取消转换
      </el-button>
      <el-button
        v-if="isCompleted && !errorMessage"
        type="primary"
        @click="handleViewResult"
      >
        查看结果
      </el-button>
      <el-button
        v-if="errorMessage"
        type="primary"
        @click="handleRetry"
      >
        重试
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ElMessage } from 'element-plus';

/**
 * 组件属性
 */
interface Props {
  modelValue: boolean;
  skillId: string;
  language?: 'zh' | 'en';
}

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'success', result: { workflow: string; unsupportedPatterns: string[] }): void;
  (e: 'error', error: string): void;
}

const props = withDefaults(defineProps<Props>(), {
  language: 'zh',
});

const emit = defineEmits<Emits>();

/**
 * 转换步骤定义
 */
const steps = [
  { title: '分析技能', description: '解析技能代码结构' },
  { title: '识别逻辑', description: '识别控制流和数据流' },
  { title: '生成节点', description: '创建工作流节点' },
  { title: '构建连接', description: '连接节点形成工作流' },
  { title: '验证', description: '验证工作流正确性' },
];

/**
 * 状态变量
 */
const visible = ref(false);
const isConverting = ref(false);
const isCompleted = ref(false);
const progress = ref(0);
const currentStep = ref('');
const activeStepIndex = ref(0);
const errorMessage = ref('');
const unsupportedPatterns = ref<string[]>([]);
const workflowResult = ref('');
const eventSource = ref<EventSource | null>(null);

/**
 * 计算属性
 */
const progressStatus = computed(() => {
  if (errorMessage.value) return 'exception';
  if (isCompleted.value) return 'success';
  return undefined;
});

/**
 * 监听 modelValue 变化
 */
watch(() => props.modelValue, (newVal) => {
  visible.value = newVal;
  if (newVal) {
    startConversion();
  }
});

/**
 * 监听 visible 变化
 */
watch(visible, (newVal) => {
  emit('update:modelValue', newVal);
});

/**
 * 获取步骤状态
 */
function getStepStatus(index: number): string {
  if (index < activeStepIndex.value) return 'finish';
  if (index === activeStepIndex.value) return 'process';
  return 'wait';
}

/**
 * 开始转换
 */
async function startConversion() {
  // 重置状态
  isConverting.value = true;
  isCompleted.value = false;
  progress.value = 0;
  currentStep.value = '准备转换...';
  activeStepIndex.value = 0;
  errorMessage.value = '';
  unsupportedPatterns.value = [];
  workflowResult.value = '';

  try {
    // 创建 SSE 连接
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8910';
    const url = `${apiUrl}/api/skills/${props.skillId}/convert-to-workflow`;

    // 使用 fetch 发送 POST 请求并接收 SSE
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        language: props.language,
      }),
    });

    if (!response.ok) {
      throw new Error(`转换请求失败: ${response.statusText}`);
    }

    // 读取 SSE 流
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      throw new Error('无法读取响应流');
    }

    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // 处理完整的 SSE 消息
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.trim()) continue;

        const eventMatch = line.match(/^event:\s*(.+)$/m);
        const dataMatch = line.match(/^data:\s*(.+)$/m);

        if (eventMatch && dataMatch) {
          const event = eventMatch[1];
          const data = JSON.parse(dataMatch[1]);

          handleSSEEvent(event, data);
        }
      }
    }
  } catch (error: any) {
    console.error('转换失败:', error);
    errorMessage.value = error.message || '转换失败';
    isConverting.value = false;
    emit('error', errorMessage.value);
  }
}

/**
 * 处理 SSE 事件
 */
function handleSSEEvent(event: string, data: any) {
  switch (event) {
    case 'progress':
      progress.value = data.progress;
      currentStep.value = data.step;
      // 根据进度更新步骤索引
      if (data.progress >= 20 && data.progress < 40) activeStepIndex.value = 0;
      else if (data.progress >= 40 && data.progress < 60) activeStepIndex.value = 1;
      else if (data.progress >= 60 && data.progress < 80) activeStepIndex.value = 2;
      else if (data.progress >= 80 && data.progress < 90) activeStepIndex.value = 3;
      else if (data.progress >= 90) activeStepIndex.value = 4;
      break;

    case 'result':
      workflowResult.value = data.workflow;
      unsupportedPatterns.value = data.unsupportedPatterns || [];
      break;

    case 'error':
      errorMessage.value = data.error;
      isConverting.value = false;
      emit('error', data.error);
      break;

    case 'done':
      isConverting.value = false;
      isCompleted.value = true;
      progress.value = 100;
      currentStep.value = '转换完成';
      activeStepIndex.value = 5;

      if (!errorMessage.value) {
        ElMessage.success('转换完成');
        emit('success', {
          workflow: workflowResult.value,
          unsupportedPatterns: unsupportedPatterns.value,
        });
      }
      break;
  }
}

/**
 * 取消转换
 */
function handleCancel() {
  if (eventSource.value) {
    eventSource.value.close();
    eventSource.value = null;
  }
  isConverting.value = false;
  ElMessage.info('已取消转换');
  handleClose();
}

/**
 * 重试转换
 */
function handleRetry() {
  startConversion();
}

/**
 * 查看结果
 */
function handleViewResult() {
  handleClose();
}

/**
 * 关闭对话框
 */
function handleClose() {
  if (eventSource.value) {
    eventSource.value.close();
    eventSource.value = null;
  }
  visible.value = false;
}
</script>

<style scoped>
.convert-dialog {
  padding: 20px 0;
}

.progress-section {
  margin-bottom: 30px;
}

.current-step {
  margin-top: 10px;
  text-align: center;
  font-size: 14px;
  color: #606266;
}

.steps-section {
  margin-bottom: 20px;
}

.error-alert,
.warning-alert {
  margin-top: 20px;
}

.unsupported-list {
  margin: 10px 0 0 20px;
  padding: 0;
}

.unsupported-list li {
  margin: 5px 0;
  color: #e6a23c;
}
</style>
