<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  loading: boolean
  modelValue: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'send'): void
  (e: 'stop'): void
}>()

const inputContent = ref(props.modelValue)
const isDeepThinking = ref(false)

watch(() => props.modelValue, (val) => {
  inputContent.value = val
})

watch(inputContent, (val) => {
  emit('update:modelValue', val)
})

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    if (!props.loading && inputContent.value.trim()) {
      emit('send')
    }
  }
}

const autoResize = (e: Event) => {
  const target = e.target as HTMLTextAreaElement
  target.style.height = 'auto'
  target.style.height = Math.min(target.scrollHeight, 200) + 'px'
}
</script>

<template>
  <div class="chat-input-wrapper">
    <div class="input-card">
      <div class="input-header">
        <div class="left-tools">
          <button class="tool-icon" title="上传附件">📎</button>
        </div>
        <div class="center-tools">
          <label class="deep-think-toggle" :class="{ active: isDeepThinking }">
            <input type="checkbox" v-model="isDeepThinking" />
            <span class="icon">🧠</span>
            <span class="label">深度思考</span>
          </label>
        </div>
        <div class="right-tools">
           <!-- Placeholder for other tools -->
        </div>
      </div>
      
      <textarea
        v-model="inputContent"
        @keydown="handleKeydown"
        @input="autoResize"
        placeholder="发消息、输入 @ 引用、输入 / 调用技能"
        rows="1"
        :disabled="loading"
      ></textarea>

      <div class="input-footer">
        <div class="action-bar">
          <div class="quick-actions">
            <!-- Optional quick actions -->
          </div>
          <div class="send-area">
             <button v-if="loading" class="stop-btn" @click="$emit('stop')">■</button>
             <button v-else class="send-btn" @click="$emit('send')" :disabled="!inputContent.trim()">
               <span class="arrow-icon">➤</span>
             </button>
          </div>
        </div>
      </div>
    </div>
    
    <div class="quick-tags" v-if="!loading">
      <div class="tag">📝 帮我写作</div>
      <div class="tag">🎨 生成图片</div>
      <div class="tag">💻 解释代码</div>
      <div class="tag">🌐 翻译文本</div>
    </div>
  </div>
</template>

<style scoped>
.chat-input-wrapper {
  width: 100%;
  max-width: 800px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.input-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: var(--shadow-sm);
  padding: 12px 16px;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.input-card:focus-within {
  border-color: var(--primary);
  box-shadow: var(--shadow);
  background: var(--bg-primary);
}

.input-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.tool-icon {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 1.2rem;
  color: var(--text-secondary);
  padding: 4px;
  border-radius: 4px;
  transition: color 0.2s;
}

.tool-icon:hover {
  color: var(--text-primary);
  background: var(--bg-tertiary);
}

.deep-think-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 20px;
  background: var(--bg-tertiary);
  font-size: 0.8rem;
  color: var(--text-secondary);
  transition: all 0.2s;
  user-select: none;
}

.deep-think-toggle input {
  display: none;
}

.deep-think-toggle.active {
  background: rgba(56, 189, 248, 0.15);
  color: var(--accent-blue);
  font-weight: 500;
}

textarea {
  width: 100%;
  border: none;
  background: transparent;
  outline: none;
  resize: none;
  font-family: inherit;
  font-size: 1rem;
  line-height: 1.5;
  color: var(--text-primary);
  max-height: 200px;
}

textarea::placeholder {
  color: var(--text-secondary);
}

.input-footer {
  display: flex;
  justify-content: flex-end;
}

.send-btn, .stop-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s;
}

.send-btn {
  background: var(--accent-blue);
  color: white;
}

.send-btn:disabled {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  cursor: default;
}

.send-btn:hover:not(:disabled) {
  background: var(--accent-blue);
  opacity: 0.9;
}

.stop-btn {
  background: var(--text-primary);
  color: var(--bg-primary);
}

.stop-btn:hover {
  opacity: 0.8;
}

.quick-tags {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  justify-content: center;
}

.tag {
  padding: 6px 12px;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 20px;
  font-size: 0.8rem;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.tag:hover {
  background: var(--bg-tertiary);
  border-color: var(--text-secondary);
}
</style>
