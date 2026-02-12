<template>
  <div class="validation-exporter">
    <button @click="showDialog = true" class="btn-export">
      <Download :size="16" />
      导出验证报告
    </button>

    <!-- 导出对话框 -->
    <transition name="dialog-fade">
      <div v-if="showDialog" class="dialog-overlay" @click="closeDialog">
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h3>导出验证报告</h3>
            <button @click="closeDialog" class="btn-close">
              <X :size="20" />
            </button>
          </div>

          <div class="dialog-body">
            <!-- 导出选项 -->
            <div class="export-options">
              <h4>包含内容</h4>
              <label class="option-item">
                <input
                  type="checkbox"
                  v-model="exportOptions.includeStatistics"
                />
                <span>文档处理统计</span>
              </label>
              <label class="option-item">
                <input
                  type="checkbox"
                  v-model="exportOptions.includeValidationResults"
                />
                <span>验证结果详情</span>
              </label>
              <label class="option-item">
                <input
                  type="checkbox"
                  v-model="exportOptions.includeSearchTests"
                />
                <span>检索测试结果</span>
              </label>
              <label class="option-item">
                <input type="checkbox" v-model="exportOptions.includeChunks" />
                <span>分片信息</span>
              </label>
            </div>

            <!-- 格式选择 -->
            <div class="format-selection">
              <h4>导出格式</h4>
              <div class="format-buttons">
                <button
                  v-for="format in formats"
                  :key="format.value"
                  :class="[
                    'format-btn',
                    { active: selectedFormat === format.value },
                  ]"
                  @click="selectedFormat = format.value"
                >
                  <component :is="format.icon" :size="16" />
                  {{ format.label }}
                </button>
              </div>
            </div>

            <!-- 预览 -->
            <div v-if="previewData" class="export-preview">
              <h4>预览</h4>
              <div class="preview-content">
                <pre>{{ previewData }}</pre>
              </div>
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="generatePreview" class="btn-preview">
              <Eye :size="16" />
              预览
            </button>
            <button
              @click="exportReport"
              :disabled="exporting"
              class="btn-confirm"
            >
              <Loader v-if="exporting" :size="16" class="spinner" />
              <Download v-else :size="16" />
              {{ exporting ? "导出中..." : "导出" }}
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { Download, Eye, FileJson, FileText, Loader, X } from "lucide-vue-next";
import { ref } from "vue";
import { API_BASE } from "../config/api";

interface Props {
  documentId: string;
  validationReport?: any;
  searchTests?: any[];
}

const props = defineProps<Props>();

const showDialog = ref(false);
const exporting = ref(false);
const selectedFormat = ref<"json" | "markdown">("json");
const previewData = ref("");

const exportOptions = ref({
  includeStatistics: true,
  includeValidationResults: true,
  includeSearchTests: false,
  includeChunks: false,
});

const formats = [
  { value: "json", label: "JSON", icon: FileJson },
  { value: "markdown", label: "Markdown", icon: FileText },
];

function closeDialog() {
  showDialog.value = false;
  previewData.value = "";
}

async function generatePreview() {
  const data = await collectExportData();

  if (selectedFormat.value === "json") {
    previewData.value = JSON.stringify(data, null, 2);
  } else {
    previewData.value = generateMarkdown(data);
  }
}

async function collectExportData() {
  const data: any = {
    documentId: props.documentId,
    exportTime: new Date().toISOString(),
    exportOptions: { ...exportOptions.value },
  };

  // 文档统计
  if (exportOptions.value.includeStatistics) {
    try {
      const response = await fetch(`${API_BASE}/documents/${props.documentId}`);
      const result = await response.json();
      if (result.success) {
        data.statistics = {
          filename: result.data.originalFilename,
          fileSize: result.data.fileSize,
          fileType: result.data.fileType,
          processingStatus: result.data.processingStatus,
          chunkCount: result.data.chunkCount,
          embeddingCount: result.data.embeddingCount,
          createdAt: result.data.createdAt,
          processedAt: result.data.processedAt,
        };
      }
    } catch (error) {
      console.error("获取统计信息失败:", error);
    }
  }

  // 验证结果
  if (exportOptions.value.includeValidationResults && props.validationReport) {
    data.validationResults = props.validationReport;
  }

  // 检索测试
  if (exportOptions.value.includeSearchTests && props.searchTests) {
    data.searchTests = props.searchTests;
  }

  // 分片信息
  if (exportOptions.value.includeChunks) {
    try {
      const response = await fetch(
        `${API_BASE}/documents/${props.documentId}/chunks`,
      );
      const result = await response.json();
      if (result.success) {
        data.chunks = result.data.chunks;
      }
    } catch (error) {
      console.error("获取分片信息失败:", error);
    }
  }

  return data;
}

function generateMarkdown(data: any): string {
  let md = `# 验证报告\n\n`;
  md += `**文档ID**: ${data.documentId}\n`;
  md += `**导出时间**: ${new Date(data.exportTime).toLocaleString("zh-CN")}\n\n`;

  if (data.statistics) {
    md += `## 文档统计\n\n`;
    md += `- **文件名**: ${data.statistics.filename}\n`;
    md += `- **文件大小**: ${formatSize(data.statistics.fileSize)}\n`;
    md += `- **文件类型**: ${data.statistics.fileType}\n`;
    md += `- **处理状态**: ${data.statistics.processingStatus}\n`;
    md += `- **分片数量**: ${data.statistics.chunkCount || 0}\n`;
    md += `- **向量数量**: ${data.statistics.embeddingCount || 0}\n\n`;
  }

  if (data.validationResults) {
    md += `## 验证结果\n\n`;
    md += `**状态**: ${data.validationResults.status === "passed" ? "通过" : "失败"}\n`;
    md += `**得分**: ${data.validationResults.score}/${data.validationResults.total}\n\n`;

    if (data.validationResults.checks) {
      md += `### 验证项\n\n`;
      for (const check of data.validationResults.checks) {
        md += `- **${check.name}**: ${check.status === "passed" ? "✓" : "✗"} ${check.description}\n`;
      }
      md += `\n`;
    }
  }

  if (data.searchTests && data.searchTests.length > 0) {
    md += `## 检索测试\n\n`;
    for (const test of data.searchTests) {
      md += `### 查询: ${test.query}\n\n`;
      md += `- **响应时间**: ${test.responseTime}ms\n`;
      md += `- **结果数量**: ${test.resultCount}\n\n`;
    }
  }

  return md;
}

async function exportReport() {
  exporting.value = true;

  try {
    const data = await collectExportData();
    const content =
      selectedFormat.value === "json"
        ? JSON.stringify(data, null, 2)
        : generateMarkdown(data);

    const blob = new Blob([content], {
      type:
        selectedFormat.value === "json" ? "application/json" : "text/markdown",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `validation-report-${props.documentId}.${selectedFormat.value === "json" ? "json" : "md"}`;
    link.click();
    URL.revokeObjectURL(url);

    closeDialog();
  } catch (error: any) {
    alert("导出失败: " + error.message);
  } finally {
    exporting.value = false;
  }
}

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
}
</script>

<style scoped>
.btn-export {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--accent-blue);
  border: none;
  border-radius: 6px;
  color: white;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-export:hover {
  background: #4a8fd9;
}

.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
}

.dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  max-width: 700px;
  width: 100%;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.dialog-header h3 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-close {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.375rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-close:hover {
  border-color: #ef4444;
  color: #ef4444;
}

.dialog-body {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
}

.export-options,
.format-selection {
  margin-bottom: 1.5rem;
}

.export-options h4,
.format-selection h4,
.export-preview h4 {
  margin: 0 0 0.75rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.option-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.option-item input[type="checkbox"] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.format-buttons {
  display: flex;
  gap: 0.5rem;
}

.format-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  background: var(--bg-tertiary);
  border: 2px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.format-btn:hover {
  border-color: var(--accent-blue);
}

.format-btn.active {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
}

.export-preview {
  margin-top: 1.5rem;
}

.preview-content {
  max-height: 300px;
  overflow-y: auto;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.preview-content pre {
  margin: 0;
  font-family: "Courier New", monospace;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

.btn-preview,
.btn-confirm {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-preview {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.btn-preview:hover {
  border-color: var(--accent-blue);
}

.btn-confirm {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.btn-confirm:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.3s ease;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}
</style>
