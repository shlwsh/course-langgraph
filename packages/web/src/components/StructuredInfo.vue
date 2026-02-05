<template>
  <div class="structured-info">
    <!-- 标题层级 -->
    <div v-if="titleLevel" class="info-item">
      <span class="info-icon">
        <Heading :size="14" />
      </span>
      <span class="info-label">标题层级:</span>
      <span class="info-value">H{{ titleLevel }}</span>
    </div>

    <!-- 所属章节 -->
    <div v-if="sectionPath && sectionPath.length > 0" class="info-item">
      <span class="info-icon">
        <FolderTree :size="14" />
      </span>
      <span class="info-label">章节路径:</span>
      <div class="section-path">
        <span v-for="(section, index) in sectionPath" :key="index" class="section-item">
          {{ section }}
          <ChevronRight v-if="index < sectionPath.length - 1" :size="12" />
        </span>
      </div>
    </div>

    <!-- 内容类型 -->
    <div v-if="contentType" class="info-item">
      <span class="info-icon">
        <component :is="getTypeIcon(contentType)" :size="14" />
      </span>
      <span class="info-label">内容类型:</span>
      <span class="info-value">{{ getTypeText(contentType) }}</span>
    </div>

    <!-- 语义标签 -->
    <div v-if="semanticTags && semanticTags.length > 0" class="info-item">
      <span class="info-icon">
        <Tag :size="14" />
      </span>
      <span class="info-label">语义标签:</span>
      <div class="tags-list">
        <span v-for="tag in semanticTags" :key="tag" class="tag-item">
          {{ tag }}
        </span>
      </div>
    </div>

    <!-- 页面引用 -->
    <div v-if="pageReferences && pageReferences.length > 0" class="info-item">
      <span class="info-icon">
        <FileText :size="14" />
      </span>
      <span class="info-label">页面引用:</span>
      <div class="pages-list">
        <PageReferenceLink
          v-for="page in pageReferences"
          :key="page"
          :document-id="documentId"
          :page-number="page"
          @navigate="handleNavigate"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AlignLeft, ChevronRight, Code, FileText, FolderTree, Heading, List, Table, Tag } from 'lucide-vue-next'
import PageReferenceLink from './PageReferenceLink.vue'

interface Props {
  documentId: string
  titleLevel?: number
  sectionPath?: string[]
  contentType?: 'text' | 'table' | 'list' | 'code' | 'header'
  semanticTags?: string[]
  pageReferences?: number[]
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'navigate', payload: { documentId: string; pageNumber: number }): void
}>()

function getTypeIcon(type: string) {
  const icons: Record<string, any> = {
    text: AlignLeft,
    table: Table,
    list: List,
    code: Code,
    header: Heading
  }
  return icons[type] || AlignLeft
}

function getTypeText(type: string): string {
  const texts: Record<string, string> = {
    text: '段落',
    table: '表格',
    list: '列表',
    code: '代码',
    header: '标题'
  }
  return texts[type] || type
}

function handleNavigate(payload: { documentId: string; pageNumber: number }) {
  emit('navigate', payload)
}
</script>

<style scoped>
.structured-info {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.info-item {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  font-size: 0.8125rem;
}

.info-icon {
  color: var(--accent-blue);
  flex-shrink: 0;
  margin-top: 0.125rem;
}

.info-label {
  color: var(--text-secondary);
  font-weight: 600;
  min-width: 70px;
  flex-shrink: 0;
}

.info-value {
  color: var(--text-primary);
  font-weight: 500;
}

.section-path {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem;
  flex: 1;
}

.section-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--text-primary);
  font-size: 0.75rem;
}

.tags-list,
.pages-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  flex: 1;
}

.tag-item {
  padding: 0.25rem 0.5rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 500;
}
</style>
