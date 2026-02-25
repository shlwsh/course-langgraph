<template>
  <div class="code-assistant">
    <!-- 工具栏 -->
    <div class="assistant-toolbar">
      <!-- 代码片段 -->
      <el-dropdown
        trigger="click"
        @command="insertSnippet"
        class="snippet-dropdown"
      >
        <el-button size="small" class="toolbar-btn snippet-btn">
          <el-icon><Document /></el-icon>
          代码片段
          <el-icon class="el-icon--right"><ArrowDown /></el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <div class="snippet-header">选择代码片段插入</div>
            <el-dropdown-item
              v-for="snippet in snippets"
              :key="snippet.key"
              :command="snippet.key"
              class="snippet-item"
            >
              <div class="snippet-item-inner">
                <span class="snippet-icon">{{ snippet.icon }}</span>
                <div class="snippet-info">
                  <div class="snippet-name">{{ snippet.name }}</div>
                  <div class="snippet-desc">{{ snippet.description }}</div>
                </div>
              </div>
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>

      <!-- 智能代码生成 -->
      <el-button
        size="small"
        class="toolbar-btn ai-btn"
        @click="showAiDialog = true"
      >
        <el-icon><MagicStick /></el-icon>
        智能代码
      </el-button>
    </div>

    <!-- AI 代码生成对话框 -->
    <el-dialog
      v-model="showAiDialog"
      title="✨ 智能代码生成"
      width="580px"
      destroy-on-close
      class="ai-code-dialog"
    >
      <div class="ai-dialog-body">
        <div class="ai-intro">
          <el-icon class="ai-icon"><MagicStick /></el-icon>
          <span>描述你的需求，大模型将自动为该节点生成相应的处理代码</span>
        </div>

        <el-form label-position="top" class="ai-form">
          <el-form-item label="入参字段说明（可选）">
            <el-input
              v-model="inputSchema"
              type="textarea"
              :rows="3"
              placeholder="例如：input.name（字符串）, input.items（数组，每项包含 id 和 value 字段）"
            />
          </el-form-item>

          <el-form-item label="功能需求描述" required>
            <el-input
              v-model="aiDescription"
              type="textarea"
              :rows="4"
              placeholder="请描述你希望代码实现的功能，例如：&#10;- 过滤 input.items 中 status 为 active 的项&#10;- 计算 input.scores 数组的平均分&#10;- 将 input.date 格式化为 YYYY-MM-DD"
              @keydown.ctrl.enter="generateCode"
            />
            <div class="hint-text">按 Ctrl+Enter 快速生成</div>
          </el-form-item>

          <!-- 快捷示例 -->
          <div class="quick-examples">
            <div class="quick-label">快捷示例：</div>
            <el-tag
              v-for="example in quickExamples"
              :key="example"
              size="small"
              class="quick-tag"
              @click="aiDescription = example"
            >
              {{ example }}
            </el-tag>
          </div>
        </el-form>

        <!-- 生成结果预览 -->
        <div v-if="generatedCode" class="generated-preview">
          <div class="preview-header">
            <span class="preview-title">🎯 生成结果预览</span>
            <el-tag size="small" type="success">已就绪</el-tag>
          </div>
          <pre class="preview-code">{{ generatedCode }}</pre>
        </div>

        <!-- 错误提示 -->
        <el-alert
          v-if="generateError"
          :title="generateError"
          type="error"
          :closable="false"
          show-icon
          class="generate-error"
        />
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-button @click="showAiDialog = false">取消</el-button>
          <el-button
            type="primary"
            :loading="generating"
            :disabled="!aiDescription.trim()"
            @click="generateCode"
            class="generate-btn"
          >
            <el-icon v-if="!generating"><MagicStick /></el-icon>
            {{ generating ? "生成中..." : "生成代码" }}
          </el-button>
          <el-button
            v-if="generatedCode"
            type="success"
            @click="applyGeneratedCode"
            class="apply-btn"
          >
            <el-icon><Check /></el-icon>
            采用此代码
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import {
    ArrowDown,
    Check,
    Document,
    MagicStick,
} from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import { computed, ref } from "vue";

/**
 * 代码片段定义
 */
interface CodeSnippet {
  key: string;
  name: string;
  description: string;
  icon: string;
  code: string;
}

/**
 * 组件属性
 */
interface Props {
  nodeType: "transform" | "script";
  language?: string;
  /** 当前编辑器内的代码，供 insert 功能追加 */
  currentCode?: string;
}

const props = withDefaults(defineProps<Props>(), {
  language: "javascript",
  currentCode: "",
});

/**
 * 组件事件
 * - insert: 追加/替换代码到编辑器
 */
interface Emits {
  (e: "insert", code: string): void;
}

const emit = defineEmits<Emits>();

// ====== 状态 ======
const showAiDialog = ref(false);
const aiDescription = ref("");
const inputSchema = ref("");
const generatedCode = ref("");
const generateError = ref("");
const generating = ref(false);

// ====== 代码片段数据 ======
const snippets = computed<CodeSnippet[]>(() => {
  if (props.nodeType === "transform") {
    return [
      {
        key: "map_items",
        name: "数组映射",
        description: "对 input.items 或 input 本身做映射转换",
        icon: "🔄",
        code: `// 数组映射：对每个元素进行转换
const items = Array.isArray(input) ? input : (input.items || []);
const result = items.map(item => ({
  ...item,
  // 在此添加或修改字段
  processedAt: Date.now(),
}));
return { items: result, count: result.length };`,
      },
      {
        key: "filter_condition",
        name: "条件过滤",
        description: "按条件过滤 items 数组",
        icon: "🔍",
        code: `// 条件过滤：保留满足条件的元素
const items = Array.isArray(input) ? input : (input.items || []);
const filtered = items.filter(item => {
  // 修改过滤条件
  return item?.status === 'active' || item?.value > 0;
});
return { items: filtered, count: filtered.length, total: items.length };`,
      },
      {
        key: "reduce_sum",
        name: "数据归约",
        description: "对数组做归约统计（求和/计数等）",
        icon: "📊",
        code: `// 数据归约：统计汇总
const items = Array.isArray(input) ? input : (input.items || []);
const summary = items.reduce((acc, item) => {
  // 累加某个数值字段
  acc.total += Number(item?.value) || 0;
  acc.count += 1;
  return acc;
}, { total: 0, count: 0 });

return {
  ...summary,
  average: summary.count > 0 ? summary.total / summary.count : 0,
  items,
};`,
      },
    ];
  }

  // script 节点
  return [
    {
      key: "field_extract",
      name: "字段提取",
      description: "从 input 中提取并处理指定字段",
      icon: "📌",
      code: `// 字段提取与格式化
const { name = '', value, createdAt } = input;

// 处理逻辑
const result = {
  name: name.trim(),
  value: Number(value) || 0,
  date: createdAt ? new Date(createdAt).toISOString().split('T')[0] : null,
  processedAt: new Date().toISOString(),
};

return result;`,
    },
    {
      key: "async_fetch",
      name: "异步调用",
      description: "展示异步操作代码結构（async/await）",
      icon: "⚡",
      code: `// 异步处理示例（如需调用外部服务）
async function process(input) {
  const { id, query } = input;

  // 模拟异步操作
  // const response = await fetch(\`https://api.example.com/data/\${id}\`);
  // const data = await response.json();

  return {
    id,
    query,
    processedAt: Date.now(),
    // data,
  };
}

return await process(input);`,
    },
    {
      key: "error_handle",
      name: "错误处理",
      description: "带有完整错误处理结构的模板",
      icon: "🛡️",
      code: `// 带错误处理的安全模板
try {
  const { data, options = {} } = input;

  if (!data) {
    return { success: false, error: '缺少必要输入字段: data' };
  }

  // 核心处理逻辑
  const processed = JSON.parse(typeof data === 'string' ? data : JSON.stringify(data));

  return {
    success: true,
    result: processed,
    processedAt: Date.now(),
  };
} catch (err) {
  return {
    success: false,
    error: err.message || '处理失败',
    input,
  };
}`,
    },
  ];
});

/**
 * 快捷示例文本
 */
const quickExamples = computed(() => {
  if (props.nodeType === "transform") {
    return [
      "过滤 items 中 active 为 true 的元素",
      "将 items 中每个元素的 price 字段乘以 1.1",
      "计算 scores 数组的总和与平均值",
    ];
  }
  return [
    "从 input.email 中提取用户名（@ 前的部分）",
    "将 input.list 转换为以 id 为 key 的映射对象",
    "格式化 input.timestamp 为本地日期时间字符串",
  ];
});

/**
 * 插入代码片段
 */
function insertSnippet(key: string) {
  const snippet = snippets.value.find((s) => s.key === key);
  if (!snippet) return;

  // 追加到当前代码后面（空行分隔）
  const separator = props.currentCode?.trim()
    ? "\n\n// ─────────────────────\n"
    : "";
  emit("insert", separator + snippet.code);
  ElMessage.success(`已插入片段：${snippet.name}`);
}

/**
 * 调用后端 AI 生成代码
 */
async function generateCode() {
  if (!aiDescription.value.trim()) {
    ElMessage.warning("请先描述需求");
    return;
  }

  generating.value = true;
  generateError.value = "";
  generatedCode.value = "";

  try {
    const API_BASE =
      import.meta.env.VITE_API_BASE_URL || "http://localhost:8910";
    const response = await fetch(`${API_BASE}/api/ai/generate-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeType: props.nodeType,
        description: aiDescription.value.trim(),
        language: props.language,
        inputSchema: inputSchema.value.trim() || undefined,
      }),
    });

    const data = await response.json();

    if (!response.ok || data.status === "error") {
      throw new Error(data.message || data.error || "生成失败");
    }

    generatedCode.value = data.data.code;
    ElMessage.success("代码生成成功！");
  } catch (err: any) {
    generateError.value = `生成失败：${err.message}`;
    ElMessage.error("代码生成失败，请检查服务是否正常");
  } finally {
    generating.value = false;
  }
}

/**
 * 采用生成的代码（替换编辑器内容）
 */
function applyGeneratedCode() {
  if (!generatedCode.value) return;
  emit("insert", generatedCode.value);
  showAiDialog.value = false;
  aiDescription.value = "";
  inputSchema.value = "";
  generatedCode.value = "";
  ElMessage.success("代码已应用到编辑器");
}
</script>

<style scoped>
.code-assistant {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.assistant-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
}

.toolbar-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 6px;
  transition: all 0.2s;
}

.snippet-btn {
  background: linear-gradient(135deg, #f0f9ff, #e0f2fe);
  border-color: #7dd3fc;
  color: #0369a1;
}

.snippet-btn:hover {
  background: linear-gradient(135deg, #e0f2fe, #bae6fd);
  border-color: #38bdf8;
}

.ai-btn {
  background: linear-gradient(135deg, #faf5ff, #f0e6ff);
  border-color: #c084fc;
  color: #7c3aed;
}

.ai-btn:hover {
  background: linear-gradient(135deg, #f0e6ff, #e9d5ff);
  border-color: #a855f7;
}

/* 下拉片段菜单 */
:deep(.snippet-header) {
  padding: 8px 16px 4px;
  font-size: 11px;
  color: #909399;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid #f0f0f0;
  margin-bottom: 4px;
}

.snippet-item :deep(.el-dropdown-menu__item) {
  padding: 8px 12px;
}

.snippet-item-inner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.snippet-icon {
  font-size: 18px;
  line-height: 1;
  margin-top: 1px;
}

.snippet-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.snippet-name {
  font-size: 13px;
  font-weight: 500;
  color: #303133;
}

.snippet-desc {
  font-size: 11px;
  color: #909399;
}

/* AI 对话框 */
:deep(.ai-code-dialog .el-dialog__header) {
  background: linear-gradient(135deg, #faf5ff, #f0e6ff);
  border-bottom: 1px solid #e9d5ff;
  padding: 16px 20px;
}

:deep(.ai-code-dialog .el-dialog__title) {
  font-size: 15px;
  font-weight: 600;
  color: #6d28d9;
}

.ai-dialog-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ai-intro {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: linear-gradient(135deg, #faf5ff, #f5f3ff);
  border: 1px solid #e9d5ff;
  border-radius: 8px;
  font-size: 13px;
  color: #6d28d9;
}

.ai-icon {
  font-size: 18px;
  color: #a855f7;
  flex-shrink: 0;
}

.ai-form {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.hint-text {
  font-size: 11px;
  color: #c0c4cc;
  margin-top: 4px;
}

/* 快捷示例 */
.quick-examples {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.quick-label {
  font-size: 12px;
  color: #909399;
  flex-shrink: 0;
}

.quick-tag {
  cursor: pointer;
  font-size: 11px;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: all 0.2s;
}

.quick-tag:hover {
  background: #e9d5ff;
  border-color: #a855f7;
  color: #6d28d9;
}

/* 生成结果预览 */
.generated-preview {
  border: 1px solid #a3e635;
  border-radius: 8px;
  overflow: hidden;
  background: #f8fff8;
}

.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: linear-gradient(135deg, #f0fdf4, #dcfce7);
  border-bottom: 1px solid #bbf7d0;
}

.preview-title {
  font-size: 13px;
  font-weight: 500;
  color: #15803d;
}

.preview-code {
  margin: 0;
  padding: 12px;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-size: 12px;
  color: #1f2937;
  background: #f8fff8;
  max-height: 200px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.generate-error {
  margin-top: 0;
}

/* 对话框底部 */
.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.generate-btn {
  background: linear-gradient(135deg, #7c3aed, #a855f7);
  border: none;
}

.generate-btn:hover {
  background: linear-gradient(135deg, #6d28d9, #9333ea);
}

.apply-btn {
  background: linear-gradient(135deg, #059669, #10b981);
  border: none;
}

.apply-btn:hover {
  background: linear-gradient(135deg, #047857, #059669);
}
</style>
