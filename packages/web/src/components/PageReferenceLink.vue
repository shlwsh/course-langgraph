<template>
  <span
    class="page-reference-link"
    @click="handleClick"
    :title="`跳转到第 ${pageNumber} 页`"
  >
    <FileText :size="12" />
    第{{ pageNumber }}页
  </span>
</template>

<script setup lang="ts">
import { FileText } from 'lucide-vue-next';

interface Props {
  documentId: string
  pageNumber: number
  filename?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'navigate', payload: { documentId: string; pageNumber: number }): void
}>()

function handleClick() {
  emit('navigate', {
    documentId: props.documentId,
    pageNumber: props.pageNumber
  })
}
</script>

<style scoped>
.page-reference-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.5rem;
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.page-reference-link:hover {
  background: rgba(88, 166, 255, 0.2);
  transform: translateY(-1px);
}
</style>
