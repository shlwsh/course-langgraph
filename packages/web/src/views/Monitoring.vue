<template>
  <div class="monitoring-container">
    <!-- 页面标题 -->
    <header class="header">
      <h1>📊 系统监控仪表板</h1>
      <div class="header-actions">
        <button @click="refreshData" class="refresh-btn" :disabled="loading">
          <span v-if="!loading">🔄 刷新</span>
          <span v-else>⏳ 加载中...</span>
        </button>
        <div class="auto-refresh">
          <label>
            <input type="checkbox" v-model="autoRefresh" />
            自动刷新 ({{ refreshInterval / 1000 }}秒)
          </label>
        </div>
      </div>
    </header>

    <div class="content" v-if="!loading || metricsData">
      <!-- 系统健康状态卡片 -->
      <section class="health-section">
        <h2 class="section-title">系统健康状态</h2>
        <div class="health-cards">
          <div class="health-card" :class="healthStatus.postgres.status">
            <div class="card-icon">🗄️</div>
            <div class="card-content">
              <h3>PostgreSQL</h3>
              <p class="status-text">{{ healthStatus.postgres.text }}</p>
              <p class="status-detail" v-if="healthStatus.postgres.error">
                {{ healthStatus.postgres.error }}
              </p>
            </div>
          </div>

          <div class="health-card" :class="healthStatus.vectorStore.status">
            <div class="card-icon">🔍</div>
            <div class="card-content">
              <h3>向量存储服务</h3>
              <p class="status-text">{{ healthStatus.vectorStore.text }}</p>
              <p class="status-detail" v-if="healthStatus.vectorStore.error">
                {{ healthStatus.vectorStore.error }}
              </p>
            </div>
          </div>

          <div class="health-card" :class="healthStatus.system.status">
            <div class="card-icon">⚙️</div>
            <div class="card-content">
              <h3>系统状态</h3>
              <p class="status-text">{{ healthStatus.system.text }}</p>
              <p class="status-detail" v-if="healthStatus.system.error">
                {{ healthStatus.system.error }}
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- 实时指标图表 -->
      <section class="metrics-section">
        <h2 class="section-title">实时指标</h2>
        <div class="metrics-grid">
          <!-- 活跃会话数 -->
          <div class="metric-card">
            <div class="metric-header">
              <h3>活跃会话数</h3>
              <span class="metric-value">{{
                currentMetrics.activeSessions
              }}</span>
            </div>
            <div ref="sessionsChartRef" class="chart-container"></div>
          </div>

          <!-- 请求 QPS -->
          <div class="metric-card">
            <div class="metric-header">
              <h3>请求 QPS</h3>
              <span class="metric-value">{{
                currentMetrics.qps.toFixed(2)
              }}</span>
            </div>
            <div ref="qpsChartRef" class="chart-container"></div>
          </div>

          <!-- 平均延迟 -->
          <div class="metric-card">
            <div class="metric-header">
              <h3>平均延迟</h3>
              <span class="metric-value"
                >{{ currentMetrics.avgLatency.toFixed(0) }}ms</span
              >
            </div>
            <div ref="latencyChartRef" class="chart-container"></div>
          </div>

          <!-- 分布式锁等待时间 -->
          <div class="metric-card">
            <div class="metric-header">
              <h3>锁等待时间</h3>
              <span class="metric-value"
                >{{ currentMetrics.lockWaitTime.toFixed(0) }}ms</span
              >
            </div>
            <div ref="lockChartRef" class="chart-container"></div>
          </div>
        </div>
      </section>

      <!-- 错误统计 -->
      <section class="errors-section">
        <h2 class="section-title">错误统计</h2>
        <div class="error-stats">
          <div class="stat-item">
            <span class="stat-label">总错误数：</span>
            <span class="stat-value error">{{
              currentMetrics.totalErrors
            }}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">最近 5 分钟：</span>
            <span class="stat-value">{{ currentMetrics.recentErrors }}</span>
          </div>
        </div>
      </section>

      <!-- 告警规则配置 -->
      <section class="alert-section">
        <div class="section-header">
          <h2 class="section-title">告警规则配置</h2>
          <button @click="showAlertDialog = true" class="add-alert-btn">
            ➕ 添加规则
          </button>
        </div>

        <div class="alert-rules-list">
          <div v-if="alertRules.length === 0" class="empty-state">
            暂无告警规则，点击"添加规则"创建新的告警规则
          </div>
          <div v-else class="alert-rules">
            <div
              v-for="rule in alertRules"
              :key="rule.id"
              class="alert-rule-card"
              :class="{ disabled: !rule.enabled }"
            >
              <div class="rule-header">
                <div class="rule-info">
                  <h3>{{ rule.name }}</h3>
                  <span class="rule-metric">{{
                    getMetricLabel(rule.metric)
                  }}</span>
                </div>
                <div class="rule-actions">
                  <label class="toggle-switch">
                    <input
                      type="checkbox"
                      v-model="rule.enabled"
                      @change="toggleAlertRule(rule)"
                    />
                    <span class="slider"></span>
                  </label>
                  <button @click="editAlertRule(rule)" class="edit-btn">
                    ✏️
                  </button>
                  <button @click="deleteAlertRule(rule.id)" class="delete-btn">
                    🗑️
                  </button>
                </div>
              </div>
              <div class="rule-details">
                <div class="rule-condition">
                  <span class="label">条件：</span>
                  <span class="value">
                    {{ getConditionText(rule) }}
                  </span>
                </div>
                <div class="rule-status">
                  <span class="label">状态：</span>
                  <span class="status-badge" :class="rule.status">
                    {{ rule.status === "triggered" ? "🔴 已触发" : "🟢 正常" }}
                  </span>
                </div>
                <div v-if="rule.lastTriggered" class="rule-last-triggered">
                  <span class="label">最后触发：</span>
                  <span class="value">{{
                    formatTime(rule.lastTriggered)
                  }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 告警历史记录 -->
        <div class="alert-history">
          <h3>告警历史</h3>
          <div v-if="alertHistory.length === 0" class="empty-state">
            暂无告警历史记录
          </div>
          <div v-else class="history-list">
            <div
              v-for="alert in alertHistory"
              :key="alert.id"
              class="history-item"
            >
              <div class="history-icon">🔔</div>
              <div class="history-content">
                <div class="history-title">{{ alert.ruleName }}</div>
                <div class="history-message">{{ alert.message }}</div>
                <div class="history-time">
                  {{ formatTime(alert.timestamp) }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 历史数据查询 -->
      <section class="history-section">
        <h2 class="section-title">历史数据查询</h2>
        <div class="history-controls">
          <div class="time-range-selector">
            <label>时间范围：</label>
            <select v-model="selectedTimeRange" @change="onTimeRangeChange">
              <option value="5m">最近 5 分钟</option>
              <option value="15m">最近 15 分钟</option>
              <option value="30m">最近 30 分钟</option>
              <option value="1h">最近 1 小时</option>
              <option value="3h">最近 3 小时</option>
              <option value="6h">最近 6 小时</option>
              <option value="12h">最近 12 小时</option>
              <option value="24h">最近 24 小时</option>
              <option value="custom">自定义</option>
            </select>
          </div>

          <div v-if="selectedTimeRange === 'custom'" class="custom-time-range">
            <div class="time-input">
              <label>开始时间：</label>
              <input type="datetime-local" v-model="customStartTime" />
            </div>
            <div class="time-input">
              <label>结束时间：</label>
              <input type="datetime-local" v-model="customEndTime" />
            </div>
            <button @click="queryHistoryData" class="query-btn">查询</button>
          </div>

          <div class="metric-selector">
            <label>指标类型：</label>
            <select v-model="selectedMetricType">
              <option value="sessions">活跃会话数</option>
              <option value="qps">请求 QPS</option>
              <option value="latency">平均延迟</option>
              <option value="lockWait">锁等待时间</option>
            </select>
          </div>
        </div>

        <div class="history-chart-container">
          <div ref="historyChartRef" class="history-chart"></div>
        </div>

        <div class="history-stats">
          <div class="stat-card">
            <div class="stat-label">最大值</div>
            <div class="stat-value">{{ historyStats.max }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">最小值</div>
            <div class="stat-value">{{ historyStats.min }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">平均值</div>
            <div class="stat-value">{{ historyStats.avg }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">数据点数</div>
            <div class="stat-value">{{ historyStats.count }}</div>
          </div>
        </div>
      </section>
    </div>

    <div v-else class="loading-state">
      <div class="loading-spinner"></div>
      <p>正在加载监控数据...</p>
    </div>

    <!-- 告警规则配置对话框 -->
    <div
      v-if="showAlertDialog"
      class="dialog-overlay"
      @click.self="closeAlertDialog"
    >
      <div class="dialog">
        <div class="dialog-header">
          <h2>{{ editingRule ? "编辑告警规则" : "添加告警规则" }}</h2>
          <button @click="closeAlertDialog" class="close-btn">✕</button>
        </div>
        <div class="dialog-body">
          <div class="form-group">
            <label>规则名称</label>
            <input
              v-model="alertForm.name"
              type="text"
              placeholder="例如：高延迟告警"
              class="form-input"
            />
          </div>

          <div class="form-group">
            <label>监控指标</label>
            <select v-model="alertForm.metric" class="form-select">
              <option value="sessions">活跃会话数</option>
              <option value="qps">请求 QPS</option>
              <option value="latency">平均延迟</option>
              <option value="lockWait">锁等待时间</option>
              <option value="errors">错误数</option>
            </select>
          </div>

          <div class="form-group">
            <label>条件</label>
            <select v-model="alertForm.condition" class="form-select">
              <option value="gt">大于</option>
              <option value="gte">大于等于</option>
              <option value="lt">小于</option>
              <option value="lte">小于等于</option>
              <option value="eq">等于</option>
            </select>
          </div>

          <div class="form-group">
            <label>阈值</label>
            <input
              v-model.number="alertForm.threshold"
              type="number"
              placeholder="例如：1000"
              class="form-input"
            />
          </div>

          <div class="form-group">
            <label>持续时间（秒）</label>
            <input
              v-model.number="alertForm.duration"
              type="number"
              placeholder="例如：60"
              class="form-input"
            />
            <small>指标持续满足条件多久后触发告警</small>
          </div>

          <div class="form-group">
            <label class="checkbox-label">
              <input type="checkbox" v-model="alertForm.enabled" />
              启用此规则
            </label>
          </div>
        </div>
        <div class="dialog-footer">
          <button @click="closeAlertDialog" class="cancel-btn">取消</button>
          <button @click="saveAlertRule" class="save-btn">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ECharts } from "echarts";
import * as echarts from "echarts";
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";

// 响应式数据
const loading = ref(true);
const autoRefresh = ref(false); // 默认关闭自动刷新
const refreshInterval = 10000; // 10 秒刷新一次
let refreshTimer: number | null = null;

// 图表实例
const sessionsChartRef = ref<HTMLElement | null>(null);
const qpsChartRef = ref<HTMLElement | null>(null);
const latencyChartRef = ref<HTMLElement | null>(null);
const lockChartRef = ref<HTMLElement | null>(null);

let sessionsChart: ECharts | null = null;
let qpsChart: ECharts | null = null;
let latencyChart: ECharts | null = null;
let lockChart: ECharts | null = null;

// 历史数据查询
const historyChartRef = ref<HTMLElement | null>(null);
let historyChart: ECharts | null = null;
const selectedTimeRange = ref("30m");
const selectedMetricType = ref("sessions");
const customStartTime = ref("");
const customEndTime = ref("");

// 告警规则
const showAlertDialog = ref(false);
const editingRule = ref<any>(null);
const alertForm = ref({
  name: "",
  metric: "latency",
  condition: "gt",
  threshold: 0,
  duration: 60,
  enabled: true,
});

interface AlertRule {
  id: string;
  name: string;
  metric: string;
  condition: string;
  threshold: number;
  duration: number;
  enabled: boolean;
  status: "normal" | "triggered";
  lastTriggered?: string;
  triggeredCount: number;
}

interface AlertHistoryItem {
  id: string;
  ruleId: string;
  ruleName: string;
  message: string;
  timestamp: string;
}

const alertRules = ref<AlertRule[]>([]);
const alertHistory = ref<AlertHistoryItem[]>([]);

// 指标数据
const metricsData = ref<any>(null);
const healthData = ref<any>(null);

// 历史数据（用于图表）
const historyData = ref({
  timestamps: [] as string[],
  sessions: [] as number[],
  qps: [] as number[],
  latency: [] as number[],
  lockWait: [] as number[],
});

// 当前指标
const currentMetrics = computed(() => {
  if (!metricsData.value) {
    return {
      activeSessions: 0,
      qps: 0,
      avgLatency: 0,
      lockWaitTime: 0,
      totalErrors: 0,
      recentErrors: 0,
    };
  }

  // 从 Prometheus 指标中提取数据
  const metrics = metricsData.value;

  // 活跃会话数
  const sessionsMetric = metrics.find(
    (m: any) => m.name === "agent_active_sessions",
  );
  const activeSessions = sessionsMetric?.metrics?.[0]?.value || 0;

  // 请求总数（计算 QPS）
  const requestsMetric = metrics.find(
    (m: any) => m.name === "agent_requests_total",
  );
  const totalRequests =
    requestsMetric?.metrics?.reduce(
      (sum: number, m: any) => sum + (m.value || 0),
      0,
    ) || 0;

  // 计算 QPS（简化版，基于历史数据）
  const qps =
    historyData.value.qps.length > 0
      ? historyData.value.qps[historyData.value.qps.length - 1]
      : 0;

  // 平均延迟（从直方图中计算）
  const latencyMetric = metrics.find(
    (m: any) => m.name === "agent_request_duration_seconds",
  );
  let avgLatency = 0;
  if (latencyMetric?.metrics) {
    const buckets = latencyMetric.metrics.filter((m: any) => m.labels?.le);
    if (buckets.length > 0) {
      // 简化计算：取中位数桶
      const midBucket = buckets[Math.floor(buckets.length / 2)];
      avgLatency = (parseFloat(midBucket.labels.le) || 0) * 1000; // 转换为毫秒
    }
  }

  // 锁等待时间
  const lockMetric = metrics.find(
    (m: any) => m.name === "agent_lock_wait_duration_seconds",
  );
  let lockWaitTime = 0;
  if (lockMetric?.metrics) {
    const buckets = lockMetric.metrics.filter((m: any) => m.labels?.le);
    if (buckets.length > 0) {
      const midBucket = buckets[Math.floor(buckets.length / 2)];
      lockWaitTime = (parseFloat(midBucket.labels.le) || 0) * 1000;
    }
  }

  // 错误总数
  const errorsMetric = metrics.find(
    (m: any) => m.name === "agent_errors_total",
  );
  const totalErrors =
    errorsMetric?.metrics?.reduce(
      (sum: number, m: any) => sum + (m.value || 0),
      0,
    ) || 0;

  return {
    activeSessions,
    qps,
    avgLatency,
    lockWaitTime,
    totalErrors,
    recentErrors: 0, // TODO: 需要后端支持时间范围查询
  };
});

// 健康状态
const healthStatus = computed(() => {
  if (!healthData.value) {
    return {
      postgres: { status: "unknown", text: "未知", error: null },
      vectorStore: { status: "unknown", text: "未知", error: null },
      system: { status: "unknown", text: "未知", error: null },
    };
  }

  const checks = healthData.value.checks || {};

  return {
    postgres: {
      status: checks.postgres?.healthy ? "healthy" : "unhealthy",
      text: checks.postgres?.healthy ? "正常运行" : "连接失败",
      error: checks.postgres?.error || null,
    },
    vectorStore: {
      status: checks.vectorStore?.healthy ? "healthy" : "unhealthy",
      text: checks.vectorStore?.healthy ? "正常运行" : "连接失败",
      error: checks.vectorStore?.error || null,
    },
    system: {
      status: checks.shutdownStatus?.healthy ? "healthy" : "unhealthy",
      text: checks.shutdownStatus?.healthy ? "正常运行" : "正在关闭",
      error: checks.shutdownStatus?.error || null,
    },
  };
});

// 历史数据统计
const historyStats = computed(() => {
  const data = getHistoryDataByType(selectedMetricType.value);
  if (data.length === 0) {
    return { max: 0, min: 0, avg: 0, count: 0 };
  }

  const max = Math.max(...data);
  const min = Math.min(...data);
  const avg = data.reduce((sum, val) => sum + val, 0) / data.length;

  return {
    max: formatMetricValue(max, selectedMetricType.value),
    min: formatMetricValue(min, selectedMetricType.value),
    avg: formatMetricValue(avg, selectedMetricType.value),
    count: data.length,
  };
});

/**
 * 根据指标类型获取历史数据
 */
function getHistoryDataByType(type: string): number[] {
  switch (type) {
    case "sessions":
      return historyData.value.sessions;
    case "qps":
      return historyData.value.qps;
    case "latency":
      return historyData.value.latency;
    case "lockWait":
      return historyData.value.lockWait;
    default:
      return [];
  }
}

/**
 * 格式化指标值
 */
function formatMetricValue(value: number, type: string): string {
  if (type === "latency" || type === "lockWait") {
    return `${value.toFixed(0)} ms`;
  } else if (type === "qps") {
    return value.toFixed(2);
  } else {
    return value.toFixed(0);
  }
}

/**
 * 时间范围变化处理
 */
function onTimeRangeChange() {
  if (selectedTimeRange.value !== "custom") {
    // 非自定义时间范围，直接使用当前历史数据
    updateHistoryChart();
  }
}

/**
 * 查询历史数据（自定义时间范围）
 */
async function queryHistoryData() {
  if (!customStartTime.value || !customEndTime.value) {
    alert("请选择开始时间和结束时间");
    return;
  }

  // TODO: 实现后端历史数据查询接口
  // 目前使用当前内存中的历史数据
  console.log("查询历史数据:", {
    start: customStartTime.value,
    end: customEndTime.value,
    metric: selectedMetricType.value,
  });

  updateHistoryChart();
}

/**
 * 更新历史数据图表
 */
function updateHistoryChart() {
  if (!historyChart) return;

  const data = getHistoryDataByType(selectedMetricType.value);
  const metricNames: Record<string, string> = {
    sessions: "活跃会话数",
    qps: "请求 QPS",
    latency: "平均延迟 (ms)",
    lockWait: "锁等待时间 (ms)",
  };

  historyChart.setOption({
    title: {
      text: metricNames[selectedMetricType.value] || "指标趋势",
      left: "center",
      textStyle: {
        color: "#c9d1d9",
        fontSize: 16,
      },
    },
    grid: {
      left: "10%",
      right: "5%",
      top: "15%",
      bottom: "15%",
    },
    xAxis: {
      type: "category",
      data: historyData.value.timestamps,
      axisLabel: {
        rotate: 45,
        fontSize: 10,
        color: "#8b949e",
      },
      axisLine: {
        lineStyle: {
          color: "#30363d",
        },
      },
    },
    yAxis: {
      type: "value",
      axisLabel: {
        color: "#8b949e",
      },
      axisLine: {
        lineStyle: {
          color: "#30363d",
        },
      },
      splitLine: {
        lineStyle: {
          color: "#21262d",
        },
      },
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: "#161b22",
      borderColor: "#30363d",
      textStyle: {
        color: "#c9d1d9",
      },
    },
    series: [
      {
        data: data,
        type: "line",
        smooth: true,
        areaStyle: {
          color: "rgba(88, 166, 255, 0.2)",
        },
        lineStyle: {
          color: "#58a6ff",
          width: 2,
        },
        itemStyle: {
          color: "#58a6ff",
        },
      },
    ],
  });
}

/**
 * 获取指标标签
 */
function getMetricLabel(metric: string): string {
  const labels: Record<string, string> = {
    sessions: "活跃会话数",
    qps: "请求 QPS",
    latency: "平均延迟",
    lockWait: "锁等待时间",
    errors: "错误数",
  };
  return labels[metric] || metric;
}

/**
 * 获取条件文本
 */
function getConditionText(rule: AlertRule): string {
  const conditions: Record<string, string> = {
    gt: ">",
    gte: "≥",
    lt: "<",
    lte: "≤",
    eq: "=",
  };
  const conditionSymbol = conditions[rule.condition] || rule.condition;
  const unit =
    rule.metric === "latency" || rule.metric === "lockWait" ? " ms" : "";
  return `${getMetricLabel(rule.metric)} ${conditionSymbol} ${rule.threshold}${unit}（持续 ${rule.duration}秒）`;
}

/**
 * 格式化时间
 */
function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  if (diff < 60000) {
    return "刚刚";
  } else if (diff < 3600000) {
    return `${Math.floor(diff / 60000)} 分钟前`;
  } else if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)} 小时前`;
  } else {
    return date.toLocaleString("zh-CN");
  }
}

/**
 * 关闭告警对话框
 */
function closeAlertDialog() {
  showAlertDialog.value = false;
  editingRule.value = null;
  alertForm.value = {
    name: "",
    metric: "latency",
    condition: "gt",
    threshold: 0,
    duration: 60,
    enabled: true,
  };
}

/**
 * 编辑告警规则
 */
function editAlertRule(rule: AlertRule) {
  editingRule.value = rule;
  alertForm.value = {
    name: rule.name,
    metric: rule.metric,
    condition: rule.condition,
    threshold: rule.threshold,
    duration: rule.duration,
    enabled: rule.enabled,
  };
  showAlertDialog.value = true;
}

/**
 * 保存告警规则
 */
function saveAlertRule() {
  if (!alertForm.value.name || !alertForm.value.threshold) {
    alert("请填写完整的规则信息");
    return;
  }

  if (editingRule.value) {
    // 编辑现有规则
    Object.assign(editingRule.value, alertForm.value);
  } else {
    // 添加新规则
    const newRule: AlertRule = {
      id: `rule_${Date.now()}`,
      ...alertForm.value,
      status: "normal",
      triggeredCount: 0,
    };
    alertRules.value.push(newRule);
  }

  // 保存到 localStorage
  saveAlertRulesToStorage();
  closeAlertDialog();
}

/**
 * 删除告警规则
 */
function deleteAlertRule(ruleId: string) {
  if (confirm("确定要删除这条告警规则吗？")) {
    alertRules.value = alertRules.value.filter((r) => r.id !== ruleId);
    saveAlertRulesToStorage();
  }
}

/**
 * 切换告警规则启用状态
 */
function toggleAlertRule(rule: AlertRule) {
  saveAlertRulesToStorage();
}

/**
 * 保存告警规则到 localStorage
 */
function saveAlertRulesToStorage() {
  localStorage.setItem("alertRules", JSON.stringify(alertRules.value));
}

/**
 * 从 localStorage 加载告警规则
 */
function loadAlertRulesFromStorage() {
  const stored = localStorage.getItem("alertRules");
  if (stored) {
    try {
      alertRules.value = JSON.parse(stored);
    } catch (error) {
      console.error("加载告警规则失败:", error);
    }
  }
}

/**
 * 检查告警规则
 */
function checkAlertRules() {
  const metrics = {
    sessions: currentMetrics.value.activeSessions,
    qps: currentMetrics.value.qps,
    latency: currentMetrics.value.avgLatency,
    lockWait: currentMetrics.value.lockWaitTime,
    errors: currentMetrics.value.totalErrors,
  };

  alertRules.value.forEach((rule) => {
    if (!rule.enabled) return;

    const metricValue = metrics[rule.metric as keyof typeof metrics];
    let triggered = false;

    switch (rule.condition) {
      case "gt":
        triggered = metricValue > rule.threshold;
        break;
      case "gte":
        triggered = metricValue >= rule.threshold;
        break;
      case "lt":
        triggered = metricValue < rule.threshold;
        break;
      case "lte":
        triggered = metricValue <= rule.threshold;
        break;
      case "eq":
        triggered = metricValue === rule.threshold;
        break;
    }

    if (triggered) {
      rule.triggeredCount++;

      // 简化版：立即触发告警（实际应该检查持续时间）
      if (rule.status !== "triggered") {
        rule.status = "triggered";
        rule.lastTriggered = new Date().toISOString();

        // 添加到告警历史
        const alert: AlertHistoryItem = {
          id: `alert_${Date.now()}`,
          ruleId: rule.id,
          ruleName: rule.name,
          message: `${getMetricLabel(rule.metric)} 当前值 ${metricValue.toFixed(2)}，${getConditionText(rule)}`,
          timestamp: new Date().toISOString(),
        };
        alertHistory.value.unshift(alert);

        // 只保留最近 50 条历史
        if (alertHistory.value.length > 50) {
          alertHistory.value = alertHistory.value.slice(0, 50);
        }

        // 保存到 localStorage
        saveAlertHistoryToStorage();
      }
    } else {
      rule.triggeredCount = 0;
      rule.status = "normal";
    }
  });
}

/**
 * 保存告警历史到 localStorage
 */
function saveAlertHistoryToStorage() {
  localStorage.setItem("alertHistory", JSON.stringify(alertHistory.value));
}

/**
 * 从 localStorage 加载告警历史
 */
function loadAlertHistoryFromStorage() {
  const stored = localStorage.getItem("alertHistory");
  if (stored) {
    try {
      alertHistory.value = JSON.parse(stored);
    } catch (error) {
      console.error("加载告警历史失败:", error);
    }
  }
}

/**
 * 获取指标数据
 */
async function fetchMetrics() {
  try {
    const response = await fetch("/api/metrics/json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (data.status === "success") {
      metricsData.value = data.data;
      updateHistoryData();
    }
  } catch (error: any) {
    console.error("获取指标数据失败:", error);
  }
}

/**
 * 获取健康状态
 */
async function fetchHealth() {
  try {
    const response = await fetch("/api/health/readiness");
    const data = await response.json();
    healthData.value = data;
  } catch (error: any) {
    console.error("获取健康状态失败:", error);
  }
}

/**
 * 刷新所有数据
 */
async function refreshData() {
  loading.value = true;
  try {
    await Promise.all([fetchMetrics(), fetchHealth()]);
  } finally {
    loading.value = false;
  }
}

/**
 * 更新历史数据
 */
function updateHistoryData() {
  const now = new Date();
  const timeStr = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}:${now.getSeconds().toString().padStart(2, "0")}`;

  historyData.value.timestamps.push(timeStr);
  historyData.value.sessions.push(currentMetrics.value.activeSessions);

  // 计算 QPS（基于请求总数的变化）
  const requestsMetric = metricsData.value?.find(
    (m: any) => m.name === "agent_requests_total",
  );
  const totalRequests =
    requestsMetric?.metrics?.reduce(
      (sum: number, m: any) => sum + (m.value || 0),
      0,
    ) || 0;

  if (historyData.value.qps.length > 0) {
    const lastTotal =
      historyData.value.qps[historyData.value.qps.length - 1] *
      (refreshInterval / 1000);
    const qps = Math.max(
      0,
      (totalRequests - lastTotal) / (refreshInterval / 1000),
    );
    historyData.value.qps.push(qps);
  } else {
    historyData.value.qps.push(0);
  }

  historyData.value.latency.push(currentMetrics.value.avgLatency);
  historyData.value.lockWait.push(currentMetrics.value.lockWaitTime);

  // 只保留最近 30 个数据点
  const maxPoints = 30;
  if (historyData.value.timestamps.length > maxPoints) {
    historyData.value.timestamps =
      historyData.value.timestamps.slice(-maxPoints);
    historyData.value.sessions = historyData.value.sessions.slice(-maxPoints);
    historyData.value.qps = historyData.value.qps.slice(-maxPoints);
    historyData.value.latency = historyData.value.latency.slice(-maxPoints);
    historyData.value.lockWait = historyData.value.lockWait.slice(-maxPoints);
  }

  // 更新图表
  updateCharts();

  // 检查告警规则
  checkAlertRules();
}

/**
 * 初始化图表
 */
function initCharts() {
  if (sessionsChartRef.value) {
    sessionsChart = echarts.init(sessionsChartRef.value);
  }
  if (qpsChartRef.value) {
    qpsChart = echarts.init(qpsChartRef.value);
  }
  if (latencyChartRef.value) {
    latencyChart = echarts.init(latencyChartRef.value);
  }
  if (lockChartRef.value) {
    lockChart = echarts.init(lockChartRef.value);
  }
  if (historyChartRef.value) {
    historyChart = echarts.init(historyChartRef.value);
  }

  updateCharts();
  updateHistoryChart();
}

/**
 * 更新图表数据
 */
function updateCharts() {
  const commonOption = {
    grid: {
      left: "10%",
      right: "5%",
      top: "10%",
      bottom: "15%",
    },
    xAxis: {
      type: "category",
      data: historyData.value.timestamps,
      axisLabel: {
        rotate: 45,
        fontSize: 10,
      },
    },
    yAxis: {
      type: "value",
    },
    tooltip: {
      trigger: "axis",
    },
  };

  // 活跃会话数图表
  if (sessionsChart) {
    sessionsChart.setOption({
      ...commonOption,
      series: [
        {
          data: historyData.value.sessions,
          type: "line",
          smooth: true,
          areaStyle: {
            color: "rgba(88, 166, 255, 0.2)",
          },
          lineStyle: {
            color: "#58a6ff",
          },
          itemStyle: {
            color: "#58a6ff",
          },
        },
      ],
    });
  }

  // QPS 图表
  if (qpsChart) {
    qpsChart.setOption({
      ...commonOption,
      series: [
        {
          data: historyData.value.qps,
          type: "line",
          smooth: true,
          areaStyle: {
            color: "rgba(63, 185, 80, 0.2)",
          },
          lineStyle: {
            color: "#3fb950",
          },
          itemStyle: {
            color: "#3fb950",
          },
        },
      ],
    });
  }

  // 延迟图表
  if (latencyChart) {
    latencyChart.setOption({
      ...commonOption,
      yAxis: {
        type: "value",
        name: "ms",
      },
      series: [
        {
          data: historyData.value.latency,
          type: "line",
          smooth: true,
          areaStyle: {
            color: "rgba(210, 153, 34, 0.2)",
          },
          lineStyle: {
            color: "#d29922",
          },
          itemStyle: {
            color: "#d29922",
          },
        },
      ],
    });
  }

  // 锁等待时间图表
  if (lockChart) {
    lockChart.setOption({
      ...commonOption,
      yAxis: {
        type: "value",
        name: "ms",
      },
      series: [
        {
          data: historyData.value.lockWait,
          type: "line",
          smooth: true,
          areaStyle: {
            color: "rgba(248, 81, 73, 0.2)",
          },
          lineStyle: {
            color: "#f85149",
          },
          itemStyle: {
            color: "#f85149",
          },
        },
      ],
    });
  }
}

/**
 * 启动自动刷新
 */
function startAutoRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
  }
  if (autoRefresh.value) {
    refreshTimer = window.setInterval(() => {
      refreshData();
    }, refreshInterval);
  }
}

/**
 * 停止自动刷新
 */
function stopAutoRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

// 监听自动刷新开关
import { watch } from "vue";
watch(autoRefresh, (newValue) => {
  if (newValue) {
    startAutoRefresh();
  } else {
    stopAutoRefresh();
  }
});

// 监听指标类型变化
watch(selectedMetricType, () => {
  updateHistoryChart();
});

// 生命周期钩子
onMounted(async () => {
  // 加载告警规则和历史
  loadAlertRulesFromStorage();
  loadAlertHistoryFromStorage();

  await refreshData();
  await nextTick();
  initCharts();
  // 不再自动启动定时刷新，改为手动刷新
  // startAutoRefresh();

  // 监听窗口大小变化，调整图表大小
  window.addEventListener("resize", () => {
    sessionsChart?.resize();
    qpsChart?.resize();
    latencyChart?.resize();
    lockChart?.resize();
    historyChart?.resize();
  });
});

onUnmounted(() => {
  stopAutoRefresh();

  // 销毁图表实例
  sessionsChart?.dispose();
  qpsChart?.dispose();
  latencyChart?.dispose();
  lockChart?.dispose();
  historyChart?.dispose();
});
</script>

<style scoped>
.monitoring-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  color: var(--text-primary);
  overflow: hidden;
}

.header {
  padding: 1.5rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header h1 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
  color: var(--text-primary);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.refresh-btn {
  padding: 0.5rem 1rem;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 500;
  transition: all 0.2s;
}

.refresh-btn:hover:not(:disabled) {
  background: #4a8fd8;
  transform: translateY(-1px);
}

.refresh-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.auto-refresh label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.auto-refresh input[type="checkbox"] {
  cursor: pointer;
}

.content {
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.section-title {
  font-size: 1.2rem;
  font-weight: 600;
  margin: 0 0 1rem 0;
  color: var(--text-primary);
}

/* 健康状态卡片 */
.health-section {
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.health-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1rem;
}

.health-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem;
  background: var(--bg-primary);
  border-radius: 6px;
  border: 2px solid var(--border);
  transition: all 0.2s;
}

.health-card.healthy {
  border-color: var(--accent-green);
}

.health-card.unhealthy {
  border-color: var(--accent-red);
}

.health-card.unknown {
  border-color: var(--text-secondary);
}

.card-icon {
  font-size: 2rem;
}

.card-content h3 {
  margin: 0 0 0.5rem 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.status-text {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 500;
}

.health-card.healthy .status-text {
  color: var(--accent-green);
}

.health-card.unhealthy .status-text {
  color: var(--accent-red);
}

.health-card.unknown .status-text {
  color: var(--text-secondary);
}

.status-detail {
  margin: 0.25rem 0 0 0;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

/* 指标图表 */
.metrics-section {
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 1rem;
}

.metric-card {
  background: var(--bg-primary);
  padding: 1rem;
  border-radius: 6px;
  border: 1px solid var(--border);
}

.metric-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.metric-header h3 {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.metric-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--accent-blue);
}

.chart-container {
  width: 100%;
  height: 200px;
}

/* 错误统计 */
.errors-section {
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.error-stats {
  display: flex;
  gap: 2rem;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.stat-label {
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.stat-value.error {
  color: var(--accent-red);
}

/* 加载状态 */
.loading-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  color: var(--text-secondary);
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 4px solid var(--border);
  border-top-color: var(--accent-blue);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 响应式设计 */
@media (max-width: 768px) {
  .header {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }

  .health-cards,
  .metrics-grid {
    grid-template-columns: 1fr;
  }

  .error-stats {
    flex-direction: column;
    gap: 1rem;
  }
}

/* 历史数据查询 */
.history-section {
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.history-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 1.5rem;
  align-items: flex-start;
}

.time-range-selector,
.metric-selector {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.time-range-selector label,
.metric-selector label {
  font-size: 0.9rem;
  color: var(--text-secondary);
  white-space: nowrap;
}

.time-range-selector select,
.metric-selector select {
  padding: 0.5rem;
  background: var(--bg-primary);
  color: var(--text-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.9rem;
  cursor: pointer;
}

.custom-time-range {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  width: 100%;
}

.time-input {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.time-input label {
  font-size: 0.9rem;
  color: var(--text-secondary);
  white-space: nowrap;
}

.time-input input[type="datetime-local"] {
  padding: 0.5rem;
  background: var(--bg-primary);
  color: var(--text-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.9rem;
}

.query-btn {
  padding: 0.5rem 1rem;
  background: var(--accent-green);
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 500;
  transition: all 0.2s;
}

.query-btn:hover {
  background: #2ea043;
  transform: translateY(-1px);
}

.history-chart-container {
  background: var(--bg-primary);
  padding: 1rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  margin-bottom: 1rem;
}

.history-chart {
  width: 100%;
  height: 400px;
}

.history-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1rem;
}

.history-stats .stat-card {
  background: var(--bg-primary);
  padding: 1rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  text-align: center;
}

.history-stats .stat-label {
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
  display: block;
}

.history-stats .stat-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--accent-blue);
}

/* 告警规则配置 */
.alert-section {
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.add-alert-btn {
  padding: 0.5rem 1rem;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 500;
  transition: all 0.2s;
}

.add-alert-btn:hover {
  background: #4a8fd8;
  transform: translateY(-1px);
}

.alert-rules-list {
  margin-bottom: 2rem;
}

.alert-rules {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.alert-rule-card {
  background: var(--bg-primary);
  padding: 1.25rem;
  border-radius: 6px;
  border: 2px solid var(--border);
  transition: all 0.2s;
}

.alert-rule-card.disabled {
  opacity: 0.6;
}

.rule-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.rule-info h3 {
  margin: 0 0 0.25rem 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.rule-metric {
  font-size: 0.85rem;
  color: var(--text-secondary);
  background: var(--bg-tertiary);
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
}

.rule-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.toggle-switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #30363d;
  transition: 0.3s;
  border-radius: 24px;
}

.slider:before {
  position: absolute;
  content: "";
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  transition: 0.3s;
  border-radius: 50%;
}

input:checked + .slider {
  background-color: var(--accent-green);
}

input:checked + .slider:before {
  transform: translateX(20px);
}

.edit-btn,
.delete-btn {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 1.1rem;
  padding: 0.25rem;
  transition: transform 0.2s;
}

.edit-btn:hover,
.delete-btn:hover {
  transform: scale(1.2);
}

.rule-details {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.9rem;
}

.rule-condition,
.rule-status,
.rule-last-triggered {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.rule-details .label {
  color: var(--text-secondary);
  font-weight: 500;
}

.rule-details .value {
  color: var(--text-primary);
}

.status-badge {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.85rem;
  font-weight: 500;
}

.status-badge.normal {
  background: rgba(63, 185, 80, 0.15);
  color: var(--accent-green);
}

.status-badge.triggered {
  background: rgba(248, 81, 73, 0.15);
  color: var(--accent-red);
}

/* 告警历史 */
.alert-history {
  margin-top: 2rem;
  padding-top: 2rem;
  border-top: 1px solid var(--border);
}

.alert-history h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-height: 300px;
  overflow-y: auto;
}

.history-item {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  background: var(--bg-primary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.history-icon {
  font-size: 1.5rem;
}

.history-content {
  flex: 1;
}

.history-title {
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.history-message {
  font-size: 0.9rem;
  color: var(--text-secondary);
  margin-bottom: 0.25rem;
}

.history-time {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

/* 对话框 */
.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.dialog {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  width: 90%;
  max-width: 500px;
  max-height: 90vh;
  overflow-y: auto;
}

.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.dialog-header h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
}

.close-btn {
  background: none;
  border: none;
  font-size: 1.5rem;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 0;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: all 0.2s;
}

.close-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.dialog-body {
  padding: 1.5rem;
}

.form-group {
  margin-bottom: 1.25rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-primary);
}

.form-group small {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.form-input,
.form-select {
  width: 100%;
  padding: 0.75rem;
  background: var(--bg-primary);
  color: var(--text-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.9rem;
  transition: border-color 0.2s;
}

.form-input:focus,
.form-select:focus {
  outline: none;
  border-color: var(--accent-blue);
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-weight: normal !important;
}

.checkbox-label input[type="checkbox"] {
  cursor: pointer;
  width: 18px;
  height: 18px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 1rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

.cancel-btn,
.save-btn {
  padding: 0.75rem 1.5rem;
  border: none;
  border-radius: 4px;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.cancel-btn {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.cancel-btn:hover {
  background: var(--border);
}

.save-btn {
  background: var(--accent-blue);
  color: white;
}

.save-btn:hover {
  background: #4a8fd8;
  transform: translateY(-1px);
}
</style>
