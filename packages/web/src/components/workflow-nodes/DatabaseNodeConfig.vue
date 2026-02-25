<template>
  <div class="database-node-config">
    <el-form-item label="数据库连接" required>
      <el-select
        v-model="config.connection"
        filterable
        placeholder="选择数据库连接"
      >
        <el-option
          v-for="conn in availableConnections"
          :key="conn.id"
          :label="conn.name"
          :value="conn.id"
        >
          <div class="connection-option">
            <span class="connection-name">{{ conn.name }}</span>
            <span class="connection-type">{{ conn.type }}</span>
          </div>
        </el-option>
      </el-select>
      <div class="help-text">选择要使用的数据库连接</div>
    </el-form-item>

    <el-form-item label="查询类型">
      <el-radio-group v-model="queryType">
        <el-radio-button value="select">查询 (SELECT)</el-radio-button>
        <el-radio-button value="insert">插入 (INSERT)</el-radio-button>
        <el-radio-button value="update">更新 (UPDATE)</el-radio-button>
        <el-radio-button value="delete">删除 (DELETE)</el-radio-button>
        <el-radio-button value="custom">自定义</el-radio-button>
      </el-radio-group>
    </el-form-item>

    <el-form-item label="SQL 查询" required>
      <MonacoEditor
        v-model="config.query"
        language="sql"
        height="200px"
        @change="validateQuery"
      />
      <div class="help-text">支持参数化查询，使用 $1, $2 等占位符</div>
    </el-form-item>

    <el-form-item label="查询参数">
      <div class="parameters-editor">
        <div
          v-for="(param, index) in queryParameters"
          :key="index"
          class="parameter-row"
        >
          <span class="param-index">${{ index + 1 }}</span>
          <el-input
            v-model="queryParameters[index]"
            placeholder="参数值或变量引用"
            class="param-value"
          />
          <el-button
            :icon="Delete"
            circle
            size="small"
            @click="removeParameter(index)"
          />
        </div>
        <el-button :icon="Plus" size="small" @click="addParameter">
          添加参数
        </el-button>
      </div>
      <div class="help-text">按顺序配置 SQL 查询中的参数值</div>
    </el-form-item>

    <!-- 查询模板 -->
    <el-form-item label="查询模板">
      <el-select
        v-model="selectedTemplate"
        placeholder="选择查询模板"
        @change="applyTemplate"
      >
        <el-option label="查询所有记录" value="selectAll" />
        <el-option label="按 ID 查询" value="selectById" />
        <el-option label="插入记录" value="insert" />
        <el-option label="更新记录" value="update" />
        <el-option label="删除记录" value="delete" />
      </el-select>
      <div class="help-text">选择模板快速生成 SQL 查询</div>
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

        <el-form-item label="事务处理">
          <el-switch v-model="config.useTransaction" />
          <div class="help-text">是否在事务中执行查询</div>
        </el-form-item>

        <el-form-item label="错误处理">
          <el-select
            v-model="config.errorHandling"
            placeholder="选择错误处理方式"
          >
            <el-option label="抛出异常" value="throw" />
            <el-option label="返回错误对象" value="return" />
            <el-option label="忽略错误" value="ignore" />
          </el-select>
        </el-form-item>

        <el-form-item label="结果限制">
          <el-input-number
            v-model="config.limit"
            :min="0"
            :max="10000"
            placeholder="0 表示不限制"
          />
          <div class="help-text">限制返回的记录数量</div>
        </el-form-item>
      </el-collapse-item>
    </el-collapse>

    <el-alert
      v-if="queryError"
      :title="queryError"
      type="error"
      :closable="false"
      show-icon
    />

    <el-alert v-else title="提示" type="info" :closable="false" show-icon>
      数据库节点会执行 SQL 查询并返回结果
    </el-alert>
  </div>
</template>

<script setup lang="ts">
import { Delete, Plus } from "lucide-vue-next";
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
  connection: props.modelValue.connection || "",
  query: props.modelValue.query || "",
  parameters: props.modelValue.parameters || [],
  timeout: props.modelValue.timeout || 30000,
  useTransaction: props.modelValue.useTransaction || false,
  errorHandling: props.modelValue.errorHandling || "throw",
  limit: props.modelValue.limit || 0,
});

/**
 * 查询类型
 */
const queryType = ref<"select" | "insert" | "update" | "delete" | "custom">(
  "select",
);

/**
 * 查询参数
 */
const queryParameters = ref<string[]>(config.value.parameters || []);

/**
 * 选中的模板
 */
const selectedTemplate = ref("");

/**
 * 高级设置展开状态
 */
const advancedOpen = ref<string[]>([]);

/**
 * 查询错误
 */
const queryError = ref("");

/**
 * 可用数据库连接（模拟数据，实际应从配置获取）
 */
const availableConnections = ref([
  {
    id: "postgres-main",
    name: "PostgreSQL 主库",
    type: "PostgreSQL",
  },
  {
    id: "postgres-readonly",
    name: "PostgreSQL 只读库",
    type: "PostgreSQL",
  },
]);

/**
 * SQL 模板
 */
const sqlTemplates: Record<string, string> = {
  selectAll: "SELECT * FROM table_name;",
  selectById: "SELECT * FROM table_name WHERE id = $1;",
  insert:
    "INSERT INTO table_name (column1, column2) VALUES ($1, $2) RETURNING *;",
  update: "UPDATE table_name SET column1 = $1 WHERE id = $2 RETURNING *;",
  delete: "DELETE FROM table_name WHERE id = $1 RETURNING *;",
};

/**
 * 应用模板
 */
function applyTemplate() {
  if (selectedTemplate.value && sqlTemplates[selectedTemplate.value]) {
    config.value.query = sqlTemplates[selectedTemplate.value];
    selectedTemplate.value = "";

    // 根据模板自动添加参数占位符
    const paramCount = (config.value.query.match(/\$\d+/g) || []).length;
    queryParameters.value = Array(paramCount).fill("");
  }
}

/**
 * 添加参数
 */
function addParameter() {
  queryParameters.value.push("");
}

/**
 * 删除参数
 */
function removeParameter(index: number) {
  queryParameters.value.splice(index, 1);
}

/**
 * 验证查询
 */
function validateQuery() {
  queryError.value = "";

  if (!config.value.query) {
    queryError.value = "SQL 查询不能为空";
    return;
  }

  // 检查参数占位符
  const placeholders = config.value.query.match(/\$\d+/g) || [];
  const maxParam = Math.max(
    0,
    ...placeholders.map((p) => parseInt(p.substring(1))),
  );

  if (maxParam > queryParameters.value.length) {
    queryError.value = `查询中使用了 $${maxParam}，但只配置了 ${queryParameters.value.length} 个参数`;
  }
}

/**
 * 监听查询参数变化
 */
watch(
  queryParameters,
  (newParams) => {
    config.value.parameters = newParams;
  },
  { deep: true },
);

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
.database-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.connection-option {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.connection-name {
  font-weight: 500;
  color: #303133;
}

.connection-type {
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

.param-index {
  flex-shrink: 0;
  width: 32px;
  text-align: center;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-weight: 500;
  color: #606266;
}

.param-value {
  flex: 1;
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
