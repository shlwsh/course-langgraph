<script setup lang="ts">
import { Delete, Document, Download, Refresh, Search, Upload } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, onMounted, ref } from 'vue';
import { fileServiceClient, type FileMetadata, type PageIndexEntry, type SearchOptions } from '../api/file-service';

// Tab 切换
const activeTab = ref('files');

// 文件管理器状态
const loading = ref(false);
const files = ref<FileMetadata[]>([]);
const total = ref(0);
const currentPage = ref(1);
const pageSize = ref(20);

// 搜索条件
const searchForm = ref<SearchOptions>({
    filename: '',
    mimeType: '',
    page: 1,
    pageSize: 20,
    sortBy: 'createdAt',
    sortOrder: 'desc'
});

// 上传相关
const uploadDialogVisible = ref(false);
const uploadFiles = ref<File[]>([]);

// PageIndex 查看器状态
const selectedFileId = ref<string>('');
const pageIndexEntries = ref<PageIndexEntry[]>([]);
const pageIndexLoading = ref(false);

/**
 * 树节点数据结构
 */
interface TreeNode {
    id: string;
    label: string;
    children?: TreeNode[];
    data: PageIndexEntry;
}

/**
 * 构建树结构
 */
const buildTree = (entries: PageIndexEntry[]): TreeNode[] => {
    const nodeMap = new Map<string, TreeNode>();
    const roots: TreeNode[] = [];

    // 创建所有节点
    entries.forEach(entry => {
        nodeMap.set(entry.id, {
            id: entry.id,
            label: entry.title || entry.content || '未命名节点',
            children: [],
            data: entry
        });
    });

    // 构建父子关系
    entries.forEach(entry => {
        const node = nodeMap.get(entry.id);
        if (!node) return;

        if (entry.parentId && nodeMap.has(entry.parentId)) {
            const parent = nodeMap.get(entry.parentId);
            if (parent && parent.children) {
                parent.children.push(node);
            }
        } else {
            roots.push(node);
        }
    });

    return roots;
};

/**
 * 树形数据
 */
const treeData = computed(() => buildTree(pageIndexEntries.value));

/**
 * 选中的节点
 */
const selectedNode = ref<TreeNode | null>(null);

/**
 * 统计信息
 */
const statistics = computed(() => {
    if (pageIndexEntries.value.length === 0) {
        return { totalNodes: 0, maxLevel: 0, nodeTypes: 0 };
    }
    const maxLevel = Math.max(...pageIndexEntries.value.map(e => e.level || 0));
    return {
        totalNodes: pageIndexEntries.value.length,
        maxLevel: maxLevel,
        nodeTypes: [...new Set(pageIndexEntries.value.map(e => e.nodeType))].length
    };
});

/**
 * 加载文件列表
 */
const loadFiles = async () => {
    loading.value = true;
    try {
        const result = await fileServiceClient.searchFiles({
            ...searchForm.value,
            page: currentPage.value,
            pageSize: pageSize.value
        });
        
        files.value = result.files;
        total.value = result.total;
    } catch (error: any) {
        ElMessage.error(error.message || '加载文件列表失败');
    } finally {
        loading.value = false;
    }
};

/**
 * 搜索文件
 */
const handleSearch = () => {
    currentPage.value = 1;
    loadFiles();
};

/**
 * 重置搜索
 */
const handleReset = () => {
    searchForm.value = {
        filename: '',
        mimeType: '',
        page: 1,
        pageSize: 20,
        sortBy: 'createdAt',
        sortOrder: 'desc'
    };
    currentPage.value = 1;
    loadFiles();
};

/**
 * 处理文件上传
 */
const handleUpload = async () => {
    if (uploadFiles.value.length === 0) {
        ElMessage.warning('请选择要上传的文件');
        return;
    }

    loading.value = true;
    try {
        await fileServiceClient.uploadFiles(uploadFiles.value);
        ElMessage.success('文件上传成功');
        uploadDialogVisible.value = false;
        uploadFiles.value = [];
        loadFiles();
    } catch (error: any) {
        ElMessage.error(error.message || '文件上传失败');
    } finally {
        loading.value = false;
    }
};

/**
 * 处理文件下载
 */
const handleDownload = async (file: FileMetadata) => {
    try {
        const blob = await fileServiceClient.downloadFile(file.id);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.originalFilename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        ElMessage.success('文件下载成功');
    } catch (error: any) {
        ElMessage.error(error.message || '文件下载失败');
    }
};

/**
 * 处理文件删除
 */
const handleDelete = async (file: FileMetadata, hard: boolean = false) => {
    try {
        await ElMessageBox.confirm(
            `确定要${hard ? '永久' : ''}删除文件 "${file.originalFilename}" 吗？`,
            '确认删除',
            {
                confirmButtonText: '确定',
                cancelButtonText: '取消',
                type: 'warning'
            }
        );

        await fileServiceClient.deleteFile(file.id, hard);
        ElMessage.success('文件删除成功');
        loadFiles();
    } catch (error: any) {
        if (error !== 'cancel') {
            ElMessage.error(error.message || '文件删除失败');
        }
    }
};

/**
 * 查看 PageIndex
 */
const handleViewPageIndex = async (file: FileMetadata) => {
    selectedFileId.value = file.id;
    activeTab.value = 'pageindex';
    await loadPageIndex();
};

/**
 * 加载 PageIndex 数据
 */
const loadPageIndex = async () => {
    if (!selectedFileId.value) {
        ElMessage.warning('请先选择一个文件');
        return;
    }

    pageIndexLoading.value = true;
    try {
        const structure = await fileServiceClient.getStructure(selectedFileId.value);
        pageIndexEntries.value = structure;
        
        if (structure.length === 0) {
            ElMessage.warning('该文档没有 PageIndex 数据');
        }
    } catch (error: any) {
        ElMessage.error(error.message || '加载 PageIndex 失败');
    } finally {
        pageIndexLoading.value = false;
    }
};

/**
 * 处理节点点击
 */
const handleNodeClick = (data: TreeNode) => {
    selectedNode.value = data;
};

/**
 * 导出为 JSON
 */
const exportToJson = () => {
    const dataStr = JSON.stringify(pageIndexEntries.value, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pageindex_${selectedFileId.value}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    ElMessage.success('导出成功');
};

/**
 * 格式化文件大小
 */
const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
};

/**
 * 格式化日期
 */
const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN');
};

/**
 * 页码改变
 */
const handlePageChange = (page: number) => {
    currentPage.value = page;
    loadFiles();
};

/**
 * 页大小改变
 */
const handleSizeChange = (size: number) => {
    pageSize.value = size;
    currentPage.value = 1;
    loadFiles();
};

// 挂载时加载数据
onMounted(() => {
    loadFiles();
});
</script>

<template>
    <div class="file-management">
        <div class="header">
            <h1>文件管理</h1>
        </div>

        <el-tabs v-model="activeTab" class="tabs">
            <!-- 文件管理器 Tab -->
            <el-tab-pane label="文件管理器" name="files">
                <div class="file-manager">
                    <div class="toolbar">
                        <el-button type="primary" :icon="Upload" @click="uploadDialogVisible = true">
                            上传文件
                        </el-button>
                    </div>

                    <!-- 搜索表单 -->
                    <el-card class="search-card">
                        <el-form :model="searchForm" inline>
                            <el-form-item label="文件名">
                                <el-input 
                                    v-model="searchForm.filename" 
                                    placeholder="请输入文件名"
                                    clearable
                                    @keyup.enter="handleSearch"
                                />
                            </el-form-item>
                            <el-form-item label="文件类型">
                                <el-input 
                                    v-model="searchForm.mimeType" 
                                    placeholder="请输入 MIME 类型"
                                    clearable
                                    @keyup.enter="handleSearch"
                                />
                            </el-form-item>
                            <el-form-item>
                                <el-button type="primary" :icon="Search" @click="handleSearch">
                                    搜索
                                </el-button>
                                <el-button :icon="Refresh" @click="handleReset">
                                    重置
                                </el-button>
                            </el-form-item>
                        </el-form>
                    </el-card>

                    <!-- 文件列表 -->
                    <el-card class="table-card">
                        <el-table 
                            :data="files" 
                            v-loading="loading"
                            stripe
                            style="width: 100%"
                        >
                            <el-table-column prop="originalFilename" label="文件名" min-width="200" />
                            <el-table-column prop="mimeType" label="类型" width="150" />
                            <el-table-column label="大小" width="120">
                                <template #default="{ row }">
                                    {{ formatFileSize(row.size) }}
                                </template>
                            </el-table-column>
                            <el-table-column label="引用计数" width="100">
                                <template #default="{ row }">
                                    {{ row.referenceCount }}
                                </template>
                            </el-table-column>
                            <el-table-column label="创建时间" width="180">
                                <template #default="{ row }">
                                    {{ formatDate(row.createdAt) }}
                                </template>
                            </el-table-column>
                            <el-table-column label="操作" width="280" fixed="right">
                                <template #default="{ row }">
                                    <el-button 
                                        type="primary" 
                                        size="small" 
                                        :icon="Download"
                                        @click="handleDownload(row)"
                                    >
                                        下载
                                    </el-button>
                                    <el-button 
                                        type="info" 
                                        size="small" 
                                        :icon="Document"
                                        @click="handleViewPageIndex(row)"
                                    >
                                        查看结构
                                    </el-button>
                                    <el-button 
                                        type="danger" 
                                        size="small" 
                                        :icon="Delete"
                                        @click="handleDelete(row, false)"
                                    >
                                        删除
                                    </el-button>
                                </template>
                            </el-table-column>
                        </el-table>

                        <!-- 分页 -->
                        <div class="pagination">
                            <el-pagination
                                v-model:current-page="currentPage"
                                v-model:page-size="pageSize"
                                :page-sizes="[10, 20, 50, 100]"
                                :total="total"
                                layout="total, sizes, prev, pager, next, jumper"
                                @current-change="handlePageChange"
                                @size-change="handleSizeChange"
                            />
                        </div>
                    </el-card>
                </div>
            </el-tab-pane>

            <!-- PageIndex 查看器 Tab -->
            <el-tab-pane label="PageIndex 查看器" name="pageindex">
                <div class="pageindex-viewer">
                    <div class="toolbar">
                        <el-button type="primary" :icon="Download" @click="exportToJson" :disabled="!selectedFileId">
                            导出 JSON
                        </el-button>
                    </div>

                    <!-- 统计信息 -->
                    <el-card class="stats-card" v-if="selectedFileId">
                        <div class="stats">
                            <div class="stat-item">
                                <span class="stat-label">节点总数：</span>
                                <span class="stat-value">{{ statistics.totalNodes }}</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">最大层级：</span>
                                <span class="stat-value">{{ statistics.maxLevel }}</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">节点类型：</span>
                                <span class="stat-value">{{ statistics.nodeTypes }}</span>
                            </div>
                        </div>
                    </el-card>

                    <!-- 主内容区 -->
                    <div class="content" v-if="selectedFileId">
                        <!-- 左侧：树形结构 -->
                        <el-card class="tree-card" v-loading="pageIndexLoading">
                            <template #header>
                                <div class="card-header">
                                    <span>文档结构</span>
                                </div>
                            </template>
                            <el-tree
                                :data="treeData"
                                :props="{ label: 'label', children: 'children' }"
                                node-key="id"
                                default-expand-all
                                @node-click="handleNodeClick"
                            >
                                <template #default="{ node, data }">
                                    <span class="tree-node">
                                        <el-icon><Document /></el-icon>
                                        <span>{{ node.label }}</span>
                                    </span>
                                </template>
                            </el-tree>
                        </el-card>

                        <!-- 右侧：节点详情 -->
                        <el-card class="detail-card">
                            <template #header>
                                <div class="card-header">
                                    <span>节点详情</span>
                                </div>
                            </template>
                            <div v-if="selectedNode" class="node-detail">
                                <el-descriptions :column="1" border>
                                    <el-descriptions-item label="标题">
                                        {{ selectedNode.data.title || '-' }}
                                    </el-descriptions-item>
                                    <el-descriptions-item label="内容">
                                        <div class="content-text">
                                            {{ selectedNode.data.content || '-' }}
                                        </div>
                                    </el-descriptions-item>
                                    <el-descriptions-item label="节点类型">
                                        {{ selectedNode.data.nodeType }}
                                    </el-descriptions-item>
                                    <el-descriptions-item label="层级">
                                        {{ selectedNode.data.level || '-' }}
                                    </el-descriptions-item>
                                    <el-descriptions-item label="位置">
                                        {{ selectedNode.data.position }}
                                    </el-descriptions-item>
                                    <el-descriptions-item label="路径">
                                        {{ selectedNode.data.path || '-' }}
                                    </el-descriptions-item>
                                    <el-descriptions-item label="语义标签">
                                        <el-tag 
                                            v-for="tag in selectedNode.data.semanticTags" 
                                            :key="tag"
                                            size="small"
                                            style="margin-right: 5px;"
                                        >
                                            {{ tag }}
                                        </el-tag>
                                        <span v-if="!selectedNode.data.semanticTags || selectedNode.data.semanticTags.length === 0">
                                            -
                                        </span>
                                    </el-descriptions-item>
                                    <el-descriptions-item label="元数据">
                                        <pre v-if="selectedNode.data.metadata">{{ JSON.stringify(selectedNode.data.metadata, null, 2) }}</pre>
                                        <span v-else>-</span>
                                    </el-descriptions-item>
                                </el-descriptions>
                            </div>
                            <el-empty v-else description="请选择一个节点查看详情" />
                        </el-card>
                    </div>

                    <!-- 未选择文件提示 -->
                    <el-empty v-else description="请先在文件管理器中选择一个文件" />
                </div>
            </el-tab-pane>
        </el-tabs>

        <!-- 上传对话框 -->
        <el-dialog 
            v-model="uploadDialogVisible" 
            title="上传文件" 
            width="500px"
        >
            <el-upload
                v-model:file-list="uploadFiles"
                drag
                multiple
                :auto-upload="false"
            >
                <el-icon class="el-icon--upload"><upload-filled /></el-icon>
                <div class="el-upload__text">
                    将文件拖到此处，或<em>点击上传</em>
                </div>
            </el-upload>
            
            <template #footer>
                <el-button @click="uploadDialogVisible = false">取消</el-button>
                <el-button type="primary" @click="handleUpload" :loading="loading">
                    确定上传
                </el-button>
            </template>
        </el-dialog>
    </div>
</template>

<style scoped>
.file-management {
    padding: 20px;
    height: 100%;
    display: flex;
    flex-direction: column;
}

.header {
    margin-bottom: 20px;
}

.header h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 600;
}

.tabs {
    flex: 1;
    display: flex;
    flex-direction: column;
}

.tabs :deep(.el-tabs__content) {
    flex: 1;
    overflow: hidden;
}

.tabs :deep(.el-tab-pane) {
    height: 100%;
    overflow-y: auto;
}

.toolbar {
    margin-bottom: 20px;
}

.search-card {
    margin-bottom: 20px;
}

.table-card {
    margin-bottom: 20px;
}

.pagination {
    margin-top: 20px;
    display: flex;
    justify-content: flex-end;
}

.stats-card {
    margin-bottom: 20px;
}

.stats {
    display: flex;
    gap: 40px;
}

.stat-item {
    display: flex;
    align-items: center;
    gap: 8px;
}

.stat-label {
    font-size: 14px;
    color: #606266;
}

.stat-value {
    font-size: 18px;
    font-weight: 600;
    color: #409eff;
}

.content {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    height: calc(100% - 120px);
}

.tree-card,
.detail-card {
    height: 100%;
    display: flex;
    flex-direction: column;
}

.tree-card :deep(.el-card__body),
.detail-card :deep(.el-card__body) {
    flex: 1;
    overflow-y: auto;
}

.card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.tree-node {
    display: flex;
    align-items: center;
    gap: 8px;
}

.node-detail {
    padding: 10px;
}

.content-text {
    max-height: 200px;
    overflow-y: auto;
    white-space: pre-wrap;
    word-break: break-word;
}

pre {
    background: #f5f7fa;
    padding: 10px;
    border-radius: 4px;
    overflow-x: auto;
    font-size: 12px;
}
</style>
