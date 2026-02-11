# 知识库管理模块设计文档

## 概述

知识库管理模块是一个集成到现有 Bun + Hono + Vue 3 + Rust + PostgreSQL 技术栈中的高性能文档管理和智能检索系统。该模块提供多模态文档处理、高精准混合检索（PageIndex推理 + 向量检索 + 关键词检索）、实时流式输出和多租户支持。

### 核心特性

- **高精准检索**: PageIndex 树状推理 + 向量语义匹配 + 关键词精确查找，准确率 >95%
- **多模态支持**: 文本、PDF、Office、图像（OCR）、音频（STT，可选）
- **实时交互**: SSE 流式输出，打字机效果，毫秒级首字响应
- **高性能架构**: Bun 运行时 + Rust 底层驱动
- **多租户支持**: 完整的权限控制和数据隔离

## 架构设计

### 系统架构图

```mermaid
graph TB
    subgraph "前端层 (Vue 3)"
        UI[知识库管理界面]
        Search[搜索界面]
        Upload[文档上传]
        Settings[设置面板]
    end

    subgraph "API层 (Hono)"
        DatasetAPI[/api/datasets]
        DocumentAPI[/api/documents]
        SearchAPI[/api/search]
        StreamAPI[/api/search/stream]
        SyncAPI[/api/sync]
    end

    subgraph "业务逻辑层"
        DatasetService[知识库服务]
        DocumentService[文档服务]
        SearchService[搜索服务]
        SyncService[同步服务]
        AuthService[权限服务]
    end

    subgraph "检索引擎"
        HybridEngine[混合检索引擎]
        PageIndex[PageIndex推理]
        VectorIndex[向量索引]
        KeywordIndex[关键词索引]
        HitTesting[命中测试]
    end

    subgraph "文档处理 (Rust)"
        Parser[文档解析器]
        OCR[OCR引擎]
        STT[语音转文本]
        Chunker[文档分块器]
        Embedder[向量嵌入]
    end

    subgraph "数据源同步"
        NotionSync[Notion同步]
        WebCrawler[网站抓取]
        FileUpload[文件上传]
    end

    subgraph "存储层 (PostgreSQL + pgvector)"
        KnowledgeDB[(知识库表)]
        DocumentDB[(文档表)]
        ChunkDB[(文档段落表)]
        VectorDB[(向量嵌入表)]
        IndexDB[(索引表)]
    end

    UI --> DatasetAPI
    Search --> SearchAPI
    Upload --> DocumentAPI
    Settings --> DatasetAPI

    DatasetAPI --> DatasetService
    DocumentAPI --> DocumentService
    SearchAPI --> SearchService
    StreamAPI --> SearchService
    SyncAPI --> SyncService

    DatasetService --> AuthService
    DocumentService --> Parser
    SearchService --> HybridEngine
    SyncService --> NotionSync
    SyncService --> WebCrawler

    HybridEngine --> PageIndex
    HybridEngine --> VectorIndex
    HybridEngine --> KeywordIndex
    HybridEngine --> HitTesting

    Parser --> OCR
    Parser --> STT
    Parser --> Chunker
    Chunker --> Embedder

    NotionSync --> DocumentService
    WebCrawler --> DocumentService
    FileUpload --> DocumentService

    DatasetService --> KnowledgeDB
    DocumentService --> DocumentDB
    DocumentService --> ChunkDB
    Embedder --> VectorDB
    PageIndex --> IndexDB
```

### 技术栈集成

```mermaid
graph LR
    subgraph "现有技术栈"
        Bun[Bun Runtime]
        Hono[Hono Framework]
        Vue3[Vue 3 Frontend]
        PG[PostgreSQL]
    end

    subgraph "新增组件"
        Rust[Rust Parser]
        PGVector[pgvector Extension]
        SSE[SSE Streaming]
    end

    Bun --> Hono
    Hono --> Vue3
    Hono --> PG
    Rust --> Hono
    PG --> PGVector
    Hono --> SSE
```

## 组件和接口

### 核心服务组件

#### 1. 知识库服务 (DatasetService)

```typescript
interface DatasetService {
  // 知识库管理
  createDataset(data: CreateDatasetRequest): Promise<Dataset>
  updateDataset(id: string, data: UpdateDatasetRequest): Promise<Dataset>
  deleteDataset(id: string): Promise<void>
  getDataset(id: string): Promise<Dataset>
  listDatasets(userId: string, filters?: DatasetFilters): Promise<Dataset[]>
  
  // 权限管理
  shareDataset(id: string, permissions: SharePermissions): Promise<void>
  checkAccess(datasetId: string, userId: string): Promise<AccessLevel>
}
```

#### 2. 文档服务 (DocumentService)

```typescript
interface DocumentService {
  // 文档管理
  uploadDocument(datasetId: string, file: File, metadata?: DocumentMetadata): Promise<Document>
  batchUpload(datasetId: string, files: File[]): Promise<BatchUploadResult>
  deleteDocument(id: string): Promise<void>
  reprocessDocument(id: string): Promise<void>
  
  // 文档处理状态
  getProcessingStatus(id: string): Promise<ProcessingStatus>
  listDocuments(datasetId: string, filters?: DocumentFilters): Promise<Document[]>
}
```

#### 3. 搜索服务 (SearchService)

```typescript
interface SearchService {
  // 搜索功能
  search(query: SearchQuery): Promise<SearchResult>
  streamSearch(query: SearchQuery): AsyncIterable<SearchChunk>
  
  // 混合检索
  hybridSearch(query: string, options: HybridSearchOptions): Promise<SearchResult>
  vectorSearch(embedding: number[], options: VectorSearchOptions): Promise<SearchResult>
  keywordSearch(query: string, options: KeywordSearchOptions): Promise<SearchResult>
  pageIndexSearch(query: string, options: PageIndexOptions): Promise<SearchResult>
  
  // 命中测试
  recordHit(searchId: string, documentId: string, relevance: number): Promise<void>
  analyzeHits(datasetId: string): Promise<HitAnalysis>
}
```

#### 4. 同步服务 (SyncService)

```typescript
interface SyncService {
  // 数据源同步
  syncNotion(config: NotionSyncConfig): Promise<SyncResult>
  syncWebsite(config: WebCrawlConfig): Promise<SyncResult>
  
  // 同步管理
  createSyncJob(datasetId: string, config: SyncConfig): Promise<SyncJob>
  getSyncStatus(jobId: string): Promise<SyncStatus>
  cancelSync(jobId: string): Promise<void>
  
  // 调度管理
  scheduleSync(jobId: string, schedule: CronSchedule): Promise<void>
  listSyncJobs(datasetId: string): Promise<SyncJob[]>
}
```

### Rust 文档处理组件

#### 文档解析器接口

```rust
pub trait DocumentParser {
    fn parse(&self, file_path: &str) -> Result<ParsedDocument, ParseError>;
    fn supported_formats(&self) -> Vec<String>;
    fn extract_metadata(&self, file_path: &str) -> Result<DocumentMetadata, ParseError>;
}

pub struct ParsedDocument {
    pub content: String,
    pub metadata: DocumentMetadata,
    pub structure: DocumentStructure,
    pub chunks: Vec<DocumentChunk>,
}

pub struct DocumentChunk {
    pub id: String,
    pub content: String,
    pub start_offset: usize,
    pub end_offset: usize,
    pub chunk_type: ChunkType,
    pub metadata: ChunkMetadata,
}
```

#### OCR 引擎接口

```rust
pub trait OCREngine {
    fn extract_text(&self, image_path: &str) -> Result<OCRResult, OCRError>;
    fn extract_with_layout(&self, image_path: &str) -> Result<LayoutResult, OCRError>;
}

pub struct OCRResult {
    pub text: String,
    pub confidence: f32,
    pub language: String,
    pub bounding_boxes: Vec<BoundingBox>,
}
```

#### STT 引擎接口

```rust
pub trait STTEngine {
    fn transcribe(&self, audio_path: &str) -> Result<TranscriptionResult, STTError>;
    fn transcribe_with_timestamps(&self, audio_path: &str) -> Result<TimestampedTranscription, STTError>;
}

pub struct TranscriptionResult {
    pub text: String,
    pub confidence: f32,
    pub language: String,
    pub duration: f32,
}
```

### 检索引擎组件

#### 混合检索引擎

```typescript
interface HybridSearchEngine {
  search(query: SearchQuery): Promise<SearchResult>
  
  // 检索策略配置
  configureWeights(weights: SearchWeights): void
  optimizeParameters(hitData: HitTestData): Promise<OptimizedParameters>
  
  // 性能监控
  getPerformanceMetrics(): Promise<PerformanceMetrics>
}

interface SearchWeights {
  vectorWeight: number      // 向量检索权重
  keywordWeight: number     // 关键词检索权重
  pageIndexWeight: number   // PageIndex检索权重
  recencyWeight: number     // 时间衰减权重
}
```

#### PageIndex 推理引擎

```typescript
interface PageIndexEngine {
  // 索引构建
  buildIndex(document: ParsedDocument): Promise<PageIndexEntry[]>
  updateIndex(documentId: string, changes: DocumentChanges): Promise<void>
  
  // 推理检索
  reasoningSearch(query: string, context: SearchContext): Promise<ReasoningResult>
  structuralSearch(query: StructuralQuery): Promise<StructuralResult>
  
  // 树状结构分析
  analyzeDocumentStructure(document: ParsedDocument): Promise<DocumentTree>
  findRelatedSections(sectionId: string): Promise<RelatedSection[]>
}

interface PageIndexEntry {
  id: string
  documentId: string
  sectionPath: string[]
  content: string
  structureType: StructureType
  relationships: Relationship[]
  semanticTags: string[]
}
```

## 数据模型

### 数据库表结构

#### 知识库表 (knowledge_datasets)

```sql
CREATE TABLE knowledge_datasets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    owner_id UUID NOT NULL,
    access_level access_level_enum NOT NULL DEFAULT 'private',
    indexing_config JSONB NOT NULL DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    document_count INTEGER DEFAULT 0,
    total_size BIGINT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_datasets_owner ON knowledge_datasets(owner_id);
CREATE INDEX idx_datasets_access ON knowledge_datasets(access_level);
CREATE INDEX idx_datasets_created ON knowledge_datasets(created_at);
```

#### 文档表 (knowledge_documents)

```sql
CREATE TABLE knowledge_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID NOT NULL,
    filename VARCHAR(500) NOT NULL,
    original_filename VARCHAR(500) NOT NULL,
    file_type VARCHAR(50) NOT NULL,
    file_size BIGINT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    processing_status processing_status_enum NOT NULL DEFAULT 'pending',
    processing_error TEXT,
    metadata JSONB DEFAULT '{}',
    extracted_metadata JSONB DEFAULT '{}',
    chunk_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT fk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE,
    CONSTRAINT unique_content_per_dataset UNIQUE (dataset_id, content_hash)
);

CREATE INDEX idx_documents_dataset ON knowledge_documents(dataset_id);
CREATE INDEX idx_documents_status ON knowledge_documents(processing_status);
CREATE INDEX idx_documents_type ON knowledge_documents(file_type);
CREATE INDEX idx_documents_created ON knowledge_documents(created_at);
```

#### 文档段落表 (document_chunks)

```sql
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    start_offset INTEGER NOT NULL,
    end_offset INTEGER NOT NULL,
    chunk_type chunk_type_enum NOT NULL DEFAULT 'text',
    metadata JSONB DEFAULT '{}',
    token_count INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT unique_chunk_per_document UNIQUE (document_id, chunk_index)
);

CREATE INDEX idx_chunks_document ON document_chunks(document_id);
CREATE INDEX idx_chunks_type ON document_chunks(chunk_type);
CREATE INDEX idx_chunks_hash ON document_chunks(content_hash);
```

#### 向量嵌入表 (document_embeddings)

```sql
CREATE TABLE document_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL,
    embedding_model VARCHAR(100) NOT NULL,
    embedding vector(1536) NOT NULL, -- 假设使用 OpenAI ada-002
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_chunk FOREIGN KEY (chunk_id) REFERENCES document_chunks(id) ON DELETE CASCADE,
    CONSTRAINT unique_embedding_per_chunk UNIQUE (chunk_id, embedding_model)
);

CREATE INDEX idx_embeddings_chunk ON document_embeddings(chunk_id);
CREATE INDEX idx_embeddings_model ON document_embeddings(embedding_model);
CREATE INDEX idx_embeddings_vector ON document_embeddings USING ivfflat (embedding vector_cosine_ops);
```

#### PageIndex 索引表 (page_index_entries)

```sql
CREATE TABLE page_index_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    chunk_id UUID,
    section_path TEXT[] NOT NULL,
    content TEXT NOT NULL,
    structure_type structure_type_enum NOT NULL,
    semantic_tags TEXT[] DEFAULT '{}',
    relationships JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_document FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_chunk FOREIGN KEY (chunk_id) REFERENCES document_chunks(id) ON DELETE CASCADE
);

CREATE INDEX idx_pageindex_document ON page_index_entries(document_id);
CREATE INDEX idx_pageindex_structure ON page_index_entries(structure_type);
CREATE INDEX idx_pageindex_tags ON page_index_entries USING GIN (semantic_tags);
CREATE INDEX idx_pageindex_path ON page_index_entries USING GIN (section_path);
```

#### 同步作业表 (sync_jobs)

```sql
CREATE TABLE sync_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID NOT NULL,
    sync_type sync_type_enum NOT NULL,
    config JSONB NOT NULL,
    schedule_config JSONB,
    status sync_status_enum NOT NULL DEFAULT 'pending',
    last_sync_at TIMESTAMP WITH TIME ZONE,
    next_sync_at TIMESTAMP WITH TIME ZONE,
    sync_result JSONB,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE
);

CREATE INDEX idx_syncjobs_dataset ON sync_jobs(dataset_id);
CREATE INDEX idx_syncjobs_status ON sync_jobs(status);
CREATE INDEX idx_syncjobs_next_sync ON sync_jobs(next_sync_at);
```

#### 命中测试表 (hit_test_records)

```sql
CREATE TABLE hit_test_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID NOT NULL,
    query_text TEXT NOT NULL,
    query_hash VARCHAR(64) NOT NULL,
    search_results JSONB NOT NULL,
    user_feedback JSONB,
    relevance_scores JSONB,
    search_parameters JSONB NOT NULL,
    response_time_ms INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_dataset FOREIGN KEY (dataset_id) REFERENCES knowledge_datasets(id) ON DELETE CASCADE
);

CREATE INDEX idx_hittest_dataset ON hit_test_records(dataset_id);
CREATE INDEX idx_hittest_query_hash ON hit_test_records(query_hash);
CREATE INDEX idx_hittest_created ON hit_test_records(created_at);
```

### 枚举类型定义

```sql
-- 访问级别
CREATE TYPE access_level_enum AS ENUM ('private', 'team', 'public');

-- 处理状态
CREATE TYPE processing_status_enum AS ENUM ('pending', 'processing', 'completed', 'failed');

-- 文档块类型
CREATE TYPE chunk_type_enum AS ENUM ('text', 'table', 'image', 'code', 'header', 'list');

-- 结构类型
CREATE TYPE structure_type_enum AS ENUM ('document', 'section', 'paragraph', 'table', 'list', 'code_block');

-- 同步类型
CREATE TYPE sync_type_enum AS ENUM ('notion', 'web_crawl', 'file_upload', 'api');

-- 同步状态
CREATE TYPE sync_status_enum AS ENUM ('pending', 'running', 'completed', 'failed', 'cancelled');
```

### TypeScript 数据模型

#### 核心实体模型

```typescript
// 知识库模型
interface Dataset {
  id: string
  name: string
  description?: string
  ownerId: string
  accessLevel: AccessLevel
  indexingConfig: IndexingConfig
  metadata: Record<string, any>
  documentCount: number
  totalSize: number
  createdAt: Date
  updatedAt: Date
}

interface IndexingConfig {
  enableVector: boolean
  enablePageIndex: boolean
  enableKeyword: boolean
  vectorModel: string
  chunkSize: number
  chunkOverlap: number
  searchWeights: SearchWeights
}

// 文档模型
interface Document {
  id: string
  datasetId: string
  filename: string
  originalFilename: string
  fileType: string
  fileSize: number
  contentHash: string
  processingStatus: ProcessingStatus
  processingError?: string
  metadata: Record<string, any>
  extractedMetadata: DocumentMetadata
  chunkCount: number
  createdAt: Date
  processedAt?: Date
}

interface DocumentMetadata {
  title?: string
  author?: string
  createdDate?: Date
  modifiedDate?: Date
  language?: string
  pageCount?: number
  wordCount?: number
  tags?: string[]
}

// 文档块模型
interface DocumentChunk {
  id: string
  documentId: string
  chunkIndex: number
  content: string
  contentHash: string
  startOffset: number
  endOffset: number
  chunkType: ChunkType
  metadata: Record<string, any>
  tokenCount?: number
  createdAt: Date
}

// 搜索模型
interface SearchQuery {
  query: string
  datasetIds?: string[]
  filters?: SearchFilters
  options?: SearchOptions
}

interface SearchFilters {
  fileTypes?: string[]
  dateRange?: DateRange
  tags?: string[]
  authors?: string[]
}

interface SearchOptions {
  limit?: number
  offset?: number
  includeContent?: boolean
  highlightQuery?: boolean
  searchMode?: SearchMode
}

interface SearchResult {
  query: string
  totalResults: number
  results: SearchResultItem[]
  searchTime: number
  searchId: string
}

interface SearchResultItem {
  documentId: string
  chunkId: string
  score: number
  content: string
  highlightedContent?: string
  metadata: SearchResultMetadata
}

interface SearchResultMetadata {
  filename: string
  fileType: string
  chunkIndex: number
  documentMetadata: DocumentMetadata
  relevanceFactors: RelevanceFactors
}

interface RelevanceFactors {
  vectorScore?: number
  keywordScore?: number
  pageIndexScore?: number
  recencyScore?: number
  combinedScore: number
}
```

#### 同步和配置模型

```typescript
// 同步作业模型
interface SyncJob {
  id: string
  datasetId: string
  syncType: SyncType
  config: SyncConfig
  scheduleConfig?: ScheduleConfig
  status: SyncStatus
  lastSyncAt?: Date
  nextSyncAt?: Date
  syncResult?: SyncResult
  errorMessage?: string
  createdAt: Date
  updatedAt: Date
}

interface NotionSyncConfig extends SyncConfig {
  type: 'notion'
  apiKey: string
  databaseId?: string
  pageIds?: string[]
  includeSubpages: boolean
  syncProperties: boolean
}

interface WebCrawlConfig extends SyncConfig {
  type: 'web_crawl'
  urls: string[]
  maxDepth: number
  followExternalLinks: boolean
  respectRobotsTxt: boolean
  crawlDelay: number
  userAgent: string
}

interface SyncResult {
  totalProcessed: number
  successful: number
  failed: number
  skipped: number
  newDocuments: number
  updatedDocuments: number
  errors: SyncError[]
  duration: number
}

// 命中测试模型
interface HitTestRecord {
  id: string
  datasetId: string
  queryText: string
  queryHash: string
  searchResults: SearchResult
  userFeedback?: UserFeedback
  relevanceScores?: RelevanceScore[]
  searchParameters: SearchParameters
  responseTimeMs: number
  createdAt: Date
}

interface UserFeedback {
  overallSatisfaction: number // 1-5
  resultRelevance: ResultRelevance[]
  suggestions?: string
}

interface ResultRelevance {
  resultIndex: number
  relevanceScore: number // 1-5
  feedback?: string
}
```
## API 路由设计

### RESTful API 端点

#### 知识库管理 API

```typescript
// GET /api/datasets - 获取知识库列表
interface GetDatasetsResponse {
  datasets: Dataset[]
  pagination: PaginationInfo
}

// POST /api/datasets - 创建知识库
interface CreateDatasetRequest {
  name: string
  description?: string
  accessLevel: AccessLevel
  indexingConfig: IndexingConfig
  metadata?: Record<string, any>
}

// GET /api/datasets/:id - 获取知识库详情
interface GetDatasetResponse {
  dataset: Dataset
  statistics: DatasetStatistics
}

// PUT /api/datasets/:id - 更新知识库
interface UpdateDatasetRequest {
  name?: string
  description?: string
  accessLevel?: AccessLevel
  indexingConfig?: Partial<IndexingConfig>
  metadata?: Record<string, any>
}

// DELETE /api/datasets/:id - 删除知识库
// 返回 204 No Content
```

#### 文档管理 API

```typescript
// GET /api/datasets/:datasetId/documents - 获取文档列表
interface GetDocumentsResponse {
  documents: Document[]
  pagination: PaginationInfo
}

// POST /api/datasets/:datasetId/documents - 上传文档
// Content-Type: multipart/form-data
interface UploadDocumentRequest {
  files: File[]
  metadata?: Record<string, any>
}

interface UploadDocumentResponse {
  documents: Document[]
  batchId: string
}

// GET /api/documents/:id - 获取文档详情
interface GetDocumentResponse {
  document: Document
  chunks: DocumentChunk[]
}

// DELETE /api/documents/:id - 删除文档
// 返回 204 No Content

// POST /api/documents/:id/reprocess - 重新处理文档
interface ReprocessDocumentResponse {
  document: Document
  jobId: string
}
```

#### 搜索 API

```typescript
// POST /api/search - 搜索文档
interface SearchRequest {
  query: string
  datasetIds?: string[]
  filters?: SearchFilters
  options?: SearchOptions
}

interface SearchResponse {
  results: SearchResult
  searchId: string
}

// GET /api/search/stream - 流式搜索 (SSE)
// Query parameters: query, datasetIds, filters, options
// 返回 Server-Sent Events 流

// POST /api/search/feedback - 提交搜索反馈
interface SearchFeedbackRequest {
  searchId: string
  feedback: UserFeedback
}
```

#### 同步管理 API

```typescript
// GET /api/datasets/:datasetId/sync-jobs - 获取同步作业列表
interface GetSyncJobsResponse {
  jobs: SyncJob[]
  pagination: PaginationInfo
}

// POST /api/datasets/:datasetId/sync-jobs - 创建同步作业
interface CreateSyncJobRequest {
  syncType: SyncType
  config: SyncConfig
  scheduleConfig?: ScheduleConfig
}

// GET /api/sync-jobs/:id - 获取同步作业详情
interface GetSyncJobResponse {
  job: SyncJob
  logs: SyncLog[]
}

// POST /api/sync-jobs/:id/start - 启动同步作业
// POST /api/sync-jobs/:id/cancel - 取消同步作业
// DELETE /api/sync-jobs/:id - 删除同步作业
```

#### 命中测试 API

```typescript
// GET /api/datasets/:datasetId/hit-tests - 获取命中测试记录
interface GetHitTestsResponse {
  records: HitTestRecord[]
  analytics: HitTestAnalytics
  pagination: PaginationInfo
}

// POST /api/datasets/:datasetId/optimize - 参数优化
interface OptimizeParametersRequest {
  targetMetric: 'accuracy' | 'precision' | 'recall' | 'f1'
  testPeriod?: DateRange
}

interface OptimizeParametersResponse {
  optimizedParameters: SearchParameters
  performanceImprovement: PerformanceMetrics
  recommendedConfig: IndexingConfig
}
```

### SSE 流式搜索协议

```typescript
// 搜索开始事件
interface SearchStartEvent {
  type: 'search_start'
  searchId: string
  query: string
  timestamp: string
}

// 搜索进度事件
interface SearchProgressEvent {
  type: 'search_progress'
  searchId: string
  stage: 'vector_search' | 'keyword_search' | 'pageindex_search' | 'ranking'
  progress: number // 0-100
  timestamp: string
}

// 搜索结果事件
interface SearchResultEvent {
  type: 'search_result'
  searchId: string
  result: SearchResultItem
  resultIndex: number
  timestamp: string
}

// 搜索完成事件
interface SearchCompleteEvent {
  type: 'search_complete'
  searchId: string
  totalResults: number
  searchTime: number
  timestamp: string
}

// 搜索错误事件
interface SearchErrorEvent {
  type: 'search_error'
  searchId: string
  error: string
  timestamp: string
}
```

## 错误处理

### 错误分类和处理策略

#### 1. 文档处理错误

```typescript
enum DocumentProcessingError {
  UNSUPPORTED_FORMAT = 'UNSUPPORTED_FORMAT',
  FILE_CORRUPTED = 'FILE_CORRUPTED',
  FILE_TOO_LARGE = 'FILE_TOO_LARGE',
  PARSING_FAILED = 'PARSING_FAILED',
  OCR_FAILED = 'OCR_FAILED',
  STT_FAILED = 'STT_FAILED',
  EMBEDDING_FAILED = 'EMBEDDING_FAILED'
}

interface ProcessingErrorHandler {
  handleError(error: DocumentProcessingError, context: ProcessingContext): Promise<ErrorResolution>
}

interface ErrorResolution {
  action: 'retry' | 'skip' | 'fallback' | 'manual_review'
  fallbackStrategy?: FallbackStrategy
  retryConfig?: RetryConfig
}
```

#### 2. 搜索错误

```typescript
enum SearchError {
  QUERY_TOO_SHORT = 'QUERY_TOO_SHORT',
  QUERY_TOO_LONG = 'QUERY_TOO_LONG',
  INVALID_FILTERS = 'INVALID_FILTERS',
  INDEX_UNAVAILABLE = 'INDEX_UNAVAILABLE',
  TIMEOUT = 'TIMEOUT',
  RATE_LIMITED = 'RATE_LIMITED'
}

interface SearchErrorHandler {
  handleSearchError(error: SearchError, query: SearchQuery): Promise<SearchErrorResponse>
}

interface SearchErrorResponse {
  error: string
  suggestion?: string
  fallbackResults?: SearchResult
}
```

#### 3. 同步错误

```typescript
enum SyncError {
  AUTH_FAILED = 'AUTH_FAILED',
  RATE_LIMITED = 'RATE_LIMITED',
  NETWORK_ERROR = 'NETWORK_ERROR',
  INVALID_CONFIG = 'INVALID_CONFIG',
  SOURCE_UNAVAILABLE = 'SOURCE_UNAVAILABLE',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED'
}

interface SyncErrorHandler {
  handleSyncError(error: SyncError, job: SyncJob): Promise<SyncErrorResolution>
}

interface SyncErrorResolution {
  action: 'retry' | 'pause' | 'fail' | 'reconfigure'
  retryDelay?: number
  maxRetries?: number
  notifyUser?: boolean
}
```

### 错误恢复机制

```typescript
interface ErrorRecoveryService {
  // 自动重试机制
  configureRetry(operation: string, config: RetryConfig): void
  
  // 降级服务
  enableFallback(service: string, fallbackStrategy: FallbackStrategy): void
  
  // 错误监控和报警
  monitorErrors(threshold: ErrorThreshold): void
  
  // 错误分析和优化
  analyzeErrors(period: DateRange): Promise<ErrorAnalysis>
}

interface RetryConfig {
  maxRetries: number
  backoffStrategy: 'linear' | 'exponential' | 'fixed'
  baseDelay: number
  maxDelay: number
  retryableErrors: string[]
}

interface FallbackStrategy {
  type: 'cache' | 'simplified' | 'alternative_service'
  config: Record<string, any>
  timeout: number
}
```

## 测试策略

### 测试层次结构

#### 1. 单元测试
- **服务层测试**: 测试各个服务类的业务逻辑
- **工具函数测试**: 测试辅助函数和工具类
- **数据模型测试**: 测试数据验证和转换逻辑
- **错误处理测试**: 测试各种错误场景的处理

#### 2. 集成测试
- **API 端点测试**: 测试 HTTP 接口的完整流程
- **数据库集成测试**: 测试数据持久化和查询
- **外部服务集成测试**: 测试与 Notion、OCR、STT 等外部服务的集成
- **文档处理流程测试**: 测试从上传到索引的完整流程

#### 3. 性能测试
- **搜索性能测试**: 测试不同规模数据集的搜索响应时间
- **并发处理测试**: 测试系统在高并发下的表现
- **大文件处理测试**: 测试大型文档的处理能力
- **内存使用测试**: 监控内存使用和泄漏

#### 4. 端到端测试
- **用户工作流测试**: 模拟完整的用户操作流程
- **跨浏览器兼容性测试**: 测试前端在不同浏览器的表现
- **移动端适配测试**: 测试响应式设计的效果

### 测试配置

#### Jest 配置 (单元测试和集成测试)

```typescript
// jest.config.js
export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  testMatch: ['**/__tests__/**/*.test.ts', '**/?(*.)+(spec|test).ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/types/**/*'
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    }
  },
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts']
}
```

#### 性能测试配置

```typescript
// 使用 Artillery.js 进行负载测试
interface LoadTestConfig {
  target: string
  phases: LoadTestPhase[]
  scenarios: LoadTestScenario[]
}

interface LoadTestPhase {
  duration: number
  arrivalRate: number
  name: string
}

interface LoadTestScenario {
  name: string
  weight: number
  flow: TestStep[]
}
```

### 测试数据管理

```typescript
interface TestDataManager {
  // 测试数据生成
  generateDataset(config: DatasetConfig): Promise<Dataset>
  generateDocuments(count: number, types: string[]): Promise<Document[]>
  generateSearchQueries(dataset: Dataset): Promise<SearchQuery[]>
  
  // 测试环境管理
  setupTestEnvironment(): Promise<void>
  cleanupTestEnvironment(): Promise<void>
  resetDatabase(): Promise<void>
  
  // 测试数据验证
  validateTestResults(results: TestResult[]): Promise<ValidationReport>
}
```

现在我需要进行正确性属性的预工作分析，然后编写正确性属性部分。
## 正确性属性

*属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上，是关于系统应该做什么的正式陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*

基于需求分析和预工作分析，以下是知识库管理模块的核心正确性属性。这些属性经过反思和优化，消除了冗余并确保每个属性提供独特的验证价值。

### 属性反思

在生成最终属性之前，我们识别并消除了以下冗余：

- **数据存储属性合并**: 将多个单独的存储验证属性（6.1, 6.2, 6.9, 6.10）合并为综合的数据完整性属性
- **权限控制属性整合**: 将访问控制相关的属性（1.3, 10.1, 10.4）整合为统一的权限验证属性
- **错误处理属性统一**: 将各种错误处理属性（9.1, 9.2, 9.3, 9.5）合并为通用的错误处理属性
- **文档处理状态属性简化**: 将状态转换相关的属性（2.5, 2.6, 2.7）合并为状态管理属性
- **搜索功能属性优化**: 将混合搜索相关的多个属性合并为核心搜索正确性属性

### 核心正确性属性

#### 属性 1: 知识库创建完整性
*对于任何*有效的知识库创建请求，创建操作应该生成一个包含所有必需字段（唯一ID、名称、描述、所有者ID、访问级别、索引配置）的知识库记录，并且该记录应该可以通过ID检索到相同的数据
**验证需求: 1.1, 1.2, 1.8**

#### 属性 2: 权限访问控制一致性
*对于任何*知识库和用户组合，用户对知识库的访问权限应该与知识库的访问级别设置和用户的权限级别完全一致，搜索结果也应该只包含用户有权访问的知识库中的内容
**验证需求: 1.3, 10.1, 10.4**

#### 属性 3: 文档处理状态一致性
*对于任何*上传的文档，其处理状态应该准确反映当前的处理阶段（待处理→处理中→已完成/失败），并且状态转换应该是单向的且符合处理流程
**验证需求: 2.5, 2.6, 2.7**

#### 属性 4: 文档解析完整性
*对于任何*支持格式的文档文件，解析操作应该提取文本内容、元数据和结构信息，并且解析结果应该包含原始文档的所有可提取信息
**验证需求: 2.4, 7.1, 7.2, 7.3, 7.4, 7.7, 7.8**

#### 属性 5: 混合搜索结果正确性
*对于任何*搜索查询，混合搜索应该返回来自向量检索、关键词检索和PageIndex检索的综合结果，每个结果项应该包含相关性评分、文档源信息和内容片段
**验证需求: 3.1, 3.2, 3.6, 3.7, 3.9**

#### 属性 6: 搜索过滤器应用正确性
*对于任何*带有过滤条件的搜索查询，返回的所有结果都应该满足指定的过滤条件（文档类型、日期范围、标签等），不应该包含不符合条件的结果
**验证需求: 3.4**

#### 属性 7: 数据存储完整性
*对于任何*成功的数据操作（创建、更新、删除），相关的数据应该在所有相关表中保持一致性，外键关系应该得到维护，级联操作应该正确执行
**验证需求: 6.1, 6.2, 6.6, 6.7, 6.9, 6.10**

#### 属性 8: 向量嵌入一致性
*对于任何*处理完成的文档，应该为其所有文档块生成向量嵌入，并且相同内容的文档块应该产生相似的向量嵌入
**验证需求: 2.9, 6.3**

#### 属性 9: PageIndex结构完整性
*对于任何*包含结构化内容的文档，应该创建相应的PageIndex条目，这些条目应该准确反映文档的层次结构和语义关系
**验证需求: 2.10, 6.4**

#### 属性 10: API响应格式一致性
*对于任何*API请求，响应应该遵循一致的JSON模式，包含适当的HTTP状态码，错误响应应该包含错误代码和描述信息
**验证需求: 5.5, 9.3**

#### 属性 11: 批量操作原子性
*对于任何*批量操作（批量上传、批量删除、批量更新），每个单独的操作应该独立处理，一个操作的失败不应该影响其他操作的执行
**验证需求: 2.8, 4.7**

#### 属性 12: 错误处理完整性
*对于任何*系统错误（处理失败、搜索错误、API错误），系统应该记录详细的错误信息，返回用户友好的错误消息，并且不应该导致系统状态不一致
**验证需求: 9.1, 9.2, 9.5**

#### 属性 13: 数据源同步增量性
*对于任何*配置的数据源同步，系统应该能够检测内容变更，只同步修改的内容，并且同步操作应该是幂等的
**验证需求: 11.3**

#### 属性 14: 同步错误恢复性
*对于任何*同步过程中的错误，系统应该记录错误信息，继续处理其他内容，并且能够从错误中恢复继续同步
**验证需求: 11.4**

#### 属性 15: 命中测试数据完整性
*对于任何*启用命中测试的搜索操作，系统应该完整记录查询文本、搜索结果、用户反馈和性能指标，用于后续的分析和优化
**验证需求: 3.5, 12.1**

#### 属性 16: 参数优化触发正确性
*对于任何*检索准确率低于设定阈值的情况，系统应该自动触发参数调优流程，生成优化建议，并且能够应用优化后的参数配置
**验证需求: 12.2, 12.5, 12.6**

#### 属性 17: 文档分块一致性
*对于任何*大型文档，分块操作应该保持内容的连续性和完整性，分块之间应该有适当的重叠，并且所有分块的内容总和应该覆盖原始文档的全部内容
**验证需求: 8.5**

#### 属性 18: 安全验证完整性
*对于任何*文件上传操作，系统应该验证文件类型、扫描恶意内容、检查文件大小限制，并且只有通过所有安全检查的文件才能进入处理流程
**验证需求: 10.3**

#### 属性 19: 审计日志完整性
*对于任何*用户操作（创建、更新、删除、搜索），系统应该记录完整的审计信息，包括操作类型、操作时间、用户身份和操作结果
**验证需求: 10.7**

#### 属性 20: 多租户数据隔离性
*对于任何*多租户环境中的数据操作，不同租户的数据应该完全隔离，一个租户不应该能够访问或修改其他租户的数据
**验证需求: 10.9**

### 示例测试用例

以下是一些具体的测试用例示例，展示如何验证上述属性：

#### 示例 1: 路由配置验证
验证系统在指定路由下提供正确的功能页面
- 访问 `/datasets` 应该显示知识库列表页面
- 访问 `/datasets/create` 应该显示创建表单
- 访问 `/datasets/{id}/documents` 应该显示文档管理界面
**验证需求: 4.9, 4.10, 4.11**

#### 示例 2: OCR功能验证
验证图像文件的OCR文本提取功能
- 上传包含文本的图像文件
- 验证OCR引擎能够提取出可读的文本内容
- 验证提取的文本准确性达到可接受水平
**验证需求: 2.2, 7.9**

#### 示例 3: STT功能验证
验证音频文件的语音转文本功能
- 上传包含清晰语音的音频文件
- 验证STT引擎能够转换为文本内容
- 验证转换的文本准确性和时间戳信息
**验证需求: 2.3, 7.10**

#### 示例 4: 空搜索结果处理
验证当搜索无结果时的建议功能
- 执行一个预期无结果的搜索查询
- 验证系统返回建议的替代搜索词
- 验证建议的相关性和有用性
**验证需求: 3.8**

#### 示例 5: 自动优化触发验证
验证搜索准确率低于阈值时的自动优化
- 模拟搜索准确率低于95%的情况
- 验证系统自动触发参数调优机制
- 验证优化后的参数配置被正确应用
**验证需求: 3.10**

#### 示例 6: Notion同步集成验证
验证与Notion API的集成同步功能
- 配置有效的Notion API连接
- 验证能够同步指定页面和数据库内容
- 验证同步的内容准确性和完整性
**验证需求: 11.1**

#### 示例 7: 网站抓取功能验证
验证网站内容抓取和更新功能
- 配置网站抓取任务
- 验证能够定期抓取指定网站内容
- 验证抓取内容的准确性和更新机制
**验证需求: 11.2**

### 属性测试实现指南

#### 属性测试库选择
推荐使用以下属性测试库：
- **TypeScript/JavaScript**: fast-check
- **Rust**: proptest 或 quickcheck
- **数据库测试**: 使用事务回滚确保测试隔离

#### 测试配置要求
- **最小迭代次数**: 每个属性测试至少运行100次迭代
- **测试标签格式**: `Feature: knowledge-base-management, Property {number}: {property_text}`
- **数据生成器**: 为每种数据类型创建合适的随机数据生成器
- **测试环境**: 使用独立的测试数据库和文件系统

#### 测试数据生成策略
```typescript
// 示例：知识库数据生成器
const datasetGenerator = fc.record({
  name: fc.string({ minLength: 1, maxLength: 255 }),
  description: fc.option(fc.string({ maxLength: 1000 })),
  accessLevel: fc.constantFrom('private', 'team', 'public'),
  indexingConfig: fc.record({
    enableVector: fc.boolean(),
    enablePageIndex: fc.boolean(),
    enableKeyword: fc.boolean(),
    vectorModel: fc.constantFrom('ada-002', 'text-embedding-3-small'),
    chunkSize: fc.integer({ min: 100, max: 2000 }),
    chunkOverlap: fc.integer({ min: 0, max: 200 })
  })
})

// 示例：搜索查询生成器
const searchQueryGenerator = fc.record({
  query: fc.string({ minLength: 1, maxLength: 500 }),
  datasetIds: fc.option(fc.array(fc.uuid())),
  filters: fc.option(fc.record({
    fileTypes: fc.option(fc.array(fc.constantFrom('pdf', 'docx', 'txt', 'md'))),
    dateRange: fc.option(fc.record({
      start: fc.date(),
      end: fc.date()
    })),
    tags: fc.option(fc.array(fc.string()))
  }))
})
```

这些正确性属性为知识库管理模块提供了全面的验证框架，确保系统在各种输入和条件下都能正确运行。通过属性测试，我们可以发现边界情况下的问题，并验证系统的整体正确性和可靠性。