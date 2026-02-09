<template>
  <div class="skill-management-view">
    <!-- 顶部功能栏 -->
    <div class="top-toolbar">
      <div class="toolbar-left">
        <h1 class="page-title">
          <Zap :size="24" />
          技能管理
        </h1>
        <span class="skill-count">{{ totalSkills }} 个技能</span>
      </div>

      <!-- 搜索框 -->
      <div class="search-input-wrapper">
        <Search :size="18" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="搜索技能名称或描述..."
          class="search-input"
        />
      </div>

      <div class="toolbar-actions">
        <button @click="showCreateDialog = true" class="btn-action btn-primary">
          <Plus :size="18" />
          <span>新建技能</span>
        </button>

        <button @click="showImportDialog = true" class="btn-action">
          <FolderInput :size="18" />
          <span>导入技能</span>
        </button>

        <button @click="refreshCache" class="btn-action">
          <RefreshCw :size="18" />
          <span>刷新缓存</span>
        </button>

        <button @click="clearCache" class="btn-action btn-danger">
          <Trash2 :size="18" />
          <span>清空缓存</span>
        </button>
      </div>
    </div>

    <!-- 技能列表 -->
    <div class="skills-container">
      <div v-if="loading" class="loading-state">
        <Loader :size="32" class="spinner" />
        <p>加载中...</p>
      </div>

      <div v-else-if="skills.length === 0" class="empty-state">
        <FileSearch :size="48" />
        <p>{{ searchQuery ? "未找到匹配的技能" : "暂无技能" }}</p>
        <p class="empty-hint">
          {{ searchQuery ? "尝试其他搜索关键词" : "点击上方按钮导入技能" }}
        </p>
      </div>

      <div v-else>
        <!-- 排序控制 -->
        <div class="sort-controls">
          <span class="sort-label">排序:</span>
          <button
            @click="toggleSort('name')"
            :class="['sort-btn', { active: sortBy === 'name' }]"
          >
            名称
            <span v-if="sortBy === 'name'" class="sort-icon">
              {{ sortOrder === "asc" ? "↑" : "↓" }}
            </span>
          </button>
          <button
            @click="toggleSort('id')"
            :class="['sort-btn', { active: sortBy === 'id' }]"
          >
            ID
            <span v-if="sortBy === 'id'" class="sort-icon">
              {{ sortOrder === "asc" ? "↑" : "↓" }}
            </span>
          </button>
        </div>

        <!-- 技能网格 -->
        <div class="skills-grid">
          <div
            v-for="skill in skills"
            :key="skill.id"
            class="skill-card"
            @click="viewSkillDetail(skill)"
          >
            <div class="skill-header">
              <div class="skill-icon">
                <Zap :size="20" />
              </div>
              <div class="skill-title-section">
                <h3 class="skill-name">{{ skill.name }}</h3>
                <span class="skill-id">{{ skill.id }}</span>
              </div>
            </div>

            <div class="skill-body">
              <p class="skill-description">
                {{ skill.description || "暂无描述" }}
              </p>

              <div v-if="skill.metadata" class="skill-metadata">
                <div v-if="skill.metadata.version" class="meta-item">
                  <span class="meta-label">版本:</span>
                  <span class="meta-value">{{ skill.metadata.version }}</span>
                </div>
                <div v-if="skill.metadata.author" class="meta-item">
                  <span class="meta-label">作者:</span>
                  <span class="meta-value">{{ skill.metadata.author }}</span>
                </div>
              </div>
            </div>

            <div class="skill-footer">
              <div class="skill-dates">
                <span class="date-item">
                  <Clock :size="14" />
                  {{ formatDate(skill.updatedAt) }}
                </span>
              </div>

              <div class="skill-actions" @click.stop>
                <button @click="editSkill(skill)" class="btn-icon" title="编辑">
                  <Edit2 :size="16" />
                </button>
                <button
                  @click="deleteSkill(skill.id)"
                  class="btn-icon btn-danger"
                  title="删除"
                >
                  <Trash2 :size="16" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 分页控件 -->
        <div v-if="totalPages > 1" class="pagination">
          <button
            @click="changePage(currentPage - 1)"
            :disabled="currentPage === 1"
            class="pagination-btn"
          >
            上一页
          </button>

          <div class="pagination-pages">
            <button
              v-for="page in visiblePages"
              :key="page"
              @click="changePage(page)"
              :class="['pagination-page', { active: page === currentPage }]"
            >
              {{ page }}
            </button>
          </div>

          <button
            @click="changePage(currentPage + 1)"
            :disabled="currentPage === totalPages"
            class="pagination-btn"
          >
            下一页
          </button>

          <span class="pagination-info">
            共 {{ totalSkills }} 个技能，第 {{ currentPage }} /
            {{ totalPages }} 页
          </span>
        </div>
      </div>
    </div>

    <!-- 导入技能对话框 -->
    <transition name="dialog-fade">
      <div
        v-if="showImportDialog"
        class="dialog-overlay"
        @click="closeImportDialog"
      >
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h2>
              <FolderInput :size="24" />
              导入技能
            </h2>
            <button @click="closeImportDialog" class="dialog-close">
              <X :size="20" />
            </button>
          </div>

          <div class="dialog-body">
            <div class="form-group">
              <label>技能文件夹路径</label>
              <input
                v-model="importPath"
                type="text"
                placeholder="例如: ./skills 或 /path/to/skills"
                class="form-input"
              />
              <p class="form-hint">
                请输入包含技能文件夹的路径，每个技能应包含 SKILL.md 文件
              </p>
            </div>

            <button
              @click="previewImport"
              :disabled="!importPath || loadingStats"
              class="btn-secondary btn-full"
            >
              <FileSearch :size="18" />
              <span>{{ loadingStats ? "扫描中..." : "预览导入" }}</span>
            </button>

            <div v-if="importStats" class="import-stats">
              <h3>文件夹统计</h3>
              <div class="stats-list">
                <div class="stats-item">
                  <span class="stats-label">总文件夹数:</span>
                  <span class="stats-value">{{
                    importStats.totalFolders
                  }}</span>
                </div>
                <div class="stats-item">
                  <span class="stats-label">技能文件夹数:</span>
                  <span class="stats-value">{{
                    importStats.skillFolders
                  }}</span>
                </div>
                <div class="stats-item">
                  <span class="stats-label">总文件数:</span>
                  <span class="stats-value">{{ importStats.totalFiles }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="closeImportDialog" class="btn-secondary">
              取消
            </button>
            <button
              @click="executeImport"
              :disabled="!importPath || importing"
              class="btn-primary"
            >
              <Upload :size="18" />
              <span>{{ importing ? "导入中..." : "开始导入" }}</span>
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- 编辑技能对话框 -->
    <transition name="dialog-fade">
      <div
        v-if="showEditDialog"
        class="dialog-overlay"
        @click="closeEditDialog"
      >
        <div class="dialog" @click.stop>
          <div class="dialog-header">
            <h2>
              <Edit2 :size="24" />
              编辑技能
            </h2>
            <button @click="closeEditDialog" class="dialog-close">
              <X :size="20" />
            </button>
          </div>

          <div class="dialog-body">
            <div class="form-group">
              <label>技能 ID</label>
              <input
                v-model="editForm.id"
                type="text"
                disabled
                class="form-input"
              />
            </div>

            <div class="form-group">
              <label>技能名称 *</label>
              <input
                v-model="editForm.name"
                type="text"
                placeholder="输入技能名称"
                class="form-input"
              />
            </div>

            <div class="form-group">
              <label>描述</label>
              <textarea
                v-model="editForm.description"
                rows="4"
                placeholder="输入技能描述"
                class="form-textarea"
              ></textarea>
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="closeEditDialog" class="btn-secondary">取消</button>
            <button
              @click="saveSkill"
              :disabled="!editForm.name || saving"
              class="btn-primary"
            >
              <Save :size="18" />
              <span>{{ saving ? "保存中..." : "保存" }}</span>
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- 导入结果对话框 -->
    <transition name="dialog-fade">
      <div
        v-if="showImportResultDialog"
        class="dialog-overlay"
        @click="closeImportResultDialog"
      >
        <div class="dialog dialog-large" @click.stop>
          <div class="dialog-header">
            <h2>
              <CheckCircle
                v-if="importResult?.success"
                :size="24"
                class="text-success"
              />
              <AlertCircle v-else :size="24" class="text-danger" />
              导入结果
            </h2>
            <button @click="closeImportResultDialog" class="dialog-close">
              <X :size="20" />
            </button>
          </div>

          <div class="dialog-body">
            <div class="result-summary">
              <div class="summary-item">
                <span class="summary-label">总共发现:</span>
                <span class="summary-value"
                  >{{ importResult?.totalFound }} 个技能</span
                >
              </div>
              <div class="summary-item">
                <span class="summary-label">成功导入:</span>
                <span class="summary-value text-success"
                  >{{ importResult?.validCount }} 个</span
                >
              </div>
              <div class="summary-item">
                <span class="summary-label">导入失败:</span>
                <span class="summary-value text-danger"
                  >{{ importResult?.invalidCount }} 个</span
                >
              </div>
              <div class="summary-item">
                <span class="summary-label">耗时:</span>
                <span class="summary-value"
                  >{{ importResult?.duration }} ms</span
                >
              </div>
            </div>

            <div
              v-if="
                importResult?.invalidSkills &&
                importResult.invalidSkills.length > 0
              "
              class="invalid-skills"
            >
              <h3>失败的技能</h3>
              <div class="invalid-list">
                <div
                  v-for="(item, index) in importResult.invalidSkills"
                  :key="index"
                  class="invalid-item"
                >
                  <div class="invalid-header">
                    <span class="invalid-id">{{ item.skill.id }}</span>
                    <span class="invalid-error">{{ item.error }}</span>
                  </div>
                  <div class="invalid-name">{{ item.skill.name }}</div>
                </div>
              </div>
            </div>
          </div>

          <div class="dialog-footer">
            <button @click="closeImportResultDialog" class="btn-primary">
              关闭
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- 创建技能对话框 -->
    <SkillCreateDialog v-model="showCreateDialog" @create="handleCreateSkill" />
  </div>
</template>

<script setup lang="ts">
import {
    AlertCircle,
    CheckCircle,
    Clock,
    Edit2,
    FileSearch,
    FolderInput,
    Loader,
    Plus,
    RefreshCw,
    Save,
    Search,
    Trash2,
    Upload,
    X,
    Zap,
} from "lucide-vue-next";
import { storeToRefs } from "pinia";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import SkillCreateDialog from "../components/SkillCreateDialog.vue";
import { useSkillStore } from "../stores/skillStore";

interface ImportStats {
  totalFolders: number;
  skillFolders: number;
  totalFiles: number;
  path: string;
}

interface ImportResult {
  success: boolean;
  totalFound: number;
  validCount: number;
  invalidCount: number;
  duration: number;
  validSkills: any[];
  invalidSkills: Array<{
    skill: any;
    error: string;
  }>;
}

// 使用 Store
const skillStore = useSkillStore();
const {
  skills,
  loading,
  currentPage,
  totalPages,
  totalSkills,
  sortBy,
  sortOrder,
} = storeToRefs(skillStore);

// 使用 Router
const router = useRouter();

// 本地状态
const searchQuery = ref("");
const showCreateDialog = ref(false);
const showImportDialog = ref(false);
const showEditDialog = ref(false);
const showImportResultDialog = ref(false);
const importPath = ref("./skills");
const importStats = ref<ImportStats | null>(null);
const importResult = ref<ImportResult | null>(null);
const loadingStats = ref(false);
const importing = ref(false);
const saving = ref(false);

// 防抖搜索
let searchDebounceTimer: number | null = null;

const stats = ref({
  totalSkills: 0,
  cachedSkills: 0,
  lastUpdated: new Date().toISOString(),
});

const editForm = ref({
  id: "",
  name: "",
  description: "",
  scriptPath: "",
  metadata: {},
});

// 计算可见的页码（最多显示 7 个页码）
const visiblePages = computed(() => {
  const pages: number[] = [];
  const total = totalPages.value;
  const current = currentPage.value;

  if (total <= 7) {
    // 总页数 <= 7，显示所有页码
    for (let i = 1; i <= total; i++) {
      pages.push(i);
    }
  } else {
    // 总页数 > 7，智能显示
    if (current <= 4) {
      // 当前页在前面
      for (let i = 1; i <= 5; i++) pages.push(i);
      pages.push(-1); // 省略号
      pages.push(total);
    } else if (current >= total - 3) {
      // 当前页在后面
      pages.push(1);
      pages.push(-1); // 省略号
      for (let i = total - 4; i <= total; i++) pages.push(i);
    } else {
      // 当前页在中间
      pages.push(1);
      pages.push(-1); // 省略号
      for (let i = current - 1; i <= current + 1; i++) pages.push(i);
      pages.push(-1); // 省略号
      pages.push(total);
    }
  }

  return pages;
});

// 监听搜索变化（防抖）
watch(searchQuery, () => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer);
  }
  searchDebounceTimer = window.setTimeout(() => {
    skillStore.setSearchQuery(searchQuery.value);
    skillStore.setPage(1); // 搜索时重置到第一页
    loadSkills();
  }, 500);
});

onMounted(() => {
  loadSkills();
  loadStats();
});

/**
 * 处理创建技能
 */
async function handleCreateSkill(data: any) {
  try {
    console.log("[SkillManagement] 开始创建技能", data);

    // 1. 调用后端 API 创建技能
    const { API_BASE } = await import("../config/api");
    const response = await fetch(`${API_BASE}/skills`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: data.id,
        name: data.name,
        description: data.description,
        template: data.method === "template" ? data.templateId : undefined,
      }),
    });

    const result = await response.json();
    console.log("[SkillManagement] 创建技能响应", result);

    if (result.status !== "success") {
      throw new Error(result.message || result.error || "创建技能失败");
    }

    // 2. 关闭对话框
    showCreateDialog.value = false;

    // 3. 刷新技能列表
    await loadSkills();

    // 4. 根据创建方式跳转到不同的编辑模式
    console.log("[SkillManagement] 跳转到编辑页面", {
      path: `/skills/editor/${data.id}`,
      mode: data.method,
    });

    router.push({
      path: `/skills/editor/${data.id}`,
      query: {
        mode: data.method,
      },
    });
  } catch (error: any) {
    console.error("[SkillManagement] 创建技能失败", error);
    alert("创建技能失败: " + error.message);
  }
}

/**
 * 加载技能列表
 */
async function loadSkills() {
  await skillStore.loadSkills();
  stats.value.totalSkills = totalSkills.value;
}

/**
 * 切换排序
 */
function toggleSort(field: "name" | "id") {
  skillStore.toggleSort(field);
  loadSkills();
}

/**
 * 切换页码
 */
function changePage(page: number) {
  if (page < 1 || page > totalPages.value) return;
  skillStore.setPage(page);
  loadSkills();
}

/**
 * 加载统计信息
 */
async function loadStats() {
  try {
    const { API_BASE } = await import("../config/api");
    const response = await fetch(`${API_BASE}/skills/stats`);
    const data = await response.json();

    if (data.status === "success") {
      stats.value = data.data;
    }
  } catch (error) {
    console.error("加载统计信息失败:", error);
  }
}

/**
 * 刷新缓存
 */
async function refreshCache() {
  if (!confirm("确定要刷新技能缓存吗？这将重新从文件系统加载所有技能。"))
    return;

  try {
    await skillStore.refreshCache();
    alert(`缓存刷新成功！共加载 ${totalSkills.value} 个技能`);
    await loadStats();
  } catch (error: any) {
    alert("刷新缓存失败: " + error.message);
  }
}

/**
 * 清空缓存
 */
async function clearCache() {
  if (!confirm("确定要清空技能缓存吗？这将删除数据库中的所有技能记录。"))
    return;

  try {
    const { API_BASE } = await import("../config/api");
    const response = await fetch(`${API_BASE}/skills/clear`, {
      method: "POST",
    });
    const data = await response.json();

    if (data.status === "success") {
      alert("缓存已清空");
      await loadSkills();
      await loadStats();
    } else {
      alert("清空缓存失败: " + data.message);
    }
  } catch (error) {
    console.error("清空缓存失败:", error);
    alert("清空缓存失败");
  }
}

/**
 * 预览导入
 */
async function previewImport() {
  if (!importPath.value) return;

  loadingStats.value = true;
  importStats.value = null;

  try {
    const { API_BASE } = await import("../config/api");
    const response = await fetch(`${API_BASE}/skills/import/stats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: importPath.value }),
    });
    const data = await response.json();

    if (data.status === "success") {
      importStats.value = data.data;
    } else {
      alert("获取文件夹统计失败: " + data.message);
    }
  } catch (error) {
    console.error("获取文件夹统计失败:", error);
    alert("获取文件夹统计失败");
  } finally {
    loadingStats.value = false;
  }
}

/**
 * 执行导入
 */
async function executeImport() {
  if (!importPath.value) return;

  importing.value = true;
  try {
    const { API_BASE } = await import("../config/api");
    const response = await fetch(`${API_BASE}/skills/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: importPath.value }),
    });
    const data = await response.json();

    if (data.status === "success") {
      importResult.value = data.data;
      showImportResultDialog.value = true;
      closeImportDialog();
      await loadSkills();
      await loadStats();
    } else {
      alert("导入失败: " + data.message);
    }
  } catch (error) {
    console.error("导入失败:", error);
    alert("导入失败");
  } finally {
    importing.value = false;
  }
}

/**
 * 查看技能详情（点击卡片时直接进入编辑器）
 */
function viewSkillDetail(skill: any) {
  router.push({
    path: `/skills/editor/${skill.id}`,
    query: {
      mode: "text-editor",
      name: skill.name,
      description: skill.description,
    },
  });
}

/**
 * 编辑技能
 */
function editSkill(skill: any) {
  router
    .push({
      path: `/skills/editor/${skill.id}`,
      query: {
        mode: "text-editor",
        name: skill.name,
        description: skill.description,
      },
    })
    .catch((err) => {
      // 忽略导航重复错误
      if (err.name !== "NavigationDuplicated") {
        console.error("路由跳转失败:", err);
      }
    });
}

/**
 * 保存技能
 */
async function saveSkill() {
  if (!editForm.value.name) return;

  saving.value = true;
  try {
    await skillStore.updateSkill(editForm.value.id, {
      metadata: `name: ${editForm.value.name}\ndescription: ${editForm.value.description}`,
      content: "",
      script: "",
    });

    alert("技能更新成功");
    closeEditDialog();
    await loadSkills();
  } catch (error: any) {
    alert("更新失败: " + error.message);
  } finally {
    saving.value = false;
  }
}

/**
 * 删除技能
 */
async function deleteSkill(id: string) {
  if (!confirm("确定要删除这个技能吗？")) return;

  try {
    await skillStore.deleteSkill(id);
    alert("技能删除成功");
    await loadSkills();
    await loadStats();
  } catch (error: any) {
    alert("删除失败: " + error.message);
  }
}

/**
 * 关闭导入对话框
 */
function closeImportDialog() {
  showImportDialog.value = false;
  importPath.value = "./skills";
  importStats.value = null;
}

/**
 * 关闭编辑对话框
 */
function closeEditDialog() {
  showEditDialog.value = false;
  editForm.value = {
    id: "",
    name: "",
    description: "",
    scriptPath: "",
    metadata: {},
  };
}

/**
 * 关闭导入结果对话框
 */
function closeImportResultDialog() {
  showImportResultDialog.value = false;
  importResult.value = null;
}

/**
 * 格式化日期
 */
function formatDate(dateStr: string): string {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
</script>

<style scoped>
.skill-management-view {
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  height: 100%;
  overflow: hidden;
}

/* 自定义滚动条样式 */
.skills-container::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.skills-container::-webkit-scrollbar-track {
  background: var(--bg-secondary);
  border-radius: 4px;
}

.skills-container::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 4px;
  transition: background 0.2s;
}

.skills-container::-webkit-scrollbar-thumb:hover {
  background: var(--accent-blue);
}

/* Firefox 滚动条样式 */
.skills-container {
  scrollbar-width: thin;
  scrollbar-color: var(--border) var(--bg-secondary);
}

/* 顶部功能栏 */
.top-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem 2rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-secondary);
  gap: 1.5rem;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-shrink: 0;
}

.page-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1.5rem;
  color: var(--text-primary);
}

.skill-count {
  padding: 0.25rem 0.75rem;
  background: var(--accent-blue);
  color: white;
  border-radius: 12px;
  font-size: 0.875rem;
  font-weight: 600;
}

/* 搜索框（在工具栏中） */
.search-input-wrapper {
  position: relative;
  flex: 1;
  max-width: 400px;
}

.search-input-wrapper svg {
  position: absolute;
  left: 1rem;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-secondary);
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding: 0.625rem 1rem 0.625rem 2.75rem;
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

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-shrink: 0;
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

.btn-action.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-action.btn-primary:hover {
  background: #4a8fd9;
  border-color: #4a8fd9;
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

/* 技能容器 */
.skills-container {
  flex: 1;
  padding: 1.5rem 2rem 2rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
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
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.empty-hint {
  margin-top: 0.5rem;
  font-size: 0.875rem;
  color: var(--text-tertiary);
}

/* 排序控制 */
.sort-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
  padding: 0.75rem 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.sort-label {
  font-size: 0.875rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.sort-btn {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s;
}

.sort-btn:hover {
  border-color: var(--accent-blue);
  color: var(--text-primary);
}

.sort-btn.active {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
  font-weight: 600;
}

.sort-icon {
  font-size: 1rem;
  line-height: 1;
}

/* 分页控件 */
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  margin-top: 2rem;
  padding: 1.5rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.pagination-btn {
  padding: 0.5rem 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.pagination-btn:hover:not(:disabled) {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.pagination-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pagination-pages {
  display: flex;
  gap: 0.5rem;
}

.pagination-page {
  min-width: 36px;
  height: 36px;
  padding: 0.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pagination-page:hover {
  background: var(--bg-tertiary);
  border-color: var(--accent-blue);
}

.pagination-page.active {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.pagination-info {
  margin-left: 1rem;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

/* 技能网格 */
.skills-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 1.5rem;
}

.skill-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 1.5rem;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.skill-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  border-color: var(--accent-blue);
}

.skill-header {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
}

.skill-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: var(--accent-blue);
  color: white;
  border-radius: 10px;
  flex-shrink: 0;
}

.skill-title-section {
  flex: 1;
  min-width: 0;
}

.skill-name {
  margin: 0 0 0.25rem 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.skill-id {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  font-family: monospace;
}

.skill-body {
  flex: 1;
}

.skill-description {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

.skill-metadata {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.meta-item {
  display: flex;
  gap: 0.5rem;
  font-size: 0.75rem;
}

.meta-label {
  color: var(--text-tertiary);
}

.meta-value {
  color: var(--text-secondary);
  font-weight: 500;
}

.skill-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.skill-dates {
  display: flex;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.date-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.skill-actions {
  display: flex;
  gap: 0.5rem;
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

.btn-icon.btn-danger:hover {
  background: #ef4444;
  color: white;
  border-color: #ef4444;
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

.dialog.dialog-large {
  max-width: 800px;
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
.form-textarea {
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
.form-textarea:focus {
  outline: none;
  border-color: var(--accent-blue);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-input:disabled {
  background: var(--bg-tertiary);
  color: var(--text-tertiary);
  cursor: not-allowed;
}

.form-textarea {
  resize: vertical;
  min-height: 100px;
}

.form-hint {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.btn-secondary,
.btn-full {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-full {
  width: 100%;
}

.btn-secondary:disabled,
.btn-full:disabled,
.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 导入统计 */
.import-stats {
  margin-top: 1.5rem;
  padding: 1.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.import-stats h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.stats-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.stats-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem;
  background: var(--bg-secondary);
  border-radius: 6px;
}

.stats-label {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.stats-value {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--accent-blue);
}

/* 导入结果 */
.result-summary {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.summary-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.summary-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.text-success {
  color: #10b981;
}

.text-danger {
  color: #ef4444;
}

/* 失败的技能列表 */
.invalid-skills {
  margin-top: 1.5rem;
}

.invalid-skills h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.invalid-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-height: 300px;
  overflow-y: auto;
}

.invalid-item {
  padding: 1rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
}

.invalid-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.invalid-id {
  font-size: 0.75rem;
  font-family: monospace;
  color: var(--text-tertiary);
}

.invalid-error {
  font-size: 0.75rem;
  color: #ef4444;
  font-weight: 600;
}

.invalid-name {
  font-size: 0.875rem;
  color: var(--text-secondary);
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

/* CSS 变量（如果项目中没有定义） */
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
