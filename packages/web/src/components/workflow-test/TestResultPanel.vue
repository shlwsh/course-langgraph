<template>
  <div class="test-result-panel">
    <el-tabs v-model="activeTab" type="border-card">
      <!-- 执行结果标签页 -->
      <el-tab-pane label="执行结果" name="result">
        <div class="result-content">
          <div class="result-header">
            <el-tag :type="result.success ? 'success' : 'danger'" size="large">
              {{ result.success ? "执行成功" : "执行失败" }}
            </el-tag>
            <span class="duration">耗时: {{ result.duration }}ms</span>
          </div>

          <div v-if="result.error" class="error-message">
            <h4>错误信息</h4>
            <pre>{{ result.error }}</pre>
          </div>

          <div v-if="result.result" class="output-data">
            <h4>输出数据</h4>
            <JsonViewer :data="result.result" />
          </div>
        </div>
      </el-tab-pane>

      <!-- 节点输出标签页 -->
      <el-tab-pane label="节点输出" name="nodes">
        <div class="nodes-content">
          <el-input
            v-model="nodeSearchQuery"
            placeholder="搜索节点..."
            clearable
            style="margin-bottom: 16px"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>

          <div class="node-list">
            <div
              v-for="(output, nodeId) in filteredNodeOutputs"
              :key="nodeId"
              class="node-output-item"
            >
              <div class="node-header">
                <div class="node-info">
                  <span class="node-label">{{ output.nodeLabel }}</span>
                  <el-tag
                    :type="output.status === 'success' ? 'success' : 'danger'"
                    size="small"
                  >
                    {{ output.status === "success" ? "成功" : "失败" }}
                  </el-tag>
                  <span class="node-duration">{{ output.duration }}ms</span>
                </div>
                <el-button text @click="toggleNodeExpand(nodeId)">
                  {{ expandedNodes.has(nodeId) ? "收起" : "展开" }}
                </el-button>
              </div>

              <div v-if="expandedNodes.has(nodeId)" class="node-body">
                <div v-if="output.error" class="node-error">
                  <strong>错误:</strong> {{ output.error }}
                </div>
                <div v-else class="node-output">
                  <JsonViewer :data="output.output" />
                </div>
              </div>
            </div>
          </div>

          <el-empty
            v-if="Object.keys(filteredNodeOutputs).length === 0"
            description="没有找到匹配的节点"
          />
        </div>
      </el-tab-pane>

      <!-- 执行日志标签页 -->
      <el-tab-pane label="执行日志" name="logs">
        <div class="logs-content">
          <div class="logs-toolbar">
            <el-select
              v-model="logLevelFilter"
              placeholder="日志级别"
              clearable
              style="width: 120px"
            >
              <el-option label="全部" value="" />
              <el-option label="信息" value="info" />
              <el-option label="警告" value="warn" />
              <el-option label="错误" value="error" />
            </el-select>

            <el-input
              v-model="logSearchQuery"
              placeholder="搜索日志..."
              clearable
              style="flex: 1; margin-left: 12px"
            >
              <template #prefix>
                <el-icon><Search /></el-icon>
              </template>
            </el-input>
          </div>

          <div class="log-list">
            <div
              v-for="(log, index) in filteredLogs"
              :key="index"
              :class="['log-item', `log-${log.level}`]"
            >
              <span class="log-time">{{ formatTime(log.timestamp) }}</span>
              <el-tag :type="getLogTagType(log.level)" size="small">
                {{ log.level.toUpperCase() }}
              </el-tag>
              <span class="log-message">{{ log.message }}</span>
            </div>
          </div>

          <el-empty
            v-if="filteredLogs.length === 0"
            description="没有找到匹配的日志"
          />
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { Search } from "@element-plus/icons-vue";
import { computed, ref } from "vue";
import type { TestResult } from "../../types/workflow-test";
import JsonViewer from "./JsonViewer.vue";

/**
 * 组件属性
 */
interface Props {
  result: TestResult;
}

const props = defineProps<Props>();

/**
 * 当前激活的标签页
 */
const activeTab = ref("result");

/**
 * 节点搜索查询
 */
const nodeSearchQuery = ref("");

/**
 * 日志搜索查询
 */
const logSearchQuery = ref("");

/**
 * 日志级别过滤
 */
const logLevelFilter = ref("");

/**
 * 展开的节点集合
 */
const expandedNodes = ref(new Set<string>());

/**
 * 过滤后的节点输出
 */
const filteredNodeOutputs = computed(() => {
  if (!props.result.nodeOutputs) return {};

  const query = nodeSearchQuery.value.toLowerCase();
  if (!query) return props.result.nodeOutputs;

  const filtered: Record<string, any> = {};
  Object.entries(props.result.nodeOutputs).forEach(([nodeId, output]) => {
    if (
      output.nodeLabel?.toLowerCase().includes(query) ||
      nodeId.toLowerCase().includes(query)
    ) {
      filtered[nodeId] = output;
    }
  });

  return filtered;
});

/**
 * 过滤后的日志
 */
const filteredLogs = computed(() => {
  if (!props.result.logs) return [];

  let logs = props.result.logs;

  // 按日志级别过滤
  if (logLevelFilter.value) {
    logs = logs.filter((log) => log.level === logLevelFilter.value);
  }

  // 按搜索查询过滤
  const query = logSearchQuery.value.toLowerCase();
  if (query) {
    logs = logs.filter((log) => log.message.toLowerCase().includes(query));
  }

  return logs;
});

/**
 * 切换节点展开状态
 */
function toggleNodeExpand(nodeId: string) {
  if (expandedNodes.value.has(nodeId)) {
    expandedNodes.value.delete(nodeId);
  } else {
    expandedNodes.value.add(nodeId);
  }
}

/**
 * 格式化时间
 */
function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  });
}

/**
 * 获取日志标签类型
 */
function getLogTagType(level: string): string {
  switch (level) {
    case "error":
      return "danger";
    case "warn":
      return "warning";
    case "info":
      return "info";
    default:
      return "";
  }
}
</script>

<style scoped>
.test-result-panel {
  min-height: 400px;
}

/* 执行结果样式 */
.result-content {
  padding: 20px;
}

.result-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}

.duration {
  color: #606266;
  font-size: 14px;
}

.error-message {
  margin-bottom: 20px;
  padding: 16px;
  background: #fef0f0;
  border: 1px solid #fde2e2;
  border-radius: 4px;
}

.error-message h4 {
  margin: 0 0 8px 0;
  color: #f56c6c;
}

.error-message pre {
  margin: 0;
  color: #f56c6c;
  white-space: pre-wrap;
  word-break: break-word;
}

.output-data h4 {
  margin: 0 0 12px 0;
  color: #303133;
}

/* 节点输出样式 */
.nodes-content {
  padding: 20px;
}

.node-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.node-output-item {
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  overflow: hidden;
}

.node-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: #f5f7fa;
  cursor: pointer;
}

.node-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.node-label {
  font-weight: 500;
  color: #303133;
}

.node-duration {
  color: #909399;
  font-size: 12px;
}

.node-body {
  padding: 16px;
  background: white;
}

.node-error {
  color: #f56c6c;
}

.node-output {
  max-height: 400px;
  overflow-y: auto;
}

/* 执行日志样式 */
.logs-content {
  padding: 20px;
}

.logs-toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.log-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 500px;
  overflow-y: auto;
}

.log-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 4px;
  font-size: 13px;
}

.log-item.log-error {
  background: #fef0f0;
}

.log-item.log-warn {
  background: #fdf6ec;
}

.log-time {
  color: #909399;
  font-family: monospace;
  white-space: nowrap;
}

.log-message {
  flex: 1;
  color: #303133;
}
</style>
