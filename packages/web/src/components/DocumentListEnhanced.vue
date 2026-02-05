<template>
  <div class="document-list-enhanced">
    <!-- 过滤器栏 -->
    <div class="filter-bar">
      <div class="filter-group">
        <label>状态筛选：</label>
        <el-select v-model="filters.status" placeholder="全部状态" clearable @change="applyFilters">
          <el-option label="全部" value="" />
          <el-option label="处理中" value="processing" />
          <el-option label="待验证" value="pending_validation" />
          <el-option label="已完成" value="completed" />
          <el-option label="失败" value="failed" />
          <el-option label="验证失败" value="verification_failed" />
        </el-select>
      </div>

      <div class="filter-group">
        <label>搜索：</label>
        <el-input
          v-model="filters.keyword"
          placeholder="搜索文件名"
          clearable
          @input="applyFilters"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
      </div>

      <div class="filter-group">
        <label>时间范围：</label>
        <el-date-picker
          v-model="filters.dateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          @change="applyFilters"
        />
      </div>

      <div class="filter-actions">
        <el-button @click="resetFilters">重置</el-button>
        <el-button type="primary" @click="refreshList">刷新</el-button>
      </div>
    </div>

    <!-- 统计信息 -->
    <div class="stats-bar">
      <div class="stat-item">
        <span class="stat-label">总计：</span>
        <span class="stat-value">{{ stats.total }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">处理中：</span>
        <span class="stat-value processing">{{ stats.processing }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">已完成：</span>
        <span class="stat-value completed">{{ stats.completed }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">失败：</span>
        <span class="stat-value failed">{{ stats.failed }}</span>
      </div>
    </div>

    <!-- 文档列表 -->
    <div class="document-list">
      <el-table
        :data="filteredDocuments"
        v-loading="loading"
        @selection-change="handleSelectionChange"
        stripe
        style="width: 100%"
      >
        <el-table-column type="selection" width="55" />
        
        <el-table-column prop="originalFilename" label="文件名" min-width="200">
          <template #default="{ row }">
            <div class="filename-cell">
              <el-icon class="file-icon"><Document /></el-icon>
              <span class="filename">{{ row.originalFilename }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="processingStatus" label="状态" width="150">
          <template #default="{ row }">
            <el-tag
              :type="getStatusType(row.processingStatus)"
              :effect="row.processingStatus === 'processing' ? 'light' : 'plain'"
            >
              <el-icon v-if="row.processingStatus === 'processing'" class="is-loading">
                <Loading />
              </el-icon>
              {{ getStatusText(row.processingStatus) }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="verificationStatus" label="验证状态" width="120">
          <template #default="{ row }">
            <el-tag
              v-if="row.verificationStatus"
              :type="getVerificationStatusType(row.verificationStatus)"
              size="small"
            >
              {{ getVerificationStatusText(row.verificationStatus) }}
            </el-tag>
            <span v-else class="text-muted">-</span>
          </template>
        </el-table-column>

        <el-table-column label="进度" width="200">
          <template #default="{ row }">
            <div v-if="row.processingStatus === 'processing'" class="progress-cell">
              <el-progress
                :percentage="getProgress(row.id)"
                :status="getProgressStatus(row.id)"
              />
              <span class="progress-text">{{ getProgressText(row.id) }}</span>
            </div>
            <span v-else class="text-muted">-</span>
          </template>
        </el-table-column>

        <el-table-column prop="fileSize" label="大小" width="100">
          <template #default="{ row }">
            {{ formatFileSize(row.fileSize) }}
          </template>
        </el-table-column>

        <el-table-column prop="createdAt" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.createdAt) }}
          </template>
        </el-table-column>

        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button-group>
              <el-button size="small" @click="viewDetails(row)">
                <el-icon><View /></el-icon>
                详情
              </el-button>
              <el-button
                v-if="row.processingStatus === 'failed' || row.verificationStatus === 'failed'"
                size="small"
                type="warning"
                @click="reprocess(row.id)"
              >
                <el-icon><RefreshRight /></el-icon>
                重试
              </el-button>
              <el-button size="small" type="danger" @click="deleteDocument(row.id)">
                <el-icon><Delete /></el-icon>
              </el-button>
            </el-button-group>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-bar">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="filteredDocuments.length"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    Delete,
    Document,
    Loading,
    RefreshRight,
    Search,
    View,
} from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, onMounted, onUnmounted, ref } from 'vue';

/**
 * 文档接口
 */
interface DocumentItem {
  id: string;
  originalFilename: string;
  filename: string;
  fileType: string;
  fileSize: number;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  verificationStatus?: 'pending' | 'passed' | 'failed';
  processingError?: string;
  createdAt: string;
  updatedAt?: string;
}

/**
 * 过滤器
 */
const filters = ref({
  status: '',
  keyword: '',
  dateRange: null as [Date, Date] | null,
});

/**
 * 分页
 */
const pagination = ref({
  page: 1,
  pageSize: 20,
});

/**
 * 数据
 */
const documents = ref<DocumentItem[]>([]);
const loading = ref(false);
const selectedDocuments = ref<DocumentItem[]>([]);
const progressMap = ref<Map<string, { percentage: number; stage: string }>>(new Map());

/**
 * 统计信息
 */
const stats = computed(() => {
  return {
    total: documents.value.length,
    processing: documents.value.filter(d => d.processingStatus === 'processing').length,
    completed: documents.value.filter(d => d.processingStatus === 'completed').length,
    failed: documents.value.filter(d => d.processingStatus === 'failed').length,
  };
});

/**
 * 过滤后的文档列表
 */
const filteredDocuments = computed(() => {
  let result = documents.value;

  // 状态过滤
  if (filters.value.status) {
    if (filters.value.status === 'pending_validation') {
      result = result.filter(d => d.verificationStatus === 'pending');
    } else if (filters.value.status === 'verification_failed') {
      result = result.filter(d => d.verificationStatus === 'failed');
    } else {
      result = result.filter(d => d.processingStatus === filters.value.status);
    }
  }

  // 关键词过滤
  if (filters.value.keyword) {
    const keyword = filters.value.keyword.toLowerCase();
    result = result.filter(d =>
      d.originalFilename.toLowerCase().includes(keyword)
    );
  }

  // 时间范围过滤
  if (filters.value.dateRange) {
    const [start, end] = filters.value.dateRange;
    result = result.filter(d => {
      const date = new Date(d.createdAt);
      return date >= start && date <= end;
    });
  }

  return result;
});

/**
 * 应用过滤器
 */
function applyFilters() {
  pagination.value.page = 1;
}

/**
 * 重置过滤器
 */
function resetFilters() {
  filters.value = {
    status: '',
    keyword: '',
    dateRange: null,
  };
  pagination.value.page = 1;
}

/**
 * 刷新列表
 */
async function refreshList() {
  loading.value = true;
  try {
    // TODO: 调用API获取文档列表
    await new Promise(resolve => setTimeout(resolve, 500));
    ElMessage.success('刷新成功');
  } catch (error: any) {
    ElMessage.error('刷新失败: ' + error.message);
  } finally {
    loading.value = false;
  }
}

/**
 * 处理选择变化
 */
function handleSelectionChange(selection: DocumentItem[]) {
  selectedDocuments.value = selection;
}

/**
 * 处理分页大小变化
 */
function handleSizeChange(size: number) {
  pagination.value.pageSize = size;
  pagination.value.page = 1;
}

/**
 * 处理页码变化
 */
function handlePageChange(page: number) {
  pagination.value.page = page;
}

/**
 * 查看详情
 */
function viewDetails(doc: DocumentItem) {
  // TODO: 打开详情对话框或跳转到详情页
  console.log('查看详情:', doc);
}

/**
 * 重新处理
 */
async function reprocess(id: string) {
  try {
    await ElMessageBox.confirm('确定要重新处理此文档吗？', '确认', {
      type: 'warning',
    });
    
    // TODO: 调用重新处理API
    ElMessage.success('已提交重新处理请求');
  } catch {
    // 用户取消
  }
}

/**
 * 删除文档
 */
async function deleteDocument(id: string) {
  try {
    await ElMessageBox.confirm('确定要删除此文档吗？此操作不可恢复。', '确认删除', {
      type: 'error',
    });
    
    // TODO: 调用删除API
    documents.value = documents.value.filter(d => d.id !== id);
    ElMessage.success('删除成功');
  } catch {
    // 用户取消
  }
}

/**
 * 获取状态类型
 */
function getStatusType(status: string): 'success' | 'warning' | 'danger' | 'info' {
  const typeMap: Record<string, 'success' | 'warning' | 'danger' | 'info'> = {
    completed: 'success',
    processing: 'info',
    failed: 'danger',
    pending: 'warning',
  };
  return typeMap[status] || 'info';
}

/**
 * 获取状态文本
 */
function getStatusText(status: string): string {
  const textMap: Record<string, string> = {
    pending: '待处理',
    processing: '处理中',
    completed: '已完成',
    failed: '失败',
  };
  return textMap[status] || status;
}

/**
 * 获取验证状态类型
 */
function getVerificationStatusType(status: string): 'success' | 'warning' | 'danger' {
  const typeMap: Record<string, 'success' | 'warning' | 'danger'> = {
    passed: 'success',
    pending: 'warning',
    failed: 'danger',
  };
  return typeMap[status] || 'warning';
}

/**
 * 获取验证状态文本
 */
function getVerificationStatusText(status: string): string {
  const textMap: Record<string, string> = {
    pending: '待验证',
    passed: '已验证',
    failed: '验证失败',
  };
  return textMap[status] || status;
}

/**
 * 获取进度
 */
function getProgress(id: string): number {
  return progressMap.value.get(id)?.percentage || 0;
}

/**
 * 获取进度状态
 */
function getProgressStatus(id: string): 'success' | 'exception' | undefined {
  const progress = progressMap.value.get(id);
  if (!progress) return undefined;
  return progress.percentage === 100 ? 'success' : undefined;
}

/**
 * 获取进度文本
 */
function getProgressText(id: string): string {
  return progressMap.value.get(id)?.stage || '';
}

/**
 * 格式化文件大小
 */
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

/**
 * 格式化日期
 */
function formatDate(date: string): string {
  return new Date(date).toLocaleString('zh-CN');
}

/**
 * 组件挂载
 */
onMounted(() => {
  refreshList();
});

/**
 * 组件卸载
 */
onUnmounted(() => {
  // 清理资源
});
</script>

<style scoped>
.document-list-enhanced {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.filter-bar {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  background: var(--el-bg-color);
  border-radius: 4px;
  flex-wrap: wrap;
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.filter-group label {
  white-space: nowrap;
  font-weight: 500;
}

.filter-actions {
  margin-left: auto;
  display: flex;
  gap: 0.5rem;
}

.stats-bar {
  display: flex;
  gap: 2rem;
  padding: 1rem;
  background: var(--el-bg-color);
  border-radius: 4px;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.stat-label {
  color: var(--el-text-color-secondary);
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 600;
}

.stat-value.processing {
  color: var(--el-color-primary);
}

.stat-value.completed {
  color: var(--el-color-success);
}

.stat-value.failed {
  color: var(--el-color-danger);
}

.document-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color);
  border-radius: 4px;
  padding: 1rem;
}

.filename-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.file-icon {
  color: var(--el-color-primary);
}

.filename {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.progress-cell {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.progress-text {
  font-size: 0.75rem;
  color: var(--el-text-color-secondary);
}

.text-muted {
  color: var(--el-text-color-secondary);
}

.pagination-bar {
  margin-top: 1rem;
  display: flex;
  justify-content: flex-end;
}
</style>
