# 需求文档 - 文件服务

## 简介

文件服务是一个独立的微服务，负责集中管理文件的上传、存储、下载和元数据管理。该服务将文件管理逻辑从知识库服务中解耦，提供统一的文件管理能力，支持本地存储并可扩展到云存储。文件服务整合了 PageIndex 文档结构化索引功能，可以独立部署和管理，并提供完整的前端可视化界面。

## 部署架构

- **独立部署**: 文件服务作为独立的微服务部署，可以单独扩展和维护
- **服务替换**: 替换现有项目中的文件管理和 PageIndex 功能
- **API集成**: 知识库服务通过 RESTful API 调用文件服务
- **前端界面**: 提供独立的 Web 界面用于文件管理和 PageIndex 可视化

## 术语表

- **File_Service**: 文件服务系统，负责文件的完整生命周期管理
- **Storage_Backend**: 存储后端，可以是本地文件系统或云存储服务
- **File_Metadata**: 文件元数据，包括文件名、大小、类型、哈希值等信息
- **Content_Hash**: 内容哈希值，用于文件去重和完整性校验
- **Soft_Delete**: 软删除，标记文件为已删除但不立即删除物理文件
- **Hard_Delete**: 硬删除，永久删除文件的物理存储和元数据
- **Upload_Session**: 上传会话，用于处理大文件的分块上传
- **Access_Token**: 访问令牌，用于文件访问权限控制

## 需求

### 需求 1: 文件上传

**用户故事:** 作为应用开发者，我希望能够上传文件到文件服务，以便集中管理和访问文件。

#### 验收标准

1. WHEN 用户上传单个文件 THEN THE File_Service SHALL 保存文件并返回文件ID和访问URL
2. WHEN 用户批量上传多个文件 THEN THE File_Service SHALL 并发处理所有文件并返回每个文件的ID和URL
3. WHEN 上传文件时提供用户ID和主题ID THEN THE File_Service SHALL 将文件存储在对应的用户和主题目录下
4. WHEN 上传的文件内容哈希已存在于同一用户和主题下 THEN THE File_Service SHALL 返回已存在文件的ID而不重复存储
5. WHEN 文件大小超过配置的最大限制 THEN THE File_Service SHALL 拒绝上传并返回错误信息
6. WHEN 上传过程中发生错误 THEN THE File_Service SHALL 清理部分上传的数据并返回详细错误信息
7. WHEN 上传大文件时 THEN THE File_Service SHALL 支持流式上传以减少内存占用
8. WHEN 上传文件时提供自定义元数据 THEN THE File_Service SHALL 将元数据与文件关联存储

### 需求 2: 文件下载

**用户故事:** 作为应用开发者，我希望能够通过文件ID下载文件，以便在应用中使用文件内容。

#### 验收标准

1. WHEN 用户通过文件ID请求下载 THEN THE File_Service SHALL 返回文件内容和正确的Content-Type
2. WHEN 下载大文件时 THEN THE File_Service SHALL 支持流式下载以减少内存占用
3. WHEN 请求的文件不存在 THEN THE File_Service SHALL 返回404错误
4. WHEN 请求的文件已被软删除 THEN THE File_Service SHALL 返回410错误（Gone）
5. WHEN 下载请求包含Range头 THEN THE File_Service SHALL 支持断点续传

### 需求 3: 文件存储管理

**用户故事:** 作为系统管理员，我希望文件服务支持多种存储后端和合理的存储策略，以便根据需求选择合适的存储方案并保持文件系统的可维护性。

#### 验收标准

1. THE File_Service SHALL 支持本地文件系统作为存储后端
2. THE File_Service SHALL 提供统一的存储接口以便扩展到云存储（S3、OSS等）
3. WHEN 上传文件时提供用户ID THEN THE File_Service SHALL 按照用户ID组织顶层目录（例如：user_123/）
4. WHEN 上传文件时提供主题ID或知识库ID THEN THE File_Service SHALL 在用户目录下按主题组织子目录（例如：user_123/topic_456/）
5. WHEN 存储文件时 THEN THE File_Service SHALL 使用内容哈希的前两位作为文件名前缀以避免文件名冲突（例如：user_123/topic_456/a3_filename.pdf）
6. WHEN 上传文件时未提供用户ID或主题ID THEN THE File_Service SHALL 使用默认的日期分层目录结构（年/月/日）
7. WHEN 目录不存在时 THEN THE File_Service SHALL 自动创建所需的目录结构
8. WHEN 存储后端不可用时 THEN THE File_Service SHALL 返回503错误并记录详细日志
9. THE File_Service SHALL 在配置中指定存储后端类型和参数
10. THE File_Service SHALL 支持配置存储根目录路径
11. WHEN 存储空间不足时 THEN THE File_Service SHALL 返回507错误（Insufficient Storage）并记录警告日志

### 需求 4: 文件搜索

**用户故事:** 作为应用开发者，我希望能够搜索文件，以便快速找到需要的文件。

#### 验收标准

1. WHEN 用户按文件名搜索 THEN THE File_Service SHALL 返回匹配的文件列表（支持模糊匹配）
2. WHEN 用户按文件类型过滤 THEN THE File_Service SHALL 返回指定类型的文件列表
3. WHEN 用户按上传时间范围查询 THEN THE File_Service SHALL 返回时间范围内的文件列表
4. WHEN 用户按文件大小范围查询 THEN THE File_Service SHALL 返回大小范围内的文件列表
5. WHEN 用户按用户ID查询 THEN THE File_Service SHALL 返回该用户的所有文件
6. WHEN 用户按主题ID查询 THEN THE File_Service SHALL 返回该主题下的所有文件
7. WHEN 用户同时指定用户ID和主题ID THEN THE File_Service SHALL 返回该用户该主题下的文件
8. WHEN 搜索结果超过分页大小 THEN THE File_Service SHALL 支持分页返回结果
9. THE File_Service SHALL 支持多条件组合搜索

### 需求 5: 文件内容读取

**用户故事:** 作为应用开发者，我希望能够读取文本文件的内容，以便进行内容分析和处理。

#### 验收标准

1. WHEN 用户请求读取文本文件内容 THEN THE File_Service SHALL 返回文件的文本内容
2. WHEN 请求读取非文本文件 THEN THE File_Service SHALL 返回错误信息
3. WHEN 文件编码不是UTF-8 THEN THE File_Service SHALL 尝试自动检测编码并转换
4. WHEN 文件内容过大 THEN THE File_Service SHALL 支持分块读取或限制读取大小

### 需求 6: 内容过滤

**用户故事:** 作为应用开发者，我希望能够按关键词过滤文件内容，以便快速定位相关文件。

#### 验收标准

1. WHEN 用户提供关键词列表 THEN THE File_Service SHALL 返回内容包含任一关键词的文件列表
2. WHEN 用户指定关键词匹配模式（精确/模糊） THEN THE File_Service SHALL 按指定模式匹配
3. WHEN 过滤大量文件时 THEN THE File_Service SHALL 使用高效的搜索算法
4. THE File_Service SHALL 支持大小写敏感和不敏感的匹配选项

### 需求 7: 文件元数据管理

**用户故事:** 作为系统管理员，我希望文件服务能够存储和查询文件元数据，以便进行文件管理和统计分析。

#### 验收标准

1. WHEN 文件上传成功 THEN THE File_Service SHALL 在数据库中存储文件元数据
2. THE File_Service SHALL 存储以下元数据：文件ID、原始文件名、文件大小、MIME类型、内容哈希、上传时间、存储路径、用户ID、主题ID
3. WHEN 用户查询文件元数据 THEN THE File_Service SHALL 返回完整的元数据信息
4. WHEN 文件被删除 THEN THE File_Service SHALL 更新元数据中的删除状态和删除时间
5. THE File_Service SHALL 支持批量查询多个文件的元数据
6. WHEN 文件包含结构化内容且启用PageIndex THEN THE File_Service SHALL 在元数据中标记该文件已建立PageIndex

### 需求 8: 文件去重

**用户故事:** 作为系统管理员，我希望文件服务能够自动去重，以便节省存储空间。

#### 验收标准

1. WHEN 上传文件时 THEN THE File_Service SHALL 计算文件的SHA-256哈希值
2. WHEN 文件哈希值已存在于数据库中 THEN THE File_Service SHALL 返回已存在文件的引用而不创建新文件
3. WHEN 多个文件引用同一物理文件 THEN THE File_Service SHALL 维护引用计数
4. WHEN 删除文件时 THEN THE File_Service SHALL 仅在引用计数为零时删除物理文件
5. THE File_Service SHALL 在元数据中记录文件的引用关系

### 需求 9: 访问控制（可选功能）

**用户故事:** 作为系统管理员，我希望能够控制文件的访问权限，以便保护敏感文件。

#### 验收标准

1. WHERE 启用访问控制功能，WHEN 用户上传文件时 THEN THE File_Service SHALL 允许指定访问权限（公开/私有）
2. WHERE 启用访问控制功能，WHEN 访问私有文件时 THEN THE File_Service SHALL 验证访问令牌
3. WHERE 启用访问控制功能，THE File_Service SHALL 支持生成临时访问URL（带过期时间）
4. WHERE 启用访问控制功能，WHEN 访问令牌过期或无效时 THEN THE File_Service SHALL 返回403错误

### 需求 10: 文件删除

**用户故事:** 作为应用开发者，我希望能够删除不再需要的文件，以便释放存储空间。

#### 验收标准

1. WHEN 用户请求软删除文件 THEN THE File_Service SHALL 标记文件为已删除但保留物理文件
2. WHEN 用户请求硬删除文件 THEN THE File_Service SHALL 永久删除文件的物理存储和元数据
3. WHEN 软删除的文件被访问 THEN THE File_Service SHALL 返回410错误
4. WHEN 硬删除有引用的文件 THEN THE File_Service SHALL 仅在引用计数为零时执行删除
5. THE File_Service SHALL 提供定期清理软删除文件的机制（可配置保留期）
6. WHEN 批量删除文件时 THEN THE File_Service SHALL 并发处理删除操作

### 需求 11: API接口

**用户故事:** 作为应用开发者，我希望文件服务提供RESTful API，以便轻松集成到应用中。

#### 验收标准

1. THE File_Service SHALL 提供POST /files接口用于上传文件
2. THE File_Service SHALL 提供GET /files/:id接口用于下载文件
3. THE File_Service SHALL 提供GET /files/:id/metadata接口用于查询元数据
4. THE File_Service SHALL 提供GET /files/search接口用于搜索文件
5. THE File_Service SHALL 提供DELETE /files/:id接口用于删除文件
6. THE File_Service SHALL 提供GET /files/:id/structure接口用于查询文档结构（PageIndex）
7. THE File_Service SHALL 提供GET /files/:id/sections接口用于按章节路径查询内容
8. THE File_Service SHALL 提供GET /health接口用于健康检查
9. THE File_Service SHALL 使用标准HTTP状态码表示操作结果
10. THE File_Service SHALL 返回JSON格式的响应数据

### 需求 12: 错误处理和日志

**用户故事:** 作为系统管理员，我希望文件服务能够记录详细的日志，以便排查问题和监控系统状态。

#### 验收标准

1. WHEN 发生错误时 THEN THE File_Service SHALL 记录详细的错误日志（包括堆栈跟踪）
2. THE File_Service SHALL 使用统一的日志格式（包含时间戳、级别、消息、上下文）
3. THE File_Service SHALL 支持配置日志级别（debug、info、warn、error）
4. WHEN 上传或下载失败时 THEN THE File_Service SHALL 自动重试（可配置重试次数）
5. THE File_Service SHALL 记录所有API请求的访问日志
6. THE File_Service SHALL 使用中文记录日志消息

### 需求 13: 性能和可靠性

**用户故事:** 作为系统管理员，我希望文件服务具有高性能和高可靠性，以便支持大规模应用。

#### 验收标准

1. THE File_Service SHALL 支持并发处理多个上传和下载请求
2. WHEN 处理大文件时 THEN THE File_Service SHALL 使用流式处理以减少内存占用
3. THE File_Service SHALL 为所有异步操作设置超时时间（默认60秒）
4. WHEN 数据库连接失败时 THEN THE File_Service SHALL 自动重试连接（最多3次）
5. THE File_Service SHALL 使用连接池管理数据库连接
6. THE File_Service SHALL 支持水平扩展（多实例部署）

### 需求 14: 文档结构化索引（PageIndex）

**用户故事:** 作为应用开发者，我希望文件服务能够提取和存储文档的结构化信息，以便支持高级检索和导航功能。

#### 验收标准

1. WHEN 上传文本文档时 THEN THE File_Service SHALL 自动提取文档的结构化信息（章节、标题、段落等）
2. WHEN 提取结构化信息时 THEN THE File_Service SHALL 识别文档的层次结构并生成章节路径数组
3. WHEN 生成PageIndex条目时 THEN THE File_Service SHALL 存储章节路径、内容、结构类型、语义标签和关系数据
4. THE File_Service SHALL 支持以下结构类型：section（章节）、heading（标题）、paragraph（段落）、list（列表）、table（表格）
5. WHEN 查询文档结构时 THEN THE File_Service SHALL 返回文档的完整层次结构树
6. WHEN 按章节路径搜索时 THEN THE File_Service SHALL 返回匹配的章节内容
7. WHEN 按语义标签搜索时 THEN THE File_Service SHALL 返回包含指定标签的所有章节
8. THE File_Service SHALL 在数据库中为PageIndex创建适当的索引以支持高效查询
9. WHEN 文档被删除时 THEN THE File_Service SHALL 同时删除相关的PageIndex条目

### 需求 15: 前端文件管理界面

**用户故事:** 作为用户，我希望有一个可视化的文件管理界面，以便像使用资源管理器一样管理文件。

#### 验收标准

1. THE File_Service SHALL 提供Web前端界面用于文件管理
2. WHEN 用户访问文件管理界面 THEN THE File_Service SHALL 显示文件树形结构（按用户和主题组织）
3. THE File_Service SHALL 支持以下文件操作：上传、下载、删除、重命名、移动
4. WHEN 用户选择文件 THEN THE File_Service SHALL 显示文件详细信息（大小、类型、上传时间、哈希值等）
5. THE File_Service SHALL 支持文件拖拽上传
6. THE File_Service SHALL 支持批量选择和批量操作
7. THE File_Service SHALL 提供文件搜索框支持实时搜索
8. THE File_Service SHALL 显示文件上传进度和处理状态
9. THE File_Service SHALL 支持文件预览（文本、图片、PDF等）
10. THE File_Service SHALL 使用Vue 3 + TypeScript + Element Plus构建前端界面

### 需求 16: PageIndex可视化界面

**用户故事:** 作为用户，我希望能够可视化查看文档的结构化索引，以便快速理解文档结构和进行精准搜索。

#### 验收标准

1. THE File_Service SHALL 提供PageIndex可视化界面
2. WHEN 用户选择已建立PageIndex的文档 THEN THE File_Service SHALL 显示文档的层次结构树
3. THE File_Service SHALL 使用树形组件展示章节、标题、段落等结构
4. WHEN 用户点击树节点 THEN THE File_Service SHALL 显示该节点的详细内容和元数据
5. THE File_Service SHALL 在树节点上显示语义标签
6. THE File_Service SHALL 提供PageIndex搜索功能（按章节路径、语义标签、内容搜索）
7. WHEN 用户搜索时 THEN THE File_Service SHALL 高亮匹配的树节点
8. THE File_Service SHALL 支持展开/折叠所有节点
9. THE File_Service SHALL 显示文档结构统计信息（章节数、段落数等）
10. THE File_Service SHALL 支持导出文档结构为JSON或Markdown格式

### 需求 17: 知识库集成搜索界面

**用户故事:** 作为用户，我希望能够在统一的界面中搜索所有文件和PageIndex内容，以便快速找到需要的信息。

#### 验收标准

1. THE File_Service SHALL 提供统一的搜索界面
2. THE File_Service SHALL 支持以下搜索模式：文件名搜索、全文搜索、PageIndex结构搜索
3. WHEN 用户输入搜索关键词 THEN THE File_Service SHALL 同时搜索文件元数据和PageIndex内容
4. THE File_Service SHALL 按相关性排序搜索结果
5. THE File_Service SHALL 在搜索结果中高亮关键词
6. THE File_Service SHALL 显示搜索结果的来源（文件名、章节路径）
7. THE File_Service SHALL 支持搜索过滤（按用户、主题、文件类型、时间范围）
8. THE File_Service SHALL 提供搜索历史记录
9. WHEN 用户点击搜索结果 THEN THE File_Service SHALL 跳转到对应的文件或章节
10. THE File_Service SHALL 显示搜索耗时和结果数量

### 需求 18: 配置管理

**用户故事:** 作为系统管理员，我希望能够通过配置文件管理文件服务的行为，以便适应不同的部署环境。

#### 验收标准

1. THE File_Service SHALL 支持通过环境变量配置所有参数
2. THE File_Service SHALL 提供默认配置值
3. THE File_Service SHALL 在启动时验证配置的有效性
4. WHEN 配置无效时 THEN THE File_Service SHALL 拒绝启动并输出错误信息
5. THE File_Service SHALL 支持配置以下参数：端口、数据库连接、存储路径、最大文件大小、日志级别、是否启用PageIndex功能
