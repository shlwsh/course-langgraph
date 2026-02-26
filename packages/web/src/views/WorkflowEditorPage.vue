<template>
  <div class="workflow-editor-page">
    <!-- 统一工具栏 -->
    <div class="unified-toolbar">
      <!-- 视图切换页签 -->
      <div v-if="workflowData" class="view-tabs">
        <button
          :class="['tab-btn', { active: currentView === 'designer' }]"
          @click="currentView = 'designer'"
        >
          <Workflow :size="16" />
          <span>设计器</span>
        </button>
        <button
          :class="['tab-btn', { active: currentView === 'source' }]"
          @click="switchToSourceView"
        >
          <Code :size="16" />
          <span>源码</span>
        </button>
      </div>

      <!-- 工作流信息 -->
      <div class="workflow-info">
        <span class="workflow-title">
          {{ currentWorkflowName || "工作流编辑器" }}
        </span>
        <span v-if="currentFilePath" class="workflow-path">
          {{ currentFilePath }}
        </span>
      </div>

      <!-- 设计器工具按钮（仅在设计器视图显示） -->
      <div v-if="workflowData && currentView === 'designer'" class="designer-tools">
        <button @click="toggleNodePanel" class="btn-tool" title="添加节点">
          <Plus :size="18" />
        </button>
        <button @click="deleteSelected" class="btn-tool" title="删除">
          <Delete :size="18" />
        </button>
        <div class="toolbar-divider"></div>
        <button @click="undo" :disabled="!canUndo" class="btn-tool" title="撤销">
          <Undo :size="18" />
        </button>
        <button @click="redo" :disabled="!canRedo" class="btn-tool" title="重做">
          <Redo :size="18" />
        </button>
        <div class="toolbar-divider"></div>
        <button @click="zoomIn" class="btn-tool" title="放大">
          <ZoomIn :size="18" />
        </button>
        <button @click="zoomOut" class="btn-tool" title="缩小">
          <ZoomOut :size="18" />
        </button>
        <button @click="fitView" class="btn-tool" title="适应画布">
          <Maximize :size="18" />
        </button>
        <div class="toolbar-divider"></div>
        <button
          @click="showTestDialog = true"
          :disabled="nodes.length === 0"
          class="btn-tool"
          title="测试工作流"
        >
          <Play :size="18" />
        </button>
      </div>

      <!-- 操作按钮 -->
      <div class="toolbar-actions">
        <button @click="showFileDialog = true" class="btn-action">
          <FolderOpen :size="18" />
          <span>打开</span>
        </button>

        <button @click="createNewWorkflow" class="btn-action">
          <FilePlus :size="18" />
          <span>新建</span>
        </button>

        <button
          @click="saveWorkflow"
          :disabled="!workflowData || saving"
          class="btn-action btn-primary"
        >
          <Save :size="18" />
          <span>{{ saving ? "保存中..." : "保存" }}</span>
        </button>

        <button
          @click="showSaveAsDialog = true"
          :disabled="!workflowData || saving"
          class="btn-action"
        >
          <Save :size="18" />
          <span>另存为</span>
        </button>

        <button
          @click="exportWorkflow"
          :disabled="!workflowData"
          class="btn-action"
        >
          <Download :size="18" />
          <span>导出</span>
        </button>

        <button @click="goBack" class="btn-action" title="关闭">
          <X :size="18" />
          <span>关闭</span>
        </button>
      </div>
    </div>

    <!-- 工作流设计器 -->
    <div class="editor-content">
      <div v-if="!workflowData" class="empty-state">
        <Workflow :size="64" class="empty-icon" />
        <h2>欢迎使用工作流编辑器</h2>
        <p>请打开现有工作流文件或创建新的工作流</p>
        <div class="empty-actions">
          <button @click="createNewWorkflow" class="btn-large btn-primary">
            <FilePlus :size="20" />
            <span>创建新工作流</span>
          </button>
          <button @click="showFileDialog = true" class="btn-large">
            <FolderOpen :size="20" />
            <span>打开工作流文件</span>
          </button>
        </div>
      </div>

      <!-- 设计器视图 -->
      <WorkflowDesigner
        v-else-if="currentView === 'designer'"
        ref="workflowDesignerRef"
        :key="workflowKey"
        :workflow="workflowData"
        :skill-id="currentSkillId"
        @save="handleWorkflowSave"
      />

      <!-- 源码视图 -->
      <div v-else-if="currentView === 'source'" class="source-view">
        <div class="source-toolbar">
          <div class="source-info">
            <span class="source-label">YAML 源码编辑</span>
            <span v-if="!savedYamlContent" class="source-hint">
              （新建文件，尚未保存到磁盘）
            </span>
          </div>
          <div class="source-actions">
            <button @click="applyYamlChanges" class="btn-action btn-primary">
              <Save :size="18" />
              <span>应用到设计器</span>
            </button>
          </div>
        </div>
        <WorkflowYamlDiffViewer
          :original="savedYamlContent"
          :modified="editableYamlContent"
          :original-label="savedYamlLabel"
          modified-label="当前编辑状态（可编辑）"
          height="calc(100vh - 180px)"
          @update:modified="editableYamlContent = $event"
        />
      </div>
    </div>

    <!-- 打开文件对话框 -->
    <el-dialog
      v-model="showFileDialog"
      title="打开工作流文件"
      width="600px"
      :close-on-click-modal="false"
    >
      <div class="file-browser">
        <div class="browser-header">
          <el-input
            v-model="searchQuery"
            placeholder="搜索工作流文件..."
            :prefix-icon="Search"
            clearable
          />
        </div>

        <div class="file-list">
          <div
            v-for="file in filteredWorkflowFiles"
            :key="file.path"
            :class="['file-item', { selected: selectedFile === file.path }]"
            @click="selectedFile = file.path"
            @dblclick="openSelectedFile"
          >
            <FileCode :size="20" class="file-icon" />
            <div class="file-info">
              <div class="file-name">{{ file.name }}</div>
              <div class="file-meta">
                <span class="file-skill">{{ file.skillName }}</span>
                <span class="file-size">{{ formatFileSize(file.size) }}</span>
              </div>
            </div>
          </div>

          <div v-if="filteredWorkflowFiles.length === 0" class="empty-list">
            <p>未找到工作流文件</p>
          </div>
        </div>
      </div>

      <template #footer>
        <el-button @click="showFileDialog = false">取消</el-button>
        <el-button
          type="primary"
          @click="openSelectedFile"
          :disabled="!selectedFile"
        >
          打开
        </el-button>
      </template>
    </el-dialog>

    <!-- 新建工作流对话框 -->
    <el-dialog
      v-model="showNewDialog"
      title="创建新工作流"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-form :model="newWorkflowForm" label-width="100px">
        <el-form-item label="工作流名称">
          <el-input
            v-model="newWorkflowForm.name"
            placeholder="例如: 数据处理流程"
          />
        </el-form-item>

        <el-form-item label="描述">
          <el-input
            v-model="newWorkflowForm.description"
            type="textarea"
            :rows="3"
            placeholder="简要描述工作流的用途"
          />
        </el-form-item>

        <el-form-item label="关联技能">
          <el-select
            v-model="newWorkflowForm.skillId"
            placeholder="选择关联的技能（可选）"
            clearable
            filterable
          >
            <el-option
              v-for="skill in availableSkills"
              :key="skill.id"
              :label="skill.name"
              :value="skill.id"
            />
          </el-select>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="showNewDialog = false">取消</el-button>
        <el-button
          type="primary"
          @click="confirmCreateWorkflow"
          :disabled="!newWorkflowForm.name"
        >
          创建
        </el-button>
      </template>
    </el-dialog>



    <!-- 另存为对话框 -->
    <el-dialog
      v-model="showSaveAsDialog"
      title="另存为"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-form :model="saveAsForm" label-width="100px">
        <el-form-item label="保存目录">
          <el-select
            v-model="saveAsForm.directory"
            placeholder="选择保存目录"
            @change="onDirectoryChange"
          >
            <el-option
              v-for="dir in availableDirectories"
              :key="dir.value"
              :label="dir.label"
              :value="dir.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item
          v-if="saveAsForm.directory === 'custom'"
          label="自定义路径"
        >
          <el-input
            v-model="customDirectory"
            placeholder="例如: my-workflows"
          />
        </el-form-item>

        <el-form-item v-if="saveAsForm.directory === 'skills'" label="关联技能">
          <el-select
            v-model="saveAsForm.skillId"
            placeholder="选择关联的技能"
            filterable
          >
            <el-option
              v-for="skill in availableSkills"
              :key="skill.id"
              :label="skill.name"
              :value="skill.id"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="文件名">
          <el-input
            v-model="saveAsForm.filename"
            placeholder="例如: my-workflow"
          >
            <template #append>.yaml</template>
          </el-input>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="showSaveAsDialog = false">取消</el-button>
        <el-button
          type="primary"
          @click="confirmSaveAs"
          :disabled="!saveAsForm.filename || saving"
        >
          {{ saving ? "保存中..." : "保存" }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from "element-plus";
import {
    Code,
    Delete,
    Download,
    FileCode,
    FilePlus,
    FolderOpen,
    Maximize,
    Play,
    Plus,
    Redo,
    Save,
    Search,
    Undo,
    Workflow,
    X,
    ZoomIn,
    ZoomOut,
} from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import WorkflowDesigner from "../components/WorkflowDesigner.vue";
import WorkflowYamlDiffViewer from "../components/WorkflowYamlDiffViewer.vue";
import type { WorkflowDSL } from "../types/workflow-dsl";
import { parseWorkflowDSL } from "../utils/workflow-dsl-parser";

/**
 * 路由
 */
const route = useRoute();
const router = useRouter();

/**
 * 状态
 */
const workflowData = ref<WorkflowDSL | null>(null);
const workflowKey = ref(0);
const currentFilePath = ref<string>("");
const currentWorkflowName = ref<string>("");
const currentSkillId = ref<string>("");
const saving = ref(false);
const modified = ref(false);

/**
 * 对话框状态
 */
const showFileDialog = ref(false);
const showNewDialog = ref(false);
const showSaveAsDialog = ref(false);

/**
 * 当前视图：designer（设计器）或 source（源码）
 */
const currentView = ref<"designer" | "source">("designer");

/**
 * WorkflowDesigner 组件引用
 */
const workflowDesignerRef = ref<any>(null);

/**
 * 设计器相关状态（从 WorkflowDesigner 组件获取）
 */
const showNodePanel = computed(() => workflowDesignerRef.value?.showNodePanel || false);
const showTestDialog = computed(() => workflowDesignerRef.value?.showTestDialog || false);
const nodes = computed(() => workflowDesignerRef.value?.nodes || []);
const canUndo = computed(() => workflowDesignerRef.value?.canUndo || false);
const canRedo = computed(() => workflowDesignerRef.value?.canRedo || false);

/**
 * 切换节点面板
 */
function toggleNodePanel() {
  if (workflowDesignerRef.value?.toggleNodePanel) {
    workflowDesignerRef.value.toggleNodePanel();
    logInfo("切换节点面板");
  }
}

/**
 * 删除选中节点
 */
function deleteSelected() {
  if (workflowDesignerRef.value?.deleteSelected) {
    workflowDesignerRef.value.deleteSelected();
    logInfo("删除选中节点");
  }
}

/**
 * 撤销操作
 */
function undo() {
  if (workflowDesignerRef.value?.undo) {
    workflowDesignerRef.value.undo();
    logInfo("撤销操作");
  }
}

/**
 * 重做操作
 */
function redo() {
  if (workflowDesignerRef.value?.redo) {
    workflowDesignerRef.value.redo();
    logInfo("重做操作");
  }
}

/**
 * 放大画布
 */
function zoomIn() {
  if (workflowDesignerRef.value?.zoomIn) {
    workflowDesignerRef.value.zoomIn();
    logInfo("放大画布");
  }
}

/**
 * 缩小画布
 */
function zoomOut() {
  if (workflowDesignerRef.value?.zoomOut) {
    workflowDesignerRef.value.zoomOut();
    logInfo("缩小画布");
  }
}

/**
 * 适应画布
 */
function fitView() {
  if (workflowDesignerRef.value?.fitView) {
    workflowDesignerRef.value.fitView();
    logInfo("适应画布");
  }
}

/**
 * YAML 源码对比：磁盘已保存版本（左侧 original）
 */
const savedYamlContent = ref("");

/**
 * YAML 源码对比：当前编辑状态（右侧 modified，可编辑）
 */
const editableYamlContent = ref("");
const selectedFile = ref<string>("");
const searchQuery = ref("");

/**
 * 新建工作流表单
 */
const newWorkflowForm = ref({
  name: "",
  description: "",
  skillId: "",
});

/**
 * 另存为表单
 */
const saveAsForm = ref({
  directory: "skills",
  filename: "",
  skillId: "",
});

/**
 * 可用目录列表
 */
const availableDirectories = ref([
  { value: "skills", label: "技能目录 (skills/)" },
  { value: "workflows", label: "工作流目录 (workflows/)" },
  { value: "custom", label: "自定义目录" },
]);

/**
 * 自定义目录路径
 */
const customDirectory = ref("");

/**
 * 可用技能列表
 */
const availableSkills = ref<Array<{ id: string; name: string }>>([]);

/**
 * 工作流文件列表
 */
const workflowFiles = ref<
  Array<{
    path: string;
    name: string;
    skillName: string;
    skillId: string;
    size: number;
  }>
>([]);

/**
 * 源码对比左侧标签（含文件路径）
 */
const savedYamlLabel = computed(() =>
  currentFilePath.value
    ? `磁盘文件：${currentFilePath.value}`
    : "磁盘文件（已保存）",
);

/**
 * 过滤后的工作流文件列表
 */
const filteredWorkflowFiles = computed(() => {
  if (!searchQuery.value) {
    return workflowFiles.value;
  }

  const query = searchQuery.value.toLowerCase();
  return workflowFiles.value.filter(
    (file) =>
      file.name.toLowerCase().includes(query) ||
      file.skillName.toLowerCase().includes(query),
  );
});

/**
 * 日志工具函数
 */
function logInfo(message: string, data?: any) {
  console.log(`[WorkflowEditorPage] ${message}`, data || "");
}

function logWarn(message: string, data?: any) {
  console.warn(`[WorkflowEditorPage] ${message}`, data || "");
}

function logError(message: string, error?: any) {
  console.error(`[WorkflowEditorPage] ${message}`, error || "");
}

/**
 * 加载可用技能列表
 */
async function loadAvailableSkills() {
  try {
    logInfo("加载可用技能列表");

    const response = await fetch("http://localhost:8910/api/skills");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // 安全地访问数据，支持不同的响应格式
    const skillsList = Array.isArray(data) ? data : data.skills || [];

    availableSkills.value = skillsList.map((skill: any) => ({
      id: skill.id,
      name: skill.metadata?.name || skill.name || "未命名技能",
    }));

    logInfo("技能列表加载完成", { count: availableSkills.value.length });
  } catch (error: any) {
    logError("加载技能列表失败", error);
    ElMessage.error(`加载技能列表失败: ${error.message}`);
    // 设置为空数组，避免后续错误
    availableSkills.value = [];
  }
}

/**
 * 加载工作流文件列表
 */
async function loadWorkflowFiles() {
  try {
    logInfo("加载工作流文件列表");

    const response = await fetch("http://localhost:8910/api/skills");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // 安全地访问数据，支持不同的响应格式
    const skillsList = Array.isArray(data) ? data : data.skills || [];

    const files: Array<{
      path: string;
      name: string;
      skillName: string;
      skillId: string;
      size: number;
    }> = [];

    // 遍历所有技能，查找包含工作流文件的技能
    for (const skill of skillsList) {
      // 获取技能详情以检查是否有工作流文件
      try {
        const detailResponse = await fetch(
          `http://localhost:8910/api/skills/${skill.id}`,
        );
        if (detailResponse.ok) {
          const detail = await detailResponse.json();
          if (detail.workflowFile && detail.workflowFile.exists) {
            files.push({
              path: `${skill.id}/workflow.yaml`,
              name: detail.workflowFile.name,
              skillName: skill.metadata?.name || skill.name || "未命名技能",
              skillId: skill.id,
              size: detail.workflowFile.content.length,
            });
          }
        }
      } catch (error) {
        logWarn(`获取技能 ${skill.id} 详情失败`, error);
      }
    }

    workflowFiles.value = files;
    logInfo("工作流文件列表加载完成", { count: files.length });
  } catch (error: any) {
    logError("加载工作流文件列表失败", error);
    ElMessage.error(`加载工作流文件列表失败: ${error.message}`);
    // 设置为空数组，避免后续错误
    workflowFiles.value = [];
  }
}

/**
 * 创建新工作流
 */
function createNewWorkflow() {
  logInfo("打开新建工作流对话框");
  newWorkflowForm.value = {
    name: "",
    description: "",
    skillId: "",
  };
  showNewDialog.value = true;
}

/**
 * 确认创建工作流
 */
async function confirmCreateWorkflow() {
  if (!newWorkflowForm.value.name) {
    ElMessage.warning("请输入工作流名称");
    return;
  }

  logInfo("创建新工作流", newWorkflowForm.value);

  // 创建空的工作流结构
  const newWorkflow: WorkflowDSL = {
    version: "1.0",
    source: "workflow",
    variables: {},
    nodes: [],
    edges: [],
  };

  workflowData.value = newWorkflow;
  currentWorkflowName.value = newWorkflowForm.value.name;
  currentSkillId.value = newWorkflowForm.value.skillId;
  currentFilePath.value = "";
  modified.value = true;
  workflowKey.value++;
  // 新建文件，磁盘无内容
  savedYamlContent.value = "";

  showNewDialog.value = false;
  ElMessage.success("新工作流已创建");

  logInfo("新工作流创建完成");
}

/**
 * 打开选中的文件
 */
async function openSelectedFile() {
  if (!selectedFile.value) {
    return;
  }

  try {
    logInfo("打开工作流文件", { path: selectedFile.value });

    // 从路径中提取 skillId 和 fileName
    const pathParts = selectedFile.value.split("/");
    const skillId = pathParts[0];
    const fileName = pathParts[1] || "workflow.yaml";

    // 获取技能详情以获取技能名称
    const response = await fetch(`http://localhost:8910/api/skills/${skillId}`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const detail = await response.json();
    const skillData =
      detail.status === "success" && detail.data ? detail.data : detail;
    const skillName =
      skillData.metadata?.name || skillData.name || "未命名技能";

    // 在新标签页中打开工作流编辑器
    const url = `/workflow-editor/${skillId}/${fileName}`;
    window.open(url, "_blank");

    showFileDialog.value = false;
    ElMessage.success(`已在新标签页中打开: ${skillName} - ${fileName}`);

    logInfo("工作流文件已在新标签页打开", {
      skillId,
      fileName,
      skillName,
      url,
    });
  } catch (error: any) {
    logError("打开工作流文件失败", error);
    ElMessage.error(`打开失败: ${error.message}`);
  }
}

/**
 * 保存工作流
 */
async function saveWorkflow() {
  if (!workflowData.value) {
    logWarn("保存失败：工作流数据为空");
    return;
  }

  // 如果没有关联技能，提示用户使用另存为
  if (!currentSkillId.value) {
    logWarn("保存失败：未关联技能", {
      currentFilePath: currentFilePath.value,
      currentSkillId: currentSkillId.value,
    });

    try {
      await ElMessageBox.confirm(
        '当前工作流未关联技能，无法直接保存。\n\n请使用"另存为"功能选择保存位置。',
        "提示",
        {
          confirmButtonText: "打开另存为",
          cancelButtonText: "取消",
          type: "info",
        },
      );

      // 用户确认后打开另存为对话框
      showSaveAsDialog.value = true;
    } catch {
      // 用户取消
    }
    return;
  }

  saving.value = true;
  try {
    // 从 currentFilePath 中提取文件名（格式：skillId/fileName）
    const fileName = currentFilePath.value
      ? currentFilePath.value.split("/").pop() || "workflow.yaml"
      : "workflow.yaml";

    logInfo("保存工作流到文件", {
      skillId: currentSkillId.value,
      fileName: fileName,
      filePath: currentFilePath.value,
      nodeCount: workflowData.value.nodes.length,
      edgeCount: workflowData.value.edges.length,
    });

    // 转换为 YAML
    const yaml = await import("js-yaml");
    const yamlContent = yaml.dump(workflowData.value, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });

    logInfo("工作流已转换为 YAML", {
      contentLength: yamlContent.length,
      preview: yamlContent.substring(0, 200),
    });

    // 调用 API 保存
    const apiUrl = `http://localhost:8910/api/skills/${currentSkillId.value}`;
    const requestBody = {
      workflowFile: {
        action: currentFilePath.value ? "update" : "create",
        content: yamlContent,
        filename: fileName,
      },
    };

    logInfo("发送保存请求", {
      url: apiUrl,
      method: "PUT",
      action: requestBody.workflowFile.action,
      filename: requestBody.workflowFile.filename,
    });

    const response = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    logInfo("收到服务器响应", {
      status: response.status,
      statusText: response.statusText,
      ok: response.ok,
    });

    if (!response.ok) {
      const errorText = await response.text();
      logError("保存失败：服务器返回错误", {
        status: response.status,
        statusText: response.statusText,
        errorText,
      });
      throw new Error(
        `HTTP ${response.status}: ${response.statusText}\n${errorText}`,
      );
    }

    const result = await response.json();
    logInfo("保存成功：服务器响应", result);

    modified.value = false;
    // 更新路径
    currentFilePath.value = `${currentSkillId.value}/${fileName}`;
    // 保存成功后，同步磁盘版本（用于源码对比左侧）
    savedYamlContent.value = yamlContent;

    ElMessage.success(`工作流已保存到: ${currentFilePath.value}`);
    logInfo("工作流保存成功", {
      filePath: currentFilePath.value,
    });

    // 刷新文件列表
    await loadWorkflowFiles();
  } catch (error: any) {
    logError("保存工作流失败", error);
    ElMessage.error(`保存失败: ${error.message}`);
  } finally {
    saving.value = false;
  }
}

/**
 * 导出工作流
 */
async function exportWorkflow() {
  if (!workflowData.value) {
    return;
  }

  try {
    logInfo("导出工作流");

    // 转换为 YAML
    const yaml = await import("js-yaml");
    const yamlContent = yaml.dump(workflowData.value, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });

    // 创建下载链接
    const blob = new Blob([yamlContent], { type: "text/yaml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentWorkflowName.value || "workflow"}.yaml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    ElMessage.success("工作流已导出");
    logInfo("工作流导出成功");
  } catch (error: any) {
    logError("导出工作流失败", error);
    ElMessage.error(`导出失败: ${error.message}`);
  }
}

/**
 * 切换到源码视图
 */
async function switchToSourceView() {
  if (!workflowData.value) {
    logWarn("切换到源码视图失败：工作流数据为空");
    return;
  }

  try {
    logInfo("开始切换到源码视图", {
      currentView: currentView.value,
      hasWorkflowData: !!workflowData.value,
      nodeCount: workflowData.value.nodes?.length || 0,
      edgeCount: workflowData.value.edges?.length || 0,
    });

    const yaml = await import("js-yaml");

    // 右侧：当前设计器状态序列化为 YAML
    editableYamlContent.value = yaml.dump(workflowData.value, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });

    // 左侧：如果 savedYamlContent 为空（新建文件或未加载），使用空字符串
    // 如果已有内容（从文件加载或已保存），保持不变
    // 这里不需要额外处理，savedYamlContent 已经在加载/保存时正确设置

    logInfo("YAML 内容生成成功", {
      hasSavedContent: !!savedYamlContent.value,
      savedContentLength: savedYamlContent.value.length,
      editableContentLength: editableYamlContent.value.length,
      currentFilePath: currentFilePath.value,
    });

    // 切换视图
    currentView.value = "source";
    
    logInfo("已切换到源码视图", {
      currentView: currentView.value,
    });
  } catch (error: any) {
    logError("生成 YAML 失败", error);
    ElMessage.error(`生成 YAML 失败: ${error.message}`);
  }
}

/**
 * 应用 YAML 源码修改到设计器
 */
async function applyYamlChanges() {
  if (!editableYamlContent.value.trim()) {
    logWarn("应用 YAML 失败：内容为空");
    ElMessage.warning("YAML 内容不能为空");
    return;
  }
  
  try {
    logInfo("开始应用 YAML 修改到设计器", {
      contentLength: editableYamlContent.value.length,
      currentView: currentView.value,
    });

    const parseResult = parseWorkflowDSL(editableYamlContent.value);
    
    if (!parseResult.success || !parseResult.data) {
      const errorMsg =
        parseResult.errors?.map((e) => e.message).join("\n") || "解析失败";
      logError("YAML 解析失败", {
        errors: parseResult.errors,
        errorMsg,
      });
      throw new Error(errorMsg);
    }

    logInfo("YAML 解析成功", {
      nodeCount: parseResult.data.nodes.length,
      edgeCount: parseResult.data.edges.length,
      hasVariables: !!parseResult.data.variables,
    });

    workflowData.value = parseResult.data;
    modified.value = true;
    workflowKey.value++;
    
    // 切换回设计器视图
    currentView.value = "designer";
    
    ElMessage.success("YAML 已应用到设计器");
    
    logInfo("YAML 源码修改已成功应用", {
      nodeCount: parseResult.data.nodes.length,
      edgeCount: parseResult.data.edges.length,
      currentView: currentView.value,
      modified: modified.value,
    });
  } catch (error: any) {
    logError("应用 YAML 失败", error);
    ElMessage.error(`YAML 解析失败: ${error.message}`);
  }
}

/**
 * 目录选择变化处理
 */
function onDirectoryChange() {
  logInfo("目录选择变化", { directory: saveAsForm.value.directory });

  // 如果选择技能目录，清空自定义路径
  if (saveAsForm.value.directory !== "custom") {
    customDirectory.value = "";
  }

  // 如果不是技能目录，清空技能ID
  if (saveAsForm.value.directory !== "skills") {
    saveAsForm.value.skillId = "";
  }
}

/**
 * 确认另存为
 */
async function confirmSaveAs() {
  if (!workflowData.value) {
    return;
  }

  if (!saveAsForm.value.filename) {
    ElMessage.warning("请输入文件名");
    return;
  }

  // 验证文件名格式
  const filenameRegex = /^[a-zA-Z0-9_-]+$/;
  if (!filenameRegex.test(saveAsForm.value.filename)) {
    ElMessage.warning("文件名只能包含字母、数字、下划线和连字符");
    return;
  }

  saving.value = true;
  try {
    logInfo("另存为工作流", {
      directory: saveAsForm.value.directory,
      filename: saveAsForm.value.filename,
      skillId: saveAsForm.value.skillId,
      customDirectory: customDirectory.value,
    });

    // 转换为 YAML
    const yaml = await import("js-yaml");
    const yamlContent = yaml.dump(workflowData.value, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });

    // 根据选择的目录类型确定保存路径
    let targetPath = "";

    if (saveAsForm.value.directory === "skills") {
      // 保存到技能目录
      if (!saveAsForm.value.skillId) {
        ElMessage.warning("请选择关联的技能");
        return;
      }

      // 调用技能 API 保存
      const response = await fetch(
        `http://localhost:8910/api/skills/${saveAsForm.value.skillId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            workflowFile: {
              action: "create",
              content: yamlContent,
              filename: `${saveAsForm.value.filename}.yaml`,
            },
          }),
        },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      targetPath = `${saveAsForm.value.skillId}/${saveAsForm.value.filename}.yaml`;
      currentSkillId.value = saveAsForm.value.skillId;
      savedYamlContent.value = yamlContent;
    } else {
      // 保存到自定义目录或工作流目录
      const directory =
        saveAsForm.value.directory === "custom"
          ? customDirectory.value
          : "workflows";

      if (saveAsForm.value.directory === "custom" && !customDirectory.value) {
        ElMessage.warning("请输入自定义目录路径");
        return;
      }

      // 调用文件服务 API 保存
      const response = await fetch("http://localhost:8914/api/files/write", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          path: `${directory}/${saveAsForm.value.filename}.yaml`,
          content: yamlContent,
          encoding: "utf-8",
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      targetPath = `${directory}/${saveAsForm.value.filename}.yaml`;
      currentSkillId.value = ""; // 清空技能关联
      savedYamlContent.value = yamlContent; // 保存成功后，同步磁盘版本
    }

    // 更新当前状态
    modified.value = false;
    currentFilePath.value = targetPath;
    currentWorkflowName.value = saveAsForm.value.filename;

    showSaveAsDialog.value = false;
    ElMessage.success(`工作流已保存到: ${targetPath}`);
    logInfo("另存为成功", { path: targetPath });

    // 刷新文件列表
    await loadWorkflowFiles();
  } catch (error: any) {
    logError("另存为失败", error);
    ElMessage.error(`另存为失败: ${error.message}`);
  } finally {
    saving.value = false;
  }
}

/**
 * 处理工作流保存事件
 */
async function handleWorkflowSave(workflow: WorkflowDSL) {
  logInfo("工作流设计器触发保存", {
    nodeCount: workflow.nodes.length,
    edgeCount: workflow.edges.length,
  });

  // 更新工作流数据
  workflowData.value = workflow;
  modified.value = true;

  // 如果有关联的技能ID，自动保存到文件
  if (currentSkillId.value) {
    logInfo("自动保存工作流到文件", {
      skillId: currentSkillId.value,
      filePath: currentFilePath.value,
    });

    // 调用保存函数
    await saveWorkflow();
  } else {
    // 没有关联技能时，提示用户需要另存为
    ElMessage.warning('工作流已更新，请点击"保存"或"另存为"保存到文件');
  }
}

/**
 * 格式化文件大小
 */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  } else if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  } else {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}

/**
 * 返回
 */
async function goBack() {
  // 检查是否有未保存的修改
  if (modified.value) {
    try {
      await ElMessageBox.confirm(
        "当前工作流有未保存的修改，是否放弃修改？",
        "确认",
        {
          confirmButtonText: "放弃修改",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
    } catch {
      return;
    }
  }

  router.push("/");
}

/**
 * 组件挂载
 */
onMounted(async () => {
  logInfo("工作流编辑器页面挂载");

  // 加载数据
  await Promise.all([loadAvailableSkills(), loadWorkflowFiles()]);

  // 优先检查路由参数（支持多标签页独立编辑）
  const routeSkillId = route.params.skillId as string;
  const routeFileName = route.params.fileName as string;

  // 其次检查 query 参数（向后兼容）
  const skillIdParam = routeSkillId || (route.query.skillId as string);
  const skillNameParam = route.query.skillName as string;
  const fileNameParam =
    routeFileName || (route.query.fileName as string) || "workflow.yaml";

  if (skillIdParam) {
    logInfo("从 URL 参数加载工作流", {
      skillId: skillIdParam,
      skillName: skillNameParam,
      fileName: fileNameParam,
      source: routeSkillId ? "route-params" : "query-params",
    });

    try {
      // 获取技能详情
      const response = await fetch(
        `http://localhost:8910/api/skills/${skillIdParam}`,
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const detail = await response.json();

      // 处理不同的响应格式
      let skillData: any;
      if (detail.status === "success" && detail.data) {
        skillData = detail.data;
      } else {
        skillData = detail;
      }

      if (!skillData.workflowFile || !skillData.workflowFile.exists) {
        ElMessage.warning("该技能没有工作流文件");
        logWarn("技能没有工作流文件", {
          skillId: skillIdParam,
          hasWorkflowFile: !!skillData.workflowFile,
          exists: skillData.workflowFile?.exists,
        });
        return;
      }

      // 解析工作流内容
      const parseResult = parseWorkflowDSL(skillData.workflowFile.content);
      if (!parseResult.success || !parseResult.data) {
        const errorMsg =
          parseResult.errors?.map((e) => e.message).join("\n") || "解析失败";
        throw new Error(`工作流解析失败: ${errorMsg}`);
      }

      // 设置工作流数据
      workflowData.value = parseResult.data;
      currentWorkflowName.value =
        skillNameParam ||
        skillData.metadata?.name ||
        skillData.name ||
        "未命名工作流";
      // 使用 URL 参数中的 fileName，而不是硬编码的 "workflow.yaml"
      currentFilePath.value = `${skillIdParam}/${fileNameParam}`;
      currentSkillId.value = skillIdParam;
      modified.value = false;
      workflowKey.value++;
      // 记录磁盘原始内容（用于源码对比左侧）
      savedYamlContent.value = skillData.workflowFile.content;

      // 更新页面标题，让每个标签页显示不同的工作流名称
      document.title = `${currentWorkflowName.value} - 工作流编辑器 - 智能助手系统`;

      logInfo("工作流自动加载成功", {
        name: currentWorkflowName.value,
        fileName: fileNameParam,
        filePath: currentFilePath.value,
        nodeCount: parseResult.data.nodes.length,
        edgeCount: parseResult.data.edges.length,
      });
    } catch (error: any) {
      logError("自动加载工作流失败", error);
      ElMessage.error(`加载工作流失败: ${error.message}`);
    }
  }
});
</script>

<style scoped>
.workflow-editor-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #1a1a1a;
  overflow: hidden;
}

/* 统一工具栏 */
.unified-toolbar {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1.5rem;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
  min-height: 56px;
}

/* 视图切换页签 */
.view-tabs {
  display: flex;
  gap: 0;
  flex-shrink: 0;
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: #adb5bd;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.tab-btn:hover {
  color: #f8f9fa;
  background: rgba(255, 255, 255, 0.05);
}

.tab-btn.active {
  color: #3b82f6;
  border-bottom-color: #3b82f6;
  background: rgba(59, 130, 246, 0.1);
}

/* 工作流信息 */
.workflow-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  min-width: 0;
  padding-left: 1rem;
  border-left: 1px solid #3d3d3d;
}

.workflow-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: #f8f9fa;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.workflow-path {
  font-size: 0.75rem;
  color: #6c757d;
  font-family: monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 设计器工具按钮 */
.designer-tools {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0 1rem;
  border-left: 1px solid #3d3d3d;
  border-right: 1px solid #3d3d3d;
}

.btn-tool {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  color: #adb5bd;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-tool:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
  border-color: #4d4d4d;
  color: #f8f9fa;
}

.btn-tool:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.toolbar-divider {
  width: 1px;
  height: 24px;
  background: #3d3d3d;
  margin: 0 0.25rem;
}

/* 操作按钮 */
.toolbar-actions {
  display: flex;
  gap: 0.5rem;
  flex-shrink: 0;
}

.btn-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: #3d3d3d;
  border: 1px solid #4d4d4d;
  border-radius: 6px;
  color: #f8f9fa;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.btn-action:hover:not(:disabled) {
  background: #4d4d4d;
  border-color: #3b82f6;
}

.btn-action.btn-primary {
  background: #3b82f6;
  border-color: #3b82f6;
}

.btn-action.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-action:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 编辑器内容 */
.editor-content {
  flex: 1;
  overflow: hidden;
}

/* 源码视图 */
.source-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #1e1e1e;
}

.source-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1.5rem;
  background: #252526;
  border-bottom: 1px solid #3d3d3d;
}

.source-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.source-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: #f8f9fa;
}

.source-hint {
  font-size: 0.75rem;
  color: #6c757d;
}

.source-actions {
  display: flex;
  gap: 0.75rem;
}

/* 空状态 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 2rem;
  text-align: center;
}

.empty-icon {
  color: #6c757d;
  margin-bottom: 1.5rem;
}

.empty-state h2 {
  margin: 0 0 0.5rem;
  font-size: 1.5rem;
  font-weight: 600;
  color: #f8f9fa;
}

.empty-state p {
  margin: 0 0 2rem;
  color: #adb5bd;
  font-size: 1rem;
}

.empty-actions {
  display: flex;
  gap: 1rem;
}

.btn-large {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem 2rem;
  background: #3d3d3d;
  border: 1px solid #4d4d4d;
  border-radius: 8px;
  color: #f8f9fa;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-large:hover {
  background: #4d4d4d;
  border-color: #3b82f6;
}

.btn-large.btn-primary {
  background: #3b82f6;
  border-color: #3b82f6;
}

.btn-large.btn-primary:hover {
  background: #4a8fd9;
}

/* 文件浏览器 */
.file-browser {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.browser-header {
  padding-bottom: 1rem;
  border-bottom: 1px solid #e0e0e0;
}

.file-list {
  max-height: 400px;
  overflow-y: auto;
}

.file-item {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  margin-bottom: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
}

.file-item:hover {
  background: #f5f5f5;
  border-color: #3b82f6;
}

.file-item.selected {
  background: #e3f2fd;
  border-color: #3b82f6;
}

.file-icon {
  flex-shrink: 0;
  color: #3b82f6;
}

.file-info {
  flex: 1;
  min-width: 0;
}

.file-name {
  font-weight: 600;
  color: #303133;
  margin-bottom: 0.25rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-meta {
  display: flex;
  gap: 1rem;
  font-size: 0.875rem;
  color: #909399;
}

.file-skill {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-size {
  flex-shrink: 0;
}

.empty-list {
  padding: 2rem;
  text-align: center;
  color: #909399;
}
</style>

<style>
/* Element Plus 对话框样式覆盖 */
.yaml-source-dialog .el-dialog__body {
  padding: 0;
  height: 600px;
  overflow: hidden;
}

.yaml-source-dialog .el-dialog__footer {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 12px 20px;
  background: #252526;
  border-top: 1px solid #3d3d3d;
}

.yaml-dialog-footer-hint {
  flex: 1;
  font-size: 12px;
  color: #6c757d;
}
</style>
