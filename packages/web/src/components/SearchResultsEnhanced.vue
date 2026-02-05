<template>
  <div class="search-results-enhanced">
    <!-- 结果头部 -->
    <div class="results-header">
      <div class="results-info">
        <span class="results-count">找到 {{ results.length }} 条结果</span>
        <span class="search-time">耗时 {{ searchTime }}ms</span>
      </div>
      <div class="results-actions">
        <el-select v-model="groupBy" placeholder="分组方式" size="small">
          <el-option label="不分组" value="none" />
          <el-option label="按文档分组" value="document" />
          <el-option label="按页面分组" value="page" />
          <el-option label="按章节分组" value="section" />
        </el-select>
        <el-select v-model="sortBy" placeholder="排序方式" size="small">
          <el-option label="相关性" value="score" />
          <el-option label="文档名" value="filename" />
          <el-option label="页码" value="page" />
        </el-select>
      </div>
    </div>

    <!-- 结果列表 -->
    <div class="results-list">
      <div
        v-for="(result, index) in displayResults"
        :key="index"
        class="result-item"
      >
        <!-- 文档信息 -->
        <div class="result-header">
          <div class="result-title">
            <el-icon><Document /></el-icon>
            <span class="filename">{{ result.metadata.filename }}</span>
            <el-tag v-if="result.metadata.fileType" size="small" type="info">
              {{ result.metadata.fileType.toUpperCase() }}
            </el-tag>
          </div>
          <div class="result-score">
            <el-tooltip content="相关性得分" placement="top">
              <el-tag type="success">{{ (result.score * 100).toFixed(1) }}%</el-tag>
            </el-tooltip>
          </div>
        </div>

        <!-- 页面引用 -->
        <div v-if="result.metadata.pageReferences?.length" class="page-references">
          <el-icon><Link /></el-icon>
          <span>来源页面：</span>
          <el-button
            v-for="page in result.metadata.pageReferences"
            :key="page"
            size="small"
            text
            type="primary"
            @click="jumpToPage(result.documentId, page)"
          >
            第{{ page }}页
          </el-button>
        </div>

        <!-- 结构化信息 -->
        <div v-if="result.metadata.structureInfo" class="structure-info">
          <el-tag v-if="result.metadata.structureInfo.type" size="small">
            {{ getStructureTypeText(result.metadata.structureInfo.type) }}
          </el-tag>
          <span v-if="result.metadata.structureInfo.section" class="section-path">
            {{ result.metadata.structureInfo.section }}
          </span>
        </div>

        <!-- 内容预览 -->
        <div class="result-content" v-html="highlightKeywords(result.content)"></div>

        <!-- 得分详情 -->
        <div class="score-details">
          <el-tooltip content="得分构成" placement="top">
            <div class="score-breakdown">
              <span v-if="result.metadata.relevanceFactors?.vectorScore" class="score-item">
                <el-icon><Histogram /></el-icon>
                向量: {{ (result.metadata.relevanceFactors.vectorScore * 100).toFixed(1) }}%
              </span>
              <span v-if="result.metadata.relevanceFactors?.keywordScore" class="score-item">
                <el-icon><Key /></el-icon>
                关键词: {{ (result.metadata.relevanceFactors.keywordScore * 100).toFixed(1) }}%
              </span>
              <span v-if="result.metadata.relevanceFactors?.pageIndexScore" class="score-item">
                <el-icon><Document /></el-icon>
                PageIndex: {{ (result.metadata.relevanceFactors.pageIndexScore * 100).toFixed(1) }}%
              </span>
            </div>
          </el-tooltip>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Document, Histogram, Key, Link } from '@element-plus/icons-vue';
import { computed, ref } from 'vue';

interface SearchResult {
  documentId: string;
  chunkId: string;
  score: number;
  content: string;
  metadata: {
    filename: string;
    fileType?: string;
    pageReferences?: number[];
    structureInfo?: {
      type?: string;
      section?: string;
    };
    relevanceFactors?: {
      vectorScore?: number;
      keywordScore?: number;
      pageIndexScore?: number;
    };
  };
}

interface Props {
  results: SearchResult[];
  query: string;
  searchTime: number;
}

const props = defineProps<Props>();

const groupBy = ref('none');
const sortBy = ref('score');

const displayResults = computed(() => {
  let sorted = [...props.results];
  
  // 排序
  if (sortBy.value === 'score') {
    sorted.sort((a, b) => b.score - a.score);
  } else if (sortBy.value === 'filename') {
    sorted.sort((a, b) => a.metadata.filename.localeCompare(b.metadata.filename));
  }
  
  return sorted;
});

function highlightKeywords(content: string): string {
  const keywords = props.query.split(/\s+/);
  let highlighted = content;
  
  keywords.forEach(keyword => {
    if (keyword.length < 2) return;
    const regex = new RegExp(`(${keyword})`, 'gi');
    highlighted = highlighted.replace(regex, '<mark>$1</mark>');
  });
  
  return highlighted;
}

function jumpToPage(documentId: string, page: number) {
  // TODO: 实现跳转到文档页面
  console.log('跳转到文档', documentId, '第', page, '页');
}

function getStructureTypeText(type: string): string {
  const typeMap: Record<string, string> = {
    paragraph: '段落',
    header: '标题',
    list: '列表',
    table: '表格',
    code: '代码',
  };
  return typeMap[type] || type;
}
</script>

<style scoped>
.search-results-enhanced {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.results-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: var(--el-bg-color);
  border-radius: 4px;
}

.results-info {
  display: flex;
  gap: 1rem;
  align-items: center;
}

.results-count {
  font-weight: 600;
}

.search-time {
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.results-actions {
  display: flex;
  gap: 0.5rem;
}

.results-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.result-item {
  padding: 1.5rem;
  background: var(--el-bg-color);
  border-radius: 8px;
  border: 1px solid var(--el-border-color);
  transition: all 0.2s;
}

.result-item:hover {
  border-color: var(--el-color-primary);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.result-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
}

.page-references {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.structure-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.section-path {
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.result-content {
  line-height: 1.6;
  margin-bottom: 0.75rem;
}

.result-content :deep(mark) {
  background: var(--el-color-warning-light-7);
  color: var(--el-color-warning-dark-2);
  padding: 0 0.25rem;
  border-radius: 2px;
}

.score-details {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 0.75rem;
}

.score-breakdown {
  display: flex;
  gap: 1rem;
  font-size: 0.875rem;
}

.score-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--el-text-color-secondary);
}
</style>
