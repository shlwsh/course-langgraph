<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import axios from 'axios'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

const input = ref('')
const messages = ref<Message[]>([
  { role: 'assistant', content: '你好！我是基于 LangGraph 的 Agent 助手。我可以执行任务，也能读取项目日志。' }
])
const loading = ref(false)
const chatContainer = ref<HTMLElement | null>(null)
const systemLogs = ref<string[]>([])
const showLogs = ref(false)

const scrollToBottom = async () => {
  await nextTick()
  if (chatContainer.value) {
    chatContainer.value.scrollTop = chatContainer.value.scrollHeight
  }
}

const sendMessage = async () => {
  if (!input.value.trim() || loading.value) return

  const userMsg = input.value
  messages.value.push({ role: 'user', content: userMsg })
  input.value = ''
  loading.value = true
  scrollToBottom()

  try {
    const response = await axios.post('/api/chat', { message: userMsg })
    if (response.data.status === 'success') {
      messages.value.push({ role: 'assistant', content: response.data.data.reply })
    } else {
      messages.value.push({ role: 'assistant', content: '抱歉，出现了错误：' + response.data.message })
    }
  } catch (error: any) {
    messages.value.push({ role: 'assistant', content: '网络错误，请检查后端服务是否启动。' })
  } finally {
    loading.value = false
    scrollToBottom()
  }
}

const fetchLogs = async () => {
  try {
    const response = await axios.get('/api/logs')
    if (response.data.status === 'success') {
      systemLogs.value = response.data.data.logs
      showLogs.value = true
    }
  } catch (error) {
    console.error('获取日志失败', error)
  }
}
</script>

<template>
  <div class="chat-wrapper">
    <header class="chat-header">
      <div class="header-left">
        <h1>Agent Engine Session</h1>
        <span class="status" :class="{ loading }">{{ loading ? '思考中...' : '空闲' }}</span>
      </div>
      <button class="log-btn" @click="fetchLogs">查看实时日志</button>
    </header>

    <main class="chat-container" ref="chatContainer">
      <div v-for="(msg, index) in messages" :key="index" :class="['message', msg.role]">
        <div class="avatar">{{ msg.role === 'user' ? '👤' : '🤖' }}</div>
        <div class="content">
          <pre v-if="msg.content.includes('```') || msg.content.includes('[2026')">{{ msg.content }}</pre>
          <div v-else v-html="msg.content.replace(/\n/g, '<br>')"></div>
        </div>
      </div>
      <div v-if="loading" class="message assistant">
        <div class="avatar">🤖</div>
        <div class="content dot-flashing"></div>
      </div>
    </main>

    <!-- 日志弹窗 -->
    <div v-if="showLogs" class="log-modal">
      <div class="log-modal-content">
        <header>
          <h3>系统最新日志 (10行)</h3>
          <button @click="showLogs = false">关闭</button>
        </header>
        <div class="log-body">
          <div v-for="(log, i) in systemLogs" :key="i" class="log-line">{{ log }}</div>
        </div>
      </div>
    </div>

    <footer class="chat-input">
      <input 
        v-model="input" 
        @keyup.enter="sendMessage" 
        placeholder="输入消息，例如：'查一下最近日志'..." 
        :disabled="loading"
      />
      <button @click="sendMessage" :disabled="loading">发送</button>
    </footer>
  </div>
</template>

<style>
:root {
  --primary: #4f46e5;
  --bg: #f8fafc;
  --text: #1e293b;
}

body {
  margin: 0;
  font-family: Inter, system-ui, Avenir, Helvetica, Arial, sans-serif;
  background: var(--bg);
  color: var(--text);
}

.chat-wrapper {
  display: flex;
  flex-direction: column;
  height: 100vh;
  max-width: 900px;
  margin: 0 auto;
  box-shadow: 0 0 20px rgba(0,0,0,0.05);
  background: white;
}

.chat-header {
  padding: 1rem 2rem;
  background: white;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.chat-header h1 {
  margin: 0;
  font-size: 1.25rem;
  color: var(--primary);
}

.status {
  font-size: 0.75rem;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  background: #f1f5f9;
}

.status.loading {
  background: #dbeafe;
  color: #2563eb;
}

.log-btn {
  background: #f1f5f9;
  color: #64748b;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  border-radius: 6px;
  border: 1px solid #e2e8f0;
}

.chat-container {
  flex: 1;
  overflow-y: auto;
  padding: 2rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  background: #fdfdfd;
}

.message {
  display: flex;
  gap: 1rem;
  max-width: 85%;
}

.message.user {
  align-self: flex-end;
  flex-direction: row-reverse;
}

.avatar {
  width: 40px;
  height: 40px;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.25rem;
  flex-shrink: 0;
}

.content {
  padding: 0.75rem 1rem;
  border-radius: 12px;
  background: white;
  border: 1px solid #e2e8f0;
  line-height: 1.6;
  word-break: break-word;
  box-shadow: 0 2px 4px rgba(0,0,0,0.02);
}

.message.user .content {
  background: var(--primary);
  color: white;
  border: none;
}

pre {
  white-space: pre-wrap;
  background: #1e293b;
  color: #e2e8f0;
  padding: 1rem;
  border-radius: 8px;
  font-size: 0.8125rem;
  margin: 0.5rem 0;
  font-family: 'Fira Code', monospace;
}

.chat-input {
  padding: 1.5rem 2rem;
  background: white;
  border-top: 1px solid #e2e8f0;
  display: flex;
  gap: 1rem;
}

input {
  flex: 1;
  padding: 0.75rem 1rem;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  outline: none;
  font-size: 1rem;
  transition: border-color 0.2s;
}

input:focus {
  border-color: var(--primary);
}

.log-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.log-modal-content {
  background: white;
  width: 80%;
  max-width: 800px;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);
}

.log-modal-content header {
  padding: 1rem;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.log-body {
  padding: 1rem;
  max-height: 400px;
  overflow-y: auto;
  background: #0f172a;
}

.log-line {
  color: #94a3b8;
  font-family: monospace;
  font-size: 0.75rem;
  padding: 2px 0;
  border-bottom: 1px solid #1e293b;
}

button {
  padding: 0.75rem 1.5rem;
  background: var(--primary);
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
  transition: all 0.2s;
}

button:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}

.dot-flashing {
  margin: 10px 20px;
  position: relative;
  width: 10px;
  height: 10px;
  border-radius: 5px;
  background-color: #94a3b8;
  animation: dot-flashing 1s infinite linear alternate;
  animation-delay: .5s;
}

.dot-flashing::before, .dot-flashing::after {
  content: '';
  display: inline-block;
  position: absolute;
  top: 0;
  width: 10px;
  height: 10px;
  border-radius: 5px;
  background-color: #94a3b8;
  animation: dot-flashing 1s infinite linear alternate;
}

.dot-flashing::before { left: -15px; animation-delay: 0s; }
.dot-flashing::after { left: 15px; animation-delay: 1s; }

@keyframes dot-flashing {
  0% { background-color: #94a3b8; }
  50%, 100% { background-color: #ebeef1; }
}
</style>
