<script setup lang="ts">
import { ChevronDown, ChevronUp, Info } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import VersionDisplay from "./VersionDisplay.vue";

/**
 * 状态栏显示状态（持久化到 localStorage）
 */
const STORAGE_KEY = "app-statusbar-visible";

const isVisible = ref<boolean>(true);

// 从 localStorage 加载状态
onMounted(() => {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored !== null) {
    isVisible.value = stored === "true";
  }
});

/**
 * 切换状态栏显示/隐藏
 */
function toggleVisibility() {
  isVisible.value = !isVisible.value;
  localStorage.setItem(STORAGE_KEY, String(isVisible.value));
}

/**
 * 状态信息
 */
const statusInfo = ref({
  message: "就绪",
  type: "normal" as "normal" | "info" | "warning" | "error",
});

/**
 * 设置状态信息
 */
function setStatus(
  message: string,
  type: "normal" | "info" | "warning" | "error" = "normal",
) {
  statusInfo.value = { message, type };
}

/**
 * 状态类型对应的颜色
 */
const statusColor = computed(() => {
  const colors = {
    normal: "var(--text-secondary)",
    info: "var(--accent-blue)",
    warning: "#f59e0b",
    error: "#ef4444",
  };
  return colors[statusInfo.value.type];
});

// 暴露方法供外部调用
defineExpose({
  setStatus,
});
</script>

<template>
  <div class="status-bar-container">
    <!-- 折叠/展开按钮 -->
    <div
      class="status-bar-toggle"
      @click="toggleVisibility"
      :title="isVisible ? '隐藏状态栏' : '显示状态栏'"
    >
      <component :is="isVisible ? ChevronDown : ChevronUp" :size="14" />
    </div>

    <!-- 状态栏内容 -->
    <transition name="slide-up">
      <div v-if="isVisible" class="status-bar">
        <!-- 左侧：状态信息 -->
        <div class="status-left">
          <div class="status-item">
            <Info
              :size="14"
              class="status-icon"
              :style="{ color: statusColor }"
            />
            <span class="status-text" :style="{ color: statusColor }">
              {{ statusInfo.message }}
            </span>
          </div>
        </div>

        <!-- 右侧：版本信息 -->
        <div class="status-right">
          <VersionDisplay
            display-format="short"
            position="footer"
            :show-details-link="true"
            :refresh-interval="300000"
          />
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.status-bar-container {
  position: fixed;
  bottom: 0;
  left: 60px; /* 侧边栏宽度 */
  right: 0;
  background: transparent;
  border-top: none;
  z-index: 100;
  pointer-events: none; /* 允许点击穿透到下层 */
}

.status-bar-container > * {
  pointer-events: auto; /* 恢复子元素的点击事件 */
}

.status-bar-toggle {
  position: absolute;
  top: -12px;
  right: 16px;
  width: 24px;
  height: 12px;
  background: #2d2d2d;
  border: 1px solid #3d3d3d;
  border-bottom: none;
  border-radius: 4px 4px 0 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 10;
  transition: all 0.2s;
}

.status-bar-toggle:hover {
  background: #3d3d3d;
  border-color: #3b82f6;
}

.status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 16px;
  min-height: 28px;
  font-size: 12px;
  background: #2d2d2d;
  border-top: 1px solid #3d3d3d;
}

.status-left {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
}

.status-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-icon {
  flex-shrink: 0;
}

.status-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.status-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 动画效果 */
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.2s ease;
}

.slide-up-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.slide-up-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

/* 状态文本颜色 */
.status-text {
  color: #c9d1d9;
}
</style>
