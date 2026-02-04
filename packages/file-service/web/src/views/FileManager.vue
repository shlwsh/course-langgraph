<script setup lang="ts">
import { Delete, Download, Refresh, Search, Upload } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { onMounted, ref } from 'vue';
import { fileServiceClient, type FileMetadata, type SearchOptions } from '../api/file-service';

// 状态管理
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
const uploadProgress = ref(0);

// 文件详情
const detailDialogVisible = ref(false);
const selectedFile = ref<FileMetadata | null>(null);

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
    uploadProgress.value = 0;
    
    try {
        await fileServiceClient.uploadFiles(uploadFiles.value, {
            onProgress: (progress) => {
                uploadProgress.value = progress;
            }
        });
        
        ElMessage.success('文件上传成功');
        uploadDialogVisible.value = false;
        uploadFiles.value = [];
        uploadProgress.value = 0;
        loadFiles();
    } catch (error: any) {
        ElMessage.error(error.message || '文件上传失败');
    } finally {
        loading.value = false;
    }
};

/**
 * 查看文件详情
 */
const handleViewDetail = async (file: FileMetadata) => {
    selectedFile.value = file;
    detailDialogVisible.value = true;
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
    <div class="file-manager">
        <div class="header">
            <h1>文件管理器</h1>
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
                            @click="handleViewDetail(row)"
                        >
                            详情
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

        <!-- 文件详情对话框 -->
        <el-dialog 
            v-model="detailDialogVisible" 
            title="文件详情" 
            width="600px"
        >
            <el-descriptions v-if="selectedFile" :column="1" border>
                <el-descriptions-item label="文件名">
                    {{ selectedFile.originalFilename }}
                </el-descriptions-item>
                <el-descriptions-item label="文件类型">
                    {{ selectedFile.mimeType }}
                </el-descriptions-item>
                <el-descriptions-item label="文件大小">
                    {{ formatFileSize(selectedFile.size) }}
                </el-descriptions-item>
                <el-descriptions-item label="内容哈希">
                    {{ selectedFile.contentHash }}
                </el-descriptions-item>
                <el-descriptions-item label="存储路径">
                    {{ selectedFile.storagePath }}
                </el-descriptions-item>
                <el-descriptions-item label="引用计数">
                    {{ selectedFile.referenceCount }}
                </el-descriptions-item>
                <el-descriptions-item label="用户ID">
                    {{ selectedFile.userId || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="主题ID">
                    {{ selectedFile.topicId || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="创建时间">
                    {{ formatDate(selectedFile.createdAt) }}
                </el-descriptions-item>
                <el-descriptions-item label="更新时间">
                    {{ formatDate(selectedFile.updatedAt) }}
                </el-descriptions-item>
                <el-descriptions-item label="删除状态">
                    <el-tag :type="selectedFile.isDeleted ? 'danger' : 'success'">
                        {{ selectedFile.isDeleted ? '已删除' : '正常' }}
                    </el-tag>
                </el-descriptions-item>
                <el-descriptions-item v-if="selectedFile.deletedAt" label="删除时间">
                    {{ formatDate(selectedFile.deletedAt) }}
                </el-descriptions-item>
                <el-descriptions-item v-if="selectedFile.customMetadata" label="自定义元数据">
                    <pre>{{ JSON.stringify(selectedFile.customMetadata, null, 2) }}</pre>
                </el-descriptions-item>
            </el-descriptions>
            
            <template #footer>
                <el-button @click="detailDialogVisible = false">关闭</el-button>
            </template>
        </el-dialog>
    </div>
</template>

<style scoped>
.file-manager {
    padding: 20px;
}

.header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
}

.header h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 600;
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

pre {
    background: #f5f7fa;
    padding: 10px;
    border-radius: 4px;
    overflow-x: auto;
    font-size: 12px;
    max-height: 200px;
    overflow-y: auto;
}
</style>
