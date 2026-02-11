<template>
  <el-dialog
    v-model="visible"
    title="转换结果对比"
    width="90%"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <div class="result-panel">
      <!-- 对比视图 -->
      <div class="comparison-view">
        <!-- 左侧：原始代码 -->
        <div class="panel-left">
          <div class="panel-header">
            <span class="panel-title">原始代码</span>
          </div>
          <div class="panel-content">
            <MonacoEditor
              v-model="originalCode"
              language="typescript"
              :readonly="true"
              :height="editorHeight"
            />
          </div>
        </div>

        <!-- 右侧：工作流 DSL -->
        <div class="panel-right">
          <div class="panel-header">
            <span class="panel-title">工作流 DSL</span>
            <el-button
              size="small"
              @click="handleEdit"
            >
              编辑
            </el-button>
          </div>
          <div class="panel-content">
            <MonacoEditor
              v-model="workflowDSL"
              language="yaml"
              :readonly="!isEditing"
              :height="editorHeight"
            />
          </div>
        </div>
      </div>

      <!-- 不支持的代码段提示 -->
      <div v-if="unsupportedPatterns.length > 0" class="unsupported-section">
        <el-alert
          type="warning"
          title="检测到不支持的代码模式"
          :closable="false"
          show-icon
        >
          <div class="unsupported-content">
            <p>以下代码模式无法自动转换为工作流，建议手动调整：</p>
            <ul class="unsupported-list">
              <li v-for="(pattern, index) in unsupportedPatterns" :key="index">
                <el-tag type="warning" size="small">{{ pattern }}</el-tag>
              </li>
            </ul>
            <p class="suggestion">
              建议：简化代码逻辑，避免使用复杂的控制流和动态代码执行。
            </p>
          </div>
        </el-alert>
      </div>
    </div>

    <template #footer>
      <div class="footer-actions">
        <el-button @click="handleClose">取消</el-button>
        <el-button
          v-if="isEditing"
          @click="handleCancelEdit"
        >
          取消编辑
        </el-button>
        <el-button
          type="primary"
          @click="handleApply"
        >
          {{ isEditing ? '应用修改' : '应用转换' }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ElMessage } from 'element-plus';
import MonacoEditor from './MonacoEditor.vue';

/**
 * 组件属性
 */
interface Props {
  modelValue: boolean;
  originalCode: string;
  workflowYAML: string;
  unsupportedPatterns?: string[];
}

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'apply', workflow: string): void;
}

const props = withDefaults(defineProps<Props>(), {
  unsupportedPatterns: () => [],
});

const emit = defineEmits<Emits>();

/**
 * 状态变量
 */
const visible = ref(false);
const isEditing = ref(false);
const workflowDSL = ref('');
const originalWorkflowDSL = ref('');
const editorHeight = ref('500px');

/**
 * 监听 modelValue 变化
 */
watch(() => props.modelValue, (newVal) => {
  visible.value = newVal;
  if (newVal) {
    workflowDSL.value = props.workflowYAML;
    originalWorkflowDSL.value = props.workflowYAML;
    isEditing.value = false;
  }
});

/**
 * 监听 visible 变化
 */
watch(visible, (newVal) => {
  emit('update:modelValue', newVal);
});

/**
 * 开始编辑
 */
function handleEdit() {
  isEditing.value = true;
  ElMessage.info('现在可以编辑工作流 DSL');
}

/**
 * 取消编辑
 */
function handleCancelEdit() {
  workflowDSL.value = originalWorkflowDSL.value;
  isEditing.value = false;
  ElMessage.info('已取消编辑');
}

/**
 * 应用转换
 */
function handleApply() {
  emit('apply', workflowDSL.value);
  ElMessage.success(isEditing.value ? '已应用修改' : '已应用转换');
  handleClose();
}

/**
 * 关闭对话框
 */
function handleClose() {
  visible.value = false;
  isEditing.value = false;
}
</script>

<style scoped>
.result-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.comparison-view {
  display: flex;
  gap: 20px;
  height: 550px;
}

.panel-left,
.panel-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background-color: #f5f7fa;
  border-bottom: 1px solid #dcdfe6;
}

.panel-title {
  font-weight: 600;
  font-size: 14px;
  color: #303133;
}

.panel-content {
  flex: 1;
  overflow: hidden;
}

.unsupported-section {
  margin-top: 20px;
}

.unsupported-content {
  padding: 10px 0;
}

.unsupported-content p {
  margin: 10px 0;
  color: #606266;
}

.unsupported-list {
  margin: 10px 0;
  padding-left: 20px;
  list-style: none;
}

.unsupported-list li {
  margin: 8px 0;
}

.suggestion {
  margin-top: 15px;
  padding: 10px;
  background-color: #fdf6ec;
  border-left: 3px solid #e6a23c;
  color: #606266;
  font-size: 13px;
}

.footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
