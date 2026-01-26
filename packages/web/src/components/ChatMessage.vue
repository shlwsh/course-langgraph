<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js'
import 'highlight.js/styles/github-dark.css'
import { Copy, Download, ThumbsUp, ThumbsDown, Check } from 'lucide-vue-next'

const props = defineProps<{
  role: 'user' | 'assistant' | 'system'
  content: string
  isStreaming?: boolean
}>()

const md: MarkdownIt = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  highlight: function (str: string, lang: string) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return '<pre class="hljs"><code>' +
               hljs.highlight(str, { language: lang, ignoreIllegals: true }).value +
               '</code></pre>';
      } catch (__) {}
    }
    return '<pre class="hljs"><code>' + md.utils.escapeHtml(str) + '</code></pre>';
  }
})

const renderedContent = computed(() => {
  return md.render(props.content)
})

const copied = ref(false)
const liked = ref<boolean | null>(null)
const messageContentRef = ref<HTMLElement | null>(null)

const copyToClipboard = async () => {
  try {
    await navigator.clipboard.writeText(props.content)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch (err) {
    console.error('复制失败:', err)
  }
}

const exportMarkdown = () => {
  const blob = new Blob([props.content], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `message-${Date.now()}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const handleLike = (isLike: boolean) => {
  if (liked.value === isLike) {
    liked.value = null
  } else {
    liked.value = isLike
  }
}

// 代码块增强功能
const setupCodeBlocks = () => {
  if (!messageContentRef.value) return
  
  const codeBlocks = messageContentRef.value.querySelectorAll('pre')
  
  codeBlocks.forEach((pre, index) => {
    // 避免重复添加
    if (pre.querySelector('.code-block-header')) return
    
    const code = pre.querySelector('code')
    if (!code) return
    
    const codeText = code.textContent || ''
    
    // 创建头部容器
    const header = document.createElement('div')
    header.className = 'code-block-header'
    
    // 折叠/展开按钮
    const collapseBtn = document.createElement('button')
    collapseBtn.className = 'code-block-btn collapse-btn'
    collapseBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>'
    collapseBtn.title = '折叠/展开'
    
    let isCollapsed = false
    collapseBtn.onclick = () => {
      isCollapsed = !isCollapsed
      if (isCollapsed) {
        code.style.display = 'none'
        collapseBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>'
      } else {
        code.style.display = 'block'
        collapseBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>'
      }
    }
    
    // 复制按钮
    const copyBtn = document.createElement('button')
    copyBtn.className = 'code-block-btn copy-btn'
    copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>'
    copyBtn.title = '复制代码'
    
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(codeText)
        copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>'
        copyBtn.classList.add('copied')
        setTimeout(() => {
          copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>'
          copyBtn.classList.remove('copied')
        }, 2000)
      } catch (err) {
        console.error('复制失败:', err)
      }
    }
    
    // 语言标签（如果有）
    const langMatch = code.className.match(/language-(\w+)/)
    if (langMatch) {
      const langLabel = document.createElement('span')
      langLabel.className = 'code-lang-label'
      langLabel.textContent = langMatch[1]
      header.appendChild(langLabel)
    }
    
    // 添加按钮到头部
    const btnGroup = document.createElement('div')
    btnGroup.className = 'code-block-btn-group'
    btnGroup.appendChild(collapseBtn)
    btnGroup.appendChild(copyBtn)
    header.appendChild(btnGroup)
    
    // 将头部插入到 pre 元素前面
    pre.style.position = 'relative'
    pre.insertBefore(header, pre.firstChild)
  })
}

onMounted(() => {
  nextTick(() => {
    setupCodeBlocks()
  })
})

// 监听内容变化，重新设置代码块
const contentObserver = ref<MutationObserver | null>(null)

onMounted(() => {
  if (messageContentRef.value) {
    contentObserver.value = new MutationObserver(() => {
      setupCodeBlocks()
    })
    contentObserver.value.observe(messageContentRef.value, {
      childList: true,
      subtree: true
    })
  }
})
</script>

<template>
  <div :class="['message', role, { 'is-streaming': isStreaming }]">
    <div class="avatar" v-if="role === 'assistant'">
      <div class="avatar-inner">AI</div>
    </div>
    
    <div class="message-wrapper">
      <div class="message-content" ref="messageContentRef">
        <div v-if="role === 'user'" class="message-text user-text">
          {{ content }}
        </div>
        <div v-else class="markdown-body" v-html="renderedContent"></div>
        <span v-if="isStreaming" class="typing-cursor">▋</span>
      </div>

      <!-- Action Buttons -->
      <div class="message-actions" v-if="!isStreaming && role === 'assistant'">
        <button class="action-btn" @click="copyToClipboard" :title="copied ? '已复制' : '复制内容'">
          <Check v-if="copied" :size="14" class="success-icon" />
          <Copy v-else :size="14" />
        </button>
        <button class="action-btn" @click="exportMarkdown" title="导出 Markdown">
          <Download :size="14" />
        </button>
        <div class="divider"></div>
        <button 
          class="action-btn" 
          :class="{ 'active like': liked === true }" 
          @click="handleLike(true)" 
          title="点赞"
        >
          <ThumbsUp :size="14" />
        </button>
        <button 
          class="action-btn" 
          :class="{ 'active dislike': liked === false }" 
          @click="handleLike(false)" 
          title="踩"
        >
          <ThumbsDown :size="14" />
        </button>
      </div>
    </div>

    <div class="avatar user-avatar" v-if="role === 'user'">
      <div class="avatar-inner">ME</div>
    </div>
  </div>
</template>

<style scoped>
.message {
  display: flex;
  gap: 12px;
  max-width: 85%;
  margin-bottom: 8px;
  animation: messageIn 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes messageIn {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

.message.user {
  align-self: flex-end;
  flex-direction: row;
}

.message.assistant {
  align-self: flex-start;
}

.avatar {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  margin-top: 4px;
}

.avatar-inner {
  width: 100%;
  height: 100%;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 10px;
  color: white;
}

.assistant .avatar-inner {
  background: linear-gradient(135deg, var(--primary), var(--accent));
  box-shadow: 0 2px 8px var(--primary-dim);
}

.user .avatar-inner {
  background: var(--surface-3);
  color: var(--text);
  border: 1px solid var(--border);
}

.message-wrapper {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.message-content {
  padding: 12px 16px;
  border-radius: 16px;
  position: relative;
  transition: all 0.2s;
}

.assistant .message-content {
  background: var(--surface);
  border: 1px solid var(--border);
  border-top-left-radius: 4px;
  color: var(--text);
  box-shadow: 0 1px 3px rgba(0,0,0,0.05);
}

.user .message-content {
  background: var(--primary);
  color: white;
  border-top-right-radius: 4px;
  box-shadow: 0 4px 12px var(--primary-dim);
}

.user-text {
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}

/* Markdown Styles */
.markdown-body {
  font-size: 0.95rem;
  line-height: 1.6;
  word-break: break-word;
}

.markdown-body :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 1rem 0;
  font-size: 0.9em;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  display: block;
  overflow-x: auto;
}

.markdown-body :deep(th),
.markdown-body :deep(td) {
  padding: 10px 14px;
  border: 1px solid var(--border);
  text-align: left;
  min-width: 100px;
}

.markdown-body :deep(th) {
  background: var(--surface-2);
  font-weight: 600;
  color: var(--text-primary);
  border-bottom: 2px solid var(--border);
}

.markdown-body :deep(tr:nth-child(even)) {
  background: rgba(var(--primary-rgb, 255, 107, 53), 0.03);
}

.markdown-body :deep(tr:hover) {
  background: rgba(var(--primary-rgb, 255, 107, 53), 0.06);
}

.markdown-body :deep(pre) {
  background: var(--bg-primary);
  border-radius: 8px;
  padding: 0;
  margin: 12px 0;
  overflow: hidden;
  border: 1px solid var(--border);
  font-family: 'Fira Code', 'Cascadia Code', 'SF Mono', monospace;
  line-height: 1.5;
  position: relative;
}

.markdown-body :deep(code) {
  font-family: 'Fira Code', 'Cascadia Code', 'SF Mono', monospace;
  font-size: 0.85em;
  padding: 0.2em 0.4em;
  background: var(--bg-tertiary);
  border-radius: 4px;
  white-space: pre-wrap;
}

.markdown-body :deep(pre code) {
  background: none;
  padding: 12px;
  white-space: pre;
  display: block;
  overflow-x: auto;
}

.markdown-body :deep(h1, h2, h3, h4) {
  margin-top: 1.25em;
  margin-bottom: 0.75em;
  font-weight: 600;
  line-height: 1.25;
}

.markdown-body :deep(ul, ol) {
  padding-left: 1.5em;
  margin: 0.75em 0;
}

.markdown-body :deep(blockquote) {
  padding: 0 1em;
  color: var(--text-dim);
  border-left: 0.25em solid var(--border);
  margin: 1em 0;
}

.typing-cursor {
  display: inline-block;
  width: 2px;
  height: 1em;
  background: var(--primary);
  margin-left: 2px;
  animation: blink 1s step-end infinite;
  vertical-align: middle;
}

@keyframes blink {
  50% { opacity: 0; }
}

/* Actions */
.message-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  opacity: 0;
  transform: translateY(-4px);
  transition: all 0.2s ease-out;
  margin-top: 2px;
  padding-left: 4px;
}

.message:hover .message-actions {
  opacity: 1;
  transform: translateY(0);
}

.action-btn {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text-dim);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s;
}

.action-btn:hover {
  background: var(--surface-2);
  color: var(--text);
}

.action-btn.active.like {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

.action-btn.active.dislike {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}

.success-icon {
  color: #10b981;
}

.divider {
  width: 1px;
  height: 12px;
  background: var(--border);
  margin: 0 4px;
}

/* 代码块头部样式 */
.markdown-body :deep(.code-block-header) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}

.markdown-body :deep(.code-lang-label) {
  font-size: 0.75rem;
  color: var(--text-secondary);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.markdown-body :deep(.code-block-btn-group) {
  display: flex;
  gap: 4px;
}

.markdown-body :deep(.code-block-btn) {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s;
  padding: 0;
}

.markdown-body :deep(.code-block-btn:hover) {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.markdown-body :deep(.code-block-btn.copied) {
  color: var(--accent-green);
}

.markdown-body :deep(.code-block-btn svg) {
  width: 14px;
  height: 14px;
}
</style>
