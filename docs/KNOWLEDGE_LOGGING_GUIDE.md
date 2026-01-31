# 知识库日志系统集成指南

## 概述

本指南展示如何在知识库各服务模块中集成新的日志系统。

---

## 1. 核心工具类

### 1.1 已创建的工具类

- **`context.ts`** - 上下文管理（AsyncLocalStorage）
- **`performance.ts`** - 性能监控和装饰器
- **`knowledge-logger.ts`** - 专用日志记录器

### 1.2 导入方式

```typescript
import { getKnowledgeLogger } from './utils/knowledge-logger';
import { generateRequestId, withContext } from './utils/context';
import { Monitor } from './utils/performance';
```

---

## 2. 文档上传服务集成示例

### 原始代码（document-service.ts）

```typescript
async uploadDocument(options: UploadOptions): Promise<Document> {
    const { datasetId, file, filename, metadata } = options;
    
    // 验证知识库
    const dataset = await this.repository.getDataset(datasetId);
    if (!dataset) {
        throw new Error(`Dataset not found: ${datasetId}`);
    }
    
    // 获取文件内容
    const buffer = Buffer.from(await file.arrayBuffer());
    const contentHash = this.calculateHash(buffer);
    
    // 保存文件
    const savedFilename = `${Date.now()}_${contentHash.slice(0, 8)}_${filename}`;
    const filePath = join(this.uploadDir, savedFilename);
    writeFileSync(filePath, buffer);
    
    // 创建文档记录
    const document = await this.repository.createDocument({...});
    
    return document;
}
```

### 增强后的代码

```typescript
async uploadDocument(options: UploadOptions): Promise<Document> {
    const { datasetId, file, filename, metadata } = options;
    const logger = getKnowledgeLogger();
    const requestId = generateRequestId();
    
    // 设置上下文
    logger.setContext({
        requestId,
        datasetId,
        operation: 'upload_document'
    });
    
    // 1. 记录上传开始
    logger.logUpload(
        { name: filename, size: file.size, type: file.type },
        'started',
        { datasetId, requestId }
    );
    logger.startTimer('upload_total');
    
    try {
        // 2. 验证知识库
        logger.debug('验证知识库', { datasetId });
        logger.startTimer('validate_dataset');
        const dataset = await this.repository.getDataset(datasetId);
        logger.endTimer('validate_dataset');
        
        if (!dataset) {
            logger.error('知识库不存在', { datasetId });
            throw new Error(`Dataset not found: ${datasetId}`);
        }
        logger.info('知识库验证通过', { datasetId, name: dataset.name });
        
        // 3. 获取文件内容
        logger.startTimer('read_file');
        const buffer = Buffer.from(await file.arrayBuffer());
        const readMetrics = logger.endTimer('read_file');
        logger.debug('文件读取完成', {
            size: buffer.length,
            ...readMetrics
        });
        
        // 4. 计算哈希
        logger.startTimer('calculate_hash');
        const contentHash = this.calculateHash(buffer);
        const hashMetrics = logger.endTimer('calculate_hash');
        logger.debug('哈希计算完成', { contentHash, ...hashMetrics });
        
        // 5. 检查重复
        logger.startTimer('check_duplicate');
        const existingDocs = await this.repository.listDocuments(datasetId);
        const duplicate = existingDocs.find(doc => doc.contentHash === contentHash);
        logger.endTimer('check_duplicate');
        
        if (duplicate) {
            logger.warn('文档已存在', {
                documentId: duplicate.id,
                contentHash
            });
            logger.logUpload(
                { name: filename, size: file.size },
                'duplicate',
                { existingId: duplicate.id }
            );
            return duplicate;
        }
        
        // 6. 验证文件类型
        const fileType = this.getFileExtension(filename);
        if (!this.parserFactory.isSupported(fileType)) {
            logger.error('不支持的文件类型', { fileType, filename });
            throw new Error(`Unsupported file type: ${fileType}`);
        }
        logger.debug('文件类型验证通过', { fileType });
        
        // 7. 保存文件
        logger.startTimer('save_file');
        const savedFilename = `${Date.now()}_${contentHash.slice(0, 8)}_${filename}`;
        const filePath = join(this.uploadDir, savedFilename);
        writeFileSync(filePath, buffer);
        const saveMetrics = logger.endTimer('save_file');
        logger.info('文件保存成功', {
            path: filePath,
            size: buffer.length,
            ...saveMetrics
        });
        
        // 8. 创建数据库记录
        logger.startTimer('create_db_record');
        const document = await this.repository.createDocument({
            datasetId,
            filename: savedFilename,
            originalFilename: filename,
            fileType,
            fileSize: buffer.length,
            contentHash,
            metadata,
        });
        const dbMetrics = logger.endTimer('create_db_record');
        logger.setContext({ documentId: document.id });
        logger.info('数据库记录创建成功', {
            documentId: document.id,
            ...dbMetrics
        });
        
        // 9. 记录上传完成
        const totalMetrics = logger.endTimer('upload_total');
        logger.logUpload(
            { name: filename, size: file.size },
            'completed',
            {
                documentId: document.id,
                filePath,
                ...totalMetrics
            }
        );
        
        // 10. 异步处理文档
        logger.info('启动异步文档处理', { documentId: document.id });
        this.processDocument(document.id, datasetId, filePath, dataset.indexingConfig)
            .catch(error => {
                logger.error('文档处理失败', {
                    documentId: document.id,
                    error: error.message,
                    stack: error.stack
                });
                this.repository.updateDocumentStatus(
                    document.id,
                    'failed',
                    error.message
                );
            });
        
        return document;
        
    } catch (error: any) {
        const totalMetrics = logger.endTimer('upload_total');
        logger.error('文档上传失败', {
            filename,
            error: error.message,
            stack: error.stack,
            ...totalMetrics
        });
        logger.logUpload(
            { name: filename, size: file.size },
            'failed',
            { error: error.message }
        );
        throw error;
    }
}
```

---

## 3. 搜索服务集成示例

### 原始代码（search-service.ts）

```typescript
async search(query: SearchQuery): Promise<SearchResult> {
    // 执行混合搜索
    const results = await this.hybridSearch(query);
    
    return {
        query: query.query,
        results,
        totalResults: results.length,
        searchTime: Date.now(),
    };
}
```

### 增强后的代码

```typescript
async search(query: SearchQuery): Promise<SearchResult> {
    const logger = getKnowledgeLogger();
    const requestId = generateRequestId();
    
    // 设置上下文
    logger.setContext({
        requestId,
        operation: 'search',
        datasetIds: query.datasetIds?.join(',')
    });
    
    // 记录搜索请求
    logger.info('搜索请求开始', {
        requestId,
        query: query.query.substring(0, 100),
        mode: query.options?.searchMode || 'hybrid',
        datasetIds: query.datasetIds,
        limit: query.options?.limit || 10
    });
    
    logger.startTimer('search_total');
    
    try {
        // 1. 混合召回
        logger.startTimer('hybrid_recall');
        logger.debug('开始混合召回');
        const results = await this.hybridSearch(query);
        const recallMetrics = logger.endTimer('hybrid_recall');
        
        logger.info('混合召回完成', {
            resultCount: results.length,
            ...recallMetrics
        });
        
        // 2. 记录最终结果
        const totalMetrics = logger.endTimer('search_total');
        logger.logSearch(
            query.query,
            query.options?.searchMode || 'hybrid',
            results.length,
            totalMetrics.duration!,
            {
                requestId,
                datasetIds: query.datasetIds
            }
        );
        
        return {
            query: query.query,
            results,
            totalResults: results.length,
            searchTime: Date.now(),
            searchId: requestId,
            searchMode: query.options?.searchMode || 'hybrid'
        };
        
    } catch (error: any) {
        const totalMetrics = logger.endTimer('search_total');
        logger.error('搜索失败', {
            requestId,
            query: query.query,
            error: error.message,
            stack: error.stack,
            ...totalMetrics
        });
        throw error;
    }
}

private async hybridSearch(query: SearchQuery): Promise<SearchResultItem[]> {
    const logger = getKnowledgeLogger();
    
    // 1. 并行执行三路召回
    logger.debug('开始三路并行召回');
    logger.startTimer('recall_parallel');
    
    const [vectorResults, keywordResults, pageIndexResults] = await Promise.all([
        this.vectorSearch(query),
        this.keywordSearch(query),
        this.pageIndexSearch(query)
    ]);
    
    const parallelMetrics = logger.endTimer('recall_parallel');
    
    logger.info('三路召回完成', {
        vectorCount: vectorResults.length,
        keywordCount: keywordResults.length,
        pageIndexCount: pageIndexResults.length,
        ...parallelMetrics
    });
    
    // 2. 结果合并
    logger.startTimer('merge_results');
    logger.debug('开始结果合并');
    const merged = this.mergeResults(vectorResults, keywordResults, pageIndexResults);
    const mergeMetrics = logger.endTimer('merge_results');
    
    logger.debug('结果合并完成', {
        mergedCount: merged.length,
        ...mergeMetrics
    });
    
    // 3. Reranker 精排
    if (config.ENABLE_RERANKER && merged.length > 0) {
        logger.startTimer('rerank');
        logger.debug('开始 Reranker 精排', {
            candidateCount: merged.length
        });
        
        const reranked = await this.rerankService.rerank(
            query.query,
            merged.slice(0, 50),
            config.RERANKER_TOP_K
        );
        
        const rerankMetrics = logger.endTimer('rerank');
        logger.info('Reranker 完成', {
            candidateCount: merged.length,
            finalCount: reranked.length,
            ...rerankMetrics
        });
        
        return reranked;
    }
    
    return merged.slice(0, query.options?.limit || 10);
}
```

---

## 4. Embedding 服务集成示例

### 增强后的代码

```typescript
async embedText(text: string): Promise<EmbeddingResult> {
    const logger = getKnowledgeLogger();
    logger.setContext({ operation: 'embedding' });
    
    logger.startTimer('embedding_api');
    logger.debug('调用 Embedding API', {
        model: this.model,
        textLength: text.length,
        provider: this.provider
    });
    
    try {
        const result = await this.callEmbeddingAPI(text);
        const metrics = logger.endTimer('embedding_api');
        
        logger.logEmbedding(this.model, 1, metrics.duration!, {
            dimensions: result.embedding.length,
            provider: this.provider
        });
        
        logger.info('Embedding 生成成功', {
            model: this.model,
            dimensions: result.embedding.length,
            ...metrics
        });
        
        return result;
        
    } catch (error: any) {
        logger.endTimer('embedding_api');
        logger.error('Embedding 生成失败', {
            model: this.model,
            textLength: text.length,
            error: error.message,
            stack: error.stack
        });
        throw error;
    }
}

async embedBatch(texts: string[]): Promise<EmbeddingResult[]> {
    const logger = getKnowledgeLogger();
    logger.setContext({ operation: 'embedding_batch' });
    
    logger.info('批量 Embedding 开始', {
        model: this.model,
        count: texts.length,
        totalChars: texts.reduce((sum, t) => sum + t.length, 0)
    });
    
    logger.startTimer('embedding_batch');
    const results: EmbeddingResult[] = [];
    
    for (let i = 0; i < texts.length; i++) {
        // 记录进度（每10个记录一次）
        if (i % 10 === 0 || i === texts.length - 1) {
            logger.logProgress('embedding_batch', i + 1, texts.length);
        }
        
        const result = await this.embedText(texts[i]);
        results.push(result);
    }
    
    const metrics = logger.endTimer('embedding_batch');
    logger.logEmbedding(this.model, texts.length, metrics.duration!, {
        avgDuration: metrics.duration! / texts.length,
        totalChars: texts.reduce((sum, t) => sum + t.length, 0)
    });
    
    logger.info('批量 Embedding 完成', {
        model: this.model,
        count: texts.length,
        ...metrics
    });
    
    return results;
}
```

---

## 5. PDF 解析器集成示例

### 增强后的代码

```typescript
async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
    const logger = getKnowledgeLogger();
    logger.setContext({ operation: 'parse_pdf' });
    
    // 记录解析开始
    logger.logParsing('pdf', filename, 0, {
        size: content.length
    });
    logger.startTimer('pdf_parse');
    
    try {
        // 1. 加载 PDF
        logger.debug('加载 PDF 文档', { filename, size: content.length });
        logger.startTimer('pdf_load');
        const pdfDocument = await pdfjsLib.getDocument(uint8Array).promise;
        const numPages = pdfDocument.numPages;
        const loadMetrics = logger.endTimer('pdf_load');
        
        logger.info('PDF 加载成功', {
            filename,
            pages: numPages,
            ...loadMetrics
        });
        
        // 2. 逐页解析
        const sections: DocumentSection[] = [];
        let fullText = '';
        
        for (let i = 1; i <= numPages; i++) {
            // 记录进度（每5页记录一次）
            if (i % 5 === 0 || i === numPages) {
                const progress = Math.floor((i / numPages) * 100);
                logger.logParsing('pdf', filename, progress);
            }
            
            logger.startTimer(`pdf_page_${i}`);
            const page = await pdfDocument.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items
                .map((item: any) => item.str)
                .join(' ');
            
            const pageMetrics = logger.endTimer(`pdf_page_${i}`);
            
            if (pageText.trim()) {
                sections.push({
                    level: 1,
                    title: `第 ${i} 页`,
                    content: pageText,
                    startOffset: fullText.length,
                    endOffset: fullText.length + pageText.length,
                    subsections: [],
                });
                fullText += pageText + '\n';
            }
            
            // 每10页记录一次详细日志
            if (i % 10 === 0) {
                logger.debug(`PDF 解析进度`, {
                    currentPage: i,
                    totalPages: numPages,
                    sectionsCount: sections.length,
                    textLength: fullText.length
                });
            }
        }
        
        // 3. 获取元数据
        logger.startTimer('pdf_metadata');
        const metadata = await pdfDocument.getMetadata();
        const { info } = metadata;
        const pdfInfo = info as any;
        logger.endTimer('pdf_metadata');
        
        // 4. 清理资源
        await pdfDocument.destroy();
        
        // 5. 记录解析完成
        const totalMetrics = logger.endTimer('pdf_parse');
        logger.logParsing('pdf', filename, 100, {
            pages: numPages,
            sections: sections.length,
            textLength: fullText.length,
            ...totalMetrics
        });
        
        logger.info('PDF 解析完成', {
            filename,
            pages: numPages,
            sections: sections.length,
            wordCount: fullText.split(/\s+/).filter(w => w.length > 0).length,
            ...totalMetrics
        });
        
        return {
            content: fullText.trim(),
            metadata: {
                title: pdfInfo.Title || filename.replace('.pdf', ''),
                author: pdfInfo.Author,
                pageCount: numPages,
                wordCount: fullText.split(/\s+/).filter(w => w.length > 0).length,
            },
            structure: {
                type: 'document',
                title: pdfInfo.Title || filename.replace('.pdf', ''),
                sections,
            },
            chunks: [],
        };
        
    } catch (error: any) {
        logger.endTimer('pdf_parse');
        logger.error('PDF 解析失败', {
            filename,
            error: error.message,
            stack: error.stack
        });
        logger.logParsing('pdf', filename, -1, {
            error: error.message
        });
        throw new Error(`PDF parsing failed: ${error.message}`);
    }
}
```

---

## 6. 使用性能监控装饰器

### 示例

```typescript
import { Monitor } from './utils/performance';

class DocumentService {
    @Monitor('upload_document')
    async uploadDocument(options: UploadOptions): Promise<Document> {
        // 方法会自动记录性能指标
        // ...
    }
    
    @Monitor('process_document')
    async processDocument(documentId: string): Promise<void> {
        // 自动记录处理时间
        // ...
    }
}
```

---

## 7. 使用上下文传递

### 在 API 路由中设置上下文

```typescript
import { withContext, generateRequestId } from './utils/context';

app.post('/api/knowledge/search', async (c) => {
    const requestId = generateRequestId();
    const userId = c.get('userId'); // 从认证中间件获取
    
    return withContext(
        { requestId, userId, operation: 'api_search' },
        async () => {
            const query = await c.req.json();
            const result = await searchService.search(query);
            return c.json({ success: true, data: result });
        }
    );
});
```

---

## 8. 日志输出示例

### 文档上传日志

```
[2026-01-31 17:00:00.123] [INFO] 文档上传 - started {
  requestId: "req_1738315200123_abc123",
  datasetId: "dataset-001",
  filename: "test.pdf",
  size: 1024000,
  type: "application/pdf"
}

[2026-01-31 17:00:00.234] [DEBUG] 验证知识库 {
  requestId: "req_1738315200123_abc123",
  datasetId: "dataset-001"
}

[2026-01-31 17:00:00.345] [INFO] 知识库验证通过 {
  requestId: "req_1738315200123_abc123",
  datasetId: "dataset-001",
  name: "医疗知识库"
}

[2026-01-31 17:00:01.456] [INFO] 文件保存成功 {
  requestId: "req_1738315200123_abc123",
  path: "/uploads/1738315200123_abc12345_test.pdf",
  size: 1024000,
  duration: 112,
  formatted: "112ms, heap: 15.23MB"
}

[2026-01-31 17:00:01.567] [INFO] 文档上传 - completed {
  requestId: "req_1738315200123_abc123",
  documentId: "doc-001",
  duration: 1444,
  formatted: "1444ms, heap: 20.45MB"
}
```

### 搜索日志

```
[2026-01-31 17:01:00.123] [INFO] 搜索请求开始 {
  requestId: "req_1738315260123_xyz789",
  query: "糖尿病的治疗方法",
  mode: "hybrid",
  datasetIds: ["dataset-001"],
  limit: 10
}

[2026-01-31 17:01:00.234] [INFO] 三路召回完成 {
  requestId: "req_1738315260123_xyz789",
  vectorCount: 100,
  keywordCount: 85,
  pageIndexCount: 92,
  duration: 245,
  formatted: "245ms, heap: 8.12MB"
}

[2026-01-31 17:01:01.456] [INFO] Reranker 完成 {
  requestId: "req_1738315260123_xyz789",
  candidateCount: 50,
  finalCount: 10,
  duration: 1222,
  formatted: "1222ms, heap: 12.34MB"
}

[2026-01-31 17:01:01.567] [INFO] 搜索完成 {
  requestId: "req_1738315260123_xyz789",
  query: "糖尿病的治疗方法",
  mode: "hybrid",
  resultCount: 10,
  duration: 1444
}
```

---

## 9. 最佳实践

### 9.1 日志级别使用

- **DEBUG**: 详细的调试信息（开发环境）
- **INFO**: 重要的业务流程节点
- **WARN**: 警告信息（如重复文档、降级处理）
- **ERROR**: 错误信息（必须包含 stack trace）

### 9.2 性能监控

- 对耗时操作使用 `startTimer/endTimer`
- 使用 `@Monitor` 装饰器自动监控方法
- 记录关键性能指标（duration、memory）

### 9.3 上下文传递

- 在 API 入口设置 `requestId`
- 在服务方法中设置 `operation`
- 在处理文档时设置 `documentId`、`datasetId`

### 9.4 避免敏感信息

- 不要记录密码、Token
- 对用户数据进行脱敏
- 截断过长的文本（如查询内容）

---

## 10. 测试验证

### 10.1 测试日志输出

```bash
# 启动服务
bun run dev

# 上传文档
curl -X POST http://localhost:3000/api/knowledge/datasets/{id}/documents \
  -F "file=@test.pdf"

# 检查日志文件
tail -f logs/app.log | grep "文档上传"
```

### 10.2 验证性能监控

```bash
# 搜索测试
curl -X POST http://localhost:3000/api/knowledge/search \
  -H "Content-Type: application/json" \
  -d '{"query": "测试查询"}'

# 检查性能指标
tail -f logs/app.log | grep "duration"
```

---

## 11. 后续优化

1. **日志轮转**: 实施日志文件轮转策略
2. **日志聚合**: 集成 ELK/Loki 等日志系统
3. **可视化**: 添加日志可视化面板
4. **告警**: 基于日志的异常告警

---

**完成！** 现在可以按照此指南在各个服务模块中集成日志系统。
