# 设计文档：文件服务集成

## 概述

本设计文档描述了将独立的文件服务集成到现有项目架构中的技术方案。文件服务是一个基于 Hono 框架的微服务，提供文件管理、存储和 PageIndex 功能。集成方案采用微服务架构模式，通过 HTTP API 进行服务间通信，确保松耦合和高可维护性。

### 设计目标

1. **无缝集成**：文件服务作为独立微服务运行，与现有服务协同工作
2. **统一管理**：通过统一的启动脚本和健康检查系统管理所有服务
3. **功能替换**：用文件服务的 PageIndex 功能替换知识库服务中的重复实现
4. **向后兼容**：保持现有 API 接口不变，确保平滑迁移
5. **可观测性**：提供完整的日志、监控和健康检查能力

### 技术栈

- **运行时**：Bun
- **Web 框架**：Hono (文件服务)
- **数据库**：PostgreSQL
- **前端**：Vue 3 + TypeScript + Element Plus
- **构建工具**：Vite

## 架构设计

### 系统架构图

```mermaid
graph TB
    subgraph "前端层"
        Web[主前端应用<br/>packages/web<br/>端口: 8911]
        FileUI[文件管理界面<br/>集成到主前端]
    end
    
    subgraph "服务层"
        API[主 API 服务<br/>packages/api<br/>端口: 8910]
        Knowledge[知识库服务<br/>packages/knowledge-service<br/>端口: 8912]
        FileService[文件服务<br/>packages/file-service<br/>端口: 8914]
    end
    
    subgraph "数据层"
        PG[(PostgreSQL<br/>端口: 5432)]
        Storage[本地存储<br/>./data/uploads]
    end
    
    subgraph "管理工具"
        StartScript[启动脚本<br/>start-all.bat]
        CleanupScript[端口清理脚本<br/>cleanup-ports.*]
        HealthCheck[健康检查系统]
    end
    
    Web --> API
    Web --> FileUI
    FileUI --> FileService
    API --> Knowledge
    Knowledge --> FileService
    Knowledge --> PG
    FileService --> PG
    FileService --> Storage
    
    StartScript -.启动.-> API
    StartScript -.启动.-> Knowledge
    StartScript -.启动.-> FileService
    StartScript -.启动.-> Web
    
    HealthCheck -.监控.-> API
    HealthCheck -.监控.-> Knowledge
    HealthCheck -.监控.-> FileService
    
    CleanupScript -.清理.-> API
    CleanupScript -.清理.-> Knowledge
    CleanupScript -.清理.-> FileService
    CleanupScript -.清理.-> Web
```

### 服务通信模式

```mermaid
sequenceDiagram
    participant User as 用户
    participant Web as 主前端
    participant Knowledge as 知识库服务
    participant FileService as 文件服务
    participant DB as PostgreSQL
    participant Storage as 本地存储
    
    User->>Web: 上传文档
    Web->>Knowledge: POST /api/documents
    Knowledge->>FileService: POST /files (上传文件)
    FileService->>Storage: 保存文件
    FileService->>DB: 保存元数据
    FileService-->>Knowledge: 返回文件ID
    Knowledge->>FileService: POST /files/:id/index (构建索引)
    FileService->>DB: 保存 PageIndex
    FileService-->>Knowledge: 索引构建完成
    Knowledge->>DB: 保存文档记录
    Knowledge-->>Web: 上传成功
    Web-->>User: 显示成功消息
```

## 组件和接口

### 1. 启动脚本组件

#### 职责

- 按正确顺序启动所有服务
- 检查端口占用情况
- 提供启动状态反馈
- 处理启动失败情况

#### 接口设计

**start-all.bat**

```batch
@echo off
REM 启动所有服务的批处理脚本

echo ========================================
echo 启动所有服务
echo ========================================

REM 1. 启动知识库服务
echo [1/4] 启动知识库服务 (端口 8912)...
start "知识库服务" cmd /k "cd packages\knowledge-service && bun run dev"
timeout /t 3 /nobreak >nul

REM 2. 启动文件服务
echo [2/4] 启动文件服务 (端口 8914)...
start "文件服务" cmd /k "cd packages\file-service && bun run dev"
timeout /t 3 /nobreak >nul

REM 3. 启动主 API 服务
echo [3/4] 启动主 API 服务 (端口 8910)...
start "主 API 服务" cmd /k "cd packages\api && bun run dev"
timeout /t 5 /nobreak >nul

REM 4. 启动前端服务
echo [4/4] 启动前端服务 (端口 8911)...
start "前端服务" cmd /k "cd packages\web && bun run dev"

echo.
echo ========================================
echo 所有服务启动完成！
echo ========================================
echo.
echo 访问地址:
echo   - 主前端: http://localhost:8911
echo   - 主 API: http://localhost:8910
echo   - 知识库服务: http://localhost:8912
echo   - 文件服务: http://localhost:8914
echo.
echo 按任意键退出...
pause >nul
```

### 2. 端口清理组件

#### 职责

- 检测端口占用情况
- 强制终止占用端口的进程
- 支持从 .env 读取端口配置
- 提供清理状态反馈

#### 接口设计

**端口配置**

```typescript
interface PortConfig {
  API_PORT: number;           // 默认 8910
  WEB_PORT: number;           // 默认 8911
  KNOWLEDGE_PORT: number;     // 默认 8912
  MCP_PERSONNEL_PORT: number; // 默认 8913
  FILE_SERVICE_PORT: number;  // 默认 8914
}
```

**清理函数**

```typescript
function cleanupPort(port: number): Promise<boolean> {
  // 1. 查找占用端口的进程
  // 2. 强制终止进程
  // 3. 验证端口已释放
  // 4. 返回清理结果
}
```

### 3. 健康检查组件

#### 职责

- 定期检查所有服务的健康状态
- 提供统一的健康检查接口
- 显示详细的错误信息
- 支持手动触发检查

#### 接口设计

**健康检查服务接口**

```typescript
interface HealthCheckService {
  name: string;
  endpoint: string;
  timeout: number;
  check(): Promise<HealthCheckResult>;
}

interface HealthCheckResult {
  service: string;
  status: 'healthy' | 'unhealthy' | 'disabled';
  message: string;
  duration: number;
  details?: Record<string, any>;
}
```

**文件服务健康检查**

```typescript
class FileServiceHealthCheck implements HealthCheckService {
  name = '文件服务';
  endpoint = 'http://localhost:8914/health';
  timeout = 5000;
  
  async check(): Promise<HealthCheckResult> {
    const start = Date.now();
    
    try {
      const response = await fetch(this.endpoint, {
        signal: AbortSignal.timeout(this.timeout)
      });
      
      const data = await response.json();
      const duration = Date.now() - start;
      
      if (data.status === 'healthy' && data.database) {
        return {
          service: this.name,
          status: 'healthy',
          message: '连接正常',
          duration,
          details: {
            database: data.database,
            timestamp: data.timestamp
          }
        };
      } else {
        return {
          service: this.name,
          status: 'unhealthy',
          message: '服务异常',
          duration,
          details: data
        };
      }
    } catch (error: any) {
      return {
        service: this.name,
        status: 'unhealthy',
        message: error.message,
        duration: Date.now() - start
      };
    }
  }
}
```

### 4. 数据库迁移组件

#### 职责

- 创建文件服务所需的数据表
- 确保迁移的幂等性
- 支持向上和向下迁移
- 提供迁移状态反馈

#### 数据表设计

**files 表**

```sql
CREATE TABLE IF NOT EXISTS files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size BIGINT NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  storage_path TEXT NOT NULL,
  user_id VARCHAR(100),
  topic_id VARCHAR(100),
  custom_metadata JSONB,
  reference_count INTEGER DEFAULT 1,
  is_deleted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  
  INDEX idx_files_content_hash (content_hash),
  INDEX idx_files_user_id (user_id),
  INDEX idx_files_topic_id (topic_id),
  INDEX idx_files_is_deleted (is_deleted)
);
```

**page_index_entries 表**

```sql
CREATE TABLE IF NOT EXISTS page_index_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  node_type VARCHAR(50) NOT NULL,
  title TEXT,
  content TEXT,
  level INTEGER,
  position INTEGER NOT NULL,
  parent_id UUID REFERENCES page_index_entries(id) ON DELETE CASCADE,
  path TEXT,
  semantic_tags TEXT[],
  metadata JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_page_index_file_id (file_id),
  INDEX idx_page_index_parent_id (parent_id),
  INDEX idx_page_index_position (position)
);
```

#### 迁移接口

```typescript
interface MigrationService {
  up(): Promise<void>;    // 向上迁移（创建表）
  down(): Promise<void>;  // 向下迁移（删除表）
  status(): Promise<MigrationStatus>;
}

interface MigrationStatus {
  applied: boolean;
  version: string;
  timestamp: Date;
}
```

### 5. 前端集成组件

#### 职责

- 完成文件服务前端界面的开发（文件资源管理器和 PageIndex 管理页面）
- 将文件服务前端界面集成到主前端应用
- 提供统一的导航和路由
- 调用文件服务 API
- 处理文件上传、下载、删除操作
- 实现 PageIndex 可视化和交互

**注意**：文件服务的前端界面（任务10）尚未完成，需要在集成过程中完成开发。

#### 路由设计

```typescript
// packages/web/src/router/index.ts
const routes = [
  // ... 现有路由
  {
    path: '/files',
    name: 'FileManagement',
    component: () => import('@/views/FileManagement.vue'),
    meta: { title: '文件管理' }
  }
];
```

#### API 客户端

```typescript
// packages/web/src/api/file-service.ts
class FileServiceClient {
  private baseURL = 'http://localhost:8914';
  
  async uploadFiles(files: File[], options?: {
    userId?: string;
    topicId?: string;
  }): Promise<UploadResult[]> {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    if (options?.userId) formData.append('userId', options.userId);
    if (options?.topicId) formData.append('topicId', options.topicId);
    
    const response = await fetch(`${this.baseURL}/files`, {
      method: 'POST',
      body: formData
    });
    
    if (!response.ok) {
      throw new Error('文件上传失败');
    }
    
    const data = await response.json();
    return data.files;
  }
  
  async downloadFile(id: string): Promise<Blob> {
    const response = await fetch(`${this.baseURL}/files/${id}`);
    
    if (!response.ok) {
      throw new Error('文件下载失败');
    }
    
    return response.blob();
  }
  
  async deleteFile(id: string, hard: boolean = false): Promise<void> {
    const url = `${this.baseURL}/files/${id}${hard ? '?hard=true' : ''}`;
    const response = await fetch(url, { method: 'DELETE' });
    
    if (!response.ok) {
      throw new Error('文件删除失败');
    }
  }
  
  async searchFiles(options: SearchOptions): Promise<SearchResult> {
    const params = new URLSearchParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value !== undefined) {
        params.append(key, String(value));
      }
    });
    
    const response = await fetch(`${this.baseURL}/files/search?${params}`);
    
    if (!response.ok) {
      throw new Error('文件搜索失败');
    }
    
    return response.json();
  }
  
  async getStructure(id: string): Promise<PageIndexEntry[]> {
    const response = await fetch(`${this.baseURL}/files/${id}/structure`);
    
    if (!response.ok) {
      throw new Error('获取文档结构失败');
    }
    
    const data = await response.json();
    return data.structure;
  }
}
```

### 6. PageIndex 替换组件

#### 职责

- 将知识库服务的 PageIndex 调用重定向到文件服务
- 保持现有 API 接口不变
- 提供降级处理机制
- 记录详细的错误日志

#### 适配器设计

```typescript
// packages/knowledge-service/src/adapters/file-service-adapter.ts
class FileServiceAdapter {
  private baseURL: string;
  private timeout: number;
  private retryCount: number;
  
  constructor(config: {
    baseURL?: string;
    timeout?: number;
    retryCount?: number;
  } = {}) {
    this.baseURL = config.baseURL || 'http://localhost:8914';
    this.timeout = config.timeout || 30000;
    this.retryCount = config.retryCount || 3;
  }
  
  /**
   * 上传文件到文件服务
   */
  async uploadFile(file: File, options?: {
    userId?: string;
    topicId?: string;
  }): Promise<string> {
    const formData = new FormData();
    formData.append('files', file);
    if (options?.userId) formData.append('userId', options.userId);
    if (options?.topicId) formData.append('topicId', options.topicId);
    
    const response = await this.fetchWithRetry(`${this.baseURL}/files`, {
      method: 'POST',
      body: formData
    });
    
    const data = await response.json();
    return data.files[0].id;
  }
  
  /**
   * 构建 PageIndex
   */
  async buildPageIndex(fileId: string): Promise<void> {
    await this.fetchWithRetry(`${this.baseURL}/files/${fileId}/index`, {
      method: 'POST'
    });
  }
  
  /**
   * 获取文档结构
   */
  async getStructure(fileId: string): Promise<PageIndexEntry[]> {
    const response = await this.fetchWithRetry(
      `${this.baseURL}/files/${fileId}/structure`
    );
    
    const data = await response.json();
    return data.structure;
  }
  
  /**
   * 搜索 PageIndex
   */
  async searchPageIndex(query: string, fileIds?: string[]): Promise<PageIndexEntry[]> {
    // 实现搜索逻辑
    // 注意：文件服务当前不提供 PageIndex 搜索接口
    // 需要在知识库服务中实现或扩展文件服务 API
    throw new Error('PageIndex 搜索功能待实现');
  }
  
  /**
   * 带重试的 fetch
   */
  private async fetchWithRetry(
    url: string,
    options: RequestInit,
    attempt: number = 1
  ): Promise<Response> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);
      
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return response;
      
    } catch (error: any) {
      if (attempt < this.retryCount) {
        const delay = Math.pow(2, attempt) * 1000; // 指数退避
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.fetchWithRetry(url, options, attempt + 1);
      }
      
      throw error;
    }
  }
}
```

#### 知识库服务集成

```typescript
// packages/knowledge-service/src/services/document-service.ts
class DocumentService {
  private fileServiceAdapter: FileServiceAdapter;
  private fallbackEnabled: boolean;
  
  constructor() {
    this.fileServiceAdapter = new FileServiceAdapter({
      baseURL: process.env.FILE_SERVICE_URL || 'http://localhost:8914',
      timeout: 30000,
      retryCount: 3
    });
    this.fallbackEnabled = process.env.FILE_SERVICE_FALLBACK === 'true';
  }
  
  async uploadDocument(file: File, options: {
    userId?: string;
    topicId?: string;
    datasetId: string;
  }): Promise<Document> {
    try {
      // 1. 上传文件到文件服务
      const fileId = await this.fileServiceAdapter.uploadFile(file, {
        userId: options.userId,
        topicId: options.topicId
      });
      
      // 2. 构建 PageIndex
      await this.fileServiceAdapter.buildPageIndex(fileId);
      
      // 3. 创建文档记录
      const document = await this.createDocumentRecord({
        fileId,
        filename: file.name,
        datasetId: options.datasetId,
        userId: options.userId
      });
      
      return document;
      
    } catch (error: any) {
      logger.error('文件服务调用失败', { error: error.message });
      
      if (this.fallbackEnabled) {
        // 降级处理：使用本地 PageIndex 实现
        logger.warn('降级到本地 PageIndex 实现');
        return this.uploadDocumentFallback(file, options);
      }
      
      throw error;
    }
  }
  
  private async uploadDocumentFallback(
    file: File,
    options: any
  ): Promise<Document> {
    // 降级实现：使用本地存储和 PageIndex
    throw new Error('降级功能待实现');
  }
}
```

## 数据模型

### 文件元数据模型

```typescript
interface FileMetadata {
  id: string;                    // UUID
  filename: string;              // 存储文件名
  originalFilename: string;      // 原始文件名
  mimeType: string;              // MIME 类型
  size: number;                  // 文件大小（字节）
  contentHash: string;           // SHA-256 哈希
  storagePath: string;           // 存储路径
  userId?: string;               // 用户 ID
  topicId?: string;              // 主题 ID
  customMetadata?: any;          // 自定义元数据
  referenceCount: number;        // 引用计数
  isDeleted: boolean;            // 是否已删除
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
  deletedAt?: Date;              // 删除时间
}
```

### PageIndex 条目模型

```typescript
interface PageIndexEntry {
  id: string;                    // UUID
  fileId: string;                // 文件 ID
  nodeType: string;              // 节点类型（heading, paragraph 等）
  title?: string;                // 标题
  content?: string;              // 内容
  level?: number;                // 层级（标题级别）
  position: number;              // 位置序号
  parentId?: string;             // 父节点 ID
  path?: string;                 // 路径（如：第一章/1.1）
  semanticTags?: string[];       // 语义标签
  metadata?: any;                // 元数据
  createdAt: Date;               // 创建时间
}
```

### 健康检查结果模型

```typescript
interface HealthCheckSummary {
  summary: {
    total: number;
    healthy: number;
    unhealthy: number;
    disabled: number;
  };
  results: HealthCheckResult[];
  timestamp: string;
}
```

## 正确性属性

*属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*

### 属性 1：配置文件读取正确性

*对于任意* 有效的配置项（端口、数据库连接、存储路径、文件大小限制），当在 `.env` 文件中设置该配置项时，系统应该使用该配置值而不是默认值。

**验证需求：2.5, 7.1, 7.2, 7.3, 7.4**

### 属性 2：配置默认值回退

*对于任意* 配置项，当该配置项在 `.env` 文件中未设置或为空时，系统应该使用预定义的默认值（端口 8914，存储路径 `./data/uploads`，数据库连接 `postgres://postgres:postgres@localhost:5432/personnel_db`）。

**验证需求：7.5**

### 属性 3：数据库迁移幂等性

*对于任意* 数据库状态，多次执行向上迁移脚本应该产生相同的最终数据库结构，且不应该产生错误。

**验证需求：4.2**

这是一个重要的幂等性属性。数学上表示为：`migrate(migrate(db)) = migrate(db)`

### 属性 4：API 向后兼容性

*对于任意* 现有的知识库服务 API 接口（文档上传、搜索、PageIndex 查询），在文件服务集成后，使用相同的请求参数应该返回相同格式的响应数据。

**验证需求：6.6, 10.1, 10.2**

这确保了客户端代码无需修改即可继续工作。

### 属性 5：API 调用日志记录

*对于任意* 文件服务的 API 请求（上传、下载、删除、搜索、PageIndex），系统应该在日志文件中记录该请求的访问信息（时间戳、方法、路径、状态码、耗时）。

**验证需求：8.2, 8.5**

### 属性 6：日志格式一致性

*对于任意* 服务（主 API、知识库服务、文件服务）产生的日志条目，应该遵循相同的日志格式（时间戳格式、日志级别、消息结构）。

**验证需求：8.4**

### 属性 7：错误处理一致性

*对于任意* 文件服务 API 调用失败的情况，系统应该同时满足：(1) 记录详细的错误日志，(2) 向客户端返回友好的中文错误消息，(3) 使用正确的 HTTP 状态码。

**验证需求：8.2**

## 错误处理

### 文件服务不可用

**场景**：文件服务未启动或网络不可达

**处理策略**：
1. 知识库服务检测到文件服务不可用
2. 记录错误日志（级别：ERROR）
3. 如果启用降级模式（`FILE_SERVICE_FALLBACK=true`），使用本地 PageIndex 实现
4. 如果未启用降级模式，向客户端返回 503 Service Unavailable
5. 健康检查系统标记文件服务为异常状态

**降级行为**：
- 文档上传：保存到本地存储，使用本地 PageIndex 解析
- PageIndex 查询：从本地数据库查询
- 文件下载：从本地存储读取

### 数据库连接失败

**场景**：PostgreSQL 数据库不可用

**处理策略**：
1. 文件服务启动时检测数据库连接
2. 如果连接失败，记录错误日志并退出启动
3. 健康检查接口返回 unhealthy 状态
4. 显示详细的错误信息（连接字符串、错误原因）

### 文件上传失败

**场景**：磁盘空间不足、权限不足、文件过大

**处理策略**：
1. 检测错误类型
2. 回滚已保存的文件（如果有）
3. 记录错误日志（包含文件名、大小、错误原因）
4. 返回具体的错误消息：
   - 磁盘空间不足：`磁盘空间不足，无法保存文件`
   - 权限不足：`存储目录权限不足`
   - 文件过大：`文件大小超过限制（最大 100MB）`

### 端口占用

**场景**：启动服务时端口已被占用

**处理策略**：
1. 启动脚本检测端口占用
2. 显示警告消息：`警告：端口 8914 已被占用，文件服务可能无法启动`
3. 继续启动其他服务
4. 用户可以手动运行端口清理脚本

### 迁移失败

**场景**：数据库迁移执行失败

**处理策略**：
1. 捕获迁移错误
2. 记录详细的错误信息（SQL 语句、错误原因）
3. 不回滚已执行的迁移（保持数据库状态）
4. 显示错误消息和修复建议
5. 退出迁移脚本（非零退出码）

## 测试策略

### 单元测试

**测试范围**：
- 配置读取逻辑
- 文件服务适配器
- 健康检查服务
- 错误处理函数

**测试工具**：Bun Test

**测试示例**：

```typescript
// 测试配置读取
describe('配置管理', () => {
  test('应该从 .env 读取端口配置', () => {
    process.env.FILE_SERVICE_PORT = '9000';
    const config = loadConfig();
    expect(config.port).toBe(9000);
  });
  
  test('应该使用默认端口', () => {
    delete process.env.FILE_SERVICE_PORT;
    const config = loadConfig();
    expect(config.port).toBe(8914);
  });
});

// 测试文件服务适配器
describe('文件服务适配器', () => {
  test('应该成功上传文件', async () => {
    const adapter = new FileServiceAdapter();
    const file = new File(['test'], 'test.txt');
    const fileId = await adapter.uploadFile(file);
    expect(fileId).toBeDefined();
  });
  
  test('应该在超时后重试', async () => {
    const adapter = new FileServiceAdapter({ timeout: 1000, retryCount: 3 });
    // 模拟超时
    const result = await adapter.uploadFile(file);
    // 验证重试逻辑
  });
});
```

### 属性测试

**测试范围**：
- 配置文件读取正确性
- 数据库迁移幂等性
- API 向后兼容性
- 日志记录完整性

**测试工具**：fast-check (JavaScript 属性测试库)

**测试配置**：
- 每个属性测试运行 100 次迭代
- 使用随机生成的测试数据
- 标记格式：`Feature: file-service-integration, Property N: [属性描述]`

**测试示例**：

```typescript
import fc from 'fast-check';

// Feature: file-service-integration, Property 1: 配置文件读取正确性
describe('属性 1：配置文件读取正确性', () => {
  test('对于任意有效配置，系统应该使用配置值', () => {
    fc.assert(
      fc.property(
        fc.record({
          port: fc.integer({ min: 1024, max: 65535 }),
          storagePath: fc.string({ minLength: 1 }),
          maxFileSize: fc.integer({ min: 1024, max: 1073741824 })
        }),
        (config) => {
          // 设置环境变量
          process.env.FILE_SERVICE_PORT = String(config.port);
          process.env.STORAGE_ROOT_PATH = config.storagePath;
          process.env.MAX_FILE_SIZE = String(config.maxFileSize);
          
          // 加载配置
          const loadedConfig = loadConfig();
          
          // 验证配置值
          expect(loadedConfig.port).toBe(config.port);
          expect(loadedConfig.storagePath).toBe(config.storagePath);
          expect(loadedConfig.maxFileSize).toBe(config.maxFileSize);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// Feature: file-service-integration, Property 3: 数据库迁移幂等性
describe('属性 3：数据库迁移幂等性', () => {
  test('多次执行迁移应该产生相同结果', async () => {
    // 清理数据库
    await cleanDatabase();
    
    // 第一次迁移
    await runMigration();
    const schema1 = await getDatabaseSchema();
    
    // 第二次迁移
    await runMigration();
    const schema2 = await getDatabaseSchema();
    
    // 第三次迁移
    await runMigration();
    const schema3 = await getDatabaseSchema();
    
    // 验证结构相同
    expect(schema1).toEqual(schema2);
    expect(schema2).toEqual(schema3);
  });
});

// Feature: file-service-integration, Property 4: API 向后兼容性
describe('属性 4：API 向后兼容性', () => {
  test('对于任意文档上传请求，响应格式应该保持不变', () => {
    fc.assert(
      fc.property(
        fc.record({
          filename: fc.string({ minLength: 1, maxLength: 255 }),
          content: fc.string(),
          userId: fc.option(fc.string()),
          datasetId: fc.string()
        }),
        async (doc) => {
          // 调用旧接口
          const response = await uploadDocument(doc);
          
          // 验证响应格式
          expect(response).toHaveProperty('id');
          expect(response).toHaveProperty('filename');
          expect(response).toHaveProperty('createdAt');
          expect(response.filename).toBe(doc.filename);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// Feature: file-service-integration, Property 5: API 调用日志记录
describe('属性 5：API 调用日志记录', () => {
  test('对于任意 API 请求，应该记录访问日志', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('GET', 'POST', 'DELETE'),
        fc.constantFrom('/files', '/files/search', '/files/:id'),
        async (method, path) => {
          // 清空日志
          clearLogs();
          
          // 发起请求
          await makeRequest(method, path);
          
          // 读取日志
          const logs = readLogs();
          
          // 验证日志包含请求信息
          expect(logs).toContain(method);
          expect(logs).toContain(path);
          expect(logs).toMatch(/\d{4}-\d{2}-\d{2}/); // 时间戳
          expect(logs).toMatch(/\d+ms/); // 耗时
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### 集成测试

**测试范围**：
- 完整的文件上传流程
- PageIndex 构建和查询
- 服务间通信
- 降级处理

**测试脚本**：`packages/file-service/tests/integration/flow.test.ts`

**测试场景**：

1. **文件上传和 PageIndex 构建**
   - 上传 Markdown 文件到文件服务
   - 验证文件元数据保存
   - 触发 PageIndex 构建
   - 验证 PageIndex 条目创建
   - 查询文档结构
   - 验证结构正确性

2. **知识库服务集成**
   - 通过知识库服务上传文档
   - 验证调用了文件服务 API
   - 验证 PageIndex 自动构建
   - 通过知识库服务搜索文档
   - 验证返回了 PageIndex 数据

3. **降级处理**
   - 停止文件服务
   - 尝试上传文档
   - 验证降级到本地实现
   - 验证功能仍然可用

4. **健康检查**
   - 启动所有服务
   - 调用健康检查接口
   - 验证所有服务状态为 healthy
   - 停止文件服务
   - 再次调用健康检查
   - 验证文件服务状态为 unhealthy

### 端到端测试

**测试范围**：
- 启动脚本执行
- 端口清理脚本执行
- 前端界面操作
- 完整的用户流程

**测试工具**：手动测试 + 自动化脚本

**测试清单**：

- [ ] 执行 `start-all.bat`，验证所有服务启动
- [ ] 访问 `http://localhost:8911`，验证前端加载
- [ ] 点击"文件管理"菜单，验证页面跳转
- [ ] 上传文件，验证上传成功
- [ ] 下载文件，验证下载成功
- [ ] 删除文件，验证删除成功
- [ ] 搜索文件，验证搜索结果
- [ ] 查看文档结构，验证 PageIndex 显示
- [ ] 停止文件服务，验证健康检查显示异常
- [ ] 执行端口清理脚本，验证端口释放
- [ ] 执行数据库迁移，验证表创建
- [ ] 再次执行迁移，验证幂等性

