<script setup lang="ts">
import { Document, Download } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { fileServiceClient, type PageIndexEntry } from '../api/file-service';

const route = useRoute();
const loading = ref(false);
const entries = ref<PageIndexEntry[]>([]);
const fileId = computed(() => route.params.id as string);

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
        const label = entry.title || 
                     (entry.content ? entry.content.substring(0, 50) + (entry.content.length > 50 ? '...' : '') : '未命名节点');
        
        nodeMap.set(entry.id, {
            id: entry.id,
            label: label,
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
const treeData = computed(() => buildTree(entries.value));

/**
 * 选中的节点
 */
const selectedNode = ref<TreeNode | null>(null);

/**
 * 统计信息
 */
const statistics = computed(() => {
    const maxLevel = Math.max(...entries.value.map(e => e.level || 0));
    return {
        totalNodes: entries.value.length,
        maxLevel: maxLevel,
        nodeTypes: [...new Set(entries.value.map(e => e.nodeType))].length
    };
});

/**
 * 加载 PageIndex 数据
 */
const loadPageIndex = async () => {
    loading.value = true;
    try {
        const structure = await fileServiceClient.getStructure(fileId.value);
        entries.value = structure;
        
        if (structure.length === 0) {
            ElMessage.warning('该文档没有 PageIndex 数据');
        }
    } catch (error: any) {
        ElMessage.error(error.message || '加载 PageIndex 失败');
    } finally {
        loading.value = false;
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
    const dataStr = JSON.stringify(entries.value, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pageindex_${fileId.value}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    ElMessage.success('导出成功');
};

// 挂载时加载数据
onMounted(() => {
    loadPageIndex();
});
</script>

<template>
    <div class="pageindex-viewer">
        <div class="header">
            <h1>PageIndex 查看器</h1>
            <el-button type="primary" :icon="Download" @click="exportToJson">
                导出 JSON
            </el-button>
        </div>

        <!-- 统计信息 -->
        <el-card class="stats-card">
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
        <div class="content">
            <!-- 左侧：树形结构 -->
            <el-card class="tree-card" v-loading="loading">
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
                    <template #default="{ node }">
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
    </div>
</template>

<style scoped>
.pageindex-viewer {
    padding: 20px;
    height: 100%;
    display: flex;
    flex-direction: column;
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
    flex: 1;
    overflow: hidden;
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
