<template>
  <div class="skill-detail">
    <!-- 加载状态 -->
    <div v-if="loading" class="loading-state">
      <Loader :size="32" class="spinner" />
      <p>加载中...</p>
    </div>

    <!-- 错误状态 -->
    <div v-else-if="error" class="error-state">
      <AlertCircle :size="48" />
      <p>{{ error }}</p>
      <button @click="$emit('retry')" class="btn-primary">
        <RefreshCw :size="18" />
        重试
      </button>
    </div>

    <!-- 详情内容 -->
    <div v-else-if="skill" class="detail-content">
      <!-- 头部信息 -->
      <div class="detail-header">
        <div class="header-left">
          <div class="skill-icon">
            <Zap :size="24" />
          </div>
          <div class="header-info">
            <h1 class="skill-name">{{ skill.metadata.name }}</h1>
            <span class="skill-id">{{ skill.id }}</span>
          </div>
        </div>
        <div class="header-actions">
          <button @click="$emit('edit')" class="btn-action">
            <Edit2 :size="18" />
            编辑
          </button>
          <button @click="$emit('test')" class="btn-action btn-primary">
            <Play :size="18" />
            测试
          </button>
        </div>
      </div>

      <!-- 元数据区域 -->
      <div class="detail-section">
        <div class="section-header">
          <Info :size="20" />
          <h2>元数据</h2>
        </div>
        <div class="metadata-grid">
          <div class="metadata-item">
            <span class="metadata-label">描述</span>
            <span class="metadata-value">{{ skill.metadata.description || '-' }}</span>
          </div>
          <div class="metadata-item">
            <span class="metadata-label">版本</span>
            <span class="metadata-value">{{ skill.metadata.version || '-' }}</span>
          </div>
          <div class="metadata-item">
            <span class="metadata-label">作者</span>
            <span class="metadata-value">{{ skill.metadata.author || '-' }}</span>
          </div>
          <div v-if="skill.createdAt" class="metadata-item">
            <span class="metadata-label">创建时间</span>
            <span class="metadata-value">{{ formatDate(skill.createdAt) }}</span>
          </div>
          <div v-if="skill.updatedAt" class="metadata-item">
            <span class="metadata-label">更新时间</span>
            <span class="metadata-value">{{ formatDate(skill.updatedAt) }}</span>
          </div>
        </div>
      </div>

      <!-- 参数 Schema 区域 -->
      <div v-if="skill.metadata.params" class="detail-section">
        <div class="section-header">
          <Settings :size="20" />
          <h2>参数定义</h2>
        </div>
        <div class="params-list">
          <div
            v-for="(param, key) in skill.metadata.params.properties"
            :key="key"
            class="param-item"
          >
            <div class="param-header">
              <span class="param-name">{{ key }}</span>
              <div class="param-badges">
                <span v-if="isRequired(key)" class="badge badge-required">必需</span>
                <span class="badge badge-type">{{ param.type }}</span>
              </div>
            </div>
            <p v-if="param.description" class="param-description">
              {{ param.description }}
            </p>
            <div v-if="param.default !== undefined" class="param-default">
              <span class="param-default-label">默认值:</span>
              <code>{{ JSON.stringify(param.default) }}</code>
            </div>
            <div v-if="param.enum" class="param-enum">
              <span class="param-enum-label">可选值:</span>
              <div class="enum-values">
                <code v-for="(val, idx) in param.enum" :key="idx" class="enum-value">
                  {{ JSON.stringify(val) }}
                </code>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SKILL.md 内容区域 -->
      <div class="detail-section">
        <div class="section-header">
          <FileText :size="20" />
          <h2>文档内容 (SKILL.md)</h2>
          <button @click="toggleContentCollapse" class="btn-icon">
            <ChevronDown v-if="!contentCollapsed" :size="18" />
            <ChevronRight v-else :size="18" />
          </button>
        </div>
        <div v-show="!contentCollapsed" class="markdown-content" v-html="renderedContent"></div>
      </div>

      <!-- 脚本文件区域 -->
      <div class="detail-section">
        <div class="section-header">
          <Code :size="20" />
          <h2>执行脚本</h2>
          <button @click="toggleScriptCollapse" class="btn-icon">
            <ChevronDown v-if="!scriptCollapsed" :size="18" />
            <ChevronRight v-else :size="18" />
          </button>
        </div>
        <div v-show="!scriptCollapsed">
          <!-- 多文件显示 -->
          <template v-if="skill.scriptFiles && skill.scriptFiles.length > 0">
            <div v-for="file in skill.scriptFiles" :key="file.path" class="code-content" style="margin-bottom: 1rem;">
              <div class="code-file-header">{{ file.name }}</div>
              <pre><code class="language-typescript">{{ file.content }}</code></pre>
            </div>
          </template>
          <!-- 兼容旧版单文件 -->
          <div v-else class="code-content">
            <pre><code class="language-typescript">{{ skill.script || '// 暂无脚本内容' }}</code></pre>
          </div>
        </div>
      </div>

      <!-- 示例数据区域 -->
      <div v-if="skill.hasExamples" class="detail-section">
        <div class="section-header">
          <FileCode :size="20" />
          <h2>示例数据</h2>
        </div>
        <div class="examples-list">
          <div
            v-for="(example, index) in skill.examples"
            :key="index"
            class="example-item"
          >
            <div class="example-header">
              <FileCode :size="16" />
              <span>{{ example }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Code,
  Edit2,
  FileCode,
  FileText,
  Info,
  Loader,
  Play,
  RefreshCw,
  Settings,
  Zap
} from 'lucide-vue-next';
import { computed, ref } from 'vue';
import type { SkillDetail as SkillDetailType } from '../types/skill';
import DOMPurify from 'dompurify';
import { marked } from 'marked';

/**
 * 组件属性
 */
interface Props {
  skill: SkillDetailType | null;
  loading?: boolean;
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  error: null
});

/**
 * 组件事件
 */
interface Emits {
  (e: 'edit'): void;
  (e: 'test'): void;
  (e: 'retry'): void;
}

defineEmits<Emits>();

// 折叠状态
const contentCollapsed = ref(false);
const scriptCollapsed = ref(false);

/**
 * 渲染 Markdown 内容
 */
const renderedContent = computed(() => {
  if (!props.skill?.content) return '<p>暂无文档内容</p>';
  try {
    const html = marked(props.skill.content) as string;
    return DOMPurify.sanitize(html);
  } catch {
    return '<p>文档内容渲染失败</p>';
  }
});

/**
 * 检查参数是否必需
 */
function isRequired(paramName: string): boolean {
  return props.skill?.metadata.params?.required?.includes(paramName) || false;
}

/**
 * 切换内容折叠状态
 */
function toggleContentCollapse() {
  contentCollapsed.value = !contentCollapsed.value;
}

/**
 * 切换脚本折叠状态
 */
function toggleScriptCollapse() {
  scriptCollapsed.value = !scriptCollapsed.value;
}

/**
 * 格式化日期
 */
function formatDate(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}
</script>

<style scoped>
.skill-detail {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
}

/* 加载和错误状态 */
.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
  gap: 1rem;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 详情内容 */
.detail-content {
  flex: 1;
  overflow-y: auto;
  padding: 2rem;
}

/* 头部 */
.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
  margin-bottom: 2rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.skill-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  background: var(--accent-blue);
  color: white;
  border-radius: 12px;
}

.header-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.skill-name {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
}

.skill-id {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  font-family: monospace;
}

.header-actions {
  display: flex;
  gap: 0.75rem;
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
}

.btn-action.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-action.btn-primary:hover {
  background: #4a8fd9;
}

/* 详情区块 */
.detail-section {
  margin-bottom: 2rem;
  padding: 1.5rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
  color: var(--text-primary);
}

.section-header h2 {
  flex: 1;
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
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
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

/* 元数据网格 */
.metadata-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1rem;
}

.metadata-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.metadata-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  font-weight: 600;
  text-transform: uppercase;
}

.metadata-value {
  font-size: 0.875rem;
  color: var(--text-primary);
  word-break: break-word;
}

/* 参数列表 */
.params-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.param-item {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.param-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.param-name {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  font-family: monospace;
}

.param-badges {
  display: flex;
  gap: 0.5rem;
}

.badge {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-required {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.badge-type {
  background: rgba(59, 130, 246, 0.1);
  color: var(--accent-blue);
}

.param-description {
  margin: 0.5rem 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

.param-default,
.param-enum {
  margin-top: 0.5rem;
  font-size: 0.75rem;
}

.param-default-label,
.param-enum-label {
  color: var(--text-tertiary);
  margin-right: 0.5rem;
}

.param-default code,
.enum-value {
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-family: monospace;
  color: var(--text-primary);
}

.enum-values {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

/* Markdown 内容 */
.markdown-content {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  line-height: 1.6;
}

.markdown-content :deep(h1),
.markdown-content :deep(h2),
.markdown-content :deep(h3) {
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
  color: var(--text-primary);
}

.markdown-content :deep(p) {
  margin-bottom: 1rem;
}

.markdown-content :deep(code) {
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border-radius: 4px;
  font-family: monospace;
  font-size: 0.875rem;
}

.markdown-content :deep(pre) {
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 8px;
  overflow-x: auto;
}

.markdown-content :deep(pre code) {
  padding: 0;
  background: none;
}

/* 代码内容 */
.code-content {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow-x: auto;
}

.code-file-header {
  padding: 0.5rem 1rem;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border);
  border-radius: 8px 8px 0 0;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
  font-family: monospace;
}

.code-file-header + pre {
  border-radius: 0 0 8px 8px;
}

.code-content pre {
  margin: 0;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--text-primary);
}

.code-content code {
  font-family: inherit;
}

/* 示例列表 */
.examples-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.example-item {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  transition: all 0.2s;
  cursor: pointer;
}

.example-item:hover {
  border-color: var(--accent-blue);
  transform: translateX(4px);
}

.example-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-family: monospace;
}

</style>
