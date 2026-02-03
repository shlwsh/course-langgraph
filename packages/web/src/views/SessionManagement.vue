<template>
  <div class="session-management">
    <el-card class="header-card">
      <div class="header">
        <h2>会话管理</h2>
        <div class="actions">
          <el-button type="primary" @click="handleCleanup" :loading="cleanupLoading">
            清理过期会话
          </el-button>
          <el-button @click="loadSessions">
            <el-icon><Refresh /></el-icon>
            刷新
          </el-button>
        </div>
      </div>

      <!-- 统计信息 -->
      <div class="stats">
        <el-statistic title="总会话数" :value="stats.totalSessions" />
        <el-statistic title="活跃会话" :value="stats.activeSessions" />
        <el-statistic title="过期会话" :value="stats.expiredSessions" />
      </div>
    </el-card>

    <!-- 搜索和过滤 -->
    <el-card class="filter-card">
      <el-form :inline="true">
        <el-form-item label="搜索">
          <el-input
            v-model="searchQuery"
            placeholder="输入会话 ID"
            clearable
            @clear="handleSearch"
            @keyup.enter="handleSearch"
          >
            <template #append>
              <el-button @click="handleSearch">
                <el-icon><Search /></el-icon>
              </el-button>
            </template>
          </el-input>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 会话列表 -->
    <el-card class="table-card">
      <el-table
        v-loading="loading"
        :data="sessions"
        style="width: 100%"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="55" />
        <el-table-column prop="thread_id" label="会话 ID" min-width="200" />
        <el-table-column prop="message_count" label="消息数" width="100" align="center" />
        <el-table-column prop="checkpoint_count" label="检查点数" width="120" align="center" />
        <el-table-column prop="created_at" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatTime(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column prop="updated_at" label="最后活跃" width="180">
          <template #default="{ row }">
            {{ formatTime(row.updated_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click="handleViewDetail(row)">详情</el-button>
            <el-button size="small" type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 批量操作 -->
      <div v-if="selectedSessions.length > 0" class="batch-actions">
        <el-button type="danger" @click="handleBatchDelete">
          批量删除 ({{ selectedSessions.length }})
        </el-button>
      </div>

      <!-- 分页 -->
      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.pageSize"
        :total="pagination.total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        @current-change="loadSessions"
        @size-change="loadSessions"
      />
    </el-card>

    <!-- 会话详情对话框 -->
    <el-dialog
      v-model="detailDialogVisible"
      title="会话详情"
      width="70%"
      :close-on-click-modal="false"
    >
      <div v-if="currentSession" class="session-detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="会话 ID">
            {{ currentSession.thread_id }}
          </el-descriptions-item>
          <el-descriptions-item label="消息数">
            {{ currentSession.message_count }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatTime(currentSession.created_at) }}
          </el-descriptions-item>
          <el-descriptions-item label="最后活跃">
            {{ formatTime(currentSession.updated_at) }}
          </el-descriptions-item>
        </el-descriptions>

        <el-tabs v-model="activeTab" class="detail-tabs">
          <el-tab-pane label="消息历史" name="messages">
            <div class="messages-list">
              <div
                v-for="msg in sessionMessages"
                :key="msg.id"
                :class="['message-item', msg.role]"
              >
                <div class="message-header">
                  <span class="role">{{ msg.role === 'user' ? '用户' : 'AI' }}</span>
                  <span class="time">{{ formatTime(msg.created_at) }}</span>
                </div>
                <div class="message-content">{{ msg.content }}</div>
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="检查点列表" name="checkpoints">
            <el-table :data="sessionCheckpoints" style="width: 100%">
              <el-table-column prop="checkpoint_id" label="检查点 ID" width="150" />
              <el-table-column prop="checkpoint_ns" label="命名空间" width="150" />
              <el-table-column prop="parent_checkpoint_id" label="父检查点" width="150" />
              <el-table-column prop="type" label="类型" width="100" />
              <el-table-column prop="created_at" label="创建时间" width="180">
                <template #default="{ row }">
                  {{ formatTime(row.created_at) }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, Search } from '@element-plus/icons-vue';
import axios from 'axios';

interface Session {
  id: string;
  thread_id: string;
  message_count: number;
  checkpoint_count: number;
  created_at: string;
  updated_at: string;
}

interface SessionStats {
  totalSessions: number;
  activeSessions: number;
  expiredSessions: number;
}

interface Message {
  id: string;
  role: string;
  content: string;
  created_at: string;
}

interface Checkpoint {
  checkpoint_id: string;
  thread_id: string;
  checkpoint_ns: string;
  parent_checkpoint_id: string | null;
  type: string;
  created_at: string;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

// 数据
const loading = ref(false);
const cleanupLoading = ref(false);
const sessions = ref<Session[]>([]);
const selectedSessions = ref<Session[]>([]);
const searchQuery = ref('');
const pagination = ref({
  page: 1,
  pageSize: 20,
  total: 0,
  totalPages: 0,
});

const stats = ref<SessionStats>({
  totalSessions: 0,
  activeSessions: 0,
  expiredSessions: 0,
});

// 详情对话框
const detailDialogVisible = ref(false);
const currentSession = ref<Session | null>(null);
const sessionMessages = ref<Message[]>([]);
const sessionCheckpoints = ref<Checkpoint[]>([]);
const activeTab = ref('messages');

// 加载会话列表
const loadSessions = async () => {
  loading.value = true;
  try {
    const response = await axios.get(`${API_BASE}/api/sessions`, {
      params: {
        page: pagination.value.page,
        pageSize: pagination.value.pageSize,
        search: searchQuery.value,
      },
    });

    if (response.data.status === 'success') {
      sessions.value = response.data.data.sessions;
      pagination.value = response.data.data.pagination;
    }
  } catch (error: any) {
    ElMessage.error('加载会话列表失败: ' + error.message);
  } finally {
    loading.value = false;
  }
};

// 加载统计信息
const loadStats = async () => {
  try {
    const response = await axios.get(`${API_BASE}/api/sessions/stats/overview`);
    if (response.data.status === 'success') {
      stats.value = response.data.data;
    }
  } catch (error: any) {
    console.error('加载统计信息失败:', error);
  }
};

// 搜索
const handleSearch = () => {
  pagination.value.page = 1;
  loadSessions();
};

// 选择变化
const handleSelectionChange = (selection: Session[]) => {
  selectedSessions.value = selection;
};

// 查看详情
const handleViewDetail = async (session: Session) => {
  currentSession.value = session;
  detailDialogVisible.value = true;
  activeTab.value = 'messages';

  // 加载消息历史
  try {
    const response = await axios.get(`${API_BASE}/api/sessions/${session.id}`);
    if (response.data.status === 'success') {
      sessionMessages.value = response.data.data.messages;
    }
  } catch (error: any) {
    ElMessage.error('加载消息历史失败: ' + error.message);
  }

  // 加载检查点
  try {
    const response = await axios.get(`${API_BASE}/api/sessions/${session.id}/checkpoints`);
    if (response.data.status === 'success') {
      sessionCheckpoints.value = response.data.data.checkpoints;
    }
  } catch (error: any) {
    ElMessage.error('加载检查点失败: ' + error.message);
  }
};

// 删除会话
const handleDelete = async (session: Session) => {
  try {
    await ElMessageBox.confirm(`确定要删除会话 ${session.thread_id} 吗？`, '确认删除', {
      type: 'warning',
    });

    await axios.delete(`${API_BASE}/api/sessions/${session.id}`);
    ElMessage.success('删除成功');
    loadSessions();
    loadStats();
  } catch (error: any) {
    if (error !== 'cancel') {
      ElMessage.error('删除失败: ' + error.message);
    }
  }
};

// 批量删除
const handleBatchDelete = async () => {
  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${selectedSessions.value.length} 个会话吗？`,
      '确认批量删除',
      {
        type: 'warning',
      }
    );

    for (const session of selectedSessions.value) {
      await axios.delete(`${API_BASE}/api/sessions/${session.id}`);
    }

    ElMessage.success('批量删除成功');
    selectedSessions.value = [];
    loadSessions();
    loadStats();
  } catch (error: any) {
    if (error !== 'cancel') {
      ElMessage.error('批量删除失败: ' + error.message);
    }
  }
};

// 清理过期会话
const handleCleanup = async () => {
  try {
    await ElMessageBox.confirm('确定要清理所有过期会话吗？', '确认清理', {
      type: 'warning',
    });

    cleanupLoading.value = true;
    const response = await axios.post(`${API_BASE}/api/sessions/cleanup`);

    if (response.data.status === 'success') {
      const stats = response.data.data;
      ElMessage.success(
        `清理完成: 删除 ${stats.sessionsDeleted} 个会话, ${stats.checkpointsDeleted} 个检查点, ${stats.messagesDeleted} 条消息`
      );
      loadSessions();
      loadStats();
    }
  } catch (error: any) {
    if (error !== 'cancel') {
      ElMessage.error('清理失败: ' + error.message);
    }
  } finally {
    cleanupLoading.value = false;
  }
};

// 格式化时间
const formatTime = (time: string) => {
  return new Date(time).toLocaleString('zh-CN');
};

// 初始化
onMounted(() => {
  loadSessions();
  loadStats();
});
</script>

<style scoped>
.session-management {
  padding: 20px;
}

.header-card {
  margin-bottom: 20px;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.header h2 {
  margin: 0;
}

.actions {
  display: flex;
  gap: 10px;
}

.stats {
  display: flex;
  gap: 40px;
}

.filter-card {
  margin-bottom: 20px;
}

.table-card {
  margin-bottom: 20px;
}

.batch-actions {
  margin-top: 20px;
  padding: 10px;
  background-color: #f5f7fa;
  border-radius: 4px;
}

.el-pagination {
  margin-top: 20px;
  justify-content: center;
}

.session-detail {
  padding: 20px 0;
}

.detail-tabs {
  margin-top: 20px;
}

.messages-list {
  max-height: 400px;
  overflow-y: auto;
}

.message-item {
  margin-bottom: 15px;
  padding: 10px;
  border-radius: 4px;
  background-color: #f5f7fa;
}

.message-item.user {
  background-color: #e6f7ff;
}

.message-item.assistant {
  background-color: #f0f9ff;
}

.message-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
  color: #666;
}

.message-header .role {
  font-weight: bold;
}

.message-content {
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
