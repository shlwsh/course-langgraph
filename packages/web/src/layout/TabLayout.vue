<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { tabState, useTabs, type Tab } from '../store/tabStore'
import { X, MessageSquare, Activity, Search, Box } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const { addTab, closeTab, closeOthers, closeAll } = useTabs()

// Context Menu State
const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  targetTabId: ''
})

// Watch route to add/activate tabs
watch(
  () => route.fullPath,
  () => {
    addTab(route)
  },
  { immediate: true }
)

const activateTab = (tab: Tab) => {
  if (tab.id === tabState.activeTabId) return
  router.push(tab.path)
}

const handleClose = (e: Event, id: string) => {
  e.stopPropagation()
  closeTab(id)
}

const showContextMenu = (e: MouseEvent, id: string) => {
  e.preventDefault()
  contextMenu.value = {
    visible: true,
    x: e.clientX,
    y: e.clientY,
    targetTabId: id
  }
}

const hideContextMenu = () => {
    contextMenu.value.visible = false
}

// Global click to hide menu
if (typeof window !== 'undefined') {
    window.addEventListener('click', hideContextMenu)
}

const resolveIcon = (iconName?: string) => {
    if (iconName === 'MessageSquare') return MessageSquare
    if (iconName === 'Activity') return Activity
    if (iconName === 'Search') return Search
    return Box
}
</script>

<template>
  <div class="app-layout">
    <!-- Tab Bar -->
    <div class="tab-bar">
      <div 
        v-for="tab in tabState.tabs" 
        :key="tab.id"
        class="tab-item"
        :class="{ active: tab.id === tabState.activeTabId }"
        @click="activateTab(tab)"
        @contextmenu="showContextMenu($event, tab.id)"
      >
        <component :is="resolveIcon(tab.icon)" size="14" class="tab-icon" />
        <span class="tab-title">{{ tab.title }}</span>
        <div v-if="tab.closable" class="tab-close" @click="handleClose($event, tab.id)">
            <X size="12" />
        </div>
      </div>
    </div>

    <!-- Content Area -->
    <div class="content-area">
      <router-view v-slot="{ Component }">
        <keep-alive>
             <component :is="Component" :key="route.fullPath" />
        </keep-alive>
      </router-view>
    </div>

    <!-- Context Menu -->
    <div 
        v-if="contextMenu.visible"
        class="context-menu"
        :style="{ top: contextMenu.y + 'px', left: contextMenu.x + 'px' }"
        @click.stop
    >
        <div class="menu-item" @click="closeTab(contextMenu.targetTabId); hideContextMenu()">Close</div>
        <div class="menu-item" @click="closeOthers(contextMenu.targetTabId); hideContextMenu()">Close Others</div>
        <div class="menu-item" @click="closeAll(); hideContextMenu()">Close All</div>
    </div>
  </div>
</template>

<style scoped>
.app-layout {
    display: flex;
    flex-direction: column;
    height: 100vh;
    background: var(--bg-primary, #0d1117);
    color: var(--text-primary, #c9d1d9);
}

.tab-bar {
    display: flex;
    background: #161b22; /* --bg-secondary */
    border-bottom: 1px solid #30363d; /* --border */
    overflow-x: auto;
    height: 40px; /* Fixed height for header/tabs */
    align-items: flex-end;
}

.tab-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    height: 100%;
    background: #0d1117;
    border-right: 1px solid #30363d;
    border-top: 1px solid transparent;
    cursor: pointer;
    font-size: 13px;
    user-select: none;
    max-width: 200px;
    min-width: 100px;
}

.tab-item:hover {
    background: #1c2128;
}

.tab-item.active {
    background: #0d1117; /* Matches content bg */
    border-top: 2px solid #58a6ff; /* Accent */
    color: #fff;
}

.tab-title {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 1;
}

.tab-close {
    opacity: 0;
    transition: opacity 0.2s;
    padding: 2px;
    border-radius: 3px;
}
.tab-close:hover {
    background: #30363d;
    color: #fff;
}
.tab-item:hover .tab-close {
    opacity: 1;
}
.tab-item.active .tab-close {
    opacity: 1;
}

.content-area {
    flex: 1;
    overflow: hidden;
    position: relative;
    background: #0d1117;
}

.context-menu {
    position: fixed;
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 6px;
    padding: 4px 0;
    z-index: 1000;
    box-shadow: 0 8px 24px rgba(0,0,0,0.5);
    min-width: 150px;
}

.menu-item {
    padding: 8px 16px;
    font-size: 13px;
    cursor: pointer;
    color: #c9d1d9;
}

.menu-item:hover {
    background: #58a6ff;
    color: white;
}
</style>
