<script setup lang="ts">
import { computed } from 'vue'

const requestGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 6) return '夜深了'
    if (hour < 12) return '上午好'
    if (hour < 14) return '中午好'
    if (hour < 18) return '下午好'
    return '晚上好'
}

const greeting = computed(() => requestGreeting())
</script>

<template>
  <div class="welcome-area">
    <div class="greeting">{{ greeting }}，User</div>
    <div class="sub-greeting">今天想聊点什么？</div>
  </div>
</template>

<style scoped>
.welcome-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding-bottom: 100px; /* Offset for input area */
  color: var(--text);
}

.greeting {
  font-size: 2rem;
  font-weight: 600;
  margin-bottom: 8px;
  background: linear-gradient(120deg, var(--text) 0%, var(--text-dim) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.sub-greeting {
  font-size: 1rem;
  color: var(--text-dim);
}
</style>
