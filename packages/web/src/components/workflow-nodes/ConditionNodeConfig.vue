<template>
  <div class="condition-node-config">
    <!-- 模式切换 -->
    <el-form-item label="编辑模式">
      <el-radio-group v-model="editMode">
        <el-radio-button label="visual">可视化构建</el-radio-button>
        <el-radio-button label="expression">表达式编辑</el-radio-button>
      </el-radio-group>
    </el-form-item>

    <!-- 可视化构建器 -->
    <template v-if="editMode === 'visual'">
      <el-form-item label="左侧变量">
        <el-select
          v-model="visualConfig.leftVar"
          filterable
          allow-create
          placeholder="选择或输入变量"
        >
          <el-option-group label="输入参数">
            <el-option
              v-for="param in availableVariables.input"
              :key="param"
              :label="param"
              :value="param"
            />
          </el-option-group>
          <el-option-group label="上游节点">
            <el-option
              v-for="node in availableVariables.nodes"
              :key="node"
              :label="node"
              :value="node"
            />
          </el-option-group>
        </el-select>
      </el-form-item>

      <el-form-item label="操作符">
        <el-select v-model="visualConfig.operator" placeholder="选择操作符">
          <el-option label="等于 (===)" value="===" />
          <el-option label="不等于 (!==)" value="!==" />
          <el-option label="大于 (>)" value=">" />
          <el-option label="小于 (<)" value="<" />
          <el-option label="大于等于 (>=)" value=">=" />
          <el-option label="小于等于 (<=)" value="<=" />
          <el-option label="包含 (includes)" value="includes" />
          <el-option label="开始于 (startsWith)" value="startsWith" />
          <el-option label="结束于 (endsWith)" value="endsWith" />
          <el-option label="匹配正则 (match)" value="match" />
          <el-option label="存在 (exists)" value="exists" />
          <el-option label="为空 (isEmpty)" value="isEmpty" />
        </el-select>
      </el-form-item>

      <el-form-item
        v-if="!['exists', 'isEmpty'].includes(visualConfig.operator)"
        label="右侧值"
      >
        <el-input
          v-model="visualConfig.rightValue"
          placeholder="输入比较值"
        >
          <template #prepend>
            <el-select v-model="visualConfig.rightType" style="width: 100px">
              <el-option label="字符串" value="string" />
              <el-option label="数字" value="number" />
              <el-option label="布尔" value="boolean" />
              <el-option label="变量" value="variable" />
            </el-select>
          </template>
        </el-input>
      </el-form-item>

      <!-- 实时表达式预览 -->
      <el-form-item label="生成的表达式">
        <el-input
          :model-value="generatedExpression"
          readonly
          type="textarea"
          :rows="2"
        />
        <div class="help-text">这是根据可视化配置生成的表达式</div>
      </el-form-item>
    </template>

    <!-- 表达式编辑器 -->
    <template v-else>
      <el-form-item label="条件表达式" required>
        <MonacoEditor
          v-model="config.expression"
          language="javascript"
          :height="150"
          @change="validateExpression"
        />
        <div class="help-text">
          支持 JavaScript 表达式，可使用 ${'{'}input.param{'}'} 或 ${'{'}nodeId.field{'}'} 引用变量
        </div>
      </el-form-item>

      <el-alert
        v-if="expressionError"
        :title="expressionError"
        type="error"
        :closable="false"
        show-icon
      />
    </template>

    <!-- 分支目标显示 -->
    <el-divider />
    
    <el-form-item label="True 分支">
      <el-tag type="success">{{ trueBranchTarget || '未连接' }}</el-tag>
    </el-form-item>

    <el-form-item label="False 分支">
      <el-tag type="danger">{{ falseBranchTarget || '未连接' }}</el-tag>
    </el-form-item>

    <el-alert
      title="提示"
      type="info"
      :closable="false"
      show-icon
    >
      条件节点会根据表达式结果分支到 true 或 false 路径
    </el-alert>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import MonacoEditor from '../MonacoEditor.vue';

/**
 * 组件属性
 */
interface Props {
  modelValue: Record<string, any>;
  availableVariables?: {
    input: string[];
    nodes: string[];
  };
  trueBranchTarget?: string;
  falseBranchTarget?: string;
}

const props = withDefaults(defineProps<Props>(), {
  availableVariables: () => ({ input: [], nodes: [] }),
  trueBranchTarget: '',
  falseBranchTarget: ''
});

/**
 * 组件事件
 */
interface Emits {
  (e: 'update:modelValue', value: Record<string, any>): void;
}

const emit = defineEmits<Emits>();

/**
 * 编辑模式
 */
const editMode = ref<'visual' | 'expression'>('visual');

/**
 * 可视化配置
 */
const visualConfig = ref({
  leftVar: '',
  operator: '===',
  rightValue: '',
  rightType: 'string'
});

/**
 * 配置
 */
const config = ref({
  expression: props.modelValue.expression || '',
  mode: props.modelValue.mode || 'visual'
});

/**
 * 表达式错误
 */
const expressionError = ref('');

/**
 * 生成的表达式
 */
const generatedExpression = computed(() => {
  const { leftVar, operator, rightValue, rightType } = visualConfig.value;
  
  if (!leftVar) return '';
  
  // 处理特殊操作符
  if (operator === 'exists') {
    return `${leftVar} !== undefined && ${leftVar} !== null`;
  }
  
  if (operator === 'isEmpty') {
    return `!${leftVar} || ${leftVar}.length === 0`;
  }
  
  if (!rightValue) return '';
  
  // 格式化右侧值
  let formattedRight = rightValue;
  if (rightType === 'string') {
    formattedRight = `"${rightValue}"`;
  } else if (rightType === 'number') {
    formattedRight = rightValue;
  } else if (rightType === 'boolean') {
    formattedRight = rightValue;
  } else if (rightType === 'variable') {
    formattedRight = rightValue;
  }
  
  // 处理字符串方法
  if (operator === 'includes') {
    return `${leftVar}.includes(${formattedRight})`;
  }
  
  if (operator === 'startsWith') {
    return `${leftVar}.startsWith(${formattedRight})`;
  }
  
  if (operator === 'endsWith') {
    return `${leftVar}.endsWith(${formattedRight})`;
  }
  
  if (operator === 'match') {
    return `${leftVar}.match(/${rightValue}/)`;
  }
  
  // 标准比较操作符
  return `${leftVar} ${operator} ${formattedRight}`;
});

/**
 * 验证表达式
 */
function validateExpression() {
  expressionError.value = '';
  
  if (!config.value.expression) {
    expressionError.value = '表达式不能为空';
    return;
  }
  
  // 简单的语法检查
  try {
    // 尝试创建函数来验证语法
    new Function('input', 'data', `return ${config.value.expression}`);
  } catch (error: any) {
    expressionError.value = `语法错误: ${error.message}`;
  }
}

/**
 * 监听可视化配置变化
 */
watch(generatedExpression, (newExpr) => {
  if (editMode.value === 'visual' && newExpr) {
    config.value.expression = newExpr;
  }
});

/**
 * 监听编辑模式变化
 */
watch(editMode, (newMode) => {
  config.value.mode = newMode;
  
  if (newMode === 'visual' && generatedExpression.value) {
    config.value.expression = generatedExpression.value;
  }
});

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

/**
 * 初始化
 */
if (config.value.mode === 'visual') {
  editMode.value = 'visual';
}
</script>

<style scoped>
.condition-node-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.help-text {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
