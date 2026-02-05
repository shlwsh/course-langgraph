<template>
  <div class="search-mode-selector">
    <div class="selector-header">
      <h4>检索模式</h4>
      <button v-if="showAdvanced" @click="showWeights = !showWeights" class="btn-toggle">
        <Settings :size="14" />
        {{ showWeights ? '隐藏' : '调整' }}权重
      </button>
    </div>

    <!-- 模式选择 -->
    <div class="mode-options">
      <button
        v-for="mode in searchModes"
        :key="mode.value"
        :class="['mode-btn', { active: selectedMode === mode.value }]"
        @click="selectMode(mode.value)"
      >
        <component :is="mode.icon" :size="16" />
        <div class="mode-info">
          <span class="mode-label">{{ mode.label }}</span>
          <span class="mode-desc">{{ mode.description }}</span>
        </div>
      </button>
    </div>

    <!-- 权重调整 -->
    <transition name="expand">
      <div v-if="showWeights && selectedMode === 'hybrid'" class="weights-panel">
        <h5>权重配置</h5>
        <div class="weight-controls">
          <div class="weight-item">
            <div class="weight-header">
              <span class="weight-label">向量检索</span>
              <span class="weight-value">{{ (weights.vectorWeight * 100).toFixed(0) }}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              :value="weights.vectorWeight * 100"
              @input="updateWeight('vectorWeight', $event)"
              class="weight-slider"
            />
          </div>

          <div class="weight-item">
            <div class="weight-header">
              <span class="weight-label">关键词检索</span>
              <span class="weight-value">{{ (weights.keywordWeight * 100).toFixed(0) }}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              :value="weights.keywordWeight * 100"
              @input="updateWeight('keywordWeight', $event)"
              class="weight-slider"
            />
          </div>

          <div class="weight-item">
            <div class="weight-header">
              <span class="weight-label">PageIndex 检索</span>
              <span class="weight-value">{{ (weights.pageIndexWeight * 100).toFixed(0) }}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              :value="weights.pageIndexWeight * 100"
              @input="updateWeight('pageIndexWeight', $event)"
              class="weight-slider"
            />
          </div>
        </div>

        <div class="weight-actions">
          <button @click="resetWeights" class="btn-reset">
            <RotateCcw :size="14" />
            重置默认
          </button>
          <button @click="normalizeWeights" class="btn-normalize">
            <Percent :size="14" />
            归一化
          </button>
        </div>

        <div class="weight-info">
          <AlertCircle :size="14" />
          <span>权重总和: {{ totalWeight.toFixed(2) }}</span>
          <span v-if="Math.abs(totalWeight - 1) > 0.01" class="warning">
            (建议归一化到 1.0)
          </span>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { AlertCircle, BookOpen, Key, Percent, RotateCcw, Search, Settings, Zap } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

interface SearchWeights {
  vectorWeight: number
  keywordWeight: number
  pageIndexWeight: number
}

interface Props {
  modelValue: 'hybrid' | 'vector' | 'keyword' | 'pageindex'
  weights?: SearchWeights
  showAdvanced?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showAdvanced: true,
  weights: () => ({
    vectorWeight: 0.4,
    keywordWeight: 0.3,
    pageIndexWeight: 0.3
  })
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: 'hybrid' | 'vector' | 'keyword' | 'pageindex'): void
  (e: 'update:weights', value: SearchWeights): void
}>()

const selectedMode = ref(props.modelValue)
const weights = ref<SearchWeights>({ ...props.weights })
const showWeights = ref(false)

const searchModes = [
  {
    value: 'hybrid',
    label: '混合检索',
    description: '结合向量、关键词和 PageIndex',
    icon: Search
  },
  {
    value: 'vector',
    label: '向量检索',
    description: '基于语义相似度',
    icon: Zap
  },
  {
    value: 'keyword',
    label: '关键词检索',
    description: '基于关键词匹配',
    icon: Key
  },
  {
    value: 'pageindex',
    label: 'PageIndex 检索',
    description: '基于页面索引',
    icon: BookOpen
  }
]

const totalWeight = computed(() => {
  return weights.value.vectorWeight + weights.value.keywordWeight + weights.value.pageIndexWeight
})

watch(() => props.modelValue, (newValue) => {
  selectedMode.value = newValue
})

watch(() => props.weights, (newValue) => {
  if (newValue) {
    weights.value = { ...newValue }
  }
}, { deep: true })

function selectMode(mode: 'hybrid' | 'vector' | 'keyword' | 'pageindex') {
  selectedMode.value = mode
  emit('update:modelValue', mode)
}

function updateWeight(key: keyof SearchWeights, event: Event) {
  const value = parseFloat((event.target as HTMLInputElement).value) / 100
  weights.value[key] = value
  emit('update:weights', { ...weights.value })
}

function resetWeights() {
  weights.value = {
    vectorWeight: 0.4,
    keywordWeight: 0.3,
    pageIndexWeight: 0.3
  }
  emit('update:weights', { ...weights.value })
}

function normalizeWeights() {
  const total = totalWeight.value
  if (total === 0) {
    resetWeights()
    return
  }

  weights.value = {
    vectorWeight: weights.value.vectorWeight / total,
    keywordWeight: weights.value.keywordWeight / total,
    pageIndexWeight: weights.value.pageIndexWeight / total
  }
  emit('update:weights', { ...weights.value })
}
</script>

<style scoped>
.search-mode-selector {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1rem;
}

.selector-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.selector-header h4 {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-toggle {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-toggle:hover {
  border-color: var(--accent-blue);
  color: var(--accent-blue);
}

.mode-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 0.75rem;
}

.mode-btn {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.875rem;
  background: var(--bg-tertiary);
  border: 2px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
  text-align: left;
}

.mode-btn:hover {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.05);
}

.mode-btn.active {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.1);
  color: var(--accent-blue);
}

.mode-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
}

.mode-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.mode-btn.active .mode-label {
  color: var(--accent-blue);
}

.mode-desc {
  font-size: 0.75rem;
  color: var(--text-secondary);
  line-height: 1.4;
}

.weights-panel {
  margin-top: 1rem;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.weights-panel h5 {
  margin: 0 0 1rem 0;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.weight-controls {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 1rem;
}

.weight-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.weight-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.weight-label {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  font-weight: 500;
}

.weight-value {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--accent-blue);
  font-family: monospace;
}

.weight-slider {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-primary);
  outline: none;
  -webkit-appearance: none;
}

.weight-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--accent-blue);
  cursor: pointer;
  transition: all 0.2s;
}

.weight-slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
}

.weight-slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--accent-blue);
  cursor: pointer;
  border: none;
  transition: all 0.2s;
}

.weight-slider::-moz-range-thumb:hover {
  transform: scale(1.2);
}

.weight-actions {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.btn-reset,
.btn-normalize {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 0.875rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  flex: 1;
}

.btn-reset:hover,
.btn-normalize:hover {
  border-color: var(--accent-blue);
  color: var(--accent-blue);
}

.weight-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem;
  background: var(--bg-primary);
  border-radius: 4px;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.weight-info .warning {
  color: #f59e0b;
  font-weight: 600;
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.3s ease;
  max-height: 500px;
  overflow: hidden;
}

.expand-enter-from,
.expand-leave-to {
  max-height: 0;
  opacity: 0;
}
</style>
