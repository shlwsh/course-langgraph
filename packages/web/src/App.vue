<script setup lang="ts">
import { ref, onMounted, nextTick, computed } from 'vue'
import AgentFlowChart from './components/AgentFlowChart.vue'

interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
  isStreaming?: boolean
}

interface NodeStatus {
  name: string
  status: 'waiting' | 'running' | 'completed'
  duration?: number
}

interface ToolCall {
  name: string
  timestamp: string
}

const input = ref('')
const messages = ref<Message[]>([
  { role: 'assistant', content: '你好！我是基于 LangGraph 的多智能体助手。\n\n我可以帮你：\n• 读取和分析项目日志\n• 执行各种技能任务\n• 进行多轮对话' }
])
const loading = ref(false)
const chatContainer = ref<HTMLElement | null>(null)
const systemLogs = ref<string[]>([])
const showLogs = ref(false)
const showAgentPanel = ref(false)
const useStream = ref(true)
const sessionId = ref('')
const nodeStatuses = ref<NodeStatus[]>([
  { name: 'supervisor', status: 'waiting' },
  { name: 'log_analyst', status: 'waiting' },
  { name: 'tools', status: 'waiting' }
])
const toolCalls = ref<ToolCall[]>([])
const totalDuration = ref(0)

let abortController: AbortController | null = null

const scrollToBottom = async () => {
  await nextTick()
  if (chatContainer.value) {
    chatContainer.value.scrollTop = chatContainer.value.scrollHeight
  }
}

const resetExecutionState = () => {
  nodeStatuses.value = [
    { name: 'supervisor', status: 'waiting' },
    { name: 'log_analyst', status: 'waiting' },
    { name: 'tools', status: 'waiting' }
  ]
  toolCalls.value = []
  totalDuration.value = 0
}

const updateNodeStatus = (nodeName: string, status: 'running' | 'completed', duration?: number) => {
  const node = nodeStatuses.value.find(n => n.name === nodeName)
  if (node) {
    node.status = status
    if (duration !== undefined) node.duration = duration
  }
}

const abortStream = () => {
  if (abortController) {
    abortController.abort()
    abortController = null
    loading.value = false
    const lastMsg = messages.value[messages.value.length - 1]
    if (lastMsg?.isStreaming) {
      lastMsg.content += '\n\n[已中断]'
      lastMsg.isStreaming = false
    }
  }
}

const sendMessageStream = async (userMsg: string) => {
  loading.value = true
  resetExecutionState()
  showAgentPanel.value = true
  abortController = new AbortController()
  
  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userMsg, sessionId: sessionId.value }),
      signal: abortController.signal
    })

    if (!response.body) throw new Error('流式响应不可用')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    const streamingMessageIndex = messages.value.length
    messages.value.push({ role: 'assistant', content: '', isStreaming: true })

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6))
            
            switch (data.type) {
              case 'session':
                sessionId.value = data.sessionId
                break
              case 'node_start':
                updateNodeStatus(data.node, 'running')
                break
              case 'node_complete':
                updateNodeStatus(data.node, 'completed', data.duration)
                break
              case 'tool_call':
                toolCalls.value.push({ name: data.name, timestamp: data.timestamp })
                break
              case 'message':
                if (data.role === 'ai' || data.role === 'assistant') {
                  messages.value[streamingMessageIndex].content = data.content
                  scrollToBottom()
                }
                break
              case 'done':
                messages.value[streamingMessageIndex].isStreaming = false
                totalDuration.value = data.totalDuration
                break
              case 'error':
                messages.value[streamingMessageIndex].content = `错误: ${data.message}`
                messages.value[streamingMessageIndex].isStreaming = false
                break
            }
          } catch (e) {
            console.error('解析失败', e)
          }
        }
      }
    }
  } catch (error: any) {
    if (error.name !== 'AbortError') {
      messages.value.push({ role: 'assistant', content: '网络错误，请检查后端服务。' })
    }
  } finally {
    loading.value = false
    abortController = null
    scrollToBottom()
  }
}

const sendMessageNormal = async (userMsg: string) => {
  loading.value = true
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userMsg, sessionId: sessionId.value })
    })
    const result = await response.json()
    if (result.status === 'success') {
      messages.value.push({ role: 'assistant', content: result.data.reply })
      if (result.data.sessionId) sessionId.value = result.data.sessionId
    } else {
      messages.value.push({ role: 'assistant', content: '错误：' + result.message })
    }
  } catch (error) {
    messages.value.push({ role: 'assistant', content: '网络错误' })
  } finally {
    loading.value = false
    scrollToBottom()
  }
}

const sendMessage = async () => {
  if (!input.value.trim() || loading.value) return
  const userMsg = input.value
  messages.value.push({ role: 'user', content: userMsg })
  input.value = ''
  scrollToBottom()
  
  if (useStream.value) {
    await sendMessageStream(userMsg)
  } else {
    await sendMessageNormal(userMsg)
  }
}

const fetchLogs = async () => {
  try {
    const response = await fetch('/api/logs')
    const result = await response.json()
    if (result.status === 'success') {
      systemLogs.value = result.data.logs
      showLogs.value = true
    }
  } catch (error) {
    console.error('获取日志失败')
  }
}

const clearSession = () => {
  sessionId.value = ''
  messages.value = [
    { role: 'assistant', content: '会话已清空，开始新对话！' }
  ]
  resetExecutionState()
  showAgentPanel.value = false
}

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendMessage()
  }
}
</script>

<template>
  <div class="app">
    <!-- 左侧：Agent 状态面板 -->
    <aside class="sidebar" :class="{ collapsed: !showAgentPanel }">
      <div class="sidebar-header">
        <span>🤖 执行状态</span>
        <button class="icon-btn" @click="showAgentPanel = false">×</button>
      </div>
      <div class="sidebar-content" v-if="showAgentPanel">
        <AgentFlowChart :nodes="nodeStatuses" />
        
        <div class="tool-section" v-if="toolCalls.length > 0">
          <h4>工具调用</h4>
          <div v-for="(tool, i) in toolCalls" :key="i" class="tool-item">
            <span class="tool-name">{{ tool.name }}</span>
          </div>
        </div>
        
        <div class="duration-badge" v-if="totalDuration > 0">
          总耗时: {{ totalDuration }}ms
        </div>
      </div>
    </aside>

    <!-- 主区域 -->
    <main class="main">
      <!-- 顶部工具栏 -->
      <header class="toolbar">
        <div class="toolbar-left">
          <h1>Agent Engine</h1>
          <span class="session-id" v-if="sessionId">{{ sessionId.slice(-6) }}</span>
        </div>
        <div class="toolbar-right">
          <label class="toggle">
            <input type="checkbox" v-model="useStream" />
            <span>流式</span>
          </label>
          <button class="tool-btn" @click="showAgentPanel = !showAgentPanel" :class="{ active: showAgentPanel }">
            📊
          </button>
          <button class="tool-btn" @click="fetchLogs">📋</button>
          <button class="tool-btn" @click="clearSession">🗑️</button>
        </div>
      </header>

      <!-- 对话区域 -->
      <div class="chat-area" ref="chatContainer">
        <div v-for="(msg, index) in messages" :key="index" :class="['message', msg.role]">
          <div class="message-content">
            <pre v-if="msg.content.includes('```')">{{ msg.content }}</pre>
            <div v-else class="message-text">{{ msg.content }}</div>
            <span v-if="msg.isStreaming" class="typing">▋</span>
          </div>
        </div>
        
        <div v-if="loading && !useStream" class="message assistant">
          <div class="message-content loading-dots">
            <span></span><span></span><span></span>
          </div>
        </div>
      </div>

      <!-- 输入区域 -->
      <div class="input-area">
        <div class="input-container">
          <textarea
            v-model="input"
            @keydown="handleKeydown"
            placeholder="输入消息... (Shift+Enter 换行)"
            :disabled="loading"
            rows="3"
          ></textarea>
          <div class="input-actions">
            <span class="char-count">{{ input.length }}</span>
            <button v-if="loading && useStream" class="stop-btn" @click="abortStream">停止</button>
            <button v-else class="send-btn" @click="sendMessage" :disabled="loading || !input.trim()">
              发送
            </button>
          </div>
        </div>
      </div>
    </main>

    <!-- 日志弹窗 -->
    <Teleport to="body">
      <div v-if="showLogs" class="modal-overlay" @click.self="showLogs = false">
        <div class="modal">
          <div class="modal-header">
            <h3>系统日志</h3>
            <button class="icon-btn" @click="showLogs = false">×</button>
          </div>
          <div class="modal-body">
            <div v-for="(log, i) in systemLogs" :key="i" class="log-line">{{ log }}</div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

:root {
  --bg: #0a0a0b;
  --surface: #141416;
  --surface-2: #1a1a1d;
  --border: #2a2a2d;
  --text: #e4e4e7;
  --text-dim: #71717a;
  --primary: #3b82f6;
  --primary-dim: #1d4ed8;
  --accent: #10b981;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  height: 100vh;
  overflow: hidden;
}

.app {
  display: flex;
  height: 100vh;
}

/* 侧边栏 */
.sidebar {
  width: 280px;
  background: var(--surface);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  transition: width 0.2s, opacity 0.2s;
}

.sidebar.collapsed {
  width: 0;
  opacity: 0;
  overflow: hidden;
}

.sidebar-header {
  padding: 1rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
}

.sidebar-content {
  flex: 1;
  padding: 1rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tool-section h4 {
  font-size: 0.75rem;
  color: var(--text-dim);
  margin-bottom: 0.5rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.tool-item {
  padding: 0.5rem;
  background: var(--surface-2);
  border-radius: 6px;
  font-size: 0.8rem;
}

.tool-name {
  color: var(--accent);
  font-family: monospace;
}

.duration-badge {
  padding: 0.75rem;
  background: var(--primary-dim);
  border-radius: 8px;
  text-align: center;
  font-weight: 600;
}

/* 主区域 */
.main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* 工具栏 */
.toolbar {
  padding: 0.75rem 1.5rem;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.toolbar h1 {
  font-size: 1.125rem;
  font-weight: 600;
  background: linear-gradient(90deg, var(--primary), var(--accent));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.session-id {
  font-size: 0.7rem;
  padding: 0.2rem 0.5rem;
  background: var(--surface-2);
  border-radius: 4px;
  font-family: monospace;
  color: var(--text-dim);
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.toggle {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.8rem;
  color: var(--text-dim);
  cursor: pointer;
}

.toggle input {
  accent-color: var(--primary);
}

.tool-btn {
  width: 36px;
  height: 36px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  font-size: 1rem;
  transition: all 0.15s;
}

.tool-btn:hover {
  background: var(--border);
}

.tool-btn.active {
  background: var(--primary-dim);
  border-color: var(--primary);
}

.icon-btn {
  width: 28px;
  height: 28px;
  background: none;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 1.25rem;
  color: var(--text-dim);
  transition: all 0.15s;
}

.icon-btn:hover {
  background: var(--border);
  color: var(--text);
}

/* 对话区域 */
.chat-area {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.message {
  display: flex;
  max-width: 80%;
}

.message.user {
  align-self: flex-end;
}

.message.assistant {
  align-self: flex-start;
}

.message-content {
  padding: 0.875rem 1.125rem;
  border-radius: 16px;
  line-height: 1.6;
  position: relative;
}

.message.user .message-content {
  background: var(--primary);
  border-bottom-right-radius: 4px;
}

.message.assistant .message-content {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-bottom-left-radius: 4px;
}

.message-text {
  white-space: pre-wrap;
}

pre {
  white-space: pre-wrap;
  font-family: 'SF Mono', Monaco, monospace;
  font-size: 0.85rem;
  background: var(--bg);
  padding: 1rem;
  border-radius: 8px;
  margin: 0.5rem 0;
  overflow-x: auto;
}

.typing {
  animation: blink 1s infinite;
  color: var(--primary);
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

.loading-dots {
  display: flex;
  gap: 4px;
  padding: 1rem 1.25rem;
}

.loading-dots span {
  width: 8px;
  height: 8px;
  background: var(--text-dim);
  border-radius: 50%;
  animation: bounce 1.4s infinite both;
}

.loading-dots span:nth-child(1) { animation-delay: 0s; }
.loading-dots span:nth-child(2) { animation-delay: 0.2s; }
.loading-dots span:nth-child(3) { animation-delay: 0.4s; }

@keyframes bounce {
  0%, 80%, 100% { transform: translateY(0); }
  40% { transform: translateY(-8px); }
}

/* 输入区域 */
.input-area {
  padding: 1rem 1.5rem 1.5rem;
  background: var(--surface);
  border-top: 1px solid var(--border);
}

.input-container {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  transition: border-color 0.15s;
}

.input-container:focus-within {
  border-color: var(--primary);
}

textarea {
  width: 100%;
  padding: 1rem;
  background: transparent;
  border: none;
  outline: none;
  resize: none;
  color: var(--text);
  font-size: 0.95rem;
  font-family: inherit;
  line-height: 1.5;
}

textarea::placeholder {
  color: var(--text-dim);
}

.input-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 1rem;
  border-top: 1px solid var(--border);
}

.char-count {
  font-size: 0.75rem;
  color: var(--text-dim);
}

.send-btn, .stop-btn {
  padding: 0.5rem 1.25rem;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
  border: none;
}

.send-btn {
  background: var(--primary);
  color: white;
}

.send-btn:hover:not(:disabled) {
  background: #2563eb;
}

.send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.stop-btn {
  background: #dc2626;
  color: white;
}

.stop-btn:hover {
  background: #b91c1c;
}

/* 弹窗 */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.modal {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  width: 90%;
  max-width: 700px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
}

.modal-header {
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h3 {
  font-size: 1rem;
}

.modal-body {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  background: var(--bg);
}

.log-line {
  font-family: monospace;
  font-size: 0.75rem;
  color: var(--text-dim);
  padding: 0.25rem 0;
  border-bottom: 1px solid var(--border);
}

/* 滚动条 */
::-webkit-scrollbar {
  width: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 3px;
}

::-webkit-scrollbar-thumb:hover {
  background: var(--text-dim);
}
</style>
