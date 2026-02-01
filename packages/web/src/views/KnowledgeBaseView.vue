<template>
  <div class="knowledge-base-view">
    <div class="header">
      <h1>知识库管理</h1>
      <button @click="showCreateDialog = true" class="btn-primary">
        创建知识库
      </button>
    </div>

    <!-- 知识库列表 -->
    <div class="dataset-list">
      <div v-if="loading" class="loading">加载中...</div>
      
      <div v-else-if="datasets.length === 0" class="empty">
        暂无知识库，点击上方按钮创建
      </div>

      <div v-else class="dataset-grid">
        <div 
          v-for="dataset in datasets" 
          :key="dataset.id"
          class="dataset-card"
        >
          <div class="card-header-section" @click="selectDataset(dataset)">
            <h3>{{ dataset.name }}</h3>
            <p class="description">{{ dataset.description || '暂无描述' }}</p>
            <div class="stats">
              <span>文档: {{ dataset.documentCount }}</span>
              <span>大小: {{ formatSize(dataset.totalSize) }}</span>
            </div>
          </div>
          
          <div class="card-actions-section">
            <div class="quick-actions">
              <button 
                @click="selectDataset(dataset)" 
                class="btn-action-link"
                title="查看文档"
              >
                <FileText :size="16" />
                <span>文档管理</span>
              </button>
              <button 
                @click="goToUpload(dataset)" 
                class="btn-action-link"
                title="上传文档"
              >
                <Upload :size="16" />
                <span>上传</span>
              </button>
              <button 
                @click="goToSearch(dataset)" 
                class="btn-action-link"
                title="搜索知识库"
              >
                <Search :size="16" />
                <span>搜索</span>
              </button>
            </div>
            
            <div class="management-actions">
              <button @click.stop="editDataset(dataset)" class="btn-small btn-edit">
                <Edit2 :size="14" />
                编辑
              </button>
              <button @click.stop="deleteDataset(dataset.id)" class="btn-small btn-danger">
                <Trash2 :size="14" />
                删除
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 创建/编辑对话框 -->
    <div v-if="showCreateDialog" class="dialog-overlay" @click="showCreateDialog = false">
      <div class="dialog" @click.stop>
        <h2>{{ editingDataset ? '编辑知识库' : '创建知识库' }}</h2>
        <form @submit.prevent="saveDataset">
          <div class="form-group">
            <label>名称</label>
            <input v-model="form.name" required />
          </div>
          <div class="form-group">
            <label>描述</label>
            <textarea v-model="form.description" rows="3"></textarea>
          </div>
          <div class="form-group">
            <label>访问级别</label>
            <select v-model="form.accessLevel">
              <option value="private">私有</option>
              <option value="team">团队</option>
              <option value="public">公开</option>
            </select>
          </div>
          <div class="form-actions">
            <button type="button" @click="showCreateDialog = false" class="btn-secondary">取消</button>
            <button type="submit" class="btn-primary">保存</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { FileText, Upload, Search, Edit2, Trash2 } from 'lucide-vue-next';

interface Dataset {
  id: string;
  name: string;
  description?: string;
  accessLevel: string;
  documentCount: number;
  totalSize: number;
}

const router = useRouter();
const datasets = ref<Dataset[]>([]);
const loading = ref(false);
const showCreateDialog = ref(false);
const editingDataset = ref<Dataset | null>(null);

const form = ref({
  name: '',
  description: '',
  accessLevel: 'private'
});

const API_BASE = 'http://localhost:3000/api';

onMounted(() => {
  loadDatasets();
});

async function loadDatasets() {
  loading.value = true;
  try {
    const response = await fetch(`${API_BASE}/datasets`);
    const data = await response.json();
    if (data.success) {
      datasets.value = data.data.datasets;
    }
  } catch (error) {
    console.error('加载知识库失败:', error);
  } finally {
    loading.value = false;
  }
}

function selectDataset(dataset: Dataset) {
  // 使用 Vue Router 跳转到文档管理页面
  router.push(`/datasets/${dataset.id}/documents`);
}

function goToUpload(dataset: Dataset) {
  // 跳转到文档管理页面（上传功能在文档管理页面）
  router.push(`/datasets/${dataset.id}/documents`);
}

function goToSearch(dataset: Dataset) {
  // 跳转到知识库搜索页面，并传递数据集ID
  router.push({
    path: '/knowledge-search',
    query: { datasetId: dataset.id }
  });
}

function editDataset(dataset: Dataset) {
  editingDataset.value = dataset;
  form.value = {
    name: dataset.name,
    description: dataset.description || '',
    accessLevel: dataset.accessLevel
  };
  showCreateDialog.value = true;
}

async function saveDataset() {
  try {
    const url = editingDataset.value 
      ? `${API_BASE}/datasets/${editingDataset.value.id}`
      : `${API_BASE}/datasets`;
    
    const method = editingDataset.value ? 'PUT' : 'POST';

    const payload = {
      name: form.value.name,
      description: form.value.description,
      accessLevel: form.value.accessLevel,
      indexingConfig: {
        enableVector: true,
        enablePageIndex: true,
        enableKeyword: true,
        vectorModel: 'text-embedding-ada-002',
        chunkSize: 1000,
        chunkOverlap: 200,
        searchWeights: {
          vectorWeight: 0.4,
          keywordWeight: 0.3,
          pageIndexWeight: 0.3
        }
      }
    };

    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    
    if (data.success) {
      showCreateDialog.value = false;
      editingDataset.value = null;
      form.value = { name: '', description: '', accessLevel: 'private' };
      await loadDatasets();
    } else {
      alert(data.error || '保存失败');
    }
  } catch (error) {
    console.error('保存知识库失败:', error);
    alert('保存失败');
  }
}

async function deleteDataset(id: string) {
  if (!confirm('确定要删除这个知识库吗？')) return;

  try {
    const response = await fetch(`${API_BASE}/datasets/${id}`, {
      method: 'DELETE'
    });

    const data = await response.json();
    
    if (data.success) {
      await loadDatasets();
    } else {
      alert(data.error || '删除失败');
    }
  } catch (error) {
    console.error('删除知识库失败:', error);
    alert('删除失败');
  }
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}
</script>

<style scoped>
.knowledge-base-view {
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
}

.dataset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 20px;
}

.dataset-card {
  border: 1px solid #ddd;
  border-radius: 8px;
  overflow: hidden;
  transition: all 0.3s;
  display: flex;
  flex-direction: column;
}

.dataset-card:hover {
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  transform: translateY(-2px);
}

.card-header-section {
  padding: 20px;
  cursor: pointer;
  flex: 1;
}

.card-header-section:hover {
  background: #f8f9fa;
}

.dataset-card h3 {
  margin: 0 0 10px 0;
}

.description {
  color: #666;
  font-size: 14px;
  margin-bottom: 15px;
}

.stats {
  display: flex;
  gap: 15px;
  font-size: 13px;
  color: #888;
  margin-bottom: 0;
}

.card-actions-section {
  border-top: 1px solid #e9ecef;
  background: #f8f9fa;
  padding: 12px 16px;
}

.quick-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid #e9ecef;
}

.btn-action-link {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  background: white;
  border: 1px solid #dee2e6;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
  color: #495057;
  transition: all 0.2s;
}

.btn-action-link:hover {
  background: #007bff;
  color: white;
  border-color: #007bff;
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(0,123,255,0.2);
}

.btn-action-link svg {
  flex-shrink: 0;
}

.management-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.btn-primary, .btn-secondary, .btn-small, .btn-danger, .btn-edit {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.2s;
}

.btn-primary {
  background: #007bff;
  color: white;
}

.btn-secondary {
  background: #6c757d;
  color: white;
}

.btn-small {
  padding: 6px 12px;
  font-size: 12px;
  background: #f8f9fa;
  color: #333;
}

.btn-small:hover {
  background: #e9ecef;
}

.btn-edit {
  background: #17a2b8;
  color: white;
}

.btn-edit:hover {
  background: #138496;
}

.btn-danger {
  background: #dc3545;
  color: white;
}

.btn-danger:hover {
  background: #c82333;
}

.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.dialog {
  background: white;
  padding: 30px;
  border-radius: 8px;
  width: 500px;
  max-width: 90%;
}

.form-group {
  margin-bottom: 20px;
}

.form-group label {
  display: block;
  margin-bottom: 5px;
  font-weight: 500;
}

.form-group input,
.form-group textarea,
.form-group select {
  width: 100%;
  padding: 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.form-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

.loading, .empty {
  text-align: center;
  padding: 40px;
  color: #666;
}
</style>
