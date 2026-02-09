<template>
  <div class="skill-detail-view">
    <!-- 顶部工具栏 -->
    <div class="top-toolbar">
      <button @click="goBack" class="btn-back">
        <ArrowLeft :size="18" />
        <span>返回</span>
      </button>

      <div class="toolbar-title">
        <h1 v-if="skill">{{ skill.metadata.name }}</h1>
        <h1 v-else>技能详情</h1>
      </div>

      <div class="toolbar-actions">
        <button v-if="skill" @click="handleTest" class="btn-action btn-primary">
          <Play :size="18" />
          <span>测试</span>
        </button>

        <button v-if="skill" @click="handleEdit" class="btn-action">
          <Edit2 :size="18" />
          <span>编辑</span>
        </button>
      </div>
    </div>

    <!-- 详情内容 -->
    <div class="detail-container">
      <SkillDetail
        :skill="skill"
        :loading="loading"
        :error="error"
        @edit="handleEdit"
        @test="handleTest"
        @retry="loadSkillDetail"
      />
    </div>

    <!-- 测试面板 -->
    <el-drawer
      v-model="showTestPanel"
      title="测试技能"
      direction="rtl"
      :size="testPanelWidth"
      :with-header="true"
    >
      <template #header>
        <div class="test-panel-header">
          <h3>测试技能</h3>
          <div class="resize-handle" @mousedown="startResize"></div>
        </div>
      </template>
      <SkillTestPanel v-if="skill" :skill-id="skillId" :skill-detail="skill" />
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft, Edit2, Play } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { getSkillDetail } from "../api/skills";
import SkillDetail from "../components/SkillDetail.vue";
import SkillTestPanel from "../components/SkillTestPanel.vue";
import type { SkillDetail as SkillDetailType } from "../types/skill";

const route = useRoute();
const router = useRouter();

// 状态
const skill = ref<SkillDetailType | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const showTestPanel = ref(false);
const testPanelWidth = ref("500px");
const isResizing = ref(false);

// 技能 ID
const skillId = route.params.id as string;

/**
 * 加载技能详情
 */
async function loadSkillDetail() {
  if (!skillId) {
    error.value = "技能 ID 不能为空";
    return;
  }

  loading.value = true;
  error.value = null;

  try {
    skill.value = await getSkillDetail(skillId);
  } catch (err: any) {
    error.value = err.message || "加载技能详情失败";
  } finally {
    loading.value = false;
  }
}

/**
 * 返回列表页
 */
function goBack() {
  router.push("/skills");
}

/**
 * 处理编辑事件
 */
function handleEdit() {
  if (!skill.value) return;

  router.push({
    path: `/skills/editor/${skillId}`,
    query: {
      mode: "text-editor",
      name: skill.value.metadata.name,
      description: skill.value.metadata.description,
    },
  });
}

/**
 * 开始调整测试面板宽度
 */
function startResize(e: MouseEvent) {
  isResizing.value = true;
  const startX = e.clientX;
  const startWidth = parseInt(testPanelWidth.value);

  function onMouseMove(e: MouseEvent) {
    if (!isResizing.value) return;

    const deltaX = startX - e.clientX;
    const newWidth = startWidth + deltaX;

    // 限制最小和最大宽度
    if (newWidth >= 300 && newWidth <= 1200) {
      testPanelWidth.value = `${newWidth}px`;
    }
  }

  function onMouseUp() {
    isResizing.value = false;
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  }

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onMouseUp);
  document.body.style.cursor = "ew-resize";
  document.body.style.userSelect = "none";
}

/**
 * 处理测试事件
 */
function handleTest() {
  if (!skill.value) return;
  showTestPanel.value = true;
}

// 组件挂载时加载数据
onMounted(() => {
  loadSkillDetail();
});
</script>

<style scoped>
.skill-detail-view {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  overflow: hidden;
}

/* 顶部工具栏 */
.top-toolbar {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 2rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-secondary);
  flex-shrink: 0;
}

.btn-back {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-back:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
  transform: translateX(-2px);
}

.toolbar-title {
  flex: 1;
  min-width: 0;
}

.toolbar-title h1 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.toolbar-actions {
  display: flex;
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

.btn-action:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
  transform: translateY(-1px);
}

.btn-action.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-action.btn-primary:hover {
  background: #4a8fd9;
}

/* 详情容器 */
.detail-container {
  flex: 1;
  overflow: hidden;
}

/* 覆盖 Element Plus Drawer 样式 */
:deep(.el-drawer) {
  background: #1a1a1a !important;
}

:deep(.el-drawer__header) {
  background: #2d2d2d !important;
  border-bottom: 1px solid #3d3d3d !important;
  color: #f8f9fa !important;
  margin-bottom: 0 !important;
  padding: 1rem 1.5rem !important;
}

:deep(.el-drawer__title) {
  color: #f8f9fa !important;
  font-size: 1rem !important;
  font-weight: 600 !important;
}

:deep(.el-drawer__body) {
  padding: 0 !important;
  background: #1a1a1a !important;
}

:deep(.el-drawer__close-btn) {
  color: #adb5bd !important;
}

:deep(.el-drawer__close-btn:hover) {
  color: #f8f9fa !important;
}

/* 测试面板头部 */
.test-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  position: relative;
}

.test-panel-header h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: #f8f9fa;
}

/* 拖动调整手柄 */
.resize-handle {
  position: absolute;
  left: -5px;
  top: -1rem;
  bottom: -1rem;
  width: 10px;
  cursor: ew-resize;
  background: transparent;
  transition: background 0.2s;
  z-index: 10;
}

.resize-handle:hover {
  background: rgba(59, 130, 246, 0.3);
}

.resize-handle::before {
  content: "";
  position: absolute;
  left: 4px;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 30px;
  background: #3d3d3d;
  border-radius: 1px;
}

.resize-handle:hover::before {
  background: #3b82f6;
}
</style>
