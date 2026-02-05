<template>
  <div
    :class="[
      'version-display',
      `version-display--${displayFormat}`,
      `version-display--${position}`,
    ]"
  >
    <div v-if="loading" class="version-loading">
      <span class="loading-spinner"></span>
      <span class="loading-text">加载中...</span>
    </div>

    <div v-else-if="error" class="version-error" :title="error">
      <span class="error-icon">⚠️</span>
      <span class="error-text">版本信息加载失败</span>
    </div>

    <div v-else class="version-content">
      <!-- 完整格式 -->
      <div
        v-if="displayFormat === 'full'"
        class="version-full"
        @click="handleClick"
        @dblclick="handleDoubleClick"
        :title="clickHint"
      >
        <span class="version-label">版本:</span>
        <span class="version-number" :title="versionTooltip">{{
          formattedVersion
        }}</span>
        <span v-if="versionInfo?.description" class="version-description">
          ({{ versionInfo.description }})
        </span>
      </div>

      <!-- 简短格式 -->
      <div
        v-else-if="displayFormat === 'short'"
        class="version-short"
        @click="handleClick"
        @dblclick="handleDoubleClick"
        :title="clickHint"
      >
        <span class="version-number" :title="versionTooltip">{{
          shortVersion
        }}</span>
      </div>

      <!-- 最小格式 -->
      <div
        v-else
        class="version-minimal"
        @click="handleClick"
        @dblclick="handleDoubleClick"
        :title="clickHint"
      >
        <span class="version-number" :title="versionTooltip">{{
          minimalVersion
        }}</span>
      </div>

      <!-- 详情链接 -->
      <button
        v-if="showDetailsLink && !isMinimal"
        @click="showDetails = !showDetails"
        class="version-details-toggle"
        :title="showDetails ? '隐藏详情' : '显示详情'"
      >
        {{ showDetails ? "▼" : "▶" }}
      </button>
    </div>

    <!-- 详情面板 -->
    <div v-if="showDetails && versionInfo" class="version-details-panel">
      <div class="version-detail-item">
        <span class="detail-label">完整版本:</span>
        <span class="detail-value">{{ versionInfo.version }}</span>
      </div>
      <div class="version-detail-item">
        <span class="detail-label">发布日期:</span>
        <span class="detail-value">{{ formattedDate }}</span>
      </div>
      <div class="version-detail-item">
        <span class="detail-label">当日序号:</span>
        <span class="detail-value">#{{ versionInfo.sequence }}</span>
      </div>
      <div v-if="versionInfo.description" class="version-detail-item">
        <span class="detail-label">描述:</span>
        <span class="detail-value">{{ versionInfo.description }}</span>
      </div>
      <div class="version-detail-item">
        <span class="detail-label">创建时间:</span>
        <span class="detail-value">{{ formattedTimestamp }}</span>
      </div>
    </div>
  </div>

  <!-- 版本历史弹窗 -->
  <Teleport to="body">
    <div
      v-if="showHistoryDialog"
      class="version-history-dialog-overlay"
      @click="closeHistoryDialog"
    >
      <div class="version-history-dialog" @click.stop>
        <div class="dialog-header">
          <h2>版本变更记录</h2>
          <button class="close-button" @click="closeHistoryDialog" title="关闭">
            ✕
          </button>
        </div>

        <div class="dialog-content">
          <div v-if="loadingHistory" class="loading-state">
            <span class="loading-spinner"></span>
            <span>加载中...</span>
          </div>

          <div v-else-if="historyError" class="error-state">
            <span class="error-icon">⚠️</span>
            <span>{{ historyError }}</span>
            <button @click="loadVersionHistory" class="retry-button">
              重试
            </button>
          </div>

          <div v-else-if="versionHistory.length === 0" class="empty-state">
            <span>暂无版本记录</span>
          </div>

          <div v-else class="version-timeline">
            <div
              v-for="(version, index) in versionHistory"
              :key="version.version"
              class="timeline-item"
              :class="{
                'is-current': version.version === versionInfo?.version,
              }"
            >
              <div class="timeline-marker">
                <div class="marker-dot"></div>
                <div
                  v-if="index < versionHistory.length - 1"
                  class="marker-line"
                ></div>
              </div>

              <div class="timeline-content">
                <div class="timeline-header">
                  <span class="timeline-version">{{
                    formatVersion(version.version)
                  }}</span>
                  <span
                    v-if="version.version === versionInfo?.version"
                    class="current-badge"
                    >当前</span
                  >
                  <span class="timeline-date">{{
                    formatHistoryDate(version.timestamp)
                  }}</span>
                </div>

                <div v-if="version.description" class="timeline-description">
                  {{ version.description }}
                </div>

                <div class="timeline-meta">
                  <span class="meta-item">序号: #{{ version.sequence }}</span>
                  <span class="meta-item"
                    >日期: {{ parseVersionDate(version.version) }}</span
                  >
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="dialog-footer">
          <button
            @click="loadMoreHistory"
            :disabled="loadingHistory || !hasMoreHistory"
            class="load-more-button"
          >
            {{
              loadingHistory
                ? "加载中..."
                : hasMoreHistory
                  ? "加载更多"
                  : "没有更多了"
            }}
          </button>
          <button @click="closeHistoryDialog" class="close-footer-button">
            关闭
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import {
    formatVersion,
    getMinimalVersion,
    getShortVersion,
    parseVersionDate,
    VERSION_DISPLAY_CONFIG,
    type FrontendVersionInfo,
} from "@/constants/version";
import { getVersion, getVersionHistory } from "@/utils/version";
import { computed, onMounted, onUnmounted, ref } from "vue";

// Props
interface Props {
  /** 显示格式 */
  displayFormat?: "full" | "short" | "minimal";
  /** 显示位置 */
  position?: "header" | "footer" | "sidebar";
  /** 是否显示详情链接 */
  showDetailsLink?: boolean;
  /** 自动刷新间隔（毫秒），0表示不自动刷新 */
  refreshInterval?: number;
}

const props = withDefaults(defineProps<Props>(), {
  displayFormat: VERSION_DISPLAY_CONFIG.DISPLAY_FORMAT,
  position: VERSION_DISPLAY_CONFIG.DISPLAY_POSITION,
  showDetailsLink: VERSION_DISPLAY_CONFIG.SHOW_DETAILS_LINK,
  refreshInterval: VERSION_DISPLAY_CONFIG.REFRESH_INTERVAL,
});

// 响应式数据
const loading = ref(true);
const error = ref<string | null>(null);
const versionInfo = ref<FrontendVersionInfo | null>(null);
const showDetails = ref(false);

// 版本历史相关
const showHistoryDialog = ref(false);
const loadingHistory = ref(false);
const historyError = ref<string | null>(null);
const versionHistory = ref<FrontendVersionInfo[]>([]);
const historyOffset = ref(0);
const historyLimit = ref(20);
const hasMoreHistory = ref(true);

// 点击相关
let clickTimer: number | null = null;
const clickDelay = 300; // 双击检测延迟(毫秒)

// 定时器
let refreshTimer: number | null = null;
let versionFetched = ref(false); // 标记版本信息是否已成功获取

// 计算属性
const formattedVersion = computed(() => {
  return versionInfo.value ? formatVersion(versionInfo.value.version) : "";
});

const shortVersion = computed(() => {
  return versionInfo.value ? getShortVersion(versionInfo.value.version) : "";
});

const minimalVersion = computed(() => {
  return versionInfo.value ? getMinimalVersion(versionInfo.value.version) : "";
});

const formattedDate = computed(() => {
  return versionInfo.value ? parseVersionDate(versionInfo.value.version) : "";
});

const formattedTimestamp = computed(() => {
  if (!versionInfo.value?.timestamp) return "";
  return new Date(versionInfo.value.timestamp).toLocaleString("zh-CN");
});

const versionTooltip = computed(() => {
  if (!versionInfo.value) return "";

  const parts = [
    `版本: ${versionInfo.value.version}`,
    `发布: ${formattedDate.value}`,
    `序号: #${versionInfo.value.sequence}`,
  ];

  if (versionInfo.value.description) {
    parts.push(`描述: ${versionInfo.value.description}`);
  }

  return parts.join("\n");
});

const isMinimal = computed(() => props.displayFormat === "minimal");

const clickHint = computed(() => {
  return "单击刷新 | 双击查看历史";
});

// 方法
const fetchVersionInfo = async (retryCount: number = 0) => {
  try {
    loading.value = true;
    error.value = null;

    const response = await getVersion();
    versionInfo.value = {
      ...response,
      formatted: formatVersion(response.version),
      shortDescription: `${parseVersionDate(response.version)} #${response.sequence}`,
    };

    // 标记版本信息已成功获取，停止自动刷新
    versionFetched.value = true;
    stopAutoRefresh();
  } catch (err: any) {
    // 如果是启动阶段的连接错误,延迟重试
    if (
      retryCount < 3 &&
      (err.message?.includes("fetch") ||
        err.message?.includes("Network") ||
        err.message?.includes("ECONNREFUSED"))
    ) {
      console.debug(
        `版本信息获取失败,将在 ${(retryCount + 1) * 2} 秒后重试 (${retryCount + 1}/3)`,
      );
      setTimeout(
        () => {
          fetchVersionInfo(retryCount + 1);
        },
        (retryCount + 1) * 2000,
      ); // 2秒、4秒、6秒递增延迟
      // 不显示错误,保持加载状态
      loading.value = false;
      return;
    }

    error.value = err.message || "获取版本信息失败";
    console.error("获取版本信息失败:", err);
  } finally {
    loading.value = false;
  }
};

const startAutoRefresh = () => {
  // 只有在版本信息未成功获取且配置了刷新间隔时才启动定时器
  if (!versionFetched.value && props.refreshInterval > 0) {
    refreshTimer = window.setInterval(() => {
      // 如果已经成功获取，停止定时器
      if (versionFetched.value) {
        stopAutoRefresh();
        return;
      }
      fetchVersionInfo();
    }, props.refreshInterval);
  }
};

const stopAutoRefresh = () => {
  if (refreshTimer) {
    window.clearInterval(refreshTimer);
    refreshTimer = null;
  }
};

// 点击事件处理
const handleClick = () => {
  if (clickTimer) {
    // 双击事件会先触发单击,清除单击定时器
    return;
  }

  clickTimer = window.setTimeout(() => {
    // 单击:刷新版本信息
    console.log("刷新版本信息");
    fetchVersionInfo();
    clickTimer = null;
  }, clickDelay);
};

const handleDoubleClick = () => {
  // 清除单击定时器
  if (clickTimer) {
    window.clearTimeout(clickTimer);
    clickTimer = null;
  }

  // 双击:打开版本历史
  console.log("打开版本历史");
  openHistoryDialog();
};

// 版本历史相关方法
const openHistoryDialog = async () => {
  showHistoryDialog.value = true;
  historyOffset.value = 0;
  versionHistory.value = [];
  hasMoreHistory.value = true;
  await loadVersionHistory();
};

const closeHistoryDialog = () => {
  showHistoryDialog.value = false;
  historyError.value = null;
};

const loadVersionHistory = async () => {
  try {
    loadingHistory.value = true;
    historyError.value = null;

    const response = await getVersionHistory(
      historyLimit.value,
      historyOffset.value,
    );

    if (response.versions && response.versions.length > 0) {
      versionHistory.value = [...versionHistory.value, ...response.versions];
      historyOffset.value += response.versions.length;

      // 如果返回的数量少于请求的数量,说明没有更多了
      if (response.versions.length < historyLimit.value) {
        hasMoreHistory.value = false;
      }
    } else {
      hasMoreHistory.value = false;
    }
  } catch (err: any) {
    historyError.value = err.message || "加载版本历史失败";
    console.error("加载版本历史失败:", err);
  } finally {
    loadingHistory.value = false;
  }
};

const loadMoreHistory = async () => {
  if (!hasMoreHistory.value || loadingHistory.value) return;
  await loadVersionHistory();
};

const formatHistoryDate = (timestamp: string) => {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  // 1分钟内
  if (diff < 60000) {
    return "刚刚";
  }
  // 1小时内
  if (diff < 3600000) {
    return `${Math.floor(diff / 60000)} 分钟前`;
  }
  // 24小时内
  if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)} 小时前`;
  }
  // 7天内
  if (diff < 604800000) {
    return `${Math.floor(diff / 86400000)} 天前`;
  }

  // 超过7天显示完整日期
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// 生命周期
onMounted(() => {
  // 延迟 3 秒后再获取版本信息,给后端服务充足的启动时间
  setTimeout(() => {
    fetchVersionInfo();
  }, 3000);
  startAutoRefresh();
});

onUnmounted(() => {
  stopAutoRefresh();
  if (clickTimer) {
    window.clearTimeout(clickTimer);
  }
});

// 暴露方法给父组件
defineExpose({
  refresh: fetchVersionInfo,
  versionInfo: versionInfo,
});
</script>

<style scoped>
.version-display {
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-size: 0.875rem;
  color: var(--color-text-secondary, #666);
  user-select: none;
}

/* 位置样式 */
.version-display--header {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.version-display--footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem;
  border-top: 1px solid var(--color-border, #e0e0e0);
  background-color: var(--color-background-soft, #f8f9fa);
}

.version-display--sidebar {
  display: block;
  padding: 0.75rem;
  border-radius: 0.375rem;
  background-color: var(--color-background-mute, #f5f5f5);
}

/* 加载状态 */
.version-loading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  opacity: 0.7;
}

.loading-spinner {
  display: inline-block;
  width: 0.875rem;
  height: 0.875rem;
  border: 2px solid transparent;
  border-top: 2px solid currentColor;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 错误状态 */
.version-error {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--color-error, #dc3545);
  cursor: help;
}

.error-icon {
  font-size: 0.75rem;
}

/* 版本内容 */
.version-content {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.version-full {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.version-label {
  font-weight: 500;
  color: var(--color-text, #333);
}

.version-number {
  font-weight: 600;
  color: var(--color-primary, #007bff);
  cursor: help;
}

.version-description {
  font-style: italic;
  opacity: 0.8;
}

.version-short .version-number,
.version-minimal .version-number {
  cursor: help;
}

/* 详情切换按钮 */
.version-details-toggle {
  background: none;
  border: none;
  color: var(--color-text-secondary, #666);
  cursor: pointer;
  padding: 0.125rem 0.25rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  transition: all 0.2s ease;
}

.version-details-toggle:hover {
  background-color: var(--color-background-soft, #f0f0f0);
  color: var(--color-primary, #007bff);
}

/* 详情面板 */
.version-details-panel {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 1000;
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: white;
  border: 1px solid var(--color-border, #e0e0e0);
  border-radius: 0.5rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  font-size: 0.8125rem;
}

.version-display--footer .version-details-panel {
  bottom: 100%;
  top: auto;
  margin-top: 0;
  margin-bottom: 0.5rem;
}

.version-detail-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.25rem 0;
  border-bottom: 1px solid var(--color-border-light, #f0f0f0);
}

.version-detail-item:last-child {
  border-bottom: none;
}

.detail-label {
  font-weight: 500;
  color: var(--color-text, #333);
  min-width: 4rem;
}

.detail-value {
  color: var(--color-text-secondary, #666);
  text-align: right;
  word-break: break-all;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .version-display {
    font-size: 0.8125rem;
  }

  .version-details-panel {
    position: fixed;
    left: 1rem;
    right: 1rem;
    top: auto;
    bottom: 1rem;
    margin: 0;
  }
}

/* 暗色主题支持 */
@media (prefers-color-scheme: dark) {
  .version-display {
    color: #a0a0a0;
  }

  .version-label {
    color: #e0e0e0;
  }

  .version-number {
    color: #4dabf7;
  }

  .version-details-panel {
    background: #2d3748;
    border-color: #4a5568;
  }

  .detail-label {
    color: #e0e0e0;
  }

  .detail-value {
    color: #a0a0a0;
  }
}

/* 版本历史弹窗样式 */
.version-history-dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.version-history-dialog {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
  width: 90%;
  max-width: 800px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  animation: slideUp 0.3s ease;
}

@keyframes slideUp {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid var(--border);
}

.dialog-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--text-primary);
}

.close-button {
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.close-button:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.dialog-content {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
}

.dialog-content::-webkit-scrollbar {
  width: 8px;
}

.dialog-content::-webkit-scrollbar-track {
  background: var(--bg-tertiary);
  border-radius: 4px;
}

.dialog-content::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 4px;
}

.dialog-content::-webkit-scrollbar-thumb:hover {
  background: var(--text-secondary);
}

.loading-state,
.error-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  color: var(--text-secondary);
  gap: 12px;
}

.loading-spinner {
  width: 24px;
  height: 24px;
  border: 3px solid var(--border);
  border-top-color: var(--accent-blue);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.error-icon {
  font-size: 32px;
}

.retry-button {
  margin-top: 8px;
  padding: 8px 16px;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.2s;
}

.retry-button:hover {
  background: #4a8fd9;
}

/* 时间轴样式 */
.version-timeline {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.timeline-item {
  display: flex;
  gap: 16px;
  position: relative;
}

.timeline-item.is-current .timeline-content {
  background: rgba(88, 166, 255, 0.1);
  border-left: 3px solid var(--accent-blue);
}

.timeline-marker {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 4px;
}

.marker-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--accent-blue);
  border: 2px solid var(--bg-secondary);
  box-shadow: 0 0 0 2px var(--accent-blue);
  flex-shrink: 0;
  z-index: 1;
}

.timeline-item.is-current .marker-dot {
  width: 16px;
  height: 16px;
  background: var(--accent-green);
  box-shadow:
    0 0 0 2px var(--accent-green),
    0 0 12px rgba(63, 185, 80, 0.5);
}

.marker-line {
  width: 2px;
  flex: 1;
  background: var(--border);
  margin-top: 4px;
}

.timeline-content {
  flex: 1;
  padding: 12px 16px;
  background: var(--bg-tertiary);
  border-radius: 8px;
  margin-bottom: 16px;
  transition: all 0.2s;
}

.timeline-content:hover {
  background: rgba(33, 38, 45, 0.8);
  transform: translateX(4px);
}

.timeline-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.timeline-version {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.current-badge {
  padding: 2px 8px;
  background: var(--accent-green);
  color: white;
  font-size: 11px;
  font-weight: 600;
  border-radius: 4px;
}

.timeline-date {
  font-size: 13px;
  color: var(--text-secondary);
  margin-left: auto;
}

.timeline-description {
  font-size: 14px;
  color: var(--text-primary);
  margin-bottom: 8px;
  line-height: 1.5;
}

.timeline-meta {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: var(--text-secondary);
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-top: 1px solid var(--border);
  gap: 12px;
}

.load-more-button,
.close-footer-button {
  padding: 10px 20px;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.load-more-button {
  background: var(--accent-blue);
  color: white;
  flex: 1;
}

.load-more-button:hover:not(:disabled) {
  background: #4a8fd9;
}

.load-more-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.close-footer-button {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.close-footer-button:hover {
  background: var(--border);
}

/* 版本内容可点击样式 */
.version-full,
.version-short,
.version-minimal {
  cursor: pointer;
  user-select: none;
  transition: all 0.2s;
}

.version-full:hover,
.version-short:hover,
.version-minimal:hover {
  opacity: 0.8;
  transform: scale(1.02);
}

.version-full:active,
.version-short:active,
.version-minimal:active {
  transform: scale(0.98);
}
</style>
