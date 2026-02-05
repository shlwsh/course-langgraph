<template>
  <div class="search-results-grouped">
    <!-- 分组模式选择器 -->
    <div class="group-selector">
      <button
        v-for="mode in groupModes"
        :key="mode.value"
        :class="['group-btn', { active: groupBy === mode.value }]"
        @click="groupBy = mode.value"
      >
        <component :is="mode.icon" :size="16" />
        <span>{{ mode.label }}</span>
      </button>
    </div>

    <!-- 分组结果 -->
    <div class="grouped-results">
      <div
        v-for="group in groupedResults"
        :key="group.key"
        class="result-group"
      >
        <div class="group-header" @click="toggleGroup(group.key)">
          <div class="group-title">
            <component :is="getGroupIcon()" :size="18" />
            <span>{{ group.title }}</span>
            <span class="group-count">({{ group.results.length }})</span>
          </div>
          <ChevronDown
            :size="18"
            :class="['expand-icon', { expanded: expandedGroups.has(group.key) }]"
          />
        </div>

        <transition name="expand">
          <div v-show="expandedGroups.has(group.key)" class="group-content">
            <div
              v-for="result in group.results"
              :key="result.chunkId"
              class="result-item"
            >
              <div class="result-header">
                <div class="result-meta">
                  <FileText :size="14" />
                  <span class="result-filename">{{ result.metadata?.filename || '未知文件' }}</span>
                  <span class="result-score">{{ (result.score * 100).toFixed(1) }}%</span>
                </div>
              </div>

              <div class="result-content" v-html="highlightKeywords(result.content)"></div>

              <!-- 结构化信息 -->
              <StructuredInfo
                v-if="hasStructuredInfo(result)"
                :document-id="result.documentId"
                :title-level="result.metadata?.titleLevel"
                :section-path="result.metadata?.sectionPath"
                :content-type="result.metadata?.chunkType"
                :semantic-tags="result.metadata?.semanticTags"
                :page-references="result.metadata?.pageReferences"
                @navigate="handleNavigate"
              />

              <!-- 相关性得分 -->
              <div v-if="result.metadata?.relevanceFactors" class="result-factors">
                <span v-if="result.metadata.relevanceFactors.vectorScore" class="factor-tag">
                  向量: {{ result.metadata.relevanceFactors.vectorScore.toFixed(3) }}
                </span>
                <span v-if="result.metadata.relevanceFactors.keywordScore" class="factor-tag">
                  关键词: {{ result.metadata.relevanceFactors.keywordScore.toFixed(3) }}
                </span>
                <span v-if="result.metadata.relevanceFactors.pageIndexScore" class="factor-tag">
                  PageIndex: {{ result.metadata.relevanceFactors.pageIndexScore.toFixed(3) }}
                </span>
              </div>
            </div>
          </div>
        </transition>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { BookOpen, ChevronDown, File, FileText, Hash } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import StructuredInfo from './StructuredInfo.vue'

interface SearchResult {
  chunkId: string
  documentId: string
  datasetId?: string
  content: string
  score: number
  metadata?: {
    filename?: string
    chunkIndex?: number
    titleLevel?: number
    sectionPath?: string[]
    chunkType?: string
    semanticTags?: string[]
    pageReferences?: number[]
    relevanceFactors?: {
      vectorScore?: number
      keywordScore?: number
      pageIndexScore?: number
    }
  }
}

interface Props {
  results: SearchResult[]
  query?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'navigate', payload: { documentId: string; pageNumber: number }): void
}>()

const groupBy = ref<'document' | 'page' | 'section'>('document')
const expandedGroups = ref(new Set<string>())

const groupModes = [
  { value: 'document', label: '按文档', icon: File },
  { value: 'page', label: '按页面', icon: BookOpen },
  { value: 'section', label: '按章节', icon: Hash }
]

const groupedResults = computed(() => {
  const groups = new Map<string, SearchResult[]>()

  for (const result of props.results) {
    let key: string
    let title: string

    switch (groupBy.value) {
      case 'document':
        key = result.documentId
        title = result.metadata?.filename || '未知文档'
        break
      case 'page':
        const page = result.metadata?.pageReferences?.[0] || 0
        key = `${result.documentId}-page-${page}`
        title = `${result.metadata?.filename || '未知文档'} - 第${page}页`
        break
      case 'section':
        const section = result.metadata?.sectionPath?.join(' > ') || '未分类'
        key = `${result.documentId}-section-${section}`
        title = `${result.metadata?.filename || '未知文档'} - ${section}`
        break
      default:
        key = result.documentId
        title = result.metadata?.filename || '未知文档'
    }

    if (!groups.has(key)) {
      groups.set(key, [])
    }
    groups.get(key)!.push(result)
  }

  // 转换为数组并排序
  return Array.from(groups.entries())
    .map(([key, results]) => ({
      key,
      title: results[0].metadata?.filename || '未知文档',
      results: results.sort((a, b) => b.score - a.score)
    }))
    .sort((a, b) => {
      // 按组内最高分排序
      const maxScoreA = Math.max(...a.results.map(r => r.score))
      const maxScoreB = Math.max(...b.results.map(r => r.score))
      return maxScoreB - maxScoreA
    })
})

function toggleGroup(key: string) {
  if (expandedGroups.value.has(key)) {
    expandedGroups.value.delete(key)
  } else {
    expandedGroups.value.add(key)
  }
}

function getGroupIcon() {
  const icons = {
    document: File,
    page: BookOpen,
    section: Hash
  }
  return icons[groupBy.value]
}

function hasStructuredInfo(result: SearchResult): boolean {
  return !!(
    result.metadata?.titleLevel ||
    result.metadata?.sectionPath?.length ||
    result.metadata?.chunkType ||
    result.metadata?.semanticTags?.length ||
    result.metadata?.pageReferences?.length
  )
}

function highlightKeywords(content: string): string {
  if (!props.query) return content

  const keywords = props.query.split(/\s+/).filter(k => k.length > 0)
  let highlighted = content

  for (const keyword of keywords) {
    const regex = new RegExp(`(${keyword})`, 'gi')
    highlighted = highlighted.replace(regex, '<mark>$1</mark>')
  }

  return highlighted
}

function handleNavigate(payload: { documentId: string; pageNumber: number }) {
  emit('navigate', payload)
}

// 默认展开第一组
if (groupedResults.value.length > 0) {
  expandedGroups.value.add(groupedResults.value[0].key)
}
</script>

<style scoped>
.search-results-grouped {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.group-selector {
  display: flex;
  gap: 0.5rem;
  padding: 0.75rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
}

.group-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.group-btn:hover {
  border-color: var(--accent-blue);
  color: var(--text-primary);
}

.group-btn.active {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
}

.grouped-results {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.result-group {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  overflow: hidden;
}

.group-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.25rem;
  background: var(--bg-tertiary);
  cursor: pointer;
  transition: all 0.2s;
}

.group-header:hover {
  background: var(--bg-primary);
}

.group-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.group-count {
  font-size: 0.875rem;
  color: var(--text-secondary);
  font-weight: 400;
}

.expand-icon {
  color: var(--text-secondary);
  transition: transform 0.3s;
}

.expand-icon.expanded {
  transform: rotate(180deg);
}

.group-content {
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.result-item {
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
  transition: all 0.2s;
}

.result-item:hover {
  border-color: var(--accent-blue);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.result-header {
  margin-bottom: 0.75rem;
}

.result-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.result-filename {
  font-weight: 600;
  color: var(--text-primary);
}

.result-score {
  padding: 0.25rem 0.5rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.result-content {
  color: var(--text-primary);
  line-height: 1.6;
  margin-bottom: 0.75rem;
  font-size: 0.9375rem;
}

.result-content :deep(mark) {
  background: rgba(251, 191, 36, 0.3);
  color: var(--text-primary);
  padding: 0.125rem 0.25rem;
  border-radius: 2px;
  font-weight: 600;
}

.result-factors {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
  flex-wrap: wrap;
}

.factor-tag {
  padding: 0.25rem 0.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.75rem;
  color: var(--text-secondary);
  font-family: monospace;
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.3s ease;
  max-height: 2000px;
  overflow: hidden;
}

.expand-enter-from,
.expand-leave-to {
  max-height: 0;
  opacity: 0;
}
</style>
