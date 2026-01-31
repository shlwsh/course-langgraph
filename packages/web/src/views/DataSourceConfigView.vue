<template>
  <div class="datasource-config">
    <div class="header">
      <h3>数据源配置</h3>
      <button @click="saveConfig" class="btn-primary">保存配置</button>
    </div>

    <div class="config-form">
      <!-- 数据源类型选择 -->
      <div class="form-group">
        <label>数据源类型</label>
        <select v-model="config.type" @change="handleTypeChange" class="form-control">
          <option value="file_upload">文件上传</option>
          <option value="notion">Notion 同步</option>
          <option value="web_crawl">网站抓取</option>
          <option value="api">API 接口</option>
        </select>
      </div>

      <!-- 启用状态 -->
      <div class="form-group">
        <label class="checkbox-label">
          <input type="checkbox" v-model="config.enabled" />
          <span>启用此数据源</span>
        </label>
      </div>

      <!-- 文件上传配置 -->
      <div v-if="config.type === 'file_upload'" class="config-section">
        <h4>文件上传设置</h4>
        <div class="form-group">
          <label>允许的文件类型</label>
          <input 
            v-model="fileUploadConfig.allowedFileTypesStr" 
            type="text" 
            class="form-control"
            placeholder=".txt,.md,.json,.pdf,.docx"
          />
          <small>用逗号分隔多个文件类型</small>
        </div>
        <div class="form-group">
          <label>最大文件大小 (MB)</label>
          <input 
            v-model.number="fileUploadConfig.maxFileSizeMB" 
            type="number" 
            class="form-control"
            min="1"
            max="100"
          />
        </div>
      </div>

      <!-- Notion 配置 -->
      <div v-if="config.type === 'notion'" class="config-section">
        <h4>Notion 同步设置</h4>
        <div class="form-group">
          <label>API 密钥 *</label>
          <input 
            v-model="notionConfig.apiKey" 
            type="password" 
            class="form-control"
            placeholder="secret_xxxxx"
            required
          />
        </div>
        <div class="form-group">
          <label>Database ID</label>
          <input 
            v-model="notionConfig.databaseId" 
            type="text" 
            class="form-control"
            placeholder="可选"
          />
        </div>
        <div class="form-group">
          <label>Page IDs</label>
          <input 
            v-model="notionConfig.pageIdsStr" 
            type="text" 
            class="form-control"
            placeholder="用逗号分隔多个 Page ID"
          />
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" v-model="notionConfig.includeSubpages" />
            <span>包含子页面</span>
          </label>
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" v-model="notionConfig.syncProperties" />
            <span>同步属性</span>
          </label>
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" v-model="notionConfig.autoSync" />
            <span>自动同步</span>
          </label>
        </div>
        <div v-if="notionConfig.autoSync" class="form-group">
          <label>同步间隔 (分钟)</label>
          <input 
            v-model.number="notionConfig.syncInterval" 
            type="number" 
            class="form-control"
            min="5"
            max="1440"
          />
        </div>
      </div>

      <!-- 网站抓取配置 -->
      <div v-if="config.type === 'web_crawl'" class="config-section">
        <h4>网站抓取设置</h4>
        <div class="form-group">
          <label>网站 URL 列表 *</label>
          <textarea 
            v-model="webCrawlConfig.urlsStr" 
            class="form-control"
            rows="4"
            placeholder="每行一个 URL&#10;https://example.com&#10;https://example.com/docs"
            required
          ></textarea>
        </div>
        <div class="form-group">
          <label>最大抓取深度</label>
          <input 
            v-model.number="webCrawlConfig.maxDepth" 
            type="number" 
            class="form-control"
            min="1"
            max="10"
          />
        </div>
        <div class="form-group">
          <label>抓取延迟 (毫秒)</label>
          <input 
            v-model.number="webCrawlConfig.crawlDelay" 
            type="number" 
            class="form-control"
            min="100"
            max="10000"
          />
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" v-model="webCrawlConfig.followExternalLinks" />
            <span>跟随外部链接</span>
          </label>
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" v-model="webCrawlConfig.respectRobotsTxt" />
            <span>遵守 robots.txt</span>
          </label>
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" v-model="webCrawlConfig.autoSync" />
            <span>自动同步</span>
          </label>
        </div>
        <div v-if="webCrawlConfig.autoSync" class="form-group">
          <label>同步间隔 (分钟)</label>
          <input 
            v-model.number="webCrawlConfig.syncInterval" 
            type="number" 
            class="form-control"
            min="30"
            max="10080"
          />
        </div>
      </div>

      <!-- API 配置 -->
      <div v-if="config.type === 'api'" class="config-section">
        <h4>API 接口设置</h4>
        <div class="form-group">
          <label>API 端点 *</label>
          <input 
            v-model="apiConfig.endpoint" 
            type="url" 
            class="form-control"
            placeholder="https://api.example.com/documents"
            required
          />
        </div>
        <div class="form-group">
          <label>认证类型</label>
          <select v-model="apiConfig.authType" class="form-control">
            <option value="none">无需认证</option>
            <option value="bearer">Bearer Token</option>
            <option value="apikey">API Key</option>
          </select>
        </div>
        <div v-if="apiConfig.authType !== 'none'" class="form-group">
          <label>认证令牌</label>
          <input 
            v-model="apiConfig.authToken" 
            type="password" 
            class="form-control"
            placeholder="输入认证令牌"
          />
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" v-model="apiConfig.autoSync" />
            <span>自动同步</span>
          </label>
        </div>
        <div v-if="apiConfig.autoSync" class="form-group">
          <label>同步间隔 (分钟)</label>
          <input 
            v-model.number="apiConfig.syncInterval" 
            type="number" 
            class="form-control"
            min="5"
            max="1440"
          />
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="actions">
        <button 
          v-if="config.type !== 'file_upload'" 
          @click="testConnection" 
          class="btn-secondary"
          :disabled="testing"
        >
          {{ testing ? '测试中...' : '测试连接' }}
        </button>
        <button 
          v-if="config.enabled && config.type !== 'file_upload'" 
          @click="triggerSync" 
          class="btn-secondary"
          :disabled="syncing"
        >
          {{ syncing ? '同步中...' : '立即同步' }}
        </button>
      </div>
    </div>

    <!-- 同步历史 -->
    <div v-if="config.type !== 'file_upload'" class="sync-history">
      <h4>同步历史</h4>
      <div v-if="syncHistory.length === 0" class="empty">暂无同步记录</div>
      <div v-else class="history-list">
        <div v-for="record in syncHistory" :key="record.id" class="history-item">
          <span>{{ record.timestamp }}</span>
          <span :class="['status', `status-${record.status}`]">{{ record.status }}</span>
          <span>{{ record.message }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed, watch } from 'vue';
import { useRoute } from 'vue-router';

const route = useRoute();
const datasetId = computed(() => route.params.id as string);

const API_BASE = 'http://localhost:3000/api';

const config = reactive({
  type: 'file_upload' as 'file_upload' | 'notion' | 'web_crawl' | 'api',
  enabled: true,
  lastSyncAt: undefined as string | undefined
});

// 各类型配置
const fileUploadConfig = reactive({
  allowedFileTypesStr: '.txt,.md,.json,.pdf,.docx',
  maxFileSizeMB: 50
});

const notionConfig = reactive({
  apiKey: '',
  databaseId: '',
  pageIdsStr: '',
  includeSubpages: true,
  syncProperties: true,
  autoSync: false,
  syncInterval: 60
});

const webCrawlConfig = reactive({
  urlsStr: '',
  maxDepth: 3,
  followExternalLinks: false,
  respectRobotsTxt: true,
  crawlDelay: 1000,
  autoSync: false,
  syncInterval: 1440
});

const apiConfig = reactive({
  endpoint: '',
  authType: 'none' as 'none' | 'bearer' | 'apikey',
  authToken: '',
  autoSync: false,
  syncInterval: 60
});

const testing = ref(false);
const syncing = ref(false);
const syncHistory = ref<any[]>([]);

onMounted(() => {
  loadConfig();
  loadSyncHistory();
});

async function loadConfig() {
  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}/datasource`);
    const data = await response.json();
    
    if (data.success && data.data.dataSourceConfig) {
      const dsConfig = data.data.dataSourceConfig;
      config.type = dsConfig.type;
      config.enabled = dsConfig.enabled;
      config.lastSyncAt = dsConfig.lastSyncAt;

      // 根据类型加载配置
      if (dsConfig.type === 'file_upload') {
        fileUploadConfig.allowedFileTypesStr = dsConfig.allowedFileTypes?.join(',') || '';
        fileUploadConfig.maxFileSizeMB = (dsConfig.maxFileSize || 50 * 1024 * 1024) / (1024 * 1024);
      } else if (dsConfig.type === 'notion') {
        Object.assign(notionConfig, {
          apiKey: dsConfig.apiKey || '',
          databaseId: dsConfig.databaseId || '',
          pageIdsStr: dsConfig.pageIds?.join(',') || '',
          includeSubpages: dsConfig.includeSubpages,
          syncProperties: dsConfig.syncProperties,
          autoSync: dsConfig.autoSync || false,
          syncInterval: dsConfig.syncInterval || 60
        });
      } else if (dsConfig.type === 'web_crawl') {
        Object.assign(webCrawlConfig, {
          urlsStr: dsConfig.urls?.join('\n') || '',
          maxDepth: dsConfig.maxDepth,
          followExternalLinks: dsConfig.followExternalLinks,
          respectRobotsTxt: dsConfig.respectRobotsTxt,
          crawlDelay: dsConfig.crawlDelay,
          autoSync: dsConfig.autoSync || false,
          syncInterval: dsConfig.syncInterval || 1440
        });
      } else if (dsConfig.type === 'api') {
        Object.assign(apiConfig, {
          endpoint: dsConfig.endpoint || '',
          authType: dsConfig.authType || 'none',
          authToken: dsConfig.authToken || '',
          autoSync: dsConfig.autoSync || false,
          syncInterval: dsConfig.syncInterval || 60
        });
      }
    }
  } catch (error) {
    console.error('加载数据源配置失败:', error);
  }
}

async function loadSyncHistory() {
  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}/datasource/sync-history`);
    const data = await response.json();
    if (data.success) {
      syncHistory.value = data.data.history;
    }
  } catch (error) {
    console.error('加载同步历史失败:', error);
  }
}

function handleTypeChange() {
  // 类型切换时重置配置
  config.enabled = true;
}

async function saveConfig() {
  try {
    let dataSourceConfig: any = {
      type: config.type,
      enabled: config.enabled
    };

    // 根据类型构建配置
    if (config.type === 'file_upload') {
      dataSourceConfig.allowedFileTypes = fileUploadConfig.allowedFileTypesStr
        .split(',')
        .map(t => t.trim())
        .filter(t => t);
      dataSourceConfig.maxFileSize = fileUploadConfig.maxFileSizeMB * 1024 * 1024;
    } else if (config.type === 'notion') {
      if (!notionConfig.apiKey) {
        alert('请输入 Notion API 密钥');
        return;
      }
      dataSourceConfig = {
        ...dataSourceConfig,
        apiKey: notionConfig.apiKey,
        databaseId: notionConfig.databaseId || undefined,
        pageIds: notionConfig.pageIdsStr
          .split(',')
          .map(id => id.trim())
          .filter(id => id),
        includeSubpages: notionConfig.includeSubpages,
        syncProperties: notionConfig.syncProperties,
        autoSync: notionConfig.autoSync,
        syncInterval: notionConfig.autoSync ? notionConfig.syncInterval : undefined
      };
    } else if (config.type === 'web_crawl') {
      const urls = webCrawlConfig.urlsStr
        .split('\n')
        .map(url => url.trim())
        .filter(url => url);
      
      if (urls.length === 0) {
        alert('请输入至少一个网站 URL');
        return;
      }

      dataSourceConfig = {
        ...dataSourceConfig,
        urls,
        maxDepth: webCrawlConfig.maxDepth,
        followExternalLinks: webCrawlConfig.followExternalLinks,
        respectRobotsTxt: webCrawlConfig.respectRobotsTxt,
        crawlDelay: webCrawlConfig.crawlDelay,
        autoSync: webCrawlConfig.autoSync,
        syncInterval: webCrawlConfig.autoSync ? webCrawlConfig.syncInterval : undefined
      };
    } else if (config.type === 'api') {
      if (!apiConfig.endpoint) {
        alert('请输入 API 端点');
        return;
      }

      dataSourceConfig = {
        ...dataSourceConfig,
        endpoint: apiConfig.endpoint,
        authType: apiConfig.authType,
        authToken: apiConfig.authType !== 'none' ? apiConfig.authToken : undefined,
        autoSync: apiConfig.autoSync,
        syncInterval: apiConfig.autoSync ? apiConfig.syncInterval : undefined
      };
    }

    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}/datasource`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dataSourceConfig)
    });

    const data = await response.json();
    
    if (data.success) {
      alert('数据源配置保存成功');
    } else {
      alert('保存失败: ' + data.error);
    }
  } catch (error) {
    console.error('保存配置失败:', error);
    alert('保存失败');
  }
}

async function testConnection() {
  testing.value = true;
  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}/datasource/test`, {
      method: 'POST'
    });

    const data = await response.json();
    
    if (data.success) {
      alert(data.data.message);
    } else {
      alert('测试失败: ' + data.error);
    }
  } catch (error) {
    console.error('测试连接失败:', error);
    alert('测试失败');
  } finally {
    testing.value = false;
  }
}

async function triggerSync() {
  syncing.value = true;
  try {
    const response = await fetch(`${API_BASE}/datasets/${datasetId.value}/datasource/sync`, {
      method: 'POST'
    });

    const data = await response.json();
    
    if (data.success) {
      alert(data.data.message);
      await loadSyncHistory();
    } else {
      alert('同步失败: ' + data.error);
    }
  } catch (error) {
    console.error('触发同步失败:', error);
    alert('同步失败');
  } finally {
    syncing.value = false;
  }
}
</script>

<style scoped>
.datasource-config {
  padding: 20px;
  max-width: 800px;
  margin: 0 auto;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
}

.header h3 {
  margin: 0;
}

.config-form {
  background: white;
  padding: 20px;
  border-radius: 8px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

.form-group {
  margin-bottom: 20px;
}

.form-group label {
  display: block;
  margin-bottom: 8px;
  font-weight: 500;
  color: #333;
}

.form-group small {
  display: block;
  margin-top: 4px;
  color: #666;
  font-size: 12px;
}

.form-control {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 14px;
}

.form-control:focus {
  outline: none;
  border-color: #007bff;
}

textarea.form-control {
  resize: vertical;
  font-family: monospace;
}

.checkbox-label {
  display: flex;
  align-items: center;
  cursor: pointer;
  font-weight: normal;
}

.checkbox-label input[type="checkbox"] {
  margin-right: 8px;
}

.config-section {
  margin-top: 30px;
  padding-top: 20px;
  border-top: 1px solid #eee;
}

.config-section h4 {
  margin: 0 0 20px 0;
  color: #555;
}

.actions {
  display: flex;
  gap: 10px;
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid #eee;
}

.btn-primary, .btn-secondary {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.btn-primary {
  background: #007bff;
  color: white;
}

.btn-primary:hover {
  background: #0056b3;
}

.btn-secondary {
  background: #6c757d;
  color: white;
}

.btn-secondary:hover {
  background: #5a6268;
}

.btn-secondary:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.sync-history {
  margin-top: 30px;
  background: white;
  padding: 20px;
  border-radius: 8px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

.sync-history h4 {
  margin: 0 0 15px 0;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.history-item {
  display: flex;
  gap: 15px;
  padding: 10px;
  background: #f8f9fa;
  border-radius: 4px;
  font-size: 14px;
}

.status {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.status-success {
  background: #d1e7dd;
  color: #0f5132;
}

.status-failed {
  background: #f8d7da;
  color: #842029;
}

.status-pending {
  background: #fff3cd;
  color: #856404;
}

.empty {
  text-align: center;
  padding: 20px;
  color: #666;
}
</style>
