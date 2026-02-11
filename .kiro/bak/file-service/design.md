# 设计文档 - 文件服务

## 概述

文件服务是一个独立部署的微服务，提供统一的文件管理、存储和检索能力。该服务整合了 PageIndex 文档结构化索引功能，支持本地存储（可扩展到云存储），并提供完整的 RESTful API 和 Web 前端界面。

### 核心特性

- **独立部署**: 作为独立微服务，可单独扩展和维护
- **智能存储**: 按用户和主题组织文件，支持内容去重
- **结构化索引**: 自动提取文档结构，建立 PageIndex 索引
- **高性能**: 流式上传下载，并发处理，连接池管理
- **可视化管理**: 资源管理器风格的文件管理界面
- **统一搜索**: 文件元数据、全文内容、PageIndex 结构的统一搜索

### 技术栈

- **运行时**: Bun
- **Web框架**: Hono
- **数据库**: PostgreSQL（元数据和 PageIndex）
- **存储**: 本地文件系统（可扩展到 S3/OSS）
- **前端**: Vue 3 + TypeScript + Element Plus + Vite
- **语言**: TypeScript

## 架构

### 系统架构图

```mermaid
graph TB
    subgraph "客户端"
        WebUI[Web前端界面]
        KnowledgeService[知识库服务]
        ExternalClient[外部客户端]
    end
    
    subgraph "文件服务"
        API[Hono API层]
        FileManager[文件管理器]
        StorageBackend[存储后端]
        MetadataService[元数据服务]
        PageIndexService[PageIndex服务]
        SearchEngine[搜索引擎]
    end
    
    subgraph "存储层"
        PostgreSQL[(PostgreSQL)]
        LocalFS[本地文件系统]
        CloudStorage[云存储<br/>S3/OSS]
    end
    
    WebUI --> API
    KnowledgeService --> API
    ExternalClient --> API
    
    API --> FileManager
    API --> MetadataService
    API --> PageIndexService
    API --> SearchEngine
    
    FileManager --> StorageBackend
    StorageBackend --> LocalFS
    StorageBackend -.-> CloudStorage
    
    MetadataService --> PostgreSQL
    PageIndexService --> PostgreSQL
    SearchEngine --> PostgreSQL
    SearchEngine --> LocalFS
```

### 目录结构

```
packages/file-service/
├── src/
│   ├── main.ts                 # 服务入口
│   ├── config/
│   │   ├── database.ts         # 数据库配置
│   │   ├── storage.ts          # 存储配置
│   │   └── env.ts              # 环境变量
│   ├── api/
│   │   ├── routes.ts           # 路由定义
│   │   ├── files.ts            # 文件API
│   │   ├── search.ts           # 搜索API
│   │   └── pageindex.ts        # PageIndex API
│   ├── core/
│   │   ├── file-manager.ts     # 文件管理器
│   │   ├── storage-backend.ts  # 存储后端接口
│   │   ├── local-storage.ts    # 本地存储实现
│   │   ├── metadata-service.ts # 元数据服务
│   │   ├── pageindex-service.ts# PageIndex服务
│   │   └── search-engine.ts    # 搜索引擎
│   ├── parsers/
│   │   ├── text-parser.ts      # 文本解析器
│   │   ├── markdown-parser.ts  # Markdown解析器
│   │   └── structure-extractor.ts # 结构提取器
│   ├── models/
│   │   ├── file.ts             # 文件模型
│   │   ├── metadata.ts         # 元数据模型
│   │   └── pageindex.ts        # PageIndex模型
│   └── utils/
│       ├── hash.ts             # 哈希工具
│       ├── logger.ts           # 日志工具
│       └── retry.ts            # 重试工具
├── web/                        # 前端代码
│   ├── src/
│   │   ├── App.vue
│   │   ├── main.ts
│   │   ├── views/
│   │   │   ├── FileManager.vue # 文件管理器
│   │   │   ├── PageIndexViewer.vue # PageIndex查看器
│   │   │   └── SearchView.vue  # 搜索界面
│   │   └── components/
│   │       ├── FileTree.vue    # 文件树
│   │       ├── FileUpload.vue  # 文件上传
│   │       └── StructureTree.vue # 结构树
│   └── vite.config.ts
├── migrations/                 # 数据库迁移
│   └── 001_create_file_service_schema.sql
├── tests/                      # 测试
└── package.json
```

## 组件和接口

### 核心组件

#### 1. 文件管理器 (FileManager)

负责文件的上传、下载、删除等核心操作。

```typescript
interface FileManager {
  /**
   * 上传单个文件
   * @param file 文件数据
   * @param options 上传选项
   * @returns 文件信息
   */
  uploadFile(file: FileUpload, options: UploadOptions): Promise<FileInfo>
  
  /**
   * 批量上传文件
   * @param files 文件数组
   * @param options 上传选项
   * @returns 文件信息数组
   */
  uploadBatch(files: FileUpload[], options: UploadOptions): Promise<FileInfo[]>
  
  /**
   * 下载文件
   * @param fileId 文件ID
   * @returns 文件流
   */
  downloadFile(fileId: string): Promise<ReadableStream>
  
  /**
   * 删除文件
   * @param fileId 文件ID
   * @param hard 是否硬删除
   */
  deleteFile(fileId: string, hard: boolean): Promise<void>
  
  /**
   * 获取文件元数据
   * @param fileId 文件ID
   * @returns 文件元数据
   */
  getMetadata(fileId: string): Promise<FileMetadata>
}

interface FileUpload {
  filename: string
  content: Buffer | ReadableStream
  mimeType: string
  userId?: string
  topicId?: string
  metadata?: Record<string, any>
}

interface UploadOptions {
  enablePageIndex?: boolean
  overwrite?: boolean
  generateThumbnail?: boolean
}

interface FileInfo {
  id: string
  filename: string
  url: string
  size: number
  hash: string
  mimeType: string
  createdAt: Date
}
```

#### 2. 存储后端 (StorageBackend)

提供统一的存储接口，支持多种存储实现。

```typescript
interface StorageBackend {
  /**
   * 存储文件
   * @param path 存储路径
   * @param content 文件内容
   * @returns 存储路径
   */
  store(path: string, content: Buffer | ReadableStream): Promise<string>
  
  /**
   * 读取文件
   * @param path 文件路径
   * @returns 文件流
   */
  retrieve(path: string): Promise<ReadableStream>
  
  /**
   * 删除文件
   * @param path 文件路径
   */
  delete(path: string): Promise<void>
  
  /**
   * 检查文件是否存在
   * @param path 文件路径
   * @returns 是否存在
   */
  exists(path: string): Promise<boolean>
  
  /**
   * 获取文件大小
   * @param path 文件路径
   * @returns 文件大小（字节）
   */
  getSize(path: string): Promise<number>
}

/**
 * 本地存储实现
 */
class LocalStorage implements StorageBackend {
  constructor(private basePath: string) {}
  
  /**
   * 生成存储路径
   * 格式: {basePath}/{userId}/{topicId}/{hash_prefix}_{filename}
   * 或: {basePath}/{year}/{month}/{day}/{hash_prefix}_{filename}
   */
  private generatePath(
    filename: string,
    hash: string,
    userId?: string,
    topicId?: string
  ): string {
    const hashPrefix = hash.substring(0, 2)
    const safeFilename = `${hashPrefix}_${filename}`
    
    if (userId && topicId) {
      return `${this.basePath}/${userId}/${topicId}/${safeFilename}`
    } else if (userId) {
      return `${this.basePath}/${userId}/${safeFilename}`
    } else {
      const now = new Date()
      const year = now.getFullYear()
      const month = String(now.getMonth() + 1).padStart(2, '0')
      const day = String(now.getDate()).padStart(2, '0')
      return `${this.basePath}/${year}/${month}/${day}/${safeFilename}`
    }
  }
  
  async store(path: string, content: Buffer | ReadableStream): Promise<string> {
    // 实现文件存储逻辑
  }
  
  // ... 其他方法实现
}
```

#### 3. 元数据服务 (MetadataService)

管理文件元数据的存储和查询。

```typescript
interface MetadataService {
  /**
   * 创建文件元数据
   * @param metadata 元数据
   * @returns 文件ID
   */
  create(metadata: FileMetadata): Promise<string>
  
  /**
   * 获取文件元数据
   * @param fileId 文件ID
   * @returns 元数据
   */
  get(fileId: string): Promise<FileMetadata | null>
  
  /**
   * 批量获取元数据
   * @param fileIds 文件ID数组
   * @returns 元数据数组
   */
  getBatch(fileIds: string[]): Promise<FileMetadata[]>
  
  /**
   * 更新元数据
   * @param fileId 文件ID
   * @param updates 更新内容
   */
  update(fileId: string, updates: Partial<FileMetadata>): Promise<void>
  
  /**
   * 删除元数据
   * @param fileId 文件ID
   * @param soft 是否软删除
   */
  delete(fileId: string, soft: boolean): Promise<void>
  
  /**
   * 按哈希查找文件
   * @param hash 内容哈希
   * @param userId 用户ID
   * @param topicId 主题ID
   * @returns 文件元数据
   */
  findByHash(
    hash: string,
    userId?: string,
    topicId?: string
  ): Promise<FileMetadata | null>
}

interface FileMetadata {
  id: string
  filename: string
  originalFilename: string
  mimeType: string
  size: number
  hash: string
  storagePath: string
  userId?: string
  topicId?: string
  hasPageIndex: boolean
  isDeleted: boolean
  deletedAt?: Date
  customMetadata: Record<string, any>
  createdAt: Date
  updatedAt: Date
}
```

#### 4. PageIndex 服务 (PageIndexService)

提取和管理文档的结构化索引。

```typescript
interface PageIndexService {
  /**
   * 为文档建立 PageIndex
   * @param fileId 文件ID
   * @param content 文件内容
   * @returns PageIndex 条目数量
   */
  buildIndex(fileId: string, content: string): Promise<number>
  
  /**
   * 获取文档结构
   * @param fileId 文件ID
   * @returns 文档结构树
   */
  getStructure(fileId: string): Promise<DocumentStructure>
  
  /**
   * 按章节路径查询
   * @param fileId 文件ID
   * @param sectionPath 章节路径
   * @returns PageIndex 条目
   */
  getByPath(fileId: string, sectionPath: string[]): Promise<PageIndexEntry | null>
  
  /**
   * 按语义标签搜索
   * @param tags 标签数组
   * @returns PageIndex 条目数组
   */
  searchByTags(tags: string[]): Promise<PageIndexEntry[]>
  
  /**
   * 删除文档的 PageIndex
   * @param fileId 文件ID
   */
  deleteIndex(fileId: string): Promise<void>
}

interface PageIndexEntry {
  id: string
  fileId: string
  sectionPath: string[]
  content: string
  structureType: 'section' | 'heading' | 'paragraph' | 'list' | 'table'
  semanticTags: string[]
  relationships: {
    parent?: string
    children?: string[]
    prev?: string
    next?: string
  }
  metadata: Record<string, any>
  createdAt: Date
}

interface DocumentStructure {
  fileId: string
  filename: string
  root: StructureNode
  statistics: {
    totalSections: number
    totalParagraphs: number
    totalLists: number
    totalTables: number
  }
}

interface StructureNode {
  id: string
  type: 'section' | 'heading' | 'paragraph' | 'list' | 'table'
  path: string[]
  content: string
  tags: string[]
  children: StructureNode[]
}
```

#### 5. 搜索引擎 (SearchEngine)

提供统一的搜索能力。

```typescript
interface SearchEngine {
  /**
   * 搜索文件
   * @param query 搜索查询
   * @returns 搜索结果
   */
  search(query: SearchQuery): Promise<SearchResult>
  
  /**
   * 按文件名搜索
   * @param filename 文件名（支持模糊匹配）
   * @param options 搜索选项
   * @returns 文件列表
   */
  searchByFilename(filename: string, options: SearchOptions): Promise<FileMetadata[]>
  
  /**
   * 全文搜索
   * @param keywords 关键词
   * @param options 搜索选项
   * @returns 搜索结果
   */
  searchFullText(keywords: string, options: SearchOptions): Promise<SearchResult>
  
  /**
   * PageIndex 搜索
   * @param query PageIndex 查询
   * @returns 搜索结果
   */
  searchPageIndex(query: PageIndexQuery): Promise<SearchResult>
}

interface SearchQuery {
  keywords: string
  mode: 'filename' | 'fulltext' | 'pageindex' | 'all'
  filters?: SearchFilters
  pagination?: {
    page: number
    pageSize: number
  }
}

interface SearchFilters {
  userId?: string
  topicId?: string
  mimeTypes?: string[]
  dateRange?: {
    start: Date
    end: Date
  }
  sizeRange?: {
    min: number
    max: number
  }
}

interface SearchOptions {
  limit?: number
  offset?: number
  sortBy?: 'relevance' | 'date' | 'size' | 'name'
  sortOrder?: 'asc' | 'desc'
}

interface PageIndexQuery {
  keywords?: string
  sectionPath?: string[]
  tags?: string[]
  structureType?: string
}

interface SearchResult {
  total: number
  items: SearchResultItem[]
  took: number // 搜索耗时（毫秒）
}

interface SearchResultItem {
  fileId: string
  filename: string
  score: number
  highlights: string[]
  source: 'metadata' | 'content' | 'pageindex'
  sectionPath?: string[]
  snippet?: string
}
```

## 数据模型

### 数据库表结构

#### 1. 文件表 (files)

```sql
CREATE TABLE files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    filename VARCHAR(500) NOT NULL,
    original_filename VARCHAR(500) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    storage_path TEXT NOT NULL,
    user_id VARCHAR(255),
    topic_id VARCHAR(255),
    has_pageindex BOOLEAN DEFAULT FALSE,
    is_deleted BOOLEAN DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    custom_metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT check_file_size_positive CHECK (file_size > 0)
);

-- 索引
CREATE INDEX idx_files_user ON files(user_id);
CREATE INDEX idx_files_topic ON files(topic_id);
CREATE INDEX idx_files_hash ON files(content_hash);
CREATE INDEX idx_files_deleted ON files(is_deleted);
CREATE INDEX idx_files_created ON files(created_at);
CREATE INDEX idx_files_filename ON files USING gin(filename gin_trgm_ops);

-- 唯一约束：同一用户同一主题下的文件哈希唯一
CREATE UNIQUE INDEX idx_files_unique_hash 
ON files(user_id, topic_id, content_hash) 
WHERE is_deleted = FALSE;
```

#### 2. PageIndex 表 (page_index_entries)

```sql
CREATE TABLE page_index_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    section_path TEXT[] NOT NULL,
    content TEXT NOT NULL,
    structure_type VARCHAR(50) NOT NULL,
    semantic_tags TEXT[] DEFAULT '{}',
    relationships JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT check_structure_type CHECK (
        structure_type IN ('section', 'heading', 'paragraph', 'list', 'table')
    )
);

-- 索引
CREATE INDEX idx_pageindex_file ON page_index_entries(file_id);
CREATE INDEX idx_pageindex_type ON page_index_entries(structure_type);
CREATE INDEX idx_pageindex_path ON page_index_entries USING gin(section_path);
CREATE INDEX idx_pageindex_tags ON page_index_entries USING gin(semantic_tags);
CREATE INDEX idx_pageindex_content ON page_index_entries 
USING gin(to_tsvector('english', content));
```

#### 3. 文件引用计数表 (file_references)

用于支持文件去重和引用计数。

```sql
CREATE TABLE file_references (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_hash VARCHAR(64) NOT NULL,
    storage_path TEXT NOT NULL,
    reference_count INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT check_reference_count_positive CHECK (reference_count >= 0)
);

-- 索引
CREATE UNIQUE INDEX idx_references_hash ON file_references(content_hash);
```

### 数据关系图

```mermaid
erDiagram
    files ||--o{ page_index_entries : "has"
    files }o--|| file_references : "references"
    
    files {
        uuid id PK
        string filename
        string original_filename
        string mime_type
        bigint file_size
        string content_hash
        string storage_path
        string user_id
        string topic_id
        boolean has_pageindex
        boolean is_deleted
        timestamp deleted_at
        jsonb custom_metadata
        timestamp created_at
        timestamp updated_at
    }
    
    page_index_entries {
        uuid id PK
        uuid file_id FK
        text_array section_path
        text content
        string structure_type
        text_array semantic_tags
        jsonb relationships
        jsonb metadata
        timestamp created_at
    }
    
    file_references {
        uuid id PK
        string content_hash UK
        string storage_path
        integer reference_count
        timestamp created_at
        timestamp updated_at
    }
```

## 正确性属性

*属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的正式陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*


### 属性 1: 文件上传完整性
*对于任何*有效的文件上传请求，系统应该成功保存文件，返回唯一的文件ID和访问URL，并在数据库中存储完整的元数据（包括文件名、大小、类型、哈希值、存储路径、用户ID、主题ID和自定义元数据）
**验证需求: 1.1, 1.8, 7.1, 7.2**

### 属性 2: 批量上传一致性
*对于任何*批量文件上传请求，系统应该并发处理所有文件，每个文件都应该返回唯一的ID和URL，且所有文件的元数据都应该正确存储
**验证需求: 1.2**

### 属性 3: 存储路径组织规则
*对于任何*上传的文件，如果提供了用户ID和主题ID，存储路径应该遵循格式 `{basePath}/{userId}/{topicId}/{hashPrefix}_{filename}`；如果只提供用户ID，应该遵循 `{basePath}/{userId}/{hashPrefix}_{filename}`；如果都未提供，应该遵循 `{basePath}/{year}/{month}/{day}/{hashPrefix}_{filename}`
**验证需求: 1.3, 3.3, 3.4, 3.5, 3.6**

### 属性 4: 文件去重
*对于任何*具有相同内容哈希的文件，在同一用户和主题下上传时，系统应该返回已存在文件的ID和URL，而不创建新的物理文件副本
**验证需求: 1.4, 8.2**

### 属性 5: 上传错误清理
*对于任何*上传过程中发生错误的文件，系统应该清理所有部分上传的数据（包括临时文件和数据库记录），并返回详细的错误信息
**验证需求: 1.6**

### 属性 6: 下载内容一致性
*对于任何*已上传的文件，通过文件ID下载时应该返回与原始上传内容完全一致的数据，并设置正确的Content-Type头
**验证需求: 2.1**

### 属性 7: 目录自动创建
*对于任何*需要存储到新路径的文件，系统应该自动创建所有必需的父目录，确保文件能够成功存储
**验证需求: 3.7**

### 属性 8: 文件名搜索
*对于任何*文件名搜索查询，系统应该返回所有文件名包含查询关键词的文件（支持模糊匹配），搜索结果应该按相关性排序
**验证需求: 4.1**

### 属性 9: 多条件组合搜索
*对于任何*包含多个过滤条件的搜索查询（文件类型、时间范围、大小范围、用户ID、主题ID），系统应该返回同时满足所有条件的文件列表
**验证需求: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.9**

### 属性 10: 搜索分页
*对于任何*搜索结果数量超过分页大小的查询，系统应该正确实现分页，每页返回指定数量的结果，且所有页的结果合并后应该等于完整的搜索结果集
**验证需求: 4.8**

### 属性 11: 文本内容读取
*对于任何*文本文件，读取内容时应该返回与原始上传内容一致的文本，如果编码不是UTF-8，应该自动检测并转换编码
**验证需求: 5.1, 5.3**

### 属性 12: 关键词内容过滤
*对于任何*关键词列表，系统应该返回内容包含任一关键词的所有文件，并支持精确匹配和模糊匹配两种模式，以及大小写敏感和不敏感选项
**验证需求: 6.1, 6.2, 6.4**

### 属性 13: 元数据查询完整性
*对于任何*文件ID，查询元数据时应该返回该文件的所有元数据字段，包括文件名、大小、类型、哈希值、存储路径、用户ID、主题ID、PageIndex标记、删除状态和自定义元数据
**验证需求: 7.3**

### 属性 14: 批量元数据查询
*对于任何*文件ID数组，批量查询元数据时应该返回所有文件的元数据，返回结果的数量应该等于请求的文件ID数量（排除不存在的文件）
**验证需求: 7.5**

### 属性 15: SHA-256哈希计算
*对于任何*上传的文件，系统应该计算其SHA-256哈希值，相同内容的文件应该产生相同的哈希值，不同内容的文件应该产生不同的哈希值
**验证需求: 8.1**

### 属性 16: 引用计数生命周期
*对于任何*物理文件，当第一次上传时引用计数应该为1，每次创建新的引用时计数应该加1，每次删除引用时计数应该减1，只有当引用计数为0时才应该删除物理文件
**验证需求: 8.3, 8.4, 8.5, 10.4**

### 属性 17: 软删除标记
*对于任何*软删除的文件，系统应该在元数据中设置 `is_deleted=true` 和 `deleted_at` 时间戳，但保留物理文件和所有元数据，访问该文件时应该返回410错误
**验证需求: 7.4, 10.1, 10.3**

### 属性 18: 硬删除完整性
*对于任何*硬删除的文件，如果引用计数为0，系统应该永久删除物理文件、元数据记录和所有相关的PageIndex条目
**验证需求: 10.2, 14.9**

### 属性 19: 批量删除
*对于任何*文件ID数组，批量删除时应该并发处理所有删除操作，每个文件的删除结果应该独立，一个文件删除失败不应该影响其他文件
**验证需求: 10.6**

### 属性 20: PageIndex提取
*对于任何*包含结构化内容的文本文档，系统应该自动提取文档结构，识别章节、标题、段落、列表和表格，并生成对应的PageIndex条目
**验证需求: 14.1, 14.2, 14.4**

### 属性 21: PageIndex存储完整性
*对于任何*生成的PageIndex条目，系统应该存储章节路径数组、内容、结构类型、语义标签、关系数据和元数据，并在文件元数据中标记 `has_pageindex=true`
**验证需求: 14.3, 7.6**

### 属性 22: 文档结构树查询
*对于任何*已建立PageIndex的文档，查询文档结构时应该返回完整的层次结构树，树的节点应该包含所有PageIndex条目，并正确反映父子关系
**验证需求: 14.5**

### 属性 23: 章节路径搜索
*对于任何*章节路径查询，系统应该返回所有匹配该路径的PageIndex条目，支持精确匹配和前缀匹配
**验证需求: 14.6**

### 属性 24: 语义标签搜索
*对于任何*语义标签列表，系统应该返回所有包含任一指定标签的PageIndex条目
**验证需求: 14.7**

## 错误处理

### 错误类型和HTTP状态码

| 错误类型 | HTTP状态码 | 说明 |
|---------|-----------|------|
| 文件不存在 | 404 Not Found | 请求的文件ID不存在 |
| 文件已删除 | 410 Gone | 文件已被软删除 |
| 文件过大 | 413 Payload Too Large | 文件大小超过限制 |
| 无效的文件类型 | 415 Unsupported Media Type | 不支持的文件类型 |
| 存储空间不足 | 507 Insufficient Storage | 存储后端空间不足 |
| 存储后端不可用 | 503 Service Unavailable | 存储后端连接失败 |
| 数据库错误 | 500 Internal Server Error | 数据库操作失败 |
| 无效的请求参数 | 400 Bad Request | 请求参数格式错误 |
| 权限不足 | 403 Forbidden | 访问令牌无效或过期 |

### 错误响应格式

```typescript
interface ErrorResponse {
  error: {
    code: string
    message: string
    details?: any
    timestamp: string
  }
}
```

### 错误处理策略

1. **自动重试**: 对于临时性错误（网络超时、数据库连接失败），自动重试最多3次，使用指数退避延迟
2. **事务回滚**: 对于涉及多个操作的请求，如果任一操作失败，回滚所有已完成的操作
3. **详细日志**: 记录所有错误的详细信息，包括堆栈跟踪、请求参数和上下文
4. **友好提示**: 向用户返回中文错误消息，避免暴露内部实现细节

### 错误处理示例

```typescript
/**
 * 文件上传错误处理
 */
async function handleUploadError(error: Error, tempPath?: string): Promise<never> {
  const logger = getFileServiceLogger()
  
  // 清理临时文件
  if (tempPath) {
    try {
      await fs.unlink(tempPath)
      logger.debug('已清理临时文件', { path: tempPath })
    } catch (cleanupError) {
      logger.warn('清理临时文件失败', { path: tempPath, error: cleanupError })
    }
  }
  
  // 记录错误日志
  logger.error('文件上传失败', {
    error: error.message,
    stack: error.stack
  })
  
  // 返回友好的错误消息
  if (error.message.includes('ENOSPC')) {
    throw new StorageError('存储空间不足，请联系管理员', 507)
  } else if (error.message.includes('EACCES')) {
    throw new StorageError('存储权限不足，请联系管理员', 500)
  } else {
    throw new StorageError('文件上传失败，请稍后重试', 500)
  }
}
```

## 测试策略

### 双重测试方法

文件服务采用单元测试和属性测试相结合的方法，确保全面的测试覆盖：

- **单元测试**: 验证具体示例、边界条件和错误处理
- **属性测试**: 验证通用属性在所有输入下都成立

### 单元测试重点

单元测试应该关注：

1. **具体示例**: 
   - 上传特定类型的文件（PDF、Markdown、文本）
   - 下载已知内容的文件
   - 搜索特定文件名

2. **边界条件**:
   - 空文件上传
   - 超大文件上传
   - 文件名包含特殊字符
   - 空搜索结果

3. **错误处理**:
   - 文件不存在（404）
   - 文件已删除（410）
   - 存储空间不足（507）
   - 存储后端不可用（503）

4. **集成点**:
   - 数据库连接
   - 文件系统操作
   - API端点

### 属性测试配置

每个属性测试应该：

1. **运行次数**: 最少100次迭代（由于随机化）
2. **标签格式**: `Feature: file-service, Property {number}: {property_text}`
3. **测试库**: 使用 `fast-check` 进行属性测试

### 属性测试示例

```typescript
import fc from 'fast-check'
import { describe, it, expect } from 'bun:test'

describe('Feature: file-service, Property 1: 文件上传完整性', () => {
  it('对于任何有效的文件上传，应该返回ID、URL并存储完整元数据', async () => {
    await fc.assert(
      fc.asyncProperty(
        // 生成随机文件数据
        fc.record({
          filename: fc.string({ minLength: 1, maxLength: 100 }),
          content: fc.uint8Array({ minLength: 1, maxLength: 1024 }),
          mimeType: fc.constantFrom('text/plain', 'application/pdf', 'text/markdown'),
          userId: fc.option(fc.uuid(), { nil: undefined }),
          topicId: fc.option(fc.uuid(), { nil: undefined }),
          metadata: fc.dictionary(fc.string(), fc.anything())
        }),
        async (fileData) => {
          // 上传文件
          const result = await fileManager.uploadFile({
            filename: fileData.filename,
            content: Buffer.from(fileData.content),
            mimeType: fileData.mimeType,
            userId: fileData.userId,
            topicId: fileData.topicId,
            metadata: fileData.metadata
          }, {})
          
          // 验证返回值
          expect(result.id).toBeDefined()
          expect(result.url).toBeDefined()
          expect(result.filename).toBe(fileData.filename)
          expect(result.size).toBe(fileData.content.length)
          
          // 验证元数据存储
          const metadata = await metadataService.get(result.id)
          expect(metadata).toBeDefined()
          expect(metadata!.filename).toBe(fileData.filename)
          expect(metadata!.mimeType).toBe(fileData.mimeType)
          expect(metadata!.size).toBe(fileData.content.length)
          expect(metadata!.userId).toBe(fileData.userId)
          expect(metadata!.topicId).toBe(fileData.topicId)
          
          // 清理
          await fileManager.deleteFile(result.id, true)
        }
      ),
      { numRuns: 100 }
    )
  })
})
```

### 测试覆盖目标

- **代码覆盖率**: 最少80%
- **属性覆盖率**: 所有24个属性都应该有对应的属性测试
- **API覆盖率**: 所有API端点都应该有单元测试和集成测试

### 测试数据生成

使用 `fast-check` 生成测试数据：

```typescript
// 文件数据生成器
const fileArbitrary = fc.record({
  filename: fc.string({ minLength: 1, maxLength: 100 }),
  content: fc.uint8Array({ minLength: 0, maxLength: 10240 }),
  mimeType: fc.constantFrom(
    'text/plain',
    'text/markdown',
    'application/pdf',
    'application/json',
    'image/png'
  ),
  userId: fc.option(fc.uuid(), { nil: undefined }),
  topicId: fc.option(fc.uuid(), { nil: undefined })
})

// 搜索查询生成器
const searchQueryArbitrary = fc.record({
  keywords: fc.string({ minLength: 1, maxLength: 50 }),
  mode: fc.constantFrom('filename', 'fulltext', 'pageindex', 'all'),
  filters: fc.option(fc.record({
    userId: fc.option(fc.uuid(), { nil: undefined }),
    topicId: fc.option(fc.uuid(), { nil: undefined }),
    mimeTypes: fc.option(fc.array(fc.string()), { nil: undefined }),
    dateRange: fc.option(fc.record({
      start: fc.date(),
      end: fc.date()
    }), { nil: undefined })
  }), { nil: undefined })
})
```

## 部署和运维

### 部署架构

```mermaid
graph TB
    subgraph "负载均衡"
        LB[Nginx/HAProxy]
    end
    
    subgraph "文件服务集群"
        FS1[文件服务实例1]
        FS2[文件服务实例2]
        FS3[文件服务实例N]
    end
    
    subgraph "存储层"
        PG[(PostgreSQL<br/>主从复制)]
        NFS[共享存储<br/>NFS/S3]
    end
    
    LB --> FS1
    LB --> FS2
    LB --> FS3
    
    FS1 --> PG
    FS2 --> PG
    FS3 --> PG
    
    FS1 --> NFS
    FS2 --> NFS
    FS3 --> NFS
```

### 环境变量配置

```bash
# 服务配置
PORT=3000
NODE_ENV=production

# 数据库配置
DATABASE_URL=postgresql://user:password@localhost:5432/file_service
DATABASE_POOL_MIN=2
DATABASE_POOL_MAX=10

# 存储配置
STORAGE_TYPE=local  # local | s3 | oss
STORAGE_BASE_PATH=/data/files
STORAGE_MAX_FILE_SIZE=104857600  # 100MB

# PageIndex配置
ENABLE_PAGEINDEX=true
PAGEINDEX_SUPPORTED_TYPES=text/plain,text/markdown,application/pdf

# 日志配置
LOG_LEVEL=info
LOG_FORMAT=json

# 性能配置
UPLOAD_CONCURRENCY=5
DOWNLOAD_STREAM_BUFFER_SIZE=65536
REQUEST_TIMEOUT=60000

# 清理配置
SOFT_DELETE_RETENTION_DAYS=30
CLEANUP_INTERVAL_HOURS=24
```

### 监控指标

需要监控的关键指标：

1. **性能指标**:
   - 上传速度（MB/s）
   - 下载速度（MB/s）
   - API响应时间（P50, P95, P99）
   - 并发请求数

2. **业务指标**:
   - 文件总数
   - 存储空间使用率
   - PageIndex条目数
   - 去重节省的空间

3. **错误指标**:
   - 上传失败率
   - 下载失败率
   - 数据库错误率
   - 存储错误率

4. **资源指标**:
   - CPU使用率
   - 内存使用率
   - 磁盘I/O
   - 网络带宽

### 日志格式

```json
{
  "timestamp": "2024-01-15T10:30:45.123Z",
  "level": "info",
  "service": "file-service",
  "message": "文件上传成功",
  "context": {
    "fileId": "123e4567-e89b-12d3-a456-426614174000",
    "filename": "document.pdf",
    "size": 1048576,
    "userId": "user_123",
    "topicId": "topic_456",
    "duration": 1234
  }
}
```

### 备份策略

1. **数据库备份**:
   - 每日全量备份
   - 每小时增量备份
   - 保留30天

2. **文件备份**:
   - 定期同步到备份存储
   - 使用rsync或云存储同步
   - 保留关键文件的多个版本

3. **恢复测试**:
   - 每月进行恢复演练
   - 验证备份完整性
   - 记录恢复时间

### 扩展策略

1. **水平扩展**:
   - 无状态设计，支持多实例部署
   - 使用负载均衡分发请求
   - 共享存储确保文件一致性

2. **存储扩展**:
   - 本地存储迁移到云存储
   - 使用对象存储（S3/OSS）
   - 实现存储分层（热数据/冷数据）

3. **数据库扩展**:
   - 读写分离
   - 分库分表（按用户ID）
   - 使用缓存减少数据库压力

## 安全考虑

### 文件安全

1. **文件类型验证**: 验证文件MIME类型和扩展名，防止恶意文件上传
2. **文件大小限制**: 限制单个文件和总存储空间大小
3. **病毒扫描**: 集成病毒扫描引擎（可选）
4. **内容哈希**: 使用SHA-256确保文件完整性

### 访问控制

1. **认证**: 使用JWT或API Key进行身份认证
2. **授权**: 验证用户对文件的访问权限
3. **临时URL**: 生成带过期时间的临时访问URL
4. **审计日志**: 记录所有文件访问和操作

### 数据保护

1. **传输加密**: 使用HTTPS/TLS加密传输
2. **存储加密**: 敏感文件加密存储（可选）
3. **密钥管理**: 使用密钥管理服务（KMS）
4. **数据脱敏**: 日志中不记录敏感信息

## 性能优化

### 上传优化

1. **流式上传**: 使用流式处理，避免将整个文件加载到内存
2. **并发上传**: 支持批量文件的并发上传
3. **断点续传**: 支持大文件的分块上传和断点续传
4. **压缩传输**: 对文本文件启用gzip压缩

### 下载优化

1. **流式下载**: 使用流式响应，减少内存占用
2. **Range请求**: 支持HTTP Range请求，实现断点续传
3. **CDN加速**: 静态文件通过CDN分发
4. **缓存策略**: 设置合适的Cache-Control头

### 搜索优化

1. **数据库索引**: 为常用查询字段创建索引
2. **全文搜索**: 使用PostgreSQL的全文搜索功能
3. **缓存热点**: 缓存热门搜索结果
4. **异步处理**: PageIndex提取异步进行，不阻塞上传

### 存储优化

1. **文件去重**: 基于内容哈希去重，节省存储空间
2. **压缩存储**: 对文本文件进行压缩存储
3. **分层存储**: 热数据和冷数据分开存储
4. **定期清理**: 自动清理软删除的文件

## 未来扩展

### 云存储支持

实现S3和OSS存储后端：

```typescript
class S3Storage implements StorageBackend {
  constructor(
    private s3Client: S3Client,
    private bucket: string
  ) {}
  
  async store(path: string, content: Buffer | ReadableStream): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: path,
      Body: content
    })
    await this.s3Client.send(command)
    return path
  }
  
  // ... 其他方法实现
}
```

### 图片处理

支持图片缩略图生成和格式转换：

```typescript
interface ImageProcessor {
  generateThumbnail(fileId: string, size: { width: number, height: number }): Promise<string>
  convertFormat(fileId: string, targetFormat: string): Promise<string>
  extractMetadata(fileId: string): Promise<ImageMetadata>
}
```

### 文档预览

支持在线预览PDF、Office文档：

```typescript
interface DocumentPreview {
  generatePreview(fileId: string, page?: number): Promise<string>
  convertToPDF(fileId: string): Promise<string>
  extractText(fileId: string): Promise<string>
}
```

### 版本控制

支持文件版本管理：

```typescript
interface VersionControl {
  createVersion(fileId: string, content: Buffer): Promise<string>
  listVersions(fileId: string): Promise<FileVersion[]>
  restoreVersion(fileId: string, versionId: string): Promise<void>
  compareVersions(fileId: string, v1: string, v2: string): Promise<VersionDiff>
}
```
