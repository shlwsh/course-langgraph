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
        <button 
          v-if="skill" 
          @click="handleTest" 
          class="btn-action btn-primary"
        >
          <Play :size="18" />
          <span>测试</span>
        </button>
        
        <button 
          v-if="skill" 
          @click="handleEdit" 
          class="btn-action"
        >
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
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft, Edit2, Play } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import SkillDetail from '../components/SkillDetail.vue';
import type { SkillDetail as SkillDetailType } from '../types/skill';

const route = useRoute();
const router = useRouter();

// 状态
const skill = ref<SkillDetailType | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

// 技能 ID
const skillId = route.params.id as string;

/**
 * 加载技能详情
 */
async function loadSkillDetail() {
  if (!skillId) {
    error.value = '技能 ID 不能为空';
    return;
  }

  loading.value = true;
  error.value = null;

  try {
    const { API_BASE } = await import('../config/api');
    const response = await fetch(`${API_BASE}/skills/${skillId}`);
    const data = await response.json();

    if (data.status === 'success') {
      skill.value = data.data;
    } else {
      error.value = data.message || '加载技能详情失败';
    }
  } catch (err: any) {
    console.error('加载技能详情失败:', err);
    error.value = err.message || '加载技能详情失败';
  } finally {
    loading.value = false;
  }
}

/**
 * 返回列表页
 */
function goBack() {
  router.push('/skills');
}

/**
 * 处理编辑事件
 */
function handleEdit() {
  if (!skill.value) return;
  
  router.push({
    path: `/skills/editor/${skillId}`,
    query: {
      mode: 'text-editor',
      name: skill.value.metadata.name,
      description: skill.value.metadata.description
    }
  });
}

/**
 * 处理测试事件
 */
function handleTest() {
  if (!skill.value) return;
  
  // TODO: 打开测试面板或跳转到测试页面
  // 这里可以使用对话框或侧边栏展示测试面板
  console.log('测试技能:', skillId);
  alert('测试功能开发中...');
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
