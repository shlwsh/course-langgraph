<template>
  <div class="skill-node-config">
    <el-form-item label="技能选择" required>
      <el-select
        v-model="config.skillId"
        filterable
        placeholder="选择要调用的技能"
        @change="handleSkillChange"
      >
        <el-option
          v-for="skill in availableSkills"
          :key="skill.id"
          :label="skill.name"
          :value="skill.id"
        >
          <div class="skill-option">
            <span class="skill-name">{{ skill.name }}</span>
            <span class="skill-description">{{ skill.description }}</span>
          </div>
        </el-option>
      </el-select>
      <div class="help-text">选择要调用的技能</div>
    </el-form-item>

    <el-form-item v-if="selectedSkill" label="技能信息">
      <el-descriptions :column="1" border size="small">
        <el-descriptions-item label="名称">
          {{ selectedSkill.name }}
        </el-descriptions-item>
        <el-descriptions-item label="描述">
          {{ selectedSkill.description }}
        </el-descriptions-item>
        <el-descriptions-item label="版本">
          {{ selectedSkill.version || "1.0.0" }}
        </el-descriptions-item>
      </el-descriptions>
    </el-form-item>

    <el-form-item label="参数配置">
      <div class="parameters-editor">
        <div
          v-for="(value, key) in config.parameters"
          :key="key"
          class="parameter-row"
        >
          <el-input
            :model-value="key"
            placeholder="参数名"
            class="param-key"
            @input="(newKey) => updateParameterKey(key as string, newKey)"
          />
          <el-input
            v-model="config.parameters[key]"
            placeholder="参数值"
            class="param-value"
          />
          <el-button
            :icon="Delete"
            circle
            size="small"
            @click="removeParameter(key as string)"
          />
        </div>
        <el-button :icon="Plus" size="small" @click="addParameter">
          添加参数
        </el-button>
      </div>
      <div class="help-text">配置传递给技能的参数，支持变量引用</div>
    </el-form-item>

    <!-- 高级设置 -->
    <el-collapse v-model="advancedOpen">
      <el-collapse-item title="高级设置" name="advanced">
        <el-form-item label="超时时间">
          <el-input-number
            v-model="config.timeout"
            :min="1000"
            :max="300000"
            :step="1000"
          />
          <span class="unit-text">毫秒</span>
          <div class="help-text">技能执行的最大等待时间</div>
        </el-form-item>

        <el-form-item label="错误处理">
          <el-select
            v-model="config.errorHandling"
            placeholder="选择错误处理方式"
          >
            <el-option label="继续执行" value="continue" />
            <el-option label="停止执行" value="stop" />
            <el-option label="重试" value="retry" />
          </el-select>
          <div class="help-text">技能执行失败时的处理策略</div>
        </el-form-item>

        <el-form-item v-if="config.errorHandling === 'retry'" label="重试次数">
          <el-input-number v-model="config.retryCount" :min="1" :max="5" />
        </el-form-item>
      </el-collapse-item>
    </el-collapse>

    <el-alert title="提示" type="info" :closable="false" show-icon>
      技能调用节点会执行指定的技能并返回结果
    </el-alert>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from "element-plus";
import { Delete, Plus } from "lucide-vue-next";
import { computed, ref, watch } from "vue";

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
  skillId: props.modelValue.skillId || "",
  parameters: props.modelValue.parameters || {},
  timeout: props.modelValue.timeout || 30000,
  errorHandling: props.modelValue.errorHandling || "stop",
  retryCount: props.modelValue.retryCount || 3,
});

/**
 * 高级设置展开状态
 */
const advancedOpen = ref<string[]>([]);

/**
 * 可用技能列表（模拟数据，实际应从 API 获取）
 */
const availableSkills = ref([
  {
    id: "skill-1",
    name: "示例技能 1",
    description: "这是一个示例技能",
    version: "1.0.0",
  },
  {
    id: "skill-2",
    name: "示例技能 2",
    description: "这是另一个示例技能",
    version: "1.0.0",
  },
]);

/**
 * 选中的技能
 */
const selectedSkill = computed(() => {
  return availableSkills.value.find((s) => s.id === config.value.skillId);
});

/**
 * 处理技能变化
 */
function handleSkillChange() {
  // 可以在这里加载技能的参数定义
  console.log("技能已变化:", config.value.skillId);
}

/**
 * 添加参数
 */
function addParameter() {
  const newKey = `param_${Date.now()}`;
  config.value.parameters[newKey] = "";
}

/**
 * 删除参数
 */
function removeParameter(key: string) {
  delete config.value.parameters[key];
}

/**
 * 更新参数键
 */
function updateParameterKey(oldKey: string, newKey: string) {
  if (oldKey === newKey) return;

  if (config.value.parameters[newKey] !== undefined) {
    ElMessage.warning("参数名已存在");
    return;
  }

  const value = config.value.parameters[oldKey];
  delete config.value.parameters[oldKey];
  config.value.parameters[newKey] = value;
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
.skill-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.skill-option {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.skill-name {
  font-weight: 500;
  color: #303133;
}

.skill-description {
  font-size: 12px;
  color: #909399;
}

.parameters-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.parameter-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.param-key {
  flex: 1;
}

.param-value {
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
