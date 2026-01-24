<script setup lang="ts">
import { ref, onMounted, nextTick, computed } from 'vue'
import AgentFlowChart from '../components/AgentFlowChart.vue' // Keep for now if we need to restore
import Sidebar from '../components/Sidebar.vue'
import WelcomeArea from '../components/WelcomeArea.vue'
import ChatInput from '../components/ChatInput.vue'
import TraceTimeline, { type TraceEvent } from '../components/TraceTimeline.vue'
import { Activity } from 'lucide-vue-next'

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
const messages = ref<Message[]>([])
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
const traceEvents = ref<TraceEvent[]>([])
const showTrace = ref(false)
const tracePinned = ref(false)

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

const updateNodeStatus = (nodeName: string, status: 'running' | 'completed', duration?: number, data?: any) => {
  const node = nodeStatuses.value.find(n => n.name === nodeName)
  if (node) {
    node.status = status
    if (duration !== undefined) node.duration = duration
  }

  // Update or add to traceEvents
  if (status === 'running') {
    traceEvents.value.push({
      id: `${nodeName}-${Date.now()}`,
      type: 'node',
      name: nodeName,
      status: 'running',
      timestamp: new Date().toISOString(),
      input: data?.input
    })
  } else if (status === 'completed') {
    const lastEvent = [...traceEvents.value].reverse().find(e => e.name === nodeName && e.status === 'running')
    if (lastEvent) {
      lastEvent.status = 'completed'
      lastEvent.duration = duration
      lastEvent.output = data?.output
    }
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
                updateNodeStatus(data.node, 'running', undefined, data)
                break
              case 'node_complete':
                updateNodeStatus(data.node, 'completed', data.duration, data)
                break
              case 'tool_call':
                toolCalls.value.push({ name: data.name, timestamp: data.timestamp })
                traceEvents.value.push({
                  id: `tool-${Date.now()}`,
                  type: 'tool',
                  name: data.name,
                  status: 'completed',
                  timestamp: data.timestamp,
                  input: data.args,
                  output: data.output
                })
                break
              case 'message':
                if (data.role === 'ai' || data.role === 'assistant') {
                  const content = data.content
                  messages.value[streamingMessageIndex].content = content
                  
                  // Update message in trace or add if not present
                  const existingMsg = traceEvents.value.find(e => e.type === 'message' && e.status === 'running')
                  if (existingMsg) {
                    existingMsg.output = content
                  } else {
                    traceEvents.value.push({
                      id: `msg-${Date.now()}`,
                      type: 'message',
                      name: 'AI 回复',
                      status: 'running',
                      timestamp: data.timestamp || new Date().toISOString(),
                      output: content
                    })
                  }
                  scrollToBottom()
                }
                break
              case 'done':
                messages.value[streamingMessageIndex].isStreaming = false
                totalDuration.value = data.totalDuration
                // Mark last message as completed in trace
                const lastMsg = [...traceEvents.value].reverse().find(e => e.type === 'message' && e.status === 'running')
                if (lastMsg) lastMsg.status = 'completed'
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
  traceEvents.value = []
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
  <div class="chat-view">
    <!-- 左侧导航 -->
    <Sidebar />

    <!-- 主区域 -->
    <main class="main">
      <!-- 顶部工具栏 (Simplifying for now, keeping functional buttons) -->
      <header class="toolbar">
        <div class="toolbar-left">
           <!-- Title moved to sidebar or just hidden -->
           <span class="session-id" v-if="sessionId">Session: {{ sessionId.slice(-6) }}</span>
        </div>
        <div class="toolbar-right">
          <label class="toggle">
            <input type="checkbox" v-model="useStream" />
            <span>流式</span>
          </label>
          
          <button 
            class="tool-btn" 
            :class="{ active: showTrace }" 
            @click="showTrace = !showTrace" 
            title="显示追踪链路"
          >
            <Activity :size="18" />
          </button>
          <button class="tool-btn" @click="fetchLogs" title="查看日志">📋</button>
          <button class="tool-btn" @click="clearSession" title="清空对话">🗑️</button>
        </div>
      </header>

      <!-- 对话区域 -->
      <div class="chat-container-wrapper">
        <div class="chat-area" ref="chatContainer">
          <WelcomeArea v-if="messages.length === 0" />
          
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
      </div>

      <!-- 输入区域 (居中) -->
      <div class="input-area-wrapper">
        <div class="input-area">
          <ChatInput 
            v-model="input" 
            :loading="loading" 
            @send="sendMessage" 
            @stop="abortStream"
          />
        </div>
      </div>
    </main>

    <!-- 右侧追踪面板 (悬浮或固定) -->
    <TraceTimeline 
      v-if="showTrace" 
      :events="traceEvents" 
      :node-statuses="nodeStatuses"
      :total-duration="totalDuration"
      v-model:pinned="tracePinned"
      @close="showTrace = false"
    />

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

<style scoped>
.chat-view {
  display: flex;
  height: 100vh;
  width: 100%;
}

.flex-center {
  display: flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  color: inherit;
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

/* 对话区域容器 - 限制宽度并居中 */
.chat-container-wrapper {
  flex: 1;
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chat-area {
  flex: 1;
  overflow-y: auto;
  padding: 2rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}


.message {
  display: flex;
  max-width: 80%;
  animation: slideIn 0.3s ease-out;
}

@keyframes slideIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

.message.user {
  align-self: flex-end;
}

.message.assistant {
  align-self: flex-start;
}

.message-content {
  padding: 0.875rem 1.125rem;
  border-radius: 12px;
  line-height: 1.6;
  position: relative;
  box-shadow: 0 1px 2px rgba(0,0,0,0.05);
}

.message.user .message-content {
  background: var(--primary);
  color: white;
  border-bottom-right-radius: 2px;
}

.message.assistant .message-content {
  background: var(--surface);
  border: 1px solid var(--border);
  border-bottom-left-radius: 2px;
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



/* 输入区域全屏宽度适配 */
.input-area-wrapper {
  width: 100%;
  background: linear-gradient(to top, var(--bg) 80%, transparent);
  padding-top: 1rem;
}

.input-area {
  max-width: 900px;
  margin: 0 auto;
  padding: 0 1.5rem 1.5rem;
  position: relative;
  z-index: 10;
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
