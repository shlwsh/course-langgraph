<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const isCollapsed = ref(false)

const startNewChat = () => {
  router.push('/')
  // Trigger new chat logic via event or store
}
</script>

<template>
  <aside class="sidebar" :class="{ collapsed: isCollapsed }">
    <div class="sidebar-header">
      <div class="logo-area">
        <div class="logo">🤖</div>
        <span class="brand-name">LangGraph Agent</span>
      </div>
      <button class="collapse-btn" @click="isCollapsed = !isCollapsed">
        <span v-if="isCollapsed">»</span>
        <span v-else>«</span>
      </button>
    </div>

    <div class="action-btn-container">
      <button class="new-chat-btn" @click="startNewChat">
        <span class="plus">+</span> 新对话
      </button>
    </div>

    <nav class="nav-menu">
      <div class="nav-item active">
        <span class="icon">💬</span>
        <span class="label">对话</span>
      </div>
      <div class="nav-item">
        <span class="icon">📝</span>
        <span class="label">帮我写作</span>
      </div>
      <div class="nav-item">
        <span class="icon">🎨</span>
        <span class="label">AI 创作</span>
      </div>
    </nav>

    <div class="history-section">
      <div class="section-title">最近</div>
      <div class="history-list">
        <div class="history-item">
          <span class="icon">🗨️</span>
          <span class="title">分析日志异常</span>
        </div>
        <div class="history-item">
          <span class="icon">🗨️</span>
          <span class="title">重构前端代码</span>
        </div>
        <div class="history-item">
          <span class="icon">🗨️</span>
          <span class="title">测试各种工具调用...</span>
        </div>
      </div>
    </div>
    
    <div class="bottom-menu">
       <router-link to="/monitor" class="nav-item" title="监控仪表盘">
         <span class="icon">🔍</span>
         <span class="label">监控仪表盘</span>
       </router-link>
       <div class="nav-item">
         <span class="icon">⚙️</span>
         <span class="label">设置</span>
       </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 260px;
  height: 100vh;
  background-color: var(--surface);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  transition: width 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
  padding: 12px;
  box-sizing: border-box;
  flex-shrink: 0;
}

.sidebar.collapsed {
  width: 60px;
  padding: 12px 6px;
}

.sidebar.collapsed .brand-name,
.sidebar.collapsed .label,
.sidebar.collapsed .title,
.sidebar.collapsed .section-title,
.sidebar.collapsed .new-chat-btn .plus + span {
  display: none;
}

.sidebar.collapsed .new-chat-btn {
  justify-content: center;
  padding: 0;
  width: 36px;
  height: 36px;
  margin: 0 auto;
}

.sidebar.collapsed .nav-item,
.sidebar.collapsed .history-item {
  justify-content: center;
  padding: 8px 0;
}

.sidebar.collapsed .icon {
  margin-right: 0;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  padding: 0 4px;
}

.logo-area {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 1.1rem;
  color: var(--text);
  overflow: hidden;
  white-space: nowrap;
}

.logo {
  font-size: 1.5rem;
}

.collapse-btn {
  background: none;
  border: none;
  color: var(--text-dim);
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
}

.collapse-btn:hover {
  background: var(--surface-2);
}

.action-btn-container {
  margin-bottom: 16px;
}

.new-chat-btn {
  width: 100%;
  padding: 10px 16px;
  background: var(--primary-dim);
  color: var(--primary);
  border: 1px solid transparent;
  border-radius: 20px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: all 0.2s;
}

.new-chat-btn:hover {
  background: var(--primary);
  color: white;
  box-shadow: var(--shadow-sm);
}

.nav-menu {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 20px;
}

.nav-item {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  border-radius: 8px;
  cursor: pointer;
  color: var(--text);
  transition: background 0.2s;
  text-decoration: none;
}

.nav-item:hover {
  background: var(--surface-2);
}

.nav-item.active {
  background: var(--surface-2);
  font-weight: 500;
}

.nav-item .icon {
  margin-right: 12px;
  font-size: 1.1rem;
}

.history-section {
  flex: 1;
  overflow-y: auto;
  margin-top: 10px;
}

.section-title {
  font-size: 0.75rem;
  color: var(--text-dim);
  margin-bottom: 8px;
  padding-left: 12px;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.history-item {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  border-radius: 8px;
  cursor: pointer;
  color: var(--text);
  font-size: 0.9rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-item:hover {
  background: var(--surface-2);
}

.history-item .icon {
  margin-right: 10px;
  font-size: 1rem;
  opacity: 0.7;
}

.bottom-menu {
  border-top: 1px solid var(--border);
  padding-top: 10px;
}
</style>
