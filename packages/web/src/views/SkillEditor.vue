<template>
  <div class="skill-editor-view">
    <!-- 顶部工具栏 -->
    <div class="editor-toolbar">
      <div class="toolbar-left">
        <button @click="goBack" class="btn-icon">
          <ArrowLeft :size="20" />
        </button>
        
        <div class="skill-info">
          <h1 class="skill-title">{{ skillName }}</h1>
          <span class="skill-id">{{ skillId }}</span>
        </div>
      </div>
      
      <div class="toolbar-center">
        <div class="mode-switcher">
          <button
            :class="['mode-btn', { active: currentMode === 'text-editor' }]"
            @click="switchMode('text-editor')"
          >
            <FileText :size="18" />
            <span>文本编辑器</span>
          </button>
          <button
            :class="['mode-btn', { active: currentMode === 'workflow' }]"
            @click="switchMode('workflow')"
          >
            <Workflow :size="18" />
            <span>Workflow 设计器</span>
          </button>
        </div>
      </div>
      
      <div class="toolbar-right">
        <button @click="showTestPanel = true" class="btn-action">
          <Play :size="18" />
          <span>测试</span>
        </button>
        
        <button @click="showAIPanel = true" class="btn-action">
          <Sparkles :size="18" />
          <span>AI 辅助</span>
        </button>
        
        <button @click="saveSkill" :disabled="saving" class="btn-action btn-primary">
          <Save :size="18" />
          <span>{{ saving ? '保存中...' : '保存' }}</span>
        </button>
      </div>
    </div>

    <!-- 编辑器内容区 -->
    <div class="editor-content">
      <!-- 文本编辑器模式 -->
      <div v-if="currentMode === 'text-editor'" class="text-editor-container">
        <div ref="monacoEditorRef" class="monaco-editor"></div>
      </div>

      <!-- Workflow 设计器模式 -->
      <div v-if="currentMode === 'workflow'" class="workflow-container">
        <WorkflowDesigner
          :workflow="workflowData"
          @save="handleWorkflowSave"
          @change="handleWorkflowChange"
        />
      </div>
    </div>

    <!-- 测试面板 -->
    <el-drawer
      v-model="showTestPanel"
      title="测试技能"
      direction="rtl"
      size="500px"
    >
      <SkillTestPanel
        :skill-id="skillId"
        :skill-code="skillCode"
      />
    </el-drawer>

    <!-- AI 辅助面板 -->
    <el-drawer
      v-model="showAIPanel"
      title="AI 辅助"
      direction="rtl"
      size="500px"
    >
      <AIImprovePanel
        :skill-id="skillId"
        :metadata="skillMetadata"
        :script="skillCode"
        @apply="handleAIImprove"
      />
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, FileText, Workflow, Play, Sparkles, Save } from 'lucide-vue-next';
import { ElMessage } from 'element-plus';
import * as monaco from 'monaco-editor';
import WorkflowDesigner from '../components/WorkflowDesigner.vue';
import SkillTestPanel from '../components/SkillTestPanel.vue';
import AIImprovePanel from '../components/AIImprovePanel.vue';
import type { WorkflowData } from '../types/workflow';

/**
 * 路由和状态
 */
const route = useRoute();
const router = useRouter();

const skillId = ref(route.params.id as string);
const skillName = ref(route.query.name as string || '未命名技能');
const skillDescription = ref(route.query.description as string || '');
const initialMode = ref((route.query.mode as string) || 'text-editor');

const currentMode = ref<'text-editor' | 'workflow'>(initialMode.value as any);
const skillCode = ref('');
const skillMetadata = ref('');
const workflowData = ref<WorkflowData | undefined>(undefined);
const saving = ref(false);
const showTestPanel = ref(false);
const showAIPanel = ref(false);

/**
 * Monaco Editor 实例
 */
const monacoEditorRef = ref<HTMLElement | null>(null);
let editorInstance: monaco.editor.IStandaloneCodeEditor | null = null;

/**
 * 初始化 Monaco Editor
 */
function initMonacoEditor() {
  if (!monacoEditorRef.value) return;

  // 创建编辑器实例
  editorInstance = monaco.editor.create(monacoEditorRef.value, {
    value: skillCode.value || getDefaultSkillCode(),
    language: 'typescript',
    theme: 'vs-dark',
    automaticLayout: true,
    minimap: { enabled: true },
    fontSize: 14,
    lineNumbers: 'on',
    scrollBeyondLastLine: false,
    wordWrap: 'on',
    tabSize: 2
  });

  // 监听内容变化
  editorInstance.onDidChangeModelContent(() => {
    if (editorInstance) {
      skillCode.value = editorInstance.getValue();
    }
  });
}

/**
 * 获取默认技能元数据
 */
function getDefaultSkillMetadata(): string {
  return `---
name: ${skillId.value}
description: ${skillDescription.value}
version: 1.0.0
author: ${skillName.value}
parameters: []
returns:
  type: object
  description: 返回处理结果
tags:
  - custom
---`;
}

/**
 * 获取默认技能代码
 */
function getDefaultSkillCode(): string {
  return `/**
 * 技能: ${skillName.value}
 * ID: ${skillId.value}
 * 描述: ${skillDescription.value}
 */

interface SkillInput {
  // 定义输入参数
}

interface SkillOutput {
  // 定义输出结果
}

/**
 * 技能处理函数
 */
export async function process(input: SkillInput): Promise<SkillOutput> {
  // 在这里实现您的技能逻辑
  
  return {
    // 返回处理结果
  };
}
`;
}

/**
 * 转换 Workflow 到代码的包装函数
 */
async function convertWorkflowToCode(workflow: WorkflowData): Promise<string> {
  const { workflowToCode } = await import('../utils/workflow-converter');
  const result = workflowToCode(workflow);
  
  if (result.issues && result.issues.some(i => i.type === 'error')) {
    throw new Error(result.issues.find(i => i.type === 'error')?.message || '转换失败');
  }
  
  return result.script;
}

/**
 * 转换代码到 Workflow 的包装函数
 */
async function convertCodeToWorkflow(code: string): Promise<WorkflowData> {
  const { codeToWorkflow } = await import('../utils/workflow-converter');
  const result = codeToWorkflow('', code);
  
  if (result.issues && result.issues.some(i => i.type === 'error')) {
    throw new Error(result.issues.find(i => i.type === 'error')?.message || '转换失败');
  }
  
  // 从转换结果中提取 Workflow 数据
  // 注意：这里需要根据实际的转换结果结构来调整
  return {
    nodes: [],
    edges: [],
    metadata: {
      version: '1.0',
      description: ''
    }
  };
}

/**
 * 切换编辑模式
 */
async function switchMode(mode: 'text-editor' | 'workflow') {
  if (mode === currentMode.value) return;

  try {
    if (mode === 'workflow') {
      // 从文本编辑器切换到 Workflow
      if (skillCode.value) {
        workflowData.value = await convertCodeToWorkflow(skillCode.value);
      } else {
        workflowData.value = {
          nodes: [],
          edges: [],
          metadata: {
            version: '1.0',
            description: skillDescription.value
          }
        };
      }
    } else {
      // 从 Workflow 切换到文本编辑器
      if (workflowData.value) {
        skillCode.value = await convertWorkflowToCode(workflowData.value);
        if (editorInstance) {
          editorInstance.setValue(skillCode.value);
        }
      }
    }

    currentMode.value = mode;
    ElMessage.success(`已切换到${mode === 'text-editor' ? '文本编辑器' : 'Workflow 设计器'}模式`);
  } catch (error: any) {
    ElMessage.error('切换模式失败: ' + error.message);
  }
}

/**
 * 处理 Workflow 保存
 */
function handleWorkflowSave(workflow: WorkflowData) {
  workflowData.value = workflow;
  ElMessage.success('Workflow 已保存');
}

/**
 * 处理 Workflow 变化
 */
function handleWorkflowChange(workflow: WorkflowData) {
  workflowData.value = workflow;
}

/**
 * 保存技能
 */
async function saveSkill() {
  if (saving.value) return;

  saving.value = true;
  try {
    // 准备保存数据
    const saveData = {
      id: skillId.value,
      name: skillName.value,
      description: skillDescription.value,
      mode: currentMode.value,
      code: currentMode.value === 'text-editor' ? skillCode.value : undefined,
      workflow: currentMode.value === 'workflow' ? workflowData.value : undefined
    };

    // 调用后端 API 保存
    const { API_BASE } = await import('../config/api');
    const response = await fetch(`${API_BASE}/skills/${skillId.value}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(saveData)
    });

    const result = await response.json();

    if (result.status === 'success') {
      ElMessage.success('技能保存成功');
    } else {
      throw new Error(result.message || '保存失败');
    }
  } catch (error: any) {
    ElMessage.error('保存失败: ' + error.message);
  } finally {
    saving.value = false;
  }
}

/**
 * 处理 AI 改进
 */
function handleAIImprove(improvedCode: string) {
  if (currentMode.value === 'text-editor' && editorInstance) {
    editorInstance.setValue(improvedCode);
    skillCode.value = improvedCode;
    ElMessage.success('已应用 AI 改进建议');
  }
}

/**
 * 返回技能管理页面
 */
function goBack() {
  router.push('/skills');
}

/**
 * 组件挂载
 */
onMounted(() => {
  // 初始化元数据
  skillMetadata.value = getDefaultSkillMetadata();
  
  if (currentMode.value === 'text-editor') {
    initMonacoEditor();
  }
});

/**
 * 组件卸载
 */
onUnmounted(() => {
  if (editorInstance) {
    editorInstance.dispose();
  }
});

/**
 * 监听模式切换
 */
watch(currentMode, (newMode) => {
  if (newMode === 'text-editor' && !editorInstance) {
    // 延迟初始化，确保 DOM 已渲染
    setTimeout(() => {
      initMonacoEditor();
    }, 100);
  }
});
</script>

<style scoped>
.skill-editor-view {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--bg-primary);
}

/* 工具栏 */
.editor-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  gap: 1rem;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon:hover {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.skill-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.skill-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
}

.skill-id {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  font-family: monospace;
}

.toolbar-center {
  flex: 1;
  display: flex;
  justify-content: center;
}

.mode-switcher {
  display: flex;
  background: var(--bg-tertiary);
  border-radius: 8px;
  padding: 4px;
  gap: 4px;
}

.mode-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.mode-btn:hover {
  color: var(--text-primary);
}

.mode-btn.active {
  background: var(--accent-blue);
  color: white;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.btn-action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-action:hover:not(:disabled) {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-action.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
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

.text-editor-container,
.workflow-container {
  width: 100%;
  height: 100%;
}

.monaco-editor {
  width: 100%;
  height: 100%;
}

/* CSS 变量 */
:root {
  --bg-primary: #ffffff;
  --bg-secondary: #f8f9fa;
  --bg-tertiary: #e9ecef;
  --text-primary: #212529;
  --text-secondary: #6c757d;
  --text-tertiary: #adb5bd;
  --border: #dee2e6;
  --accent-blue: #3b82f6;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-primary: #1a1a1a;
    --bg-secondary: #2d2d2d;
    --bg-tertiary: #3d3d3d;
    --text-primary: #f8f9fa;
    --text-secondary: #adb5bd;
    --text-tertiary: #6c757d;
    --border: #495057;
    --accent-blue: #3b82f6;
  }
}
</style>
