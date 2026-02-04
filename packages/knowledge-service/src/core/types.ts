/**
 * 知识库管理模块 - 完整类型定义
 */

// ============================================
// 枚举类型
// ============================================

export type AccessLevel = 'private' | 'team' | 'public';
export type ProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type ChunkType = 'text' | 'table' | 'image' | 'code' | 'header' | 'list';
export type StructureType = 'document' | 'section' | 'paragraph' | 'table' | 'list' | 'code_block';
export type SyncType = 'notion' | 'web_crawl' | 'file_upload' | 'api';
export type SyncStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type SearchMode = 'hybrid' | 'vector' | 'keyword' | 'pageindex';

// 文档处理进度相关类型
export type ProgressStage =
    | 'upload'      // 文件上传
    | 'save'        // 保存文件
    | 'parse'       // 解析文档
    | 'markdown'    // 生成 Markdown
    | 'chunk'       // 文档分块
    | 'embed'       // 生成嵌入
    | 'index'       // 创建索引
    | 'complete'    // 处理完成
    | 'verify'      // 验证结果
    | 'error';      // 处理错误

export interface ProgressEvent {
    documentId: string;
    stage: ProgressStage;
    status: 'start' | 'progress' | 'complete' | 'error';
    message: string;
    progress?: number;  // 0-100
    timestamp: string;
    duration?: number;  // 毫秒
    metadata?: Record<string, any>;
}


// ============================================
// 知识库相关类型
// ============================================

export interface IndexingConfig {
    enableVector: boolean;
    enablePageIndex: boolean;
    enableKeyword: boolean;
    vectorModel: string;
    chunkSize: number;
    chunkOverlap: number;
    searchWeights?: SearchWeights;
}

export interface SearchWeights {
    vectorWeight: number;
    keywordWeight: number;
    pageIndexWeight: number;
    recencyWeight?: number;
}

export interface Dataset {
    id: string;
    name: string;
    description?: string;
    ownerId: string;
    accessLevel: AccessLevel;
    indexingConfig: IndexingConfig;
    dataSourceConfig?: DataSourceConfig;  // 数据源配置
    metadata: Record<string, any>;
    documentCount: number;
    totalSize: number;
    createdAt: string;
    updatedAt: string;
}

export interface CreateDatasetInput {
    name: string;
    description?: string;
    accessLevel?: AccessLevel;
    indexingConfig?: Partial<IndexingConfig>;
    metadata?: Record<string, any>;
}

export interface UpdateDatasetInput {
    name?: string;
    description?: string;
    accessLevel?: AccessLevel;
    indexingConfig?: Partial<IndexingConfig>;
    dataSourceConfig?: DataSourceConfig;
    metadata?: Record<string, any>;
}

// ============================================
// 数据源配置类型
// ============================================

export type DataSourceType = 'file_upload' | 'notion' | 'web_crawl' | 'api';

export interface BaseDataSourceConfig {
    type: DataSourceType;
    enabled: boolean;
    lastSyncAt?: string;
}

export interface FileUploadDataSourceConfig extends BaseDataSourceConfig {
    type: 'file_upload';
    allowedFileTypes?: string[];
    maxFileSize?: number;
}

export interface NotionDataSourceConfig extends BaseDataSourceConfig {
    type: 'notion';
    apiKey: string;
    databaseId?: string;
    pageIds?: string[];
    includeSubpages: boolean;
    syncProperties: boolean;
    autoSync?: boolean;
    syncInterval?: number; // 分钟
}

export interface WebCrawlDataSourceConfig extends BaseDataSourceConfig {
    type: 'web_crawl';
    urls: string[];
    maxDepth: number;
    followExternalLinks: boolean;
    respectRobotsTxt: boolean;
    crawlDelay: number;
    userAgent?: string;
    autoSync?: boolean;
    syncInterval?: number; // 分钟
}

export interface ApiDataSourceConfig extends BaseDataSourceConfig {
    type: 'api';
    endpoint: string;
    authType?: 'none' | 'bearer' | 'apikey';
    authToken?: string;
    headers?: Record<string, string>;
    autoSync?: boolean;
    syncInterval?: number; // 分钟
}

export type DataSourceConfig =
    | FileUploadDataSourceConfig
    | NotionDataSourceConfig
    | WebCrawlDataSourceConfig
    | ApiDataSourceConfig;

// ============================================
// 文档相关类型
// ============================================

export interface DocumentMetadata {
    title?: string;
    author?: string;
    createdDate?: string;
    modifiedDate?: string;
    language?: string;
    pageCount?: number;
    wordCount?: number;
    tags?: string[];
    [key: string]: any;
}

export interface Document {
    id: string;
    datasetId: string;
    filename: string;
    originalFilename: string;
    fileType: string;
    fileSize: number;
    contentHash: string;
    processingStatus: ProcessingStatus;
    processingError?: string;
    metadata: Record<string, any>;
    extractedMetadata: DocumentMetadata;
    chunkCount: number;
    createdAt: string;
    processedAt?: string;
}

export interface UploadDocumentInput {
    file: File | Blob;
    metadata?: Record<string, any>;
}

export interface BatchUploadResult {
    batchId: string;
    documents: Document[];
    successful: number;
    failed: number;
    errors: Array<{ filename: string; error: string }>;
}

// ============================================
// 文档块相关类型
// ============================================

export interface DocumentChunk {
    id: string;
    documentId: string;
    chunkIndex: number;
    content: string;
    contentHash: string;
    startOffset: number;
    endOffset: number;
    chunkType: ChunkType;
    metadata: Record<string, any>;
    tokenCount?: number;
    createdAt: string;
}

// ============================================
// 向量嵌入相关类型
// ============================================

export interface DocumentEmbedding {
    id: string;
    chunkId: string;
    embeddingModel: string;
    embedding: number[];
    createdAt: string;
}

// ============================================
// PageIndex 相关类型
// ============================================

export interface PageIndexEntry {
    id: string;
    documentId: string;
    chunkId?: string;
    sectionPath: string[];
    content: string;
    structureType: StructureType;
    semanticTags: string[];
    relationships: Record<string, any>;
    metadata: Record<string, any>;
    createdAt: string;
}

// ============================================
// 搜索相关类型
// ============================================

export interface SearchQuery {
    query: string;
    datasetIds?: string[];
    filters?: SearchFilters;
    options?: SearchOptions;
    preprocessConfig?: any; // 预处理配置（从 preprocessing/types 导入）
}

export interface SearchFilters {
    fileTypes?: string[];
    dateRange?: DateRange;
    tags?: string[];
    authors?: string[];
    processingStatus?: ProcessingStatus[];
}

export interface DateRange {
    start?: string;
    end?: string;
}

export interface SearchOptions {
    limit?: number;
    offset?: number;
    includeContent?: boolean;
    highlightQuery?: boolean;
    searchMode?: SearchMode;
    minScore?: number;
}

export interface SearchResult {
    query: string;
    totalResults: number;
    results: SearchResultItem[];
    searchTime: number;
    searchId: string;
    searchMode: SearchMode;
    preprocessed?: any; // 预处理信息（从 preprocessing/types 导入）
}

export interface SearchResultItem {
    documentId: string;
    chunkId: string;
    score: number;
    content: string;
    highlightedContent?: string;
    metadata: SearchResultMetadata;
}

export interface SearchResultMetadata {
    filename: string;
    fileType: string;
    chunkIndex: number;
    documentMetadata: DocumentMetadata;
    relevanceFactors: RelevanceFactors;
}

export interface RelevanceFactors {
    vectorScore?: number;
    keywordScore?: number;
    pageIndexScore?: number;
    recencyScore?: number;
    combinedScore: number;
}

// ============================================
// 同步作业相关类型
// ============================================

export interface SyncJob {
    id: string;
    datasetId: string;
    syncType: SyncType;
    config: SyncConfig;
    scheduleConfig?: ScheduleConfig;
    status: SyncStatus;
    lastSyncAt?: string;
    nextSyncAt?: string;
    syncResult?: SyncResult;
    errorMessage?: string;
    createdAt: string;
    updatedAt: string;
}

export interface SyncConfig {
    type: SyncType;
    [key: string]: any;
}

export interface NotionSyncConfig extends SyncConfig {
    type: 'notion';
    apiKey: string;
    databaseId?: string;
    pageIds?: string[];
    includeSubpages: boolean;
    syncProperties: boolean;
}

export interface WebCrawlConfig extends SyncConfig {
    type: 'web_crawl';
    urls: string[];
    maxDepth: number;
    followExternalLinks: boolean;
    respectRobotsTxt: boolean;
    crawlDelay: number;
    userAgent: string;
}

export interface ScheduleConfig {
    enabled: boolean;
    cronExpression: string;
    timezone?: string;
}

export interface SyncResult {
    totalProcessed: number;
    successful: number;
    failed: number;
    skipped: number;
    newDocuments: number;
    updatedDocuments: number;
    errors: SyncError[];
    duration: number;
}

export interface SyncError {
    source: string;
    error: string;
    timestamp: string;
}

// ============================================
// 命中测试相关类型
// ============================================

export interface HitTestRecord {
    id: string;
    datasetId: string;
    queryText: string;
    queryHash: string;
    searchResults: SearchResult;
    userFeedback?: UserFeedback;
    relevanceScores?: RelevanceScore[];
    searchParameters: SearchParameters;
    responseTimeMs: number;
    createdAt: string;
}

export interface UserFeedback {
    overallSatisfaction: number; // 1-5
    resultRelevance: ResultRelevance[];
    suggestions?: string;
}

export interface ResultRelevance {
    resultIndex: number;
    relevanceScore: number; // 1-5
    feedback?: string;
}

export interface RelevanceScore {
    resultIndex: number;
    score: number;
}

export interface SearchParameters {
    searchMode: SearchMode;
    weights: SearchWeights;
    filters: SearchFilters;
    options: SearchOptions;
}

// ============================================
// API 响应类型
// ============================================

export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

export interface PaginationInfo {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface PaginatedResponse<T> {
    data: T[];
    pagination: PaginationInfo;
}

// ============================================
// 文档解析相关类型 (用于 Rust FFI)
// ============================================

export interface ParsedDocument {
    content: string;
    metadata: DocumentMetadata;
    structure: DocumentStructure;
    chunks: ParsedChunk[];
}

export interface DocumentStructure {
    type: StructureType;
    title?: string;
    sections: DocumentSection[];
}

export interface DocumentSection {
    level: number;
    title: string;
    content: string;  // 添加 content 字段
    startOffset: number;
    endOffset: number;
    subsections: DocumentSection[];
}

export interface ParsedChunk {
    content: string;
    startOffset: number;
    endOffset: number;
    chunkType: ChunkType;
    metadata: Record<string, any>;
}

// ============================================
// 文档解析器接口
// ============================================

export interface DocumentParser {
    parse(content: string | Buffer, filename: string): Promise<ParsedDocument>;
    supportedExtensions(): string[];
}
