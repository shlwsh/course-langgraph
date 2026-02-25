<template>
  <div class="node-io-panel">
    <!-- ===== 输入参数区域 ===== -->
    <div class="io-section input-section">
      <div class="section-header">
        <div class="header-left">
          <span class="header-icon input-icon">⬅</span>
          <span class="header-title">输入参数</span>
          <el-tag size="small" type="info" class="count-tag">
            {{ upstreamParams.length }} 个
          </el-tag>
        </div>
        <el-tooltip content="根据当前连接刷新上游输出参数" placement="top">
          <el-button
            size="small"
            :loading="refreshing"
            class="refresh-btn"
            @click="refreshInputs"
          >
            <el-icon><Refresh /></el-icon>
            刷新输入
          </el-button>
        </el-tooltip>
      </div>

      <div class="section-body">
        <!-- 无上游连接 -->
        <div v-if="upstreamParams.length === 0" class="empty-hint">
          <el-empty description="暂无上游节点输入" :image-size="48">
            <template #description>
              <div class="empty-desc">
                <p>此节点没有连接任何上游节点</p>
                <p class="empty-sub">
                  连接上游节点后，点击「刷新输入」获取参数列表
                </p>
              </div>
            </template>
          </el-empty>
        </div>

        <!-- 上游参数列表 -->
        <div v-else class="param-list">
          <!-- 说明标注 -->
          <div class="usage-hint">
            <el-icon><InfoFilled /></el-icon>
            在代码中通过 <code class="code-ref">input.字段名</code> 访问以下参数
          </div>

          <div
            v-for="param in upstreamParams"
            :key="`${param.sourceNodeId}.${param.name}`"
            class="param-row"
          >
            <div class="param-main">
              <div class="param-name-group">
                <el-tag
                  size="small"
                  :type="getTypeTagType(param.type)"
                  class="type-tag"
                >
                  {{ param.type }}
                </el-tag>
                <code class="param-name">{{ param.name }}</code>
                <span v-if="param.required" class="required-star">*</span>
              </div>
              <div class="param-ref">
                <code class="ref-code">input.{{ param.name }}</code>
                <el-tooltip content="复制引用" placement="top">
                  <el-button
                    link
                    size="small"
                    class="copy-btn"
                    @click="copyRef(`input.${param.name}`)"
                  >
                    <el-icon><CopyDocument /></el-icon>
                  </el-button>
                </el-tooltip>
              </div>
            </div>
            <div class="param-meta">
              <span class="source-tag">
                来自：{{ param.sourceNodeLabel }}
              </span>
              <span v-if="param.description" class="param-desc">{{
                param.description
              }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 输出参数区域 ===== -->
    <div class="io-section output-section">
      <div class="section-header">
        <div class="header-left">
          <span class="header-icon output-icon">➡</span>
          <span class="header-title">输出参数定义</span>
          <el-tag size="small" type="success" class="count-tag">
            {{ outputParams.length }} 个
          </el-tag>
        </div>
        <el-button
          size="small"
          type="primary"
          class="add-btn"
          @click="addOutputParam"
        >
          <el-icon><Plus /></el-icon>
          添加字段
        </el-button>
      </div>

      <div class="section-body">
        <!-- 说明 -->
        <div class="output-hint">
          <el-icon><InfoFilled /></el-icon>
          在
          <code class="code-ref">return { ... }</code>
          中返回这些字段，下游节点可通过
          <code class="code-ref">input.字段名</code> 获取
        </div>

        <!-- 无输出参数时 -->
        <div v-if="outputParams.length === 0" class="empty-output">
          <el-button link type="primary" @click="addOutputParam">
            <el-icon><Plus /></el-icon>
            定义第一个输出字段
          </el-button>
        </div>

        <!-- 输出参数列表 -->
        <div v-else class="output-param-list">
          <div
            v-for="(param, index) in outputParams"
            :key="index"
            class="output-param-row"
          >
            <div class="output-param-fields">
              <el-input
                v-model="param.name"
                placeholder="字段名"
                size="small"
                class="field-name-input"
              >
                <template #prefix>
                  <span class="field-prefix">f</span>
                </template>
              </el-input>

              <el-select
                v-model="param.type"
                size="small"
                class="field-type-select"
              >
                <el-option label="string" value="string" />
                <el-option label="number" value="number" />
                <el-option label="boolean" value="boolean" />
                <el-option label="object" value="object" />
                <el-option label="array" value="array" />
                <el-option label="any" value="any" />
              </el-select>

              <el-input
                v-model="param.description"
                placeholder="描述（可选）"
                size="small"
                class="field-desc-input"
              />

              <el-tooltip content="必填">
                <el-checkbox
                  v-model="param.required"
                  size="small"
                  class="required-check"
                  label="必填"
                />
              </el-tooltip>

              <el-button
                size="small"
                type="danger"
                link
                :icon="Delete"
                @click="removeOutputParam(index)"
              />
            </div>
          </div>
        </div>

        <!-- 输出结构预览 -->
        <div v-if="outputParams.length > 0" class="return-preview">
          <div class="preview-label">return 结构预览：</div>
          <pre class="preview-code">{{ returnCodePreview }}</pre>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    CopyDocument,
    Delete,
    InfoFilled,
    Plus,
    Refresh,
} from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import { computed, ref, watch } from "vue";
import { useWorkflowStore } from "../../stores/workflow";

// ====== Props & Emits ======
interface Props {
  /** 当前节点 ID */
  nodeId: string;
}

const props = defineProps<Props>();

interface Emits {
  /** 输出参数定义变更，传给父组件保存到 config.outputs */
  (e: "outputChange", params: OutputParam[]): void;
}

const emit = defineEmits<Emits>();

// ====== 类型 ======
interface UpstreamParam {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  sourceNodeId: string;
  sourceNodeLabel: string;
  sourcePort: string;
}

interface OutputParam {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

// ====== Store ======
const workflowStore = useWorkflowStore();

// ====== 状态 ======
const refreshing = ref(false);
const upstreamParams = ref<UpstreamParam[]>([]);
const outputParams = ref<OutputParam[]>([]);

// ====== 初始化 ======
function init() {
  // 加载已保存的输出参数
  const node = workflowStore.getNodeById(props.nodeId);
  if (node?.data?.config?.outputParams) {
    outputParams.value = JSON.parse(
      JSON.stringify(node.data.config.outputParams),
    );
  }
  // 自动推导输入参数
  deriveInputParams();
}

init();

/**
 * 根据入边，从上游节点的 config.outputParams 推导当前节点的可用输入参数
 */
function deriveInputParams() {
  const incomingEdges = workflowStore.getIncomingEdges(props.nodeId);
  if (incomingEdges.length === 0) {
    upstreamParams.value = [];
    return;
  }

  const params: UpstreamParam[] = [];

  for (const edge of incomingEdges) {
    const sourceNode = workflowStore.getNodeById(edge.source);
    if (!sourceNode) continue;

    const sourceLabel = sourceNode.data?.label || edge.source;

    // 1. 从 config.outputParams 获取（用户手动定义的输出）
    const configOutputs = sourceNode.data?.config?.outputParams ?? [];
    if (configOutputs.length > 0) {
      for (const op of configOutputs) {
        params.push({
          name: op.name,
          type: op.type || "any",
          required: op.required ?? false,
          description: op.description || "",
          sourceNodeId: edge.source,
          sourceNodeLabel: sourceLabel,
          sourcePort: edge.sourceHandle || "out",
        });
      }
      continue;
    }

    // 2. 从节点 data.outputs 端口定义推断（未手动定义时的回退）
    const portOutputs = sourceNode.data?.outputs ?? [];
    if (portOutputs.length > 0) {
      for (const port of portOutputs) {
        params.push({
          name: port.name === "输出" ? "result" : port.name,
          type: port.type || "any",
          required: port.required ?? false,
          description: `来自端口 "${port.name}"`,
          sourceNodeId: edge.source,
          sourceNodeLabel: sourceLabel,
          sourcePort: port.id,
        });
      }
    } else {
      // 3. 最低级别：给一个通用的 result 占位参数
      params.push({
        name: "result",
        type: "any",
        required: false,
        description: "上游节点输出（未定义具体字段）",
        sourceNodeId: edge.source,
        sourceNodeLabel: sourceLabel,
        sourcePort: edge.sourceHandle || "out",
      });
    }
  }

  upstreamParams.value = params;
}

/**
 * 手动刷新输入参数
 */
async function refreshInputs() {
  refreshing.value = true;
  try {
    deriveInputParams();
    ElMessage.success(`已刷新，发现 ${upstreamParams.value.length} 个输入参数`);
  } finally {
    setTimeout(() => {
      refreshing.value = false;
    }, 500);
  }
}

/**
 * 添加输出参数
 */
function addOutputParam() {
  outputParams.value.push({
    name: "",
    type: "string",
    required: false,
    description: "",
  });
}

/**
 * 删除输出参数
 */
function removeOutputParam(index: number) {
  outputParams.value.splice(index, 1);
}

/**
 * return 代码预览
 */
const returnCodePreview = computed(() => {
  if (outputParams.value.length === 0) return "return {};";
  const fields = outputParams.value
    .filter((p) => p.name)
    .map((p) => {
      const comment = p.description ? ` // ${p.description}` : "";
      const typeHint = p.type !== "any" ? `/* ${p.type} */` : "";
      return `  ${p.name}: ${typeHint}value,${comment}`;
    })
    .join("\n");
  return `return {\n${fields}\n};`;
});

/**
 * 复制引用语法
 */
async function copyRef(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success(`已复制: ${text}`);
  } catch {
    ElMessage.info(`引用路径: ${text}`);
  }
}

/**
 * 类型对应的 el-tag 颜色
 */
function getTypeTagType(type: string) {
  const map: Record<string, string> = {
    string: "",
    number: "success",
    boolean: "warning",
    object: "info",
    array: "danger",
    any: "info",
  };
  return (map[type] as any) || "info";
}

// ====== 监听输出参数变化 ======
watch(
  outputParams,
  (val) => {
    emit("outputChange", val);
  },
  { deep: true },
);

// ====== expose 刷新方法供父组件调用 ======
defineExpose({ refreshInputs, deriveInputParams });
</script>

<style scoped>
.node-io-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* ===== Section 通用样式 ===== */
.io-section {
  border-radius: 10px;
  border: 1px solid #e5e7eb;
  overflow: hidden;
  background: white;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid #f3f4f6;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.header-icon {
  font-size: 14px;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.input-icon {
  background: #eff6ff;
  color: #3b82f6;
}

.output-icon {
  background: #f0fdf4;
  color: #22c55e;
}

.header-title {
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.count-tag {
  font-size: 11px;
}

.refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  padding: 4px 10px;
  background: #f0f9ff;
  border-color: #7dd3fc;
  color: #0369a1;
}

.refresh-btn:hover {
  background: #e0f2fe;
  border-color: #38bdf8;
}

.add-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  padding: 4px 10px;
}

.section-body {
  padding: 12px 14px;
}

/* ===== 空状态 ===== */
.empty-hint :deep(.el-empty__description) {
  margin: 0;
}

.empty-desc {
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 4px;

  p {
    margin: 0;
    font-size: 12px;
    color: #9ca3af;
  }
}

.empty-sub {
  font-size: 11px !important;
  color: #d1d5db !important;
}

/* ===== 使用提示 ===== */
.usage-hint,
.output-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: #f0f9ff;
  border: 1px solid #bfdbfe;
  border-radius: 6px;
  font-size: 12px;
  color: #1d4ed8;
  margin-bottom: 10px;
}

.output-hint {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #15803d;
}

.code-ref {
  display: inline-block;
  padding: 1px 5px;
  background: rgba(59, 130, 246, 0.1);
  border-radius: 4px;
  font-family: "Consolas", "Monaco", monospace;
  font-size: 11px;
  color: #1d4ed8;
}

.output-hint .code-ref {
  background: rgba(22, 163, 74, 0.1);
  color: #15803d;
}

/* ===== 参数列表 ===== */
.param-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.param-row {
  padding: 8px 10px;
  background: #f9fafb;
  border: 1px solid #f3f4f6;
  border-radius: 6px;
  transition: border-color 0.2s;
}

.param-row:hover {
  border-color: #d1d5db;
}

.param-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.param-name-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.type-tag {
  font-size: 10px;
  height: 18px;
  padding: 0 5px;
}

.param-name {
  font-family: "Consolas", "Monaco", monospace;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.required-star {
  color: #ef4444;
  font-size: 12px;
}

.param-ref {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ref-code {
  font-family: "Consolas", "Monaco", monospace;
  font-size: 11px;
  padding: 2px 6px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 4px;
  color: #1d4ed8;
  cursor: default;
}

.copy-btn {
  padding: 2px !important;
  color: #9ca3af;
}

.copy-btn:hover {
  color: #3b82f6;
}

.param-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

.source-tag {
  font-size: 10px;
  color: #9ca3af;
  background: #f3f4f6;
  padding: 1px 6px;
  border-radius: 3px;
}

.param-desc {
  font-size: 11px;
  color: #6b7280;
}

/* ===== 输出参数 ===== */
.empty-output {
  text-align: center;
  padding: 8px 0;
}

.output-param-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.output-param-row {
  background: #f9fafb;
  border: 1px solid #f3f4f6;
  border-radius: 6px;
  padding: 8px;
}

.output-param-fields {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.field-name-input {
  width: 130px;
  flex-shrink: 0;
}

.field-name-input :deep(.el-input__prefix) {
  color: #9ca3af;
  font-family: monospace;
  font-size: 11px;
}

.field-type-select {
  width: 90px;
  flex-shrink: 0;
}

.field-desc-input {
  flex: 1;
  min-width: 100px;
}

.required-check {
  flex-shrink: 0;
}

/* ===== return 预览 ===== */
.return-preview {
  margin-top: 10px;
  border: 1px solid #d1fae5;
  border-radius: 6px;
  overflow: hidden;
}

.preview-label {
  padding: 5px 10px;
  background: #dcfce7;
  font-size: 11px;
  color: #15803d;
  font-weight: 500;
}

.preview-code {
  margin: 0;
  padding: 10px 12px;
  background: #f0fdf4;
  font-family: "Consolas", "Monaco", monospace;
  font-size: 12px;
  color: #166534;
  line-height: 1.6;
  white-space: pre;
  overflow-x: auto;
}
</style>
