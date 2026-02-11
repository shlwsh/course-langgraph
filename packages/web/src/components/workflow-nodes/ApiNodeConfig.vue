<template>
  <div class="api-node-config">
    <el-form-item label="API 地址" required>
      <el-input
        v-model="config.url"
        placeholder="https://api.example.com/endpoint"
        @input="handleUrlChange"
      >
        <template #append>
          <el-button :icon="Link" @click="testConnection">测试</el-button>
        </template>
      </el-input>
      <div class="help-text">支持变量引用：${input.param} 或 ${nodeId.field}</div>
    </el-form-item>

    <el-form-item label="HTTP 方法" required>
      <el-select v-model="config.method" placeholder="选择方法">
        <el-option label="GET" value="GET" />
        <el-option label="POST" value="POST" />
        <el-option label="PUT" value="PUT" />
        <el-option label="DELETE" value="DELETE" />
        <el-option label="PATCH" value="PATCH" />
      </el-select>
    </el-form-item>

    <el-form-item label="查询参数">
      <div class="key-value-editor">
        <div
          v-for="(param, index) in queryParams"
          :key="index"
          class="key-value-row"
        >
          <el-input
            v-model="param.key"
            placeholder="参数名"
            class="key-input"
          />
          <el-input
            v-model="param.value"
            placeholder="参数值"
            class="value-input"
          />
          <el-button
            :icon="Delete"
            circle
            size="small"
            @click="removeQueryParam(index)"
          />
        </div>
        <el-button
          :icon="Plus"
          size="small"
          @click="addQueryParam"
        >
          添加参数
        </el-button>
      </div>
    </el-form-item>

    <el-form-item label="请求头">
      <div class="key-value-editor">
        <div
          v-for="(header, index) in headers"
          :key="index"
          class="key-value-row"
        >
          <el-input
            v-model="header.key"
            placeholder="Header 名称"
            class="key-input"
          />
          <el-input
            v-model="header.value"
            placeholder="Header 值"
            class="value-input"
          />
          <el-button
            :icon="Delete"
            circle
            size="small"
            @click="removeHeader(index)"
          />
        </div>
        <el-button
          :icon="Plus"
          size="small"
          @click="addHeader"
        >
          添加 Header
        </el-button>
      </div>
      <div class="help-text">常用 Header 会自动补全</div>
    </el-form-item>

    <el-form-item
      v-if="config.method !== 'GET'"
      label="请求体"
    >
      <el-tabs v-model="bodyType">
        <el-tab-pane label="JSON" name="json">
          <MonacoEditor
            v-model="config.body"
            language="json"
            :height="200"
            @change="validateBody"
          />
        </el-tab-pane>
        <el-tab-pane label="表单" name="form">
          <div class="key-value-editor">
            <div
              v-for="(field, index) in formFields"
              :key="index"
              class="key-value-row"
            >
              <el-input
                v-model="field.key"
                placeholder="字段名"
                class="key-input"
              />
              <el-input
                v-model="field.value"
                placeholder="字段值"
                class="value-input"
              />
              <el-button
                :icon="Delete"
                circle
                size="small"
                @click="removeFormField(index)"
              />
            </div>
            <el-button
              :icon="Plus"
              size="small"
              @click="addFormField"
            >
              添加字段
            </el-button>
          </div>
        </el-tab-pane>
      </el-tabs>
      <div class="help-text">支持变量引用和 JSON 格式化</div>
    </el-form-item>

    <!-- 高级设置 -->
    <el-collapse v-model="advancedOpen">
      <el-collapse-item title="高级设置" name="advanced">
        <el-form-item label="超时时间">
          <el-input-number
            v-model="config.timeout"
            :min="1000"
            :max="60000"
            :step="1000"
          />
          <span class="unit-text">毫秒</span>
        </el-form-item>

        <el-form-item label="重试次数">
          <el-input-number
            v-model="config.retryCount"
            :min="0"
            :max="5"
          />
          <div class="help-text">请求失败时的重试次数</div>
        </el-form-item>

        <el-form-item label="错误处理">
          <el-select v-model="config.errorHandling" placeholder="选择错误处理方式">
            <el-option label="抛出异常" value="throw" />
            <el-option label="返回错误对象" value="return" />
            <el-option label="忽略错误" value="ignore" />
          </el-select>
        </el-form-item>

        <el-form-item label="响应类型">
          <el-select v-model="config.responseType" placeholder="选择响应类型">
            <el-option label="JSON" value="json" />
            <el-option label="文本" value="text" />
            <el-option label="二进制" value="blob" />
          </el-select>
        </el-form-item>
      </el-collapse-item>
    </el-collapse>

    <el-alert
      v-if="validationError"
      :title="validationError"
      type="error"
      :closable="false"
      show-icon
    />

    <el-alert
      v-else
      title="提示"
      type="info"
      :closable="false"
      show-icon
    >
      API 调用节点会发送 HTTP 请求并返回响应数据
    </el-alert>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { ElMessage } from 'element-plus';
import { Plus, Delete, Link } from '@element-plus/icons-vue';
import MonacoEditor from '../MonacoEditor.vue';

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
  (e: 'update:modelValue', value: Record<string, any>): void;
}

const emit = defineEmits<Emits>();

/**
 * 键值对接口
 */
interface KeyValue {
  key: string;
  value: string;
}

/**
 * 配置
 */
const config = ref({
  url: props.modelValue.url || '',
  method: props.modelValue.method || 'GET',
  params: props.modelValue.params || {},
  headers: props.modelValue.headers || {},
  body: props.modelValue.body || '',
  timeout: props.modelValue.timeout || 30000,
  retryCount: props.modelValue.retryCount || 0,
  errorHandling: props.modelValue.errorHandling || 'throw',
  responseType: props.modelValue.responseType || 'json'
});

/**
 * 查询参数
 */
const queryParams = ref<KeyValue[]>(
  Object.entries(config.value.params).map(([key, value]) => ({
    key,
    value: String(value)
  }))
);

/**
 * 请求头
 */
const headers = ref<KeyValue[]>(
  Object.entries(config.value.headers).map(([key, value]) => ({
    key,
    value: String(value)
  }))
);

/**
 * 表单字段
 */
const formFields = ref<KeyValue[]>([]);

/**
 * 请求体类型
 */
const bodyType = ref<'json' | 'form'>('json');

/**
 * 高级设置展开状态
 */
const advancedOpen = ref<string[]>([]);

/**
 * 验证错误
 */
const validationError = ref('');

/**
 * 添加查询参数
 */
function addQueryParam() {
  queryParams.value.push({ key: '', value: '' });
}

/**
 * 移除查询参数
 */
function removeQueryParam(index: number) {
  queryParams.value.splice(index, 1);
  updateParams();
}

/**
 * 添加请求头
 */
function addHeader() {
  headers.value.push({ key: '', value: '' });
}

/**
 * 移除请求头
 */
function removeHeader(index: number) {
  headers.value.splice(index, 1);
  updateHeaders();
}

/**
 * 添加表单字段
 */
function addFormField() {
  formFields.value.push({ key: '', value: '' });
}

/**
 * 移除表单字段
 */
function removeFormField(index: number) {
  formFields.value.splice(index, 1);
  updateBody();
}

/**
 * 更新查询参数
 */
function updateParams() {
  config.value.params = queryParams.value
    .filter(p => p.key)
    .reduce((acc, p) => {
      acc[p.key] = p.value;
      return acc;
    }, {} as Record<string, string>);
}

/**
 * 更新请求头
 */
function updateHeaders() {
  config.value.headers = headers.value
    .filter(h => h.key)
    .reduce((acc, h) => {
      acc[h.key] = h.value;
      return acc;
    }, {} as Record<string, string>);
}

/**
 * 更新请求体
 */
function updateBody() {
  if (bodyType.value === 'form') {
    config.value.body = JSON.stringify(
      formFields.value
        .filter(f => f.key)
        .reduce((acc, f) => {
          acc[f.key] = f.value;
          return acc;
        }, {} as Record<string, string>)
    );
  }
}

/**
 * 处理 URL 变化
 */
function handleUrlChange() {
  validationError.value = '';
  
  // 简单的 URL 验证
  if (config.value.url && !config.value.url.match(/^https?:\/\//)) {
    validationError.value = 'URL 必须以 http:// 或 https:// 开头';
  }
}

/**
 * 验证请求体
 */
function validateBody() {
  validationError.value = '';
  
  if (bodyType.value === 'json' && config.value.body) {
    try {
      JSON.parse(config.value.body);
    } catch (error) {
      validationError.value = 'JSON 格式错误';
    }
  }
}

/**
 * 测试连接
 */
async function testConnection() {
  if (!config.value.url) {
    ElMessage.warning('请先输入 API 地址');
    return;
  }

  ElMessage.info('测试连接功能将在实际运行时可用');
}

/**
 * 监听查询参数变化
 */
watch(queryParams, updateParams, { deep: true });

/**
 * 监听请求头变化
 */
watch(headers, updateHeaders, { deep: true });

/**
 * 监听表单字段变化
 */
watch(formFields, updateBody, { deep: true });

/**
 * 监听配置变化
 */
watch(
  config,
  (newConfig) => {
    emit('update:modelValue', newConfig);
  },
  { deep: true }
);
</script>

<style scoped>
.api-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.key-value-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.key-value-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.key-input {
  flex: 1;
}

.value-input {
  flex: 2;
}

.help-text {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.unit-text {
  margin-left: 8px;
  font-size: 12px;
  color: #909399;
}
</style>
