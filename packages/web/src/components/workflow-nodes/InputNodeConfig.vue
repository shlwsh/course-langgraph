<template>
  <div class="input-node-config">
    <el-form-item label="参数定义">
      <el-button @click="addParameter" size="small" type="primary">
        添加参数
      </el-button>
    </el-form-item>

    <div v-for="(param, index) in parameters" :key="index" class="parameter-item">
      <el-card>
        <template #header>
          <div class="parameter-header">
            <span>参数 {{ index + 1 }}</span>
            <el-button
              @click="removeParameter(index)"
              size="small"
              type="danger"
              :icon="Delete"
              circle
            />
          </div>
        </template>

        <el-form-item label="参数名">
          <el-input v-model="param.name" placeholder="参数名称" />
        </el-form-item>

        <el-form-item label="类型">
          <el-select v-model="param.type" placeholder="选择类型">
            <el-option label="字符串" value="string" />
            <el-option label="数字" value="number" />
            <el-option label="布尔值" value="boolean" />
            <el-option label="对象" value="object" />
            <el-option label="数组" value="array" />
          </el-select>
        </el-form-item>

        <el-form-item label="描述">
          <el-input
            v-model="param.description"
            type="textarea"
            :rows="2"
            placeholder="参数描述"
          />
        </el-form-item>

        <el-form-item label="必需">
          <el-switch v-model="param.required" />
        </el-form-item>

        <el-form-item label="默认值">
          <el-input v-model="param.default" placeholder="默认值（可选）" />
        </el-form-item>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { Delete } from 'lucide-vue-next';

/**
 * 参数定义
 */
interface Parameter {
  name: string;
  type: string;
  description: string;
  required: boolean;
  default?: any;
}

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
 * 参数列表
 */
const parameters = ref<Parameter[]>(props.modelValue.parameters || []);

/**
 * 添加参数
 */
function addParameter() {
  parameters.value.push({
    name: '',
    type: 'string',
    description: '',
    required: false
  });
  updateConfig();
}

/**
 * 删除参数
 */
function removeParameter(index: number) {
  parameters.value.splice(index, 1);
  updateConfig();
}

/**
 * 更新配置
 */
function updateConfig() {
  emit('update:modelValue', {
    ...props.modelValue,
    parameters: parameters.value
  });
}

/**
 * 监听参数变化
 */
watch(
  parameters,
  () => {
    updateConfig();
  },
  { deep: true }
);
</script>

<style scoped>
.input-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.parameter-item {
  margin-bottom: 16px;
}

.parameter-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
