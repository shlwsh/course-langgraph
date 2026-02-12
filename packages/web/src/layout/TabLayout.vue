<script setup lang="ts">
import {
    Activity,
    Box,
    Database,
    GitBranch,
    Heart,
    MessageSquare,
    Search,
    X,
} from "lucide-vue-next";
import { onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppSidebar from "../components/AppSidebar.vue";
import VersionDisplay from "../components/VersionDisplay.vue";
import { tabState, useTabs, type Tab } from "../store/tabStore";
import { useTheme } from "../store/themeStore";

const route = useRoute();
const router = useRouter();
const { addTab, closeTab, closeOthers, closeAll } = useTabs();
const { initTheme } = useTheme();

// Context Menu State
const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  targetTabId: "",
});

onMounted(() => {
  initTheme();
});

// Watch route to add/activate tabs
watch(
  () => route.fullPath,
  () => {
    addTab(route);
  },
  { immediate: true },
);

const activateTab = (tab: Tab) => {
  if (tab.id === tabState.activeTabId) return;
  router.push(tab.path);
};

const handleClose = (e: Event, id: string) => {
  e.stopPropagation();
  closeTab(id);
};

const showContextMenu = (e: MouseEvent, id: string) => {
  e.preventDefault();
  contextMenu.value = {
    visible: true,
    x: e.clientX,
    y: e.clientY,
    targetTabId: id,
  };
};

const hideContextMenu = () => {
  contextMenu.value.visible = false;
};

// Global click to hide menu
if (typeof window !== "undefined") {
  window.addEventListener("click", hideContextMenu);
}

const resolveIcon = (iconName?: string) => {
  if (iconName === "MessageSquare") return MessageSquare;
  if (iconName === "Activity") return Activity;
  if (iconName === "Search") return Search;
  if (iconName === "Database") return Database;
  if (iconName === "Heart") return Heart;
  if (iconName === "GitBranch") return GitBranch;
  return Box;
};
</script>

<template>
  <div class="app-layout">
    <AppSidebar />

    <div class="main-container">
      <!-- Tab Bar -->
      <div class="tab-bar">
        <div class="tab-list">
          <div
            v-for="tab in tabState.tabs"
            :key="tab.id"
            class="tab-item"
            :class="{ active: tab.id === tabState.activeTabId }"
            @click="activateTab(tab)"
            @contextmenu="showContextMenu($event, tab.id)"
          >
            <component
              :is="resolveIcon(tab.icon)"
              :size="14"
              class="tab-icon"
            />
            <span class="tab-title">{{ tab.title }}</span>
            <div
              v-if="tab.closable"
              class="tab-close"
              @click="handleClose($event, tab.id)"
            >
              <X :size="12" />
            </div>
          </div>
        </div>

        <!-- 版本信息 -->
        <div class="tab-bar-right">
          <VersionDisplay
            display-format="short"
            position="header"
            :show-details-link="true"
            :refresh-interval="300000"
          />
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
    </div>

    <!-- Context Menu -->
    <div
      v-if="contextMenu.visible"
      class="context-menu"
      :style="{ top: contextMenu.y + 'px', left: contextMenu.x + 'px' }"
      @click.stop
    >
      <div
        class="menu-item"
        @click="
          closeTab(contextMenu.targetTabId);
          hideContextMenu();
        "
      >
        Close
      </div>
      <div
        class="menu-item"
        @click="
          closeOthers(contextMenu.targetTabId);
          hideContextMenu();
        "
      >
        Close Others
      </div>
      <div
        class="menu-item"
        @click="
          closeAll();
          hideContextMenu();
        "
      >
        Close All
      </div>
    </div>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  height: 100vh;
  background: var(--bg-primary);
  color: var(--text-primary);
  overflow: hidden;
}

.main-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.tab-bar {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  height: 36px;
}

.tab-list {
  display: flex;
  overflow-x: auto;
  flex: 1;
  align-items: flex-end;
}

.tab-bar-right {
  display: flex;
  align-items: center;
  padding: 0 16px;
  border-left: 1px solid var(--border);
  height: 100%;
  background: var(--bg-secondary);
  flex-shrink: 0;
}

.tab-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
  height: 100%;
  background: var(--bg-primary); /* inactive tab bg */
  border-right: 1px solid var(--border);
  border-top: 1px solid transparent;
  cursor: pointer;
  font-size: 13px;
  user-select: none;
  max-width: 200px;
  min-width: 100px;
  position: relative;
  color: var(--text-secondary);
}

.tab-item:hover {
  background: var(--bg-tertiary); /* slightly lighter */
}

.tab-item.active {
  background: var(--bg-primary); /* active bg same as content */
  border-top: 2px solid var(--accent-blue);
  color: var(--text-primary);
  border-bottom: 1px solid transparent; /* Merge with content */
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
  display: flex;
  align-items: center;
}
.tab-close:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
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
  background: var(--bg-primary);
}

.context-menu {
  position: fixed;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 4px 0;
  z-index: 1000;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  min-width: 150px;
}

.menu-item {
  padding: 8px 16px;
  font-size: 13px;
  cursor: pointer;
  color: var(--text-primary);
}

.menu-item:hover {
  background: var(--accent-blue);
  color: white;
}
</style>
