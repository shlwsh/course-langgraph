<template>
  <div class="ai-improve-panel">
    <!-- 触发按钮 -->
    <button 
      @click="showDialog = true" 
      class="btn-improve"
      :disabled="analyzing"
      title="使用 AI 分析并改进代码"
    >
      <Sparkles :size="18" />
      AI 完善
    </button>

    <!-- 分析对话框 -->
    <transition name="dialog-fade">
      <div v-if="showDialog" class="dialog-overlay" @click="handleClose">
        <div class="dialog" @click.stop>
          <!-- 对话框头部 -->
          <div class="dialog-header">
            <h2>
              <Sparkles :size="24" />
              AI 代码完善
            </h2>
            <button @click="handleClose" class="close-btn">
              <X :size="20" />
            </button>
          </div>

          <!-- 对话框内容 -->
          <div class="dialog-body">
            <!-- 检查方面选择 -->
            <div v-if="!analyzing && !suggestions" class="aspects-section">
              <h3>选择检查方面</h3>
              <div class="aspects-grid">
                <label 
                  v-for="aspect in availableAspects" 
                  :key="aspect.value"
                  class="aspect-item"
                >
                  <input 
                    type="checkbox" 
                    v-model="selectedAspects" 
                    :value="aspect.value"
                  />
                  <div class="aspect-content">
                    <component :is="aspect.icon" :size="20" />
                    <div>
                      <div class="aspect-title">{{ aspect.label }}</div>
                      <div class="aspect-desc">{{ aspect.description }}</div>
                    </div>
                  </div>
                </label>
              </div>
            </div>

            <!-- 分析进度 -->
            <div v-if="analyzing" class="analyzing-section">
              <div class="analyzing-header">
                <Loader2 :size="24" class="spinner" />
                <span>AI 正在分析代码...</span>
              </div>
              <div class="analyzing-details">
                这可能需要一些时间，请耐心等待
              </div>
            </div>

            <!-- 分析结果 -->
            <div v-if="suggestions && !analyzing" class="results-section">
              <!-- 整体评分 -->
              <div class="score-section">
                <h3>整体评分</h3>
                <div class="score-grid">
                  <div class="score-item">
                    <div class="score-label">代码质量</div>
                    <div class="score-bar">
                      <div 
                        class="score-fill" 
                        :style="{ width: `${overallScore.quality}%` }"
                        :class="getScoreClass(overallScore.quality)"
                      ></div>
                    </div>
                    <div class="score-value">{{ overallScore.quality }}</div>
                  </div>
                  <div class="score-item">
                    <div class="score-label">可维护性</div>
                    <div class="score-bar">
                      <div 
                        class="score-fill" 
                        :style="{ width: `${overallScore.maintainability}%` }"
                        :class="getScoreClass(overallScore.maintainability)"
                      ></div>
                    </div>
                    <div class="score-value">{{ overallScore.maintainability }}</div>
                  </div>
                  <div class="score-item">
                    <div class="score-label">性能</div>
                    <div class="score-bar">
                      <div 
                        class="score-fill" 
                        :style="{ width: `${overallScore.performance}%` }"
                        :class="getScoreClass(overallScore.performance)"
                      ></div>
                    </div>
                    <div class="score-value">{{ overallScore.performance }}</div>
                  </div>
                  <div class="score-item">
                    <div class="score-label">安全性</div>
                    <div class="score-bar">
                      <div 
                        class="score-fill" 
                        :style="{ width: `${overallScore.security}%` }"
                        :class="getScoreClass(overallScore.security)"
                      ></div>
                    </div>
                    <div class="score-value">{{ overallScore.security }}</div>
                  </div>
                </div>
              </div>

              <!-- 建议列表 -->
              <div class="suggestions-section">
                <h3>改进建议 ({{ suggestions.length }})</h3>
                <div class="suggestions-list">
                  <div 
                    v-for="suggestion in suggestions" 
                    :key="suggestion.id"
                    class="suggestion-item"
                  >
                    <div class="suggestion-header">
                      <div class="suggestion-title">
                        <component :is="getTypeIcon(suggestion.type)" :size="18" />
                        <span>{{ suggestion.title }}</span>
                      </div>
                      <div class="suggestion-meta">
                        <span :class="['priority-badge', suggestion.priority]">
                          {{ getPriorityLabel(suggestion.priority) }}
                        </span>
                        <span class="type-badge">
                          {{ getTypeLabel(suggestion.type) }}
                        </span>
                      </div>
                    </div>
                    <div class="suggestion-description">
                      {{ suggestion.description }}
                    </div>
                    <div v-if="suggestion.benefits.length > 0" class="suggestion-benefits">
                      <strong>收益：</strong>
                      <ul>
                        <li v-for="(benefit, index) in suggestion.benefits" :key="index">
                          {{ benefit }}
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 错误提示 -->
            <div v-if="error" class="error-message">
              <AlertCircle :size="20" />
              <div>
                <div class="error-title">分析失败</div>
                <div class="error-details">{{ error }}</div>
              </div>
            </div>
          </div>

          <!-- 对话框底部 -->
          <div class="dialog-footer">
            <button @click="handleClose" class="btn-secondary">
              {{ suggestions ? '关闭' : '取消' }}
            </button>
            <button 
              v-if="!suggestions && !analyzing"
              @click="handleAnalyze" 
              class="btn-primary"
              :disabled="selectedAspects.length === 0"
            >
              <Sparkles :size="18" />
              开始分析
            </button>
            <button 
              v-if="suggestions && !analyzing"
              @click="handleReanalyze" 
              class="btn-secondary"
            >
              <Sparkles :size="18" />
              重新分析
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  CheckCircle,
  Code,
  FileText,
  Loader2,
  Lock,
  Sparkles,
  TrendingUp,
  X,
  Zap
} from 'lucide-vue-next';
import { ref } from 'vue';
import { improveSkill } from '../api/ai';
import type { ImproveSkillRequest, ImproveSkillResponse } from '../types/ai';

/**
 * 组件属性
 */
interface Props {
  skillId: string;
  metadata: string;
  script: string;
}

const props = defineProps<Props>();

// 状态
const showDialog = ref(false);
const analyzing = ref(false);
const error = ref('');
const selectedAspects = ref<string[]>(['quality', 'error-handling']);
const suggestions = ref<any[] | null>(null);
const overallScore = ref({
  quality: 0,
  maintainability: 0,
  performance: 0,
  security: 0
});

// 可用的检查方面
const availableAspects = [
  {
    value: 'quality',
    label: '代码质量',
    description: '检查代码可读性、可维护性和规范性',
    icon: CheckCircle
  },
  {
    value: 'error-handling',
    label: '错误处理',
    description: '检查异常捕获、错误提示和边界情况',
    icon: AlertCircle
  },
  {
    value: 'performance',
    label: '性能优化',
    description: '检查算法效率、资源使用和缓存策略',
    icon: Zap
  },
  {
    value: 'security',
    label: '安全性',
    description: '检查输入验证、权限检查和敏感信息',
    icon: Lock
  },
  {
    value: 'documentation',
    label: '文档完整性',
    description: '检查注释、类型定义和使用说明',
    icon: FileText
  }
];

/**
 * 处理分析
 */
async function handleAnalyze() {
  if (selectedAspects.value.length === 0 || analyzing.value) return;

  analyzing.value = true;
  error.value = '';

  try {
    const request: ImproveSkillRequest = {
      skillId: props.skillId,
      currentCode: {
        metadata: props.metadata,
        script: props.script
      },
      aspects: selectedAspects.value as any
    };

    const result = await improveSkill(request);
    
    suggestions.value = result.suggestions;
    overallScore.value = result.overallScore;
  } catch (err: any) {
    error.value = err.message || '分析失败，请稍后重试';
  } finally {
    analyzing.value = false;
  }
}

/**
 * 重新分析
 */
function handleReanalyze() {
  suggestions.value = null;
  overallScore.value = {
    quality: 0,
    maintainability: 0,
    performance: 0,
    security: 0
  };
}

/**
 * 处理关闭
 */
function handleClose() {
  if (analyzing.value) return;
  showDialog.value = false;
  
  // 延迟重置状态
  setTimeout(() => {
    suggestions.value = null;
    error.value = '';
    selectedAspects.value = ['quality', 'error-handling'];
  }, 300);
}

/**
 * 获取评分等级样式
 */
function getScoreClass(score: number): string {
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'good';
  if (score >= 40) return 'fair';
  return 'poor';
}

/**
 * 获取优先级标签
 */
function getPriorityLabel(priority: string): string {
  const map: Record<string, string> = {
    high: '高',
    medium: '中',
    low: '低'
  };
  return map[priority] || priority;
}

/**
 * 获取类型标签
 */
function getTypeLabel(type: string): string {
  const map: Record<string, string> = {
    refactor: '重构',
    'bug-fix': 'Bug修复',
    optimization: '优化',
    security: '安全',
    documentation: '文档'
  };
  return map[type] || type;
}

/**
 * 获取类型图标
 */
function getTypeIcon(type: string) {
  const map: Record<string, any> = {
    refactor: Code,
    'bug-fix': AlertCircle,
    optimization: TrendingUp,
    security: Lock,
    documentation: FileText
  };
  return map[type] || Code;
}
</script>

<style scoped>
/* 触发按钮 */
.btn-improve {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--accent-blue);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-improve:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-improve:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 对话框 */
.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
}

.dialog {
  background: var(--bg-secondary);
  border-radius: 12px;
  width: 100%;
  max-width: 900px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.dialog-header h2 {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
  font-size: 1.25rem;
  color: var(--text-primary);
}

.close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.close-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.dialog-body {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid var(--border);
}

/* 检查方面选择 */
.aspects-section h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.aspects-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1rem;
}

.aspect-item {
  display: flex;
  padding: 1rem;
  background: var(--bg-primary);
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.aspect-item:has(input:checked) {
  border-color: var(--accent-blue);
  background: rgba(59, 130, 246, 0.05);
}

.aspect-item input[type="checkbox"] {
  margin-right: 0.75rem;
  cursor: pointer;
}

.aspect-content {
  display: flex;
  gap: 0.75rem;
  flex: 1;
}

.aspect-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.aspect-desc {
  font-size: 0.75rem;
  color: var(--text-secondary);
  line-height: 1.4;
}

/* 分析进度 */
.analyzing-section {
  text-align: center;
  padding: 3rem 1rem;
}

.analyzing-header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.analyzing-details {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

/* 结果区域 */
.results-section h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  color: var(--text-primary);
}

/* 评分区域 */
.score-section {
  margin-bottom: 2rem;
}

.score-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
}

.score-item {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.score-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.score-bar {
  height: 8px;
  background: var(--bg-tertiary);
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 0.5rem;
}

.score-fill {
  height: 100%;
  transition: width 0.3s ease;
}

.score-fill.excellent { background: #10b981; }
.score-fill.good { background: #3b82f6; }
.score-fill.fair { background: #f59e0b; }
.score-fill.poor { background: #ef4444; }

.score-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

/* 建议列表 */
.suggestions-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.suggestion-item {
  padding: 1rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.suggestion-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 0.75rem;
}

.suggestion-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.suggestion-meta {
  display: flex;
  gap: 0.5rem;
}

.priority-badge,
.type-badge {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.priority-badge.high {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.priority-badge.medium {
  background: rgba(245, 158, 11, 0.1);
  color: #f59e0b;
}

.priority-badge.low {
  background: rgba(59, 130, 246, 0.1);
  color: #3b82f6;
}

.type-badge {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
}

.suggestion-description {
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 0.75rem;
}

.suggestion-benefits {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.suggestion-benefits ul {
  margin: 0.5rem 0 0 1.5rem;
  padding: 0;
}

.suggestion-benefits li {
  margin: 0.25rem 0;
}

/* 错误提示 */
.error-message {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
  color: #ef4444;
}

.error-title {
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 0.25rem;
}

.error-details {
  font-size: 0.75rem;
  opacity: 0.9;
}

/* 按钮 */
.btn-secondary,
.btn-primary {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.btn-secondary:hover {
  background: var(--bg-primary);
  border-color: var(--accent-blue);
}

.btn-primary {
  background: var(--accent-blue);
  color: white;
  border-color: var(--accent-blue);
}

.btn-primary:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 对话框动画 */
.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.2s;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}

/* CSS 变量 */
:root {
  --bg-primary: #ffffff;
  --bg-secondary: #f8f9fa;
  --bg-tertiary: #e9ecef;
  --text-primary: #212529;
  --text-secondary: #6c757d;
  --text-tertiary: #adb5bd;
  --border: #dee2e6;
  --accent-blue: #3b82f6;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-primary: #1a1a1a;
    --bg-secondary: #2d2d2d;
    --bg-tertiary: #3d3d3d;
    --text-primary: #f8f9fa;
    --text-secondary: #adb5bd;
    --text-tertiary: #6c757d;
    --border: #495057;
    --accent-blue: #3b82f6;
  }
}
</style>
