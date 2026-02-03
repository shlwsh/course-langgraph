<template>
  <div class="trace-logs-view">
    <!-- 顶部功能栏 -->
    <div class="top-toolbar">
      <div class="toolbar-left">
        <h1 class="page-title">
          <Activity :size="24" />
          追踪日志
        </h1>
        <span class="log-count">{{ pagination.total }} 条记录</span>
      </div>
      
      <div class="toolbar-actions">
        <button @click="loadLogs" class="btn-action">
          <RefreshCw :size="18" />
          <span>刷新</span>
        </button>
        
        <button @click="showFilterDialog = true" class="btn-action">
          <Filter :size="18" />
          <span>过滤</span>
        </button>
        
        <button @click="clearOldLogs" class="btn-action btn-danger">
          <Trash2 :size="18" />
          <span>清理日志</span>
        </button>
      </div>
    </div>

    <!-- 统计信息卡片 -->
    <div class="stats-cards">
      <div class="stat-card">
        <div class="stat-icon">
          <Activity :size="24" />
        </div>
        <div class="stat-content">
          <div class="stat-value">{{ stats.totalRuns }}</div>
          <div class="stat-label">总运行次数</div>
        </div>
      </div>
      
      <div class="stat-card">
        <div class="stat-icon">
          <Zap :size="24" />
        </div>
        <div class="stat-content">
          <div class="stat-value">{{ stats.totalTokens.toLocaleString() }}</div>
          <div class="stat-label">Token 使用量</div>
        </div>
      </div>
      
      <div class="stat-card">
        <div class="stat-icon">
          <AlertCircle :size="24" />
        </div>
        <div class="stat-content">
          <div class="stat-value">{{ stats.totalErrors }}</div>
          <div class="stat-label">错误次数</div>
        </div>
      </div>
      
      <div class="stat-card">
        <div class="stat-icon">
          <Clock :size="24" />
        </div>
        <div class="stat-content">
          <div class="stat-value">{{ stats.avgLatency.toFixed(0) }} ms</div>
          <div class="stat-label">平均延迟</div>
        </div>
      </div>
    </div>

    <!-- 搜索和过滤栏 -->
    <div class="search-bar">
      <div class="search-input-wrapper">
        <Search :size="18" />
        <input 
          v-model="searchQuery" 
          type="text" 
          placeholder="搜索 run_id..." 
          class="search-input"
          @keyup.enter="applySearch"
        />
      </div>
      
      <div class="filter-tags" v-if="hasActiveFilters">
        <span v-if="filters.type" class="filter-tag">
          类型: {{ filters.type }}
          <X :size="14" @click="clearFilter('type')" />
        </span>
        <span v-if="filters.startTime" class="filter-tag">
          开始: {{ formatDate(filters.startTime) }}
          <X :size="14" @click="clearFilter('startTime')" />
        </span>
        <span v-if="filters.endTime" class="filter-tag">
          结束: {{ formatDate(filters.endTime) }}
          <X :size="14" @click="clearFilter('endTime')" />
        </span>
        <button @click="clearAllFilters" class="clear-all-btn">清除所有</button>
      </div>
    </div>

    <!-- 日志列表 -->
    <div class="logs-container">
      <div v-if="loading" class="loading-state">
        <Loader :size="32" class="spinner" />
        <p>加载中...</p>
      </div>

      <div v-else-if="logs.length === 0" class="empty-state">
        <FileSearch :size="48" />
        <p>{{ hasActiveFilters ? '未找到匹配的日志' : '暂无日志记录' }}</p>
        <p class="empty-hint">{{ hasActiveFilters ? '尝试调整过滤条件' : '系统运行后将显示追踪日志' }}</p>
      </div>

      <div v-else class="logs-table-wrapper">
        <table class="logs-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>类型</th>
              <th>名称</th>
              <th>Run ID</th>
              <th>耗时</th>
              <th>Token</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="log in logs" :key="log.id">
              <tr 
                :class="{ 'error-row': log.type === 'error', 'expanded-row': expandedLogId === log.id }"
              >
                <td>{{ formatDateTime(log.timestamp) }}</td>
                <td>
                  <span :class="['type-badge', `type-${log.type}`]">
                    {{ log.type }}
                  </span>
                </td>
                <td>{{ log.name || '-' }}</td>
                <td>
                  <code class="run-id">{{ log.run_id.substring(0, 8) }}...</code>
                </td>
                <td>{{ log.duration ? `${log.duration} ms` : '-' }}</td>
                <td>{{ formatTokenUsage(log.token_usage) }}</td>
                <td>
                  <button 
                    @click="toggleLogDetails(log.id)" 
                    class="btn-icon"
                    :title="expandedLogId === log.id ? '收起' : '展开'"
                  >
                    <ChevronDown v-if="expandedLogId !== log.id" :size="16" />
                    <ChevronUp v-else :size="16" />
                  </button>
                </td>
              </tr>
              <tr v-if="expandedLogId === log.id" class="details-row">
                <td colspan="7">
                  <div class="log-details">
                    <!-- 可视化区域 -->
                    <div class="details-section visualization-section">
                      <h4>执行流程可视化</h4>
                      <div class="visualization-container">
                        <!-- 时间线视图 -->
                        <div class="timeline-view">
                          <div class="timeline-header">
                            <span class="timeline-title">执行时间线</span>
                            <span class="timeline-duration">总耗时: {{ log.duration || 0 }} ms</span>
                          </div>
                          <div class="timeline-bar">
                            <div 
                              class="timeline-segment"
                              :class="`segment-${log.type}`"
                              :style="{ width: '100%' }"
                            >
                              <span class="segment-label">{{ log.name || log.type }}</span>
                              <span class="segment-time">{{ log.duration || 0 }} ms</span>
                            </div>
                          </div>
                        </div>

                        <!-- 流程图视图 -->
                        <div class="flow-chart" v-if="log.parent_run_id || hasChildEvents(log.run_id)">
                          <div class="flow-node" :class="`node-${log.type}`">
                            <div class="node-icon">
                              <Activity :size="16" />
                            </div>
                            <div class="node-content">
                              <div class="node-name">{{ log.name || log.type }}</div>
                              <div class="node-meta">
                                <span class="node-duration">{{ log.duration || 0 }} ms</span>
                                <span v-if="log.token_usage" class="node-tokens">
                                  {{ log.token_usage.totalTokens || 0 }} tokens
                                </span>
                              </div>
                            </div>
                            <div class="node-status" :class="log.error ? 'status-error' : 'status-success'">
                              <AlertCircle v-if="log.error" :size="16" />
                              <CheckCircle v-else :size="16" />
                            </div>
                          </div>
                        </div>

                        <!-- 事件流视图 -->
                        <div class="event-flow">
                          <div class="event-item">
                            <div class="event-marker" :class="`marker-${log.type}`"></div>
                            <div class="event-line"></div>
                            <div class="event-content">
                              <div class="event-header">
                                <span class="event-type">{{ log.type }}</span>
                                <span class="event-time">{{ formatDateTime(log.timestamp) }}</span>
                              </div>
                              <div class="event-name">{{ log.name || '未命名事件' }}</div>
                              <div class="event-stats">
                                <span v-if="log.duration" class="stat-item">
                                  <Clock :size="14" />
                                  {{ log.duration }} ms
                                </span>
                                <span v-if="log.token_usage" class="stat-item">
                                  <Zap :size="14" />
                                  {{ log.token_usage.totalTokens || 0 }} tokens
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div class="details-section">
                      <h4>基本信息</h4>
                      <div class="details-grid">
                        <div class="detail-item">
                          <span class="detail-label">完整 Run ID:</span>
                          <code class="detail-value">{{ log.run_id }}</code>
                        </div>
                        <div class="detail-item" v-if="log.parent_run_id">
                          <span class="detail-label">父 Run ID:</span>
                          <code class="detail-value">{{ log.parent_run_id }}</code>
                        </div>
                        <div class="detail-item">
                          <span class="detail-label">时间戳:</span>
                          <span class="detail-value">{{ log.timestamp }}</span>
                        </div>
                      </div>
                    </div>

                    <div class="details-section" v-if="log.input">
                      <h4>输入 (Input)</h4>
                      <pre class="json-content">{{ formatJSON(log.input) }}</pre>
                    </div>

                    <div class="details-section" v-if="log.output">
                      <h4>输出 (Output)</h4>
                      <pre class="json-content">{{ formatJSON(log.output) }}</pre>
                    </div>

                    <div class="details-section" v-if="log.token_usage">
                      <h4>Token 使用详情</h4>
                      <div class="details-grid">
                        <div class="detail-item">
                          <span class="detail-label">Prompt Tokens:</span>
                          <span class="detail-value">{{ log.token_usage.promptTokens || 0 }}</span>
                        </div>
                        <div class="detail-item">
                          <span class="detail-label">Completion Tokens:</span>
                          <span class="detail-value">{{ log.token_usage.completionTokens || 0 }}</span>
                        </div>
                        <div class="detail-item">
                          <span class="detail-label">Total Tokens:</span>
                          <span class="detail-value">{{ log.token_usage.totalTokens || 0 }}</span>
                        </div>
                      </div>
                    </div>

                    <div class="details-section" v-if="log.error">
                      <h4>错误信息</h4>
                      <pre class="error-content">{{ log.error }}</pre>
                    </div>

                    <div class="details-section" v-if="log.metadata">
                      <h4>元数据</h4>
                      <pre class="json-content">{{ formatJSON(log.metadata) }}</pre>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <!-- 分页 -->
      <div v-if="logs.length > 0" class="pagination">
        <button 
          @click="goToPage(pagination.page - 1)" 
          :disabled="pagination.page === 1"
          class="pagination-btn"
        >
          <ChevronLeft :size="16" />
          上一页
        </button>
        
        <span class="pagination-info">
          第 {{ pagination.page }} / {{ pagination.totalPages }} 页
          (共 {{ pagination.total }} 条)
        </span>
        
        <button 
          @click="goToPage(pagination.page + 1)" 
          :disabled="pagination.page >= pagination.totalPages"
          class="pagination-btn"
        >
          下一页
          <ChevronRight :size="16" />
        </button>
      </div>
    </div>

    <!-- 过滤对话框 -->
    <transition name="dialog-fade">
      <div v-if="showFilterDialog" class="dialog-overlay" @click="closeFilterDialog">
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h2>
              <Filter :size="24" />
              过滤条件
            </h2>
            <button @click="closeFilterDialog" class="dialog-close">
              <X :size="20" />
            </button>
          </div>

          <div class="dialog-body">
            <div class="form-group">
              <label>事件类型</label>
              <select v-model="filterForm.type" class="form-select">
                <option value="">全部类型</option>
                <option value="graph_start">graph_start</option>
                <option value="graph_end">graph_end</option>
                <option value="llm_start">llm_start</option>
                <option value="llm_end">llm_end</option>
                <option value="tool_start">tool_start</option>
                <option value="tool_end">tool_end</option>
                <option value="error">error</option>
              </select>
            </div>

            <div class="form-group">
              <label>开始时间</label>
              <input 
                v-model="filterForm.startTime" 
                type="datetime-local" 
                class="form-input"
              />
            </div>

            <div class="form-group">
              <label>结束时间</label>
              <input 
                v-model="filterForm.endTime" 
                type="datetime-local" 
                class="form-input"
              />
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="closeFilterDialog" class="btn-secondary">取消</button>
            <button @click="applyFilters" class="btn-primary">
              <Filter :size="18" />
              <span>应用过滤</span>
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- 清理日志对话框 -->
    <transition name="dialog-fade">
      <div v-if="showClearDialog" class="dialog-overlay" @click="closeClearDialog">
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h2>
              <Trash2 :size="24" />
              清理过期日志
            </h2>
            <button @click="closeClearDialog" class="dialog-close">
              <X :size="20" />
            </button>
          </div>

          <div class="dialog-body">
            <p>清理多少天前的日志？</p>
            <div class="form-group">
              <label>保留天数</label>
              <input 
                v-model.number="clearDays" 
                type="number" 
                min="1"
                max="365"
                class="form-input"
              />
              <p class="form-hint">将删除 {{ clearDays }} 天前的所有日志记录</p>
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="closeClearDialog" class="btn-secondary">取消</button>
            <button @click="executeClear" :disabled="clearing" class="btn-danger">
              <Trash2 :size="18" />
              <span>{{ clearing ? '清理中...' : '确认清理' }}</span>
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>


<script setup lang="ts">
import {
  Activity,
  AlertCircle,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileSearch,
  Filter,
  Loader,
  RefreshCw,
  Search,
  Trash2,
  X,
  Zap
} from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { API_BASE } from '../config/api';

/**
 * 追踪日志接口
 */
interface TraceLog {
  id: string;
  run_id: string;
  parent_run_id: string | null;
  type: string;
  timestamp: string;
  duration: number | null;
  name: string | null;
  input: any;
  output: any;
  token_usage: TokenUsage | null;
  error: string | null;
  metadata: any;
  created_at: string;
}

/**
 * Token 使用量接口
 */
interface TokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

/**
 * 统计信息接口
 */
interface Stats {
  totalRuns: number;
  totalTokens: number;
  totalErrors: number;
  avgLatency: number;
}

/**
 * 分页信息接口
 */
interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/**
 * 过滤条件接口
 */
interface Filters {
  runId?: string;
  type?: string;
  startTime?: string;
  endTime?: string;
}

// 响应式数据
const logs = ref<TraceLog[]>([]);
const loading = ref(false);
const searchQuery = ref('');
const expandedLogId = ref<string | null>(null);
const showFilterDialog = ref(false);
const showClearDialog = ref(false);
const clearing = ref(false);
const clearDays = ref(30);

// 统计信息
const stats = ref<Stats>({
  totalRuns: 0,
  totalTokens: 0,
  totalErrors: 0,
  avgLatency: 0
});

// 分页信息
const pagination = ref<Pagination>({
  page: 1,
  pageSize: 20,
  total: 0,
  totalPages: 0
});

// 过滤条件
const filters = ref<Filters>({});
const filterForm = ref<Filters>({});

// 计算是否有活跃的过滤条件
const hasActiveFilters = computed(() => {
  return !!(filters.value.type || filters.value.startTime || filters.value.endTime || searchQuery.value);
});

// 组件挂载时加载数据
onMounted(() => {
  loadLogs();
  loadStats();
});

/**
 * 加载日志列表
 */
async function loadLogs() {
  loading.value = true;
  try {
    const params = new URLSearchParams({
      page: pagination.value.page.toString(),
      page_size: pagination.value.pageSize.toString()
    });

    // 添加过滤条件
    if (searchQuery.value) {
      params.append('run_id', searchQuery.value);
    }
    if (filters.value.type) {
      params.append('type', filters.value.type);
    }
    if (filters.value.startTime) {
      params.append('start_time', filters.value.startTime);
    }
    if (filters.value.endTime) {
      params.append('end_time', filters.value.endTime);
    }

    const response = await fetch(`${API_BASE}/logs/traces?${params}`);
    const data = await response.json();

    if (data.success) {
      logs.value = data.data.items;
      pagination.value = data.data.pagination;
    } else {
      alert('加载日志失败: ' + data.error);
    }
  } catch (error) {
    console.error('加载日志失败:', error);
    alert('加载日志失败');
  } finally {
    loading.value = false;
  }
}

/**
 * 加载统计信息
 */
async function loadStats() {
  try {
    const params = new URLSearchParams();
    
    if (filters.value.startTime) {
      params.append('start_time', filters.value.startTime);
    }
    if (filters.value.endTime) {
      params.append('end_time', filters.value.endTime);
    }

    const response = await fetch(`${API_BASE}/logs/stats?${params}`);
    const data = await response.json();

    if (data.success) {
      stats.value = {
        totalRuns: data.data.total_runs,
        totalTokens: data.data.total_tokens,
        totalErrors: data.data.total_errors,
        avgLatency: data.data.avg_latency
      };
    }
  } catch (error) {
    console.error('加载统计信息失败:', error);
  }
}

/**
 * 应用搜索
 */
function applySearch() {
  pagination.value.page = 1;
  loadLogs();
}

/**
 * 应用过滤条件
 */
function applyFilters() {
  filters.value = { ...filterForm.value };
  pagination.value.page = 1;
  closeFilterDialog();
  loadLogs();
  loadStats();
}

/**
 * 清除单个过滤条件
 */
function clearFilter(key: keyof Filters) {
  filters.value[key] = undefined;
  filterForm.value[key] = undefined;
  pagination.value.page = 1;
  loadLogs();
  loadStats();
}

/**
 * 清除所有过滤条件
 */
function clearAllFilters() {
  filters.value = {};
  filterForm.value = {};
  searchQuery.value = '';
  pagination.value.page = 1;
  loadLogs();
  loadStats();
}

/**
 * 切换日志详情展开/收起
 */
function toggleLogDetails(logId: string) {
  expandedLogId.value = expandedLogId.value === logId ? null : logId;
}

/**
 * 跳转到指定页
 */
function goToPage(page: number) {
  if (page < 1 || page > pagination.value.totalPages) return;
  pagination.value.page = page;
  loadLogs();
}

/**
 * 清理过期日志
 */
function clearOldLogs() {
  showClearDialog.value = true;
}

/**
 * 执行清理
 */
async function executeClear() {
  if (!confirm(`确定要删除 ${clearDays.value} 天前的所有日志吗？此操作不可恢复。`)) {
    return;
  }

  clearing.value = true;
  try {
    const response = await fetch(`${API_BASE}/logs/traces?days=${clearDays.value}`, {
      method: 'DELETE'
    });
    const data = await response.json();

    if (data.success) {
      alert(`成功清理了 ${data.data.deleted_count} 条日志`);
      closeClearDialog();
      loadLogs();
      loadStats();
    } else {
      alert('清理失败: ' + data.error);
    }
  } catch (error) {
    console.error('清理日志失败:', error);
    alert('清理日志失败');
  } finally {
    clearing.value = false;
  }
}

/**
 * 关闭过滤对话框
 */
function closeFilterDialog() {
  showFilterDialog.value = false;
}

/**
 * 关闭清理对话框
 */
function closeClearDialog() {
  showClearDialog.value = false;
}

/**
 * 格式化日期时间
 */
function formatDateTime(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

/**
 * 格式化日期
 */
function formatDate(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * 格式化 Token 使用量
 */
function formatTokenUsage(usage: TokenUsage | null): string {
  if (!usage || !usage.totalTokens) return '-';
  return usage.totalTokens.toLocaleString();
}

/**
 * 格式化 JSON
 */
function formatJSON(obj: any): string {
  if (!obj) return '';
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return String(obj);
  }
}

/**
 * 检查是否有子事件
 */
function hasChildEvents(runId: string): boolean {
  return logs.value.some(log => log.parent_run_id === runId);
}
</script>


<style scoped>
.trace-logs-view {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  overflow: hidden;
}

/* 顶部功能栏 */
.top-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem 2rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-secondary);
  gap: 1rem;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.page-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1.5rem;
  color: var(--text-primary);
}

.log-count {
  padding: 0.25rem 0.75rem;
  background: var(--accent-blue);
  color: white;
  border-radius: 12px;
  font-size: 0.875rem;
  font-weight: 600;
}

.toolbar-actions {
  display: flex;
  align-items: center;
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
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.btn-action.btn-danger {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.btn-action.btn-danger:hover {
  background: rgba(239, 68, 68, 0.2);
  border-color: #ef4444;
}

/* 统计卡片 */
.stats-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1.5rem;
  padding: 1.5rem 2rem;
  background: var(--bg-secondary);
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 12px;
  transition: all 0.2s;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.stat-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  background: var(--accent-blue);
  color: white;
  border-radius: 12px;
}

.stat-content {
  flex: 1;
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.stat-label {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

/* 搜索栏 */
.search-bar {
  padding: 1rem 2rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}

.search-input-wrapper {
  position: relative;
  max-width: 500px;
  margin-bottom: 0.75rem;
}

.search-input-wrapper svg {
  position: absolute;
  left: 1rem;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-secondary);
}

.search-input {
  width: 100%;
  padding: 0.75rem 1rem 0.75rem 3rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  color: var(--text-primary);
  transition: all 0.2s;
}

.search-input:focus {
  outline: none;
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

/* 过滤标签 */
.filter-tags {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.filter-tag {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.75rem;
  background: var(--accent-blue);
  color: white;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
}

.filter-tag svg {
  cursor: pointer;
  opacity: 0.8;
  transition: opacity 0.2s;
}

.filter-tag svg:hover {
  opacity: 1;
}

.clear-all-btn {
  padding: 0.375rem 0.75rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.clear-all-btn:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

/* 日志容器 */
.logs-container {
  flex: 1;
  padding: 1.5rem 2rem;
  overflow-y: auto;
}

.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.empty-hint {
  margin-top: 0.5rem;
  font-size: 0.875rem;
  color: var(--text-tertiary);
}

/* 日志表格 */
.logs-table-wrapper {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}

.logs-table {
  width: 100%;
  border-collapse: collapse;
}

.logs-table thead {
  background: var(--bg-tertiary);
}

.logs-table th {
  padding: 1rem;
  text-align: left;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  border-bottom: 1px solid var(--border);
}

.logs-table tbody tr {
  border-bottom: 1px solid var(--border);
  transition: background 0.2s;
}

.logs-table tbody tr:hover {
  background: var(--bg-primary);
}

.logs-table tbody tr.error-row {
  background: rgba(239, 68, 68, 0.05);
}

.logs-table tbody tr.expanded-row {
  background: var(--bg-primary);
}

.logs-table td {
  padding: 1rem;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.type-badge {
  display: inline-block;
  padding: 0.25rem 0.625rem;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
}

.type-graph_start {
  background: rgba(34, 197, 94, 0.1);
  color: #22c55e;
}

.type-graph_end {
  background: rgba(59, 130, 246, 0.1);
  color: #3b82f6;
}

.type-llm_start {
  background: rgba(168, 85, 247, 0.1);
  color: #a855f7;
}

.type-llm_end {
  background: rgba(139, 92, 246, 0.1);
  color: #8b5cf6;
}

.type-tool_start {
  background: rgba(251, 146, 60, 0.1);
  color: #fb923c;
}

.type-tool_end {
  background: rgba(245, 158, 11, 0.1);
  color: #f59e0b;
}

.type-error {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.run-id {
  font-family: monospace;
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
}

.btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.btn-icon:hover {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

/* 日志详情 */
.details-row {
  background: var(--bg-primary) !important;
}

.details-row:hover {
  background: var(--bg-primary) !important;
}

.log-details {
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* 可视化区域 */
.visualization-section {
  background: linear-gradient(135deg, var(--bg-secondary) 0%, var(--bg-tertiary) 100%);
}

.visualization-container {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* 时间线视图 */
.timeline-view {
  background: var(--bg-primary);
  border-radius: 8px;
  padding: 1rem;
}

.timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.timeline-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.timeline-duration {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--accent-blue);
  padding: 0.25rem 0.75rem;
  background: rgba(59, 130, 246, 0.1);
  border-radius: 12px;
}

.timeline-bar {
  position: relative;
  height: 48px;
  background: var(--bg-tertiary);
  border-radius: 8px;
  overflow: hidden;
}

.timeline-segment {
  position: relative;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1rem;
  transition: all 0.3s;
}

.timeline-segment:hover {
  filter: brightness(1.1);
}

.segment-graph_start,
.segment-graph_end {
  background: linear-gradient(90deg, #22c55e 0%, #16a34a 100%);
}

.segment-llm_start,
.segment-llm_end {
  background: linear-gradient(90deg, #a855f7 0%, #9333ea 100%);
}

.segment-tool_start,
.segment-tool_end {
  background: linear-gradient(90deg, #fb923c 0%, #f97316 100%);
}

.segment-error {
  background: linear-gradient(90deg, #ef4444 0%, #dc2626 100%);
}

.segment-label,
.segment-time {
  font-size: 0.875rem;
  font-weight: 600;
  color: white;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

/* 流程图视图 */
.flow-chart {
  display: flex;
  justify-content: center;
  padding: 1rem;
  background: var(--bg-primary);
  border-radius: 8px;
}

.flow-node {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.5rem;
  background: var(--bg-secondary);
  border: 2px solid var(--border);
  border-radius: 12px;
  min-width: 300px;
  transition: all 0.3s;
}

.flow-node:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
}

.node-graph_start,
.node-graph_end {
  border-color: #22c55e;
}

.node-llm_start,
.node-llm_end {
  border-color: #a855f7;
}

.node-tool_start,
.node-tool_end {
  border-color: #fb923c;
}

.node-error {
  border-color: #ef4444;
}

.node-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: var(--accent-blue);
  color: white;
  border-radius: 10px;
}

.node-content {
  flex: 1;
}

.node-name {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.node-meta {
  display: flex;
  gap: 0.75rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.node-duration,
.node-tokens {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.node-status {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
}

.status-success {
  background: rgba(34, 197, 94, 0.1);
  color: #22c55e;
}

.status-error {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

/* 事件流视图 */
.event-flow {
  background: var(--bg-primary);
  border-radius: 8px;
  padding: 1rem;
}

.event-item {
  display: flex;
  gap: 1rem;
  position: relative;
}

.event-marker {
  position: relative;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: 0.25rem;
  z-index: 2;
}

.marker-graph_start,
.marker-graph_end {
  background: #22c55e;
  box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.2);
}

.marker-llm_start,
.marker-llm_end {
  background: #a855f7;
  box-shadow: 0 0 0 4px rgba(168, 85, 247, 0.2);
}

.marker-tool_start,
.marker-tool_end {
  background: #fb923c;
  box-shadow: 0 0 0 4px rgba(251, 146, 60, 0.2);
}

.marker-error {
  background: #ef4444;
  box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.2);
}

.event-line {
  position: absolute;
  left: 7px;
  top: 20px;
  bottom: -20px;
  width: 2px;
  background: var(--border);
  z-index: 1;
}

.event-content {
  flex: 1;
  padding-bottom: 1.5rem;
}

.event-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.event-type {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--accent-blue);
}

.event-time {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.event-name {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
}

.event-stats {
  display: flex;
  gap: 1rem;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.details-section {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1rem;
}

.details-section h4 {
  margin: 0 0 1rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.details-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1rem;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.detail-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  font-weight: 600;
}

.detail-value {
  font-size: 0.875rem;
  color: var(--text-primary);
  word-break: break-all;
}

.json-content,
.error-content {
  margin: 0;
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-family: monospace;
  font-size: 0.75rem;
  color: var(--text-primary);
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.error-content {
  background: rgba(239, 68, 68, 0.05);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

/* 分页 */
.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
}

.pagination-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.pagination-btn:hover:not(:disabled) {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.pagination-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pagination-info {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

/* 对话框样式 */
.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
}

.dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  width: 100%;
  max-width: 600px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.dialog-header h2 {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
  font-size: 1.25rem;
  color: var(--text-primary);
}

.dialog-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.dialog-close:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.dialog-body {
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

/* 表单样式 */
.form-group {
  margin-bottom: 1.5rem;
}

.form-group:last-child {
  margin-bottom: 0;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.form-input,
.form-select {
  width: 100%;
  padding: 0.75rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  color: var(--text-primary);
  transition: all 0.2s;
}

.form-input:focus,
.form-select:focus {
  outline: none;
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-hint {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.btn-secondary,
.btn-primary,
.btn-danger {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.btn-secondary:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-primary:hover {
  background: #4a8fd9;
  border-color: #4a8fd9;
}

.btn-danger {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.btn-danger:hover {
  background: rgba(239, 68, 68, 0.2);
  border-color: #ef4444;
}

.btn-secondary:disabled,
.btn-primary:disabled,
.btn-danger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 对话框动画 */
.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.2s;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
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
