# 文档上传进度管理优化

## 概述

本次优化针对文档上传处理流程，实现了完整的错误信息透明化和实时进度反馈，确保用户能够清楚地了解文档处理的每个阶段和可能出现的问题。

## 优化目标

1. **透明化**：所有处理信息（包括错误）实时显示在前端
2. **完整化**：详细的错误堆栈、批次进度、处理状态
3. **容错性**：部分失败不中断整体流程
4. **用户友好**：清晰的视觉反馈和状态提示

## 后端优化

### 1. 文档处理流程 (`document-service.ts`)

#### 处理阶段

文档处理分为以下 7 个阶段，每个阶段都有详细的进度反馈：

1. **上传阶段 (upload)**
   - 文件接收和验证
   - 内容哈希计算
   - 重复检测

2. **保存阶段 (save)**
   - 文件持久化存储
   - 路径信息记录

3. **解析阶段 (parse)**
   - 文件类型识别
   - 内容提取
   - 结构分析
   - 元数据提取（页数、字数等）

4. **分块阶段 (chunk)**
   - 智能文档分块
   - 块信息保存
   - Token 计数

5. **嵌入阶段 (embed)**
   - 向量嵌入生成（分批处理）
   - LanceDB 存储
   - 批次进度反馈

6. **索引阶段 (index)**
   - PageIndex 创建
   - 语义标签提取

7. **完成阶段 (complete)**
   - 状态更新
   - 总耗时统计

#### 错误处理策略

```typescript
// 1. 每个阶段的错误都会被捕获并详细记录
try {
    // 处理逻辑
} catch (error: any) {
    progressManager.sendProgress(
        documentId,
        'stage',
        'error',
        `❌ 处理失败: ${error.message}`,
        {
            metadata: {
                error: error.message,
                errorType: error.name,
                stack: error.stack?.split('\n').slice(0, 5).join('\n')
            }
        }
    );
}

// 2. 向量生成失败不中断流程
try {
    await this.generateEmbeddings(...);
} catch (embedError: any) {
    // 记录错误但继续处理
    progressManager.sendProgress(
        documentId,
        'embed',
        'progress',
        '⚠️ 向量生成失败，文档将继续处理但向量搜索功能不可用'
    );
}
```

### 2. 向量嵌入生成优化 (`generateEmbeddings`)

#### 分批处理机制

```typescript
const BATCH_SIZE = 10; // 每批处理 10 个块

for (let i = 0; i < chunkRecords.length; i += BATCH_SIZE) {
    const batch = chunkRecords.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(chunkRecords.length / BATCH_SIZE);
    
    try {
        // 发送批次进度
        progressManager.sendProgress(
            documentId,
            'embed',
            'progress',
            `正在处理第 ${batchNum}/${totalBatches} 批`,
            { 
                progress: Math.round((i / totalChunks) * 100),
                metadata: { 
                    currentBatch: batchNum, 
                    totalBatches,
                    processedChunks: i,
                    totalChunks
                } 
            }
        );
        
        // 生成嵌入
        const embeddings = await embeddingService.embedBatch(texts);
        
    } catch (batchError: any) {
        // 批次失败，记录错误但继续下一批
        progressManager.sendProgress(
            documentId,
            'embed',
            'progress',
            `⚠️ 批次 ${batchNum} 失败: ${batchError.message}，继续处理下一批...`
        );
        continue;
    }
}
```

#### 优势

- **避免超时**：大文件分批处理，避免单次请求超时
- **容错性强**：单批失败不影响其他批次
- **进度可视**：实时显示当前批次和进度百分比
- **详细反馈**：每批的成功/失败状态都有明确提示

### 3. 进度事件结构

```typescript
interface ProgressEvent {
    documentId: string;
    stage: ProgressStage;  // 'upload' | 'save' | 'parse' | 'chunk' | 'embed' | 'index' | 'complete' | 'error'
    status: 'start' | 'progress' | 'complete' | 'error';
    message: string;
    timestamp: string;
    progress?: number;      // 0-100 的进度百分比
    duration?: number;      // 阶段耗时（毫秒）
    metadata?: {
        // 文件信息
        filename?: string;
        fileType?: string;
        fileSize?: number;
        filePath?: string;
        
        // 处理结果
        chunkCount?: number;
        pageCount?: number;
        wordCount?: number;
        vectorCount?: number;
        
        // 批次信息
        currentBatch?: number;
        totalBatches?: number;
        processedChunks?: number;
        totalChunks?: number;
        
        // 模型信息
        model?: string;
        
        // 错误信息
        error?: string;
        errorType?: string;
        stack?: string;
    };
}
```

## 前端优化

### 1. 错误信息显示 (`UploadTimeline.vue`)

#### 新增元数据卡片

1. **错误信息卡片**
   ```vue
   <div v-if="event.metadata?.error" class="meta-card full-width error-card">
     <svg class="meta-icon error-icon">...</svg>
     <div class="meta-content">
       <span class="meta-label">错误信息</span>
       <span class="meta-value error-text">{{ event.metadata.error }}</span>
     </div>
   </div>
   ```

2. **错误类型卡片**
   ```vue
   <div v-if="event.metadata?.errorType" class="meta-card">
     <span class="meta-label">错误类型</span>
     <span class="meta-value">{{ event.metadata.errorType }}</span>
   </div>
   ```

3. **错误堆栈卡片**
   ```vue
   <div v-if="event.metadata?.stack" class="meta-card full-width stack-card">
     <span class="meta-label">错误堆栈</span>
     <pre class="meta-value stack-trace">{{ event.metadata.stack }}</pre>
   </div>
   ```

4. **批次进度卡片**
   ```vue
   <div v-if="event.metadata?.currentBatch" class="meta-card">
     <span class="meta-label">批次进度</span>
     <span class="meta-value">
       {{ event.metadata.currentBatch }}/{{ event.metadata.totalBatches }}
     </span>
   </div>
   ```

5. **已处理块卡片**
   ```vue
   <div v-if="event.metadata?.processedChunks !== undefined" class="meta-card">
     <span class="meta-label">已处理块</span>
     <span class="meta-value">
       {{ event.metadata.processedChunks }}/{{ event.metadata.totalChunks }}
     </span>
   </div>
   ```

#### 视觉样式

- **错误卡片**：红色背景 (#fef2f2)，红色边框 (#fecaca)
- **错误文本**：红色字体 (#dc2626)，加粗显示
- **堆栈跟踪**：等宽字体，灰色背景，可滚动查看
- **批次信息**：清晰的分数显示（如 3/10）

### 2. 实时进度更新

```typescript
// 进度百分比计算
const progressPercentage = computed(() => {
  if (props.hasError) return 100;
  if (props.isComplete) return 100;
  return Math.round((completedStages.value / totalStages.value) * 100);
});

// 进度文本
const progressText = computed(() => {
  if (props.hasError) return '处理失败';
  if (props.isComplete) return '所有阶段已完成';
  
  const lastEvent = props.events[props.events.length - 1];
  if (lastEvent) {
    return `正在${getStageName(lastEvent.stage)}`;
  }
  return '准备处理';
});
```

## 使用场景

### 场景 1：正常处理流程

```
1. 文件上传 ✓ (500ms)
   - 文件大小: 2.5MB
   - 文件类型: pdf

2. 保存文件 ✓ (120ms)
   - 存储路径: 1769953665899_55bfc5a9_document.pdf

3. 解析文档 ✓ (3.2s)
   - 页数: 45
   - 字数: 12,345

4. 文档分块 ✓ (850ms)
   - 分块数量: 128

5. 生成嵌入 ✓ (15.6s)
   - 批次进度: 13/13
   - 已处理块: 128/128
   - 模型: qllama/bge-m3:f16
   - 向量数量: 128

6. 创建索引 ✓ (450ms)

7. 处理完成 ✓
   - 总耗时: 20.72秒
```

### 场景 2：向量生成部分失败

```
5. 生成嵌入 ⚠️ (12.3s)
   - 批次进度: 10/13
   - ⚠️ 批次 11 失败: Connection timeout，继续处理下一批...
   - 已处理块: 100/128
   - 向量数量: 100
   - ⚠️ 向量生成失败，文档将继续处理但向量搜索功能不可用
```

### 场景 3：解析失败

```
3. 解析文档 ✗ (1.2s)
   - ❌ 处理失败: 文件解析失败: Invalid PDF structure
   - 错误类型: PDFParseError
   - 错误堆栈:
     Error: Invalid PDF structure
       at PDFParser.parse (pdf-parser.ts:45)
       at DocumentService.processDocument (document-service.ts:234)
       at async DocumentService.uploadDocument (document-service.ts:89)
```

## Ollama 模型首次加载

### 注意事项

首次使用 Ollama 模型时，模型需要加载到内存中，这个过程可能需要 10-30 秒：

```
5. 生成嵌入 ⏳ (正在进行)
   - 正在处理第 1/13 批 (1-10/128)
   - ⏳ 首次加载模型，请稍候...（可能需要 10-30 秒）
```

### 优化建议

1. **预热模型**：在系统启动时预先加载模型
2. **用户提示**：首次上传时提示用户模型加载时间
3. **超时控制**：设置合理的超时时间（建议 60 秒）

## 测试建议

### 1. 正常流程测试

```bash
# 上传一个小文件（< 1MB）
curl -X POST http://localhost:3000/api/knowledge/datasets/{datasetId}/documents \
  -F "file=@test.pdf"
```

### 2. 大文件测试

```bash
# 上传一个大文件（> 10MB）
# 观察分批处理进度
curl -X POST http://localhost:3000/api/knowledge/datasets/{datasetId}/documents \
  -F "file=@large-document.pdf"
```

### 3. 错误场景测试

```bash
# 上传不支持的文件类型
curl -X POST http://localhost:3000/api/knowledge/datasets/{datasetId}/documents \
  -F "file=@test.xyz"

# 上传损坏的 PDF
curl -X POST http://localhost:3000/api/knowledge/datasets/{datasetId}/documents \
  -F "file=@corrupted.pdf"
```

### 4. Ollama 模型测试

```bash
# 确保 Ollama 服务运行
ollama list

# 测试嵌入生成
cd packages/agent-service
bun run scripts/test-ollama.ts
```

## 监控和日志

### 1. 知识库日志

所有处理过程都会记录到知识库日志系统：

```typescript
logger.info('文档处理成功', {
    documentId,
    chunkCount: chunks.length,
    totalTime
});

logger.error('文档处理失败', {
    documentId,
    error: error.message,
    stack: error.stack,
    totalTime
});
```

### 2. 进度管理器

```typescript
// 查看活跃的处理任务
progressManager.getActiveCount();

// 获取文档的历史进度
progressManager.getProgress(documentId);

// 清理完成的任务（5分钟后自动清理）
progressManager.clearProgress(documentId);
```

## 性能优化

### 1. 批量处理

- 每批 10 个块，避免单次请求过大
- 批次间无延迟，最大化吞吐量

### 2. 内存管理

- 进度历史最多保留 100 条记录
- 完成/失败的任务 5 分钟后自动清理

### 3. 错误恢复

- 批次失败不影响其他批次
- 向量生成失败不阻止文档保存
- PageIndex 失败不影响基本功能

## 未来改进

1. **超时控制**：为每个阶段设置合理的超时时间
2. **重试机制**：失败的批次自动重试 2-3 次
3. **并行处理**：多个文档并行处理（需要资源控制）
4. **进度持久化**：将进度保存到数据库，支持页面刷新后恢复
5. **取消功能**：允许用户取消正在处理的文档
6. **模型预热**：系统启动时预加载 Ollama 模型

## 相关文件

### 后端
- `packages/agent-service/src/knowledge/document-service.ts` - 文档处理服务
- `packages/agent-service/src/knowledge/embedding-service.ts` - 嵌入服务
- `packages/agent-service/src/knowledge/utils/progress-manager.ts` - 进度管理器
- `packages/agent-service/src/knowledge/types.ts` - 类型定义

### 前端
- `packages/web/src/components/UploadTimeline.vue` - 进度时间轴组件
- `packages/web/src/views/DocumentsView.vue` - 文档管理页面
- `packages/web/src/types/upload.ts` - 上传类型定义

### 配置
- `.env` - 环境配置（Ollama 模型配置）

## 总结

本次优化实现了文档上传处理的完整透明化，用户可以清楚地看到：

✅ 每个处理阶段的详细进度  
✅ 批次处理的实时状态  
✅ 完整的错误信息和堆栈  
✅ 处理耗时和性能指标  
✅ 文件和处理结果的元数据  

系统具有良好的容错性，部分失败不会导致整体流程中断，用户可以根据详细的错误信息快速定位和解决问题。
