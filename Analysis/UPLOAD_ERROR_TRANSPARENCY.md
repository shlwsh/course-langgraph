# 文档上传进度透明化增强

## 概述

本文档描述了文档上传处理过程中的进度透明化和错误处理增强功能。系统现在能够实时显示所有处理阶段的详细信息，包括错误信息、堆栈跟踪、批次进度等，确保用户始终了解文档处理的当前状态。

## 功能特性

### 1. 完整的进度可视化

系统将文档处理分为 7 个主要阶段，每个阶段都有详细的进度反馈：

1. **上传阶段 (upload)** - 文件上传到服务器
2. **保存阶段 (save)** - 文件保存到磁盘
3. **解析阶段 (parse)** - 解析文档内容（PDF、DOCX 等）
4. **分块阶段 (chunk)** - 将文档分割成小块
5. **嵌入阶段 (embed)** - 生成向量嵌入（批量处理）
6. **索引阶段 (index)** - 创建 PageIndex 索引
7. **完成阶段 (complete)** - 处理完成

### 2. 错误信息透明化

当任何阶段发生错误时，系统会显示：

- **错误消息** - 简洁的错误描述
- **错误类型** - 错误的类别（如 TypeError、NetworkError 等）
- **错误堆栈** - 完整的堆栈跟踪信息（可展开查看）
- **错误上下文** - 发生错误时的相关元数据

### 3. 批次处理进度

向量嵌入生成采用批量处理（每批 10 个块），系统会显示：

- 当前批次 / 总批次数
- 已处理块数 / 总块数
- 批次进度百分比
- 批次失败时的详细信息

### 4. 超时和重试机制

为防止处理卡死，系统实现了：

- **超时控制** - 每个操作都有超时限制（默认 60-90 秒）
- **自动重试** - 失败时自动重试（最多 3 次）
- **指数退避** - 重试延迟逐渐增加
- **失败隔离** - 单个批次失败不影响其他批次

## 技术实现

### 后端实现

#### 1. EmbeddingService 增强

```typescript
// packages/agent-service/src/knowledge/embedding-service.ts

export interface EmbeddingOptions {
    timeout?: number;      // 超时时间（毫秒），默认 60000
    maxRetries?: number;   // 最大重试次数，默认 3
    retryDelay?: number;   // 重试延迟（毫秒），默认 1000
}

// 带超时的 Promise 包装器
private withTimeout<T>(promise: Promise<T>, timeoutMs: number, operation: string): Promise<T>

// 带重试的执行函数
private async withRetry<T>(fn: () => Promise<T>, operation: string, options: EmbeddingOptions): Promise<T>
```

#### 2. DocumentService 批量处理

```typescript
// packages/agent-service/src/knowledge/document-service.ts

// 分批处理向量嵌入
const BATCH_SIZE = 10;
for (let i = 0; i < chunkRecords.length; i += BATCH_SIZE) {
    const batch = chunkRecords.slice(i, i + BATCH_SIZE);
    
    // 发送批次进度
    progressManager.sendProgress(documentId, 'embed', 'progress', 
        `正在处理第 ${batchNum}/${totalBatches} 批...`,
        { 
            progress: Math.round((i / totalChunks) * 100),
            metadata: { currentBatch: batchNum, totalBatches, processedChunks: i }
        }
    );
    
    // 使用超时和重试
    const embeddings = await embeddingService.embedBatch(texts, {
        timeout: 90000,   // 90秒超时
        maxRetries: 2,    // 最多重试2次
        retryDelay: 2000  // 重试延迟2秒
    });
}
```

#### 3. 错误处理策略

```typescript
// 批次失败不中断整个流程
try {
    // 处理批次
} catch (batchError) {
    logger.error(`批次 ${batchNum} 失败`, { error: batchError.message });
    
    // 发送错误进度但继续处理
    progressManager.sendProgress(documentId, 'embed', 'progress',
        `⚠️ 批次 ${batchNum} 失败，继续处理下一批...`,
        { metadata: { error: batchError.message, failedBatch: batchNum } }
    );
    
    continue; // 继续下一批
}
```

### 前端实现

#### 1. UploadTimeline 组件

组件已经支持显示所有详细信息：

- **元数据卡片** - 显示文件大小、类型、块数量等
- **批次进度** - 显示当前批次和总批次数
- **错误卡片** - 红色背景显示错误信息
- **堆栈跟踪** - 可滚动的代码块显示完整堆栈
- **进度条** - 总体进度和阶段进度

```vue
<!-- 错误信息显示 -->
<div v-if="event.metadata?.error" class="meta-card full-width error-card">
  <div class="meta-content">
    <span class="meta-label">错误信息</span>
    <span class="meta-value error-text">{{ event.metadata.error }}</span>
  </div>
</div>

<!-- 堆栈跟踪 -->
<div v-if="event.metadata?.stack" class="meta-card full-width stack-card">
  <pre class="meta-value stack-trace">{{ event.metadata.stack }}</pre>
</div>

<!-- 批次进度 -->
<div v-if="event.metadata?.currentBatch" class="meta-card">
  <span class="meta-label">批次进度</span>
  <span class="meta-value">
    {{ event.metadata.currentBatch }}/{{ event.metadata.totalBatches }}
  </span>
</div>
```

## 使用场景

### 场景 1: 正常处理流程

用户上传文档后，可以看到：

1. ✅ 文件上传完成 (200ms)
2. ✅ 文件保存成功 (50ms)
3. ✅ 文档解析完成 (1.2s) - 显示页数、字数
4. ✅ 文档分块完成，共 45 个块 (300ms)
5. 🔄 正在处理第 1/5 批 (1-10/45) - 20%
6. 🔄 正在处理第 2/5 批 (11-20/45) - 44%
7. ... 继续处理
8. ✅ 向量嵌入生成完成 (45/45) (15.3s)
9. ✅ PageIndex 索引创建完成 (500ms)
10. ✅ 文档处理完成！总耗时 18.5秒

### 场景 2: 部分批次失败

如果某个批次失败：

1. ... 前面阶段正常
2. 🔄 正在处理第 3/5 批 (21-30/45) - 60%
3. ⚠️ 批次 3 失败: Connection timeout，继续处理下一批...
4. 🔄 正在处理第 4/5 批 (31-40/45) - 80%
5. ✅ 向量嵌入生成完成 (40/45) (20.1s)
6. ⚠️ 向量生成部分失败，文档将继续处理但向量搜索功能可能受限

### 场景 3: 完全失败

如果处理完全失败：

1. ... 前面阶段正常
2. ❌ 处理失败: Embedding service unavailable
   - **错误类型**: NetworkError
   - **错误信息**: Failed to connect to Ollama service
   - **错误堆栈**: 
     ```
     Error: Failed to connect to Ollama service
         at EmbeddingService.embedBatch (embedding-service.ts:120)
         at DocumentService.generateEmbeddings (document-service.ts:450)
     ```

## 配置选项

### 环境变量

```env
# Ollama 配置
OLLAMA_BASE_URL=http://localhost:11434
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=qllama/bge-m3:f16
RERANKER_MODEL=qllama/bge-reranker-v2-m3:latest
```

### 超时配置

可以在代码中调整超时和重试参数：

```typescript
// 调整嵌入服务超时
const embeddings = await embeddingService.embedBatch(texts, {
    timeout: 120000,  // 2分钟超时（适用于大批量）
    maxRetries: 3,    // 最多重试3次
    retryDelay: 3000  // 重试延迟3秒
});
```

### 批次大小

```typescript
// 调整批次大小
const BATCH_SIZE = 5;  // 减小批次大小可以降低超时风险
```

## 性能优化建议

### 1. Ollama 首次调用优化

Ollama 首次调用模型时需要加载到内存，可能需要 10-30 秒：

- **预热模型** - 在服务启动时预先调用一次
- **增加超时** - 首次调用使用更长的超时时间
- **用户提示** - 告知用户首次处理可能较慢

### 2. 批量处理优化

- **动态批次大小** - 根据文档大小调整批次大小
- **并行处理** - 多个文档可以并行处理
- **队列管理** - 使用任务队列避免资源耗尽

### 3. 错误恢复

- **断点续传** - 记录已处理的批次，失败后可以从断点继续
- **部分成功** - 即使部分批次失败，也保存成功的向量
- **手动重试** - 提供"重新处理"按钮让用户手动重试

## 故障排查

### 问题 1: 处理卡死

**症状**: 进度条停在某个阶段不动

**原因**: 
- Ollama 服务未启动
- 网络连接问题
- 模型加载超时

**解决方案**:
1. 检查 Ollama 服务状态: `ollama list`
2. 检查网络连接: `curl http://localhost:11434`
3. 增加超时时间或减小批次大小
4. 查看错误堆栈定位具体问题

### 问题 2: 批次全部失败

**症状**: 所有批次都显示失败

**原因**:
- 模型名称配置错误
- Ollama 服务异常
- 内存不足

**解决方案**:
1. 验证模型名称: `ollama list`
2. 重启 Ollama 服务
3. 检查系统内存使用情况
4. 查看后端日志获取详细错误信息

### 问题 3: 向量搜索不可用

**症状**: 文档处理完成但向量搜索无结果

**原因**:
- 向量嵌入生成失败
- LanceDB 存储失败

**解决方案**:
1. 查看文档处理进度，确认嵌入阶段是否成功
2. 检查 LanceDB 数据目录
3. 使用"重新处理"功能重新生成向量
4. 查看错误信息定位具体问题

## 相关文件

### 后端文件
- `packages/agent-service/src/knowledge/embedding-service.ts` - 嵌入服务（超时和重试）
- `packages/agent-service/src/knowledge/document-service.ts` - 文档服务（批量处理）
- `packages/agent-service/src/knowledge/utils/progress-manager.ts` - 进度管理器

### 前端文件
- `packages/web/src/components/UploadTimeline.vue` - 进度时间轴组件
- `packages/web/src/views/DocumentsView.vue` - 文档管理页面
- `packages/web/src/types/upload.ts` - 进度事件类型定义

## 总结

通过实现完整的进度透明化和错误处理机制，系统现在能够：

✅ **实时反馈** - 用户可以看到每个处理阶段的详细进度
✅ **错误透明** - 所有错误信息都清晰显示，包括堆栈跟踪
✅ **批次可见** - 批量处理的进度和状态一目了然
✅ **防止卡死** - 超时和重试机制确保不会无限等待
✅ **优雅降级** - 部分失败不影响整体处理流程
✅ **易于调试** - 详细的日志和错误信息便于问题定位

这些改进大大提升了用户体验和系统的可维护性。
