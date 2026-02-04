<template>
  <div
    class="h-full flex flex-col bg-gray-50 dark:bg-gray-900 font-sans overflow-hidden"
  >
    <!-- Header -->
    <header
      class="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4 flex justify-between items-center shadow-sm z-10 shrink-0"
    >
      <div>
        <h1
          class="text-xl font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2"
        >
          <span
            class="p-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-md"
          >
            <FlaskConical :size="20" />
          </span>
          系统全量验证
        </h1>
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          自动扫描并验证文件服务与数据库索引完整性
        </p>
      </div>

      <div class="flex items-center gap-4">
        <!-- Stats Cards -->
        <div class="flex gap-3">
          <div
            class="px-4 py-2 rounded-lg border flex flex-col items-center min-w-[80px] bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600"
          >
            <span
              class="text-xs font-semibold uppercase tracking-wider mb-0.5 text-gray-500 dark:text-gray-400"
              >Total</span
            >
            <span
              class="text-xl font-bold leading-none text-gray-900 dark:text-gray-100"
              >{{ stats.total }}</span
            >
          </div>
          <div
            class="px-4 py-2 rounded-lg border flex flex-col items-center min-w-[80px] bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-900/50"
          >
            <span
              class="text-xs font-semibold uppercase tracking-wider mb-0.5 text-green-600 dark:text-green-400"
              >Success</span
            >
            <span
              class="text-xl font-bold leading-none text-green-700 dark:text-green-300"
              >{{ stats.success }}</span
            >
          </div>
          <div
            class="px-4 py-2 rounded-lg border flex flex-col items-center min-w-[80px] bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-900/50"
          >
            <span
              class="text-xs font-semibold uppercase tracking-wider mb-0.5 text-red-600 dark:text-red-400"
              >Failed</span
            >
            <span
              class="text-xl font-bold leading-none text-red-700 dark:text-red-300"
              >{{ stats.failed }}</span
            >
          </div>
        </div>

        <button
          @click="startValidation"
          :disabled="isRunning"
          class="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm text-sm"
        >
          <span v-if="isRunning" class="animate-spin mr-2">
            <Loader2 :size="16" />
          </span>
          <span v-else class="mr-2">
            <Play :size="16" />
          </span>
          <span>{{ isRunning ? "验证进行中" : "开始验证" }}</span>
        </button>
      </div>
    </header>

    <!-- Log Stream Area -->
    <main class="flex-1 overflow-hidden relative flex flex-col">
      <div
        ref="logContainerRef"
        class="flex-1 overflow-y-auto px-6 py-6 space-y-4 scroll-smooth"
      >
        <!-- Welcome State -->
        <div
          v-if="logs.length === 0"
          class="flex flex-col items-center justify-center h-full text-gray-400"
        >
          <div
            class="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mb-4"
          >
            <Activity :size="32" class="text-gray-400" />
          </div>
          <p>点击“开始验证”启动自动化测试流程</p>
        </div>

        <!-- Log Items -->
        <div v-for="(log, index) in logs" :key="index" class="animate-fade-in">
          <!-- Special Result Summary Card -->
          <div
            v-if="log.detail?.type === 'result_summary'"
            class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 my-2 shadow-sm border-l-4 border-l-green-500 animate-slide-up"
          >
            <div
              class="flex items-center justify-between mb-3 border-b border-gray-100 dark:border-gray-700/50 pb-2"
            >
              <h3
                class="font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2"
              >
                <span
                  class="text-green-500 bg-green-100 dark:bg-green-900/30 p-1 rounded-full"
                >
                  <Check :size="14" />
                </span>
                {{ log.detail.filename }}
              </h3>
              <span
                class="text-xs text-green-600 bg-green-50 dark:bg-green-900/20 px-2 py-0.5 rounded-full font-medium"
                >验证通过</span
              >
            </div>
            <div class="grid grid-cols-3 gap-4">
              <div class="flex flex-col">
                <span
                  class="text-xs text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wide"
                  >存储位置</span
                >
                <span
                  class="font-semibold text-gray-900 dark:text-gray-100 text-sm font-mono truncate"
                  :title="log.detail.storage.location"
                >
                  {{
                    log.detail.storage.isRemote ? "独立服务 (8914)" : "本地磁盘"
                  }}
                </span>
                <span
                  class="text-[10px] text-gray-400 truncate w-full block mt-0.5"
                  >{{ log.detail.storage.location }}</span
                >
              </div>
              <div
                class="flex flex-col border-l border-gray-100 dark:border-gray-700 pl-4"
              >
                <span
                  class="text-xs text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wide"
                  >分片数量</span
                >
                <div class="flex items-baseline gap-1">
                  <span
                    class="font-semibold text-gray-900 dark:text-gray-100 text-lg leading-none"
                    >{{ log.detail.stats.chunks }}</span
                  >
                  <span class="text-xs text-gray-400">chunks</span>
                </div>
              </div>
              <div
                class="flex flex-col border-l border-gray-100 dark:border-gray-700 pl-4"
              >
                <span
                  class="text-xs text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wide"
                  >Index 条目</span
                >
                <div class="flex items-baseline gap-1">
                  <span
                    class="font-semibold text-gray-900 dark:text-gray-100 text-lg leading-none"
                    >{{ log.detail.stats.pageIndex }}</span
                  >
                  <span class="text-xs text-gray-400">rows</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Standard Log Line -->
          <div
            v-else
            class="flex gap-3 text-sm font-mono py-1 group hover:bg-gray-100 dark:hover:bg-gray-800/50 rounded px-2 -mx-2 transition-colors"
          >
            <span class="text-xs text-gray-400 w-16 shrink-0 pt-0.5">{{
              formatTime(log.timestamp)
            }}</span>
            <div class="flex-1 break-all leading-relaxed">
              <span
                v-if="log.type === 'error'"
                class="text-red-500 font-bold mr-1"
                >✖</span
              >
              <span
                v-if="log.type === 'success'"
                class="text-green-500 font-bold mr-1"
                >✔</span
              >
              <span
                :class="{
                  'text-gray-600 dark:text-gray-400': log.type === 'log',
                  'text-blue-600 dark:text-blue-400 font-medium':
                    log.type === 'info',
                  'text-green-600 dark:text-green-400 font-medium':
                    log.type === 'success',
                  'text-red-600 dark:text-red-400 font-bold':
                    log.type === 'error',
                  'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400 px-2 py-0.5 rounded':
                    log.message.includes('处理中'),
                }"
                >{{ log.message }}</span
              >
            </div>
          </div>
        </div>

        <!-- Scroll Anchor -->
        <div ref="scrollAnchor"></div>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Activity, Check, FlaskConical, Loader2, Play } from "lucide-vue-next";
import { nextTick, onUnmounted, reactive, ref } from "vue";

interface LogEntry {
  type: "log" | "info" | "success" | "error";
  message: string;
  timestamp: string;
  detail?: any;
}

const isRunning = ref(false);
const logContainerRef = ref<HTMLElement | null>(null);
const scrollAnchor = ref<HTMLElement | null>(null);
const logs = ref<LogEntry[]>([]);
const stats = reactive({
  total: 0,
  success: 0,
  failed: 0,
});

let eventSource: EventSource | null = null;
const API_BASE = "http://localhost:8912/api";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("zh-CN", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function scrollToBottom() {
  nextTick(() => {
    scrollAnchor.value?.scrollIntoView({ behavior: "smooth" });
  });
}

function startValidation() {
  if (isRunning.value) return;

  logs.value = [];
  stats.total = 0;
  stats.success = 0;
  stats.failed = 0;

  isRunning.value = true;
  logs.value.push({
    type: "info",
    message: "正在初始化验证服务...",
    timestamp: new Date().toISOString(),
  });

  if (eventSource) eventSource.close();

  eventSource = new EventSource(`${API_BASE}/validation/batch-uploads`);

  eventSource.onopen = () => {
    logs.value.push({
      type: "success",
      message: "服务连接即绪",
      timestamp: new Date().toISOString(),
    });
  };

  eventSource.onerror = (err) => {
    logs.value.push({
      type: "error",
      message: "连接中断 (请确保后端服务正常)",
      timestamp: new Date().toISOString(),
    });
    isRunning.value = false;
    eventSource?.close();
  };

  eventSource.addEventListener("log", (e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data);

      // Filter redundant logs
      if (
        data.message.includes("验证通过") &&
        data.detail?.type === "result_summary"
      ) {
        // OK
      } else if (
        data.message.includes("存储位置") ||
        data.message.includes("向量分片") ||
        data.message.includes("结构索引")
      ) {
        return;
      }

      logs.value.push(data);

      if (data.message.includes("发现") && data.message.includes("项目")) {
        const match = data.message.match(/(\d+) 个项目/);
        if (match) stats.total = parseInt(match[1]);
      }
      if (data.type === "success" && data.message.includes("处理完成"))
        stats.success++;
      if (data.type === "error" && data.message.includes("处理失败"))
        stats.failed++;

      scrollToBottom();
    } catch (err) {
      console.error(err);
    }
  });

  eventSource.addEventListener("done", () => {
    logs.value.push({
      type: "success",
      message: "流程执行完毕",
      timestamp: new Date().toISOString(),
    });
    isRunning.value = false;
    eventSource?.close();
  });
}

onUnmounted(() => {
  if (eventSource) eventSource.close();
});
</script>

<style scoped>
@keyframes slide-up {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
.animate-slide-up {
  animation: slide-up 0.3s ease-out;
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.animate-fade-in {
  animation: fade-in 0.2s ease-out;
}

/* Custom Scrollbar */
::-webkit-scrollbar {
  width: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: #cbd5e1; /* gray-300 */
  border-radius: 9999px;
}
.dark ::-webkit-scrollbar-thumb {
  background: #4b5563; /* gray-600 */
}
::-webkit-scrollbar-thumb:hover {
  background: #94a3b8; /* gray-400 */
}
.dark ::-webkit-scrollbar-thumb:hover {
  background: #6b7280; /* gray-500 */
}
</style>
