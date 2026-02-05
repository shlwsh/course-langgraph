<template>
  <div class="document-upload">
    <div class="upload-zone"
         :class="{ 'upload-zone-active': isDragging, 'upload-zone-disabled': uploading }"
         @drop.prevent="handleDrop"
         @dragover.prevent="handleDragOver"
         @dragenter.prevent="handleDragEnter"
         @dragleave.prevent="handleDragLeave"
         @click="triggerFileUpload">
      <UploadCloud :size="48" class="upload-icon" />
      <p class="upload-text">拖拽文件到此处</p>
      <p class="upload-hint">或点击选择文件</p>
      <div class="upload-formats">
        <span class="format-tag">.txt</span>
        <span class="format-tag">.md</span>
        <span class="format-tag">.json</span>
        <span class="format-tag">.pdf</span>
        <span class="format-tag">.docx</span>
      </div>
      <div class="upload-limits">
        <p>单个文件最大 50MB</p>
        <p>支持批量上传</p>
      </div>
    </div>

    <input
      ref="fileInput"
      type="file"
      multiple
      accept=".txt,.md,.json,.pdf,.docx"
      @change="handleFileSelect"
      style="display: none"
    />

    <!-- 文件列表 -->
    <div v-if="selectedFiles.length > 0" class="files-list">
      <div class="files-header">
        <h4>待上传文件 ({{ selectedFiles.length }})</h4>
        <button @click="clearFiles" class="btn-clear">
          <X :size="16" />
          清空
        </button>
      </div>
      <div class="files-items">
        <div
          v-for="(file, index) in selectedFiles"
          :key="index"
          class="file-item"
        >
          <div class="file-icon">
            <FileText :size="20" />
          </div>
          <div class="file-info">
            <div class="file-name">{{ file.name }}</div>
            <div class="file-meta">
              <span>{{ formatSize(file.size) }}</span>
              <span v-if="file.validation" :class="['validation-status', file.validation.valid ? 'valid' : 'invalid']">
                {{ file.validation.valid ? '✓ 验证通过' : '✗ ' + file.validation.error }}
              </span>
            </div>
          </div>
          <button @click="removeFile(index)" class="btn-remove">
            <Trash2 :size="16" />
          </button>
        </div>
      </div>
    </div>

    <!-- 上传进度 -->
    <div v-if="uploadProgress.length > 0" class="upload-progress">
      <h4>上传进度</h4>
      <div class="progress-items">
        <div
          v-for="(progress, index) in uploadProgress"
          :key="index"
          class="progress-item"
        >
          <div class="progress-header">
            <span class="progress-filename">{{ progress.filename }}</span>
            <span :class="['progress-status', `status-${progress.status}`]">
              {{ statusText[progress.status] }}
            </span>
          </div>
          <div class="progress-bar">
            <div
              class="progress-fill"
              :style="{ width: progress.percentage + '%' }"
            ></div>
          </div>
          <div v-if="progress.error" class="progress-error">
            {{ progress.error }}
          </div>
        </div>
      </div>
    </div>

    <!-- 操作按钮 -->
    <div class="upload-actions">
      <button
        @click="startUpload"
        :disabled="!canUpload"
        class="btn-upload"
      >
        <Upload v-if="!uploading" :size="16" />
        <Loader v-else :size="16" class="spinner" />
        <span>{{ uploading ? '上传中...' : '开始上传' }}</span>
      </button>
      <button
        v-if="selectedFiles.length > 0"
        @click="validateFiles"
        :disabled="validating"
        class="btn-validate"
      >
        <CheckCircle v-if="!validating" :size="16" />
        <Loader v-else :size="16" class="spinner" />
        <span>{{ validating ? '验证中...' : '验证文件' }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CheckCircle, FileText, Loader, Trash2, Upload, UploadCloud, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { API_BASE } from '../config/api'
import { scanFileContent, validateFiles as validateFileContent } from '../utils/file-validator'

interface Props {
  datasetId: string
}

interface FileWithValidation extends File {
  validation?: {
    valid: boolean
    error?: string
    warnings?: string[]
  }
}

interface UploadProgress {
  filename: string
  status: 'pending' | 'uploading' | 'success' | 'error'
  percentage: number
  error?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'upload-complete', documents: any[]): void
  (e: 'upload-error', error: string): void
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const selectedFiles = ref<FileWithValidation[]>([])
const uploadProgress = ref<UploadProgress[]>([])
const uploading = ref(false)
const validating = ref(false)

const statusText: Record<string, string> = {
  pending: '等待中',
  uploading: '上传中',
  success: '成功',
  error: '失败',
}

const canUpload = computed(() => {
  return selectedFiles.value.length > 0 &&
         !uploading.value &&
         selectedFiles.value.every(f => f.validation?.valid !== false)
})

function triggerFileUpload() {
  if (!uploading.value) {
    fileInput.value?.click()
  }
}

function handleDragEnter(e: DragEvent) {
  if (!uploading.value) {
    isDragging.value = true
  }
}

function handleDragLeave(e: DragEvent) {
  isDragging.value = false
}

function handleDragOver(e: DragEvent) {
  if (!uploading.value) {
    isDragging.value = true
  }
}

function handleDrop(e: DragEvent) {
  isDragging.value = false
  if (uploading.value) return

  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    addFiles(Array.from(files))
  }
}

function handleFileSelect(event: Event) {
  const target = event.target as HTMLInputElement
  const files = target.files
  if (!files || files.length === 0) return

  addFiles(Array.from(files))

  if (fileInput.value) {
    fileInput.value.value = ''
  }
}

function addFiles(files: File[]) {
  const newFiles = files.map(file => {
    const fileWithValidation: FileWithValidation = file as FileWithValidation
    fileWithValidation.validation = undefined
    return fileWithValidation
  })
  selectedFiles.value.push(...newFiles)
}

function removeFile(index: number) {
  selectedFiles.value.splice(index, 1)
}

function clearFiles() {
  selectedFiles.value = []
  uploadProgress.value = []
}

async function validateFiles() {
  validating.value = true

  try {
    // 验证文件类型和大小
    const validation = validateFileContent(selectedFiles.value)
    if (!validation.valid) {
      alert(validation.error)
      validating.value = false
      return
    }

    // 扫描每个文件内容
    for (const file of selectedFiles.value) {
      const scanResult = await scanFileContent(file)
      file.validation = {
        valid: scanResult.valid,
        error: scanResult.error,
        warnings: scanResult.warnings
      }
    }

    // 显示警告
    const warnings = selectedFiles.value
      .filter(f => f.validation?.warnings && f.validation.warnings.length > 0)
      .flatMap(f => f.validation!.warnings!)

    if (warnings.length > 0) {
      alert(`检测到以下警告:\n${warnings.join('\n')}`)
    }

    // 显示错误
    const errors = selectedFiles.value.filter(f => !f.validation?.valid)
    if (errors.length > 0) {
      alert(`${errors.length} 个文件验证失败，请检查文件内容`)
    }
  } catch (error: any) {
    alert('验证失败: ' + error.message)
  } finally {
    validating.value = false
  }
}

async function startUpload() {
  if (!canUpload.value) return

  uploading.value = true
  uploadProgress.value = selectedFiles.value.map(file => ({
    filename: file.name,
    status: 'pending',
    percentage: 0
  }))

  try {
    const formData = new FormData()
    for (const file of selectedFiles.value) {
      formData.append('files', file)
    }

    // 更新所有文件状态为上传中
    uploadProgress.value.forEach(p => {
      p.status = 'uploading'
      p.percentage = 50
    })

    const response = await fetch(`${API_BASE}/datasets/${props.datasetId}/documents`, {
      method: 'POST',
      body: formData
    })

    const data = await response.json()

    if (data.success) {
      // 更新所有文件状态为成功
      uploadProgress.value.forEach(p => {
        p.status = 'success'
        p.percentage = 100
      })

      emit('upload-complete', data.data.documents || [])

      // 延迟清空
      setTimeout(() => {
        selectedFiles.value = []
        uploadProgress.value = []
      }, 2000)
    } else {
      throw new Error(data.error || '上传失败')
    }
  } catch (error: any) {
    // 更新所有文件状态为失败
    uploadProgress.value.forEach(p => {
      p.status = 'error'
      p.error = error.message
    })

    emit('upload-error', error.message)
  } finally {
    uploading.value = false
  }
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i]
}
</script>

<style scoped>
.document-upload {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.upload-zone {
  border: 2px dashed var(--border);
  border-radius: 8px;
  padding: 2rem 1.5rem;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s;
  background: var(--bg-tertiary);
}

.upload-zone:hover:not(.upload-zone-disabled) {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.05);
}

.upload-zone-active {
  border-color: var(--accent-blue);
  background: rgba(88, 166, 255, 0.1);
  transform: scale(1.02);
}

.upload-zone-disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.upload-icon {
  color: var(--accent-blue);
  margin-bottom: 1rem;
}

.upload-text {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 0.375rem 0;
}

.upload-hint {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  margin: 0 0 1rem 0;
}

.upload-formats {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}

.format-tag {
  padding: 0.25rem 0.5rem;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 0.75rem;
  font-family: monospace;
  color: var(--text-secondary);
}

.upload-limits {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.upload-limits p {
  margin: 0.25rem 0;
}

.files-list {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1rem;
}

.files-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.files-header h4 {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-clear {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.375rem 0.75rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 0.75rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-clear:hover {
  border-color: #ef4444;
  color: #ef4444;
}

.files-items {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.file-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
  border: 1px solid var(--border);
}

.file-icon {
  color: var(--accent-blue);
  flex-shrink: 0;
}

.file-info {
  flex: 1;
  min-width: 0;
}

.file-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-meta {
  display: flex;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
  margin-top: 0.25rem;
}

.validation-status {
  font-weight: 600;
}

.validation-status.valid {
  color: #10b981;
}

.validation-status.invalid {
  color: #ef4444;
}

.btn-remove {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.375rem;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}

.btn-remove:hover {
  border-color: #ef4444;
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}

.upload-progress {
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border);
  padding: 1rem;
}

.upload-progress h4 {
  margin: 0 0 1rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.progress-items {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.progress-item {
  padding: 0.75rem;
  background: var(--bg-tertiary);
  border-radius: 6px;
}

.progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.progress-filename {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
}

.progress-status {
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
}

.status-pending {
  background: rgba(251, 191, 36, 0.1);
  color: #f59e0b;
}

.status-uploading {
  background: rgba(59, 130, 246, 0.1);
  color: #3b82f6;
}

.status-success {
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.status-error {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.progress-bar {
  height: 6px;
  background: var(--bg-primary);
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent-blue), #4a8fd9);
  transition: width 0.3s ease;
}

.progress-error {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: #ef4444;
}

.upload-actions {
  display: flex;
  gap: 1rem;
}

.btn-upload,
.btn-validate {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-upload {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: white;
  flex: 1;
}

.btn-upload:hover:not(:disabled) {
  background: #4a8fd9;
}

.btn-upload:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-validate {
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.btn-validate:hover:not(:disabled) {
  border-color: var(--accent-blue);
}

.btn-validate:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
