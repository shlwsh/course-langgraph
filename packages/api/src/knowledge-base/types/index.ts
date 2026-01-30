/**
 * 知识库管理模块类型定义
 * 定义所有实体接口、枚举类型和数据验证模式
 */

import { z } from 'zod';

// ============================================================================
// 枚举类型定义
// ============================================================================

export enum AccessLevel {
  PRIVATE = 'private',
  TEAM = 'team',
  PUBLIC = 'public'
}

export enum ProcessingStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

export enum ChunkType {
  TEXT = 'text',
  TABLE = 'table',
  IMAGE = 'image',
  CODE = 'code',
  HEADER = 'header',
  LIST = 'list'
}

export enum StructureType {
  DOCUMENT = 'document',
  SECTION = 'section',
  PARAGRAPH = 'paragraph',
  TABLE = 'table',
  LIST = 'list',
  CODE_BLOCK = 'code_block'
}

export enum SyncType {
  NOTION = 'notion',
  WEB_CRAWL = 'web_crawl',
  FILE_UPLOAD = 'file_upload',
  API = 'api'
}

export enum SyncStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled'
}

export enum SearchMode {
  HYBRID = 'hybrid',
  VECTOR = 'vector',
  KEYWORD = 'keyword',
  PAGEINDEX = 'pageindex'
}

// ============================================================================
// 基础接口定义
// ============================================================================

export interface BaseEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DateRange {
  start: Date;
  end: Date;
}

// ============================================================================
// 知识库相关类型
// ============================================================================

export interface SearchWeights {
  vectorWeight: number;
  keywordWeight: number;
  pageIndexWeight: number;
  recencyWeight?: number;
}

export interface IndexingConfig {
  enableVector: boolean;
  enablePageIndex: boolean;
  enableKeyword: boolean;
  vectorModel: string;
  chunkSize: number;
  chunkOverlap: number;
  searchWeights: SearchWeights;
}

export interface Dataset extends BaseEntity {
  name: string;
  description?: string;
  ownerId: string;
  accessLevel: AccessLevel;
  indexingConfig: IndexingConfig;
  metadata: Record<string, any>;
  documentCount: number;
  totalSize: number;
}

export interface DatasetStatistics {
  totalChunks: number;
  totalWords: number;
  embeddingCount: number;
  pageindexCount: number;
  lastProcessedAt?: Date;
}

// ============================================================================
// 文档相关类型
// ============================================================================

export interface DocumentMetadata {
  title?: string;
  author?: string;
  createdDate?: Date;
  modifiedDate?: Date;
  language?: string;
  pageCount?: number;
  wordCount?: number;
  tags?: string[];
}

export interface Document extends BaseEntity {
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
  fullMarkdown?: string;
  pageindexTree?: any;
  wordCount: number;
  processedAt?: Date;
}

export interface DocumentChunk extends BaseEntity {
  documentId: string;
  datasetId: string;
  chunkIndex: number;
  content: string;
  contentHash: string;
  startOffset: number;
  endOffset: number;
  chunkType: ChunkType;
  metadata: Record<string, any>;
  tokenCount?: number;
  wordCount: number;
  pageindexNodeId?: string;
  hitCount: number;
  enabled: boolean;
}

export interface DocumentEmbedding extends BaseEntity {
  chunkId: string;
  documentId: string;
  datasetId: string;
  embeddingModel: string;
  embedding: number[];
}

// ============================================================================
// PageIndex 相关类型
// ============================================================================

export interface PageIndexEntry extends BaseEntity {
  documentId: string;
  datasetId: string;
  chunkId?: string;
  sectionPath: string[];
  content: string;
  structureType: StructureType;
  semanticTags: string[];
  relationships: Record<string, any>;
  metadata: Record<string, any>;
  level: number;
  parentId?: string;
}

export interface PageIndexNode {
  id: string;
  title: string;
  summary: string;
  level: number;
  children: PageIndexNode[];
  chunkIds: string[];
}

// ============================================================================
// 搜索相关类型
// ============================================================================

export interface SearchFilters {
  fileTypes?: string[];
  dateRange?: DateRange;
  tags?: string[];
  authors?: string[];
  chunkTypes?: ChunkType[];
}

export interface SearchOptions {
  limit?: number;
  offset?: number;
  includeContent?: boolean;
  highlightQuery?: boolean;
  searchMode?: SearchMode;
  scoreThreshold?: number;
  rerank?: boolean;
}

export interface SearchQuery {
  query: string;
  datasetIds?: string[];
  filters?: SearchFilters;
  options?: SearchOptions;
}

export interface RelevanceFactors {
  vectorScore?: number;
  keywordScore?: number;
  pageIndexScore?: number;
  recencyScore?: number;
  combinedScore: number;
}

export interface SearchResultMetadata {
  filename: string;
  fileType: string;
  chunkIndex: number;
  documentMetadata: DocumentMetadata;
  relevanceFactors: RelevanceFactors;
  pageindexPath?: string[];
}

export interface SearchResultItem {
  documentId: string;
  chunkId: string;
  score: number;
  content: string;
  highlightedContent?: string;
  metadata: SearchResultMetadata;
}

export interface SearchResult {
  query: string;
  totalResults: number;
  results: SearchResultItem[];
  searchTime: number;
  searchId: string;
}

export interface SearchChunk {
  type: 'progress' | 'result' | 'complete' | 'error';
  data: any;
}

// ============================================================================
// 同步相关类型
// ============================================================================

export interface SyncConfig {
  type: SyncType;
  [key: string]: any;
}

export interface NotionSyncConfig extends SyncConfig {
  type: SyncType.NOTION;
  apiKey: string;
  databaseId?: string;
  pageIds?: string[];
  includeSubpages: boolean;
  syncProperties: boolean;
}

export interface WebCrawlConfig extends SyncConfig {
  type: SyncType.WEB_CRAWL;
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

export interface SyncError {
  url?: string;
  error: string;
  timestamp: Date;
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

export interface SyncJob extends BaseEntity {
  datasetId: string;
  syncType: SyncType;
  config: SyncConfig;
  scheduleConfig?: ScheduleConfig;
  status: SyncStatus;
  lastSyncAt?: Date;
  nextSyncAt?: Date;
  syncResult?: SyncResult;
  errorMessage?: string;
}

// ============================================================================
// 命中测试相关类型
// ============================================================================

export interface ResultRelevance {
  resultIndex: number;
  relevanceScore: number; // 1-5
  feedback?: string;
}

export interface UserFeedback {
  overallSatisfaction: number; // 1-5
  resultRelevance: ResultRelevance[];
  suggestions?: string;
}

export interface SearchParameters {
  searchMode: SearchMode;
  topK: number;
  scoreThreshold: number;
  weights?: SearchWeights;
  rerankEnabled: boolean;
  rerankModel?: string;
}

export interface HitTestRecord extends BaseEntity {
  datasetId: string;
  queryText: string;
  queryHash: string;
  searchResults: SearchResult;
  userFeedback?: UserFeedback;
  relevanceScores?: number[];
  searchParameters: SearchParameters;
  responseTimeMs: number;
}

export interface HitTestAnalytics {
  totalQueries: number;
  averageResponseTime: number;
  averageSatisfaction?: number;
  topQueries: Array<{ query: string; count: number }>;
  performanceTrend: Array<{ date: string; avgResponseTime: number }>;
}

// ============================================================================
// API 相关类型
// ============================================================================

export interface ApiKey extends BaseEntity {
  name: string;
  keyHash: string;
  datasetId?: string;
  permissions: string[];
  lastUsedAt?: Date;
  expiresAt?: Date;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  requestId?: string;
}

// ============================================================================
// 请求/响应类型
// ============================================================================

export interface CreateDatasetRequest {
  name: string;
  description?: string;
  accessLevel: AccessLevel;
  indexingConfig: IndexingConfig;
  metadata?: Record<string, any>;
}

export interface UpdateDatasetRequest {
  name?: string;
  description?: string;
  accessLevel?: AccessLevel;
  indexingConfig?: Partial<IndexingConfig>;
  metadata?: Record<string, any>;
}

export interface UploadDocumentRequest {
  files: File[];
  metadata?: Record<string, any>;
}

export interface BatchUploadResult {
  documents: Document[];
  batchId: string;
  totalFiles: number;
  successCount: number;
  failureCount: number;
  errors: Array<{ filename: string; error: string }>;
}

// ============================================================================
// Zod 验证模式
// ============================================================================

// 基础验证模式
export const UUIDSchema = z.string().uuid();
export const DateSchema = z.coerce.date();

// 枚举验证模式
export const AccessLevelSchema = z.nativeEnum(AccessLevel);
export const ProcessingStatusSchema = z.nativeEnum(ProcessingStatus);
export const ChunkTypeSchema = z.nativeEnum(ChunkType);
export const StructureTypeSchema = z.nativeEnum(StructureType);
export const SyncTypeSchema = z.nativeEnum(SyncType);
export const SyncStatusSchema = z.nativeEnum(SyncStatus);
export const SearchModeSchema = z.nativeEnum(SearchMode);

// 搜索权重验证模式
export const SearchWeightsSchema = z.object({
  vectorWeight: z.number().min(0).max(1),
  keywordWeight: z.number().min(0).max(1),
  pageIndexWeight: z.number().min(0).max(1),
  recencyWeight: z.number().min(0).max(1).optional()
});

// 索引配置验证模式
export const IndexingConfigSchema = z.object({
  enableVector: z.boolean(),
  enablePageIndex: z.boolean(),
  enableKeyword: z.boolean(),
  vectorModel: z.string().min(1),
  chunkSize: z.number().min(100).max(5000),
  chunkOverlap: z.number().min(0).max(1000),
  searchWeights: SearchWeightsSchema
});

// 知识库验证模式
export const CreateDatasetSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  accessLevel: AccessLevelSchema,
  indexingConfig: IndexingConfigSchema,
  metadata: z.record(z.any()).optional()
});

export const UpdateDatasetSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).optional(),
  accessLevel: AccessLevelSchema.optional(),
  indexingConfig: IndexingConfigSchema.partial().optional(),
  metadata: z.record(z.any()).optional()
});

// 搜索验证模式
export const SearchFiltersSchema = z.object({
  fileTypes: z.array(z.string()).optional(),
  dateRange: z.object({
    start: DateSchema,
    end: DateSchema
  }).optional(),
  tags: z.array(z.string()).optional(),
  authors: z.array(z.string()).optional(),
  chunkTypes: z.array(ChunkTypeSchema).optional()
});

export const SearchOptionsSchema = z.object({
  limit: z.number().min(1).max(100).optional(),
  offset: z.number().min(0).optional(),
  includeContent: z.boolean().optional(),
  highlightQuery: z.boolean().optional(),
  searchMode: SearchModeSchema.optional(),
  scoreThreshold: z.number().min(0).max(1).optional(),
  rerank: z.boolean().optional()
});

export const SearchQuerySchema = z.object({
  query: z.string().min(1).max(1000),
  datasetIds: z.array(UUIDSchema).optional(),
  filters: SearchFiltersSchema.optional(),
  options: SearchOptionsSchema.optional()
});

// 分页验证模式
export const PaginationSchema = z.object({
  page: z.number().min(1).default(1),
  limit: z.number().min(1).max(100).default(20)
});

// API 响应验证模式
export const ApiResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  error: z.string().optional(),
  message: z.string().optional(),
  requestId: z.string().optional()
});

// ============================================================================
// 工具函数
// ============================================================================

/**
 * 生成搜索查询的哈希值
 */
export function generateQueryHash(query: SearchQuery): string {
  const crypto = require('crypto');
  const queryString = JSON.stringify({
    query: query.query,
    datasetIds: query.datasetIds?.sort(),
    filters: query.filters,
    options: query.options
  });
  return crypto.createHash('sha256').update(queryString).digest('hex').substring(0, 16);
}

/**
 * 验证文件类型是否支持
 */
export function isSupportedFileType(fileType: string): boolean {
  const supportedTypes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'text/plain',
    'text/markdown',
    'text/html',
    'application/rtf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/bmp',
    'audio/mpeg',
    'audio/wav',
    'audio/mp4'
  ];
  
  return supportedTypes.includes(fileType);
}

/**
 * 获取文件类型的显示名称
 */
export function getFileTypeDisplayName(fileType: string): string {
  const typeMap: Record<string, string> = {
    'application/pdf': 'PDF',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
    'application/msword': 'Word',
    'text/plain': '文本',
    'text/markdown': 'Markdown',
    'text/html': 'HTML',
    'application/rtf': 'RTF',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PowerPoint',
    'application/vnd.ms-powerpoint': 'PowerPoint',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
    'application/vnd.ms-excel': 'Excel',
    'text/csv': 'CSV',
    'image/jpeg': '图片',
    'image/png': '图片',
    'image/gif': '图片',
    'image/bmp': '图片',
    'audio/mpeg': '音频',
    'audio/wav': '音频',
    'audio/mp4': '音频'
  };
  
  return typeMap[fileType] || '未知';
}

/**
 * 计算文件大小的可读格式
 */
export function formatFileSize(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;
  
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }
  
  return `${size.toFixed(1)} ${units[unitIndex]}`;
}

/**
 * 生成 API 密钥
 */
export function generateApiKey(): string {
  const crypto = require('crypto');
  return 'kb_' + crypto.randomBytes(32).toString('hex');
}

/**
 * 哈希 API 密钥
 */
export function hashApiKey(apiKey: string): string {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}