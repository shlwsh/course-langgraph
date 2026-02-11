# 需求文档 - 文档结构化处理与精准检索系统

## 引言

本文档定义了基于 LLM 的文档结构化处理和 pageindex 精准检索系统的功能需求。该系统旨在将现有的文档处理流程从简单的 OCR 文本提取升级为智能化的结构化处理，并通过 pageindex 机制实现精准的页面级检索，将检索精度提升至 95% 以上。

### 系统背景

当前知识库系统已具备以下能力：
- 文档上传与存储（支持 PDF、图片等格式）
- OCR 文本提取（基于 Tesseract）
- 向量嵌入与检索（基于 LanceDB）
- 基础的文档分块与索引

### 核心问题

现有系统存在以下不足：
1. OCR 提取的文本缺乏结构化信息（标题、段落、列表等）
2. 文档分块策略简单，未考虑语义完整性
3. 缺少页面级索引，无法精准定位信息来源
4. 检索结果缺少页面引用，用户难以验证信息
5. 检索精度不足，存在语义漂移问题

### 解决方案

通过引入 LLM 进行文档结构化处理和智能分片，结合 pageindex 机制，实现：
1. 结构化 Markdown 输出（保留文档层次结构）
2. 语义感知的智能分片（保持上下文完整性）
3. 页面级精准索引（支持快速定位）
4. 混合检索策略（向量 + pageindex + LLM）
5. 带页面引用的答案生成（可验证性）

## 术语表

- **System**: 文档结构化处理与检索系统
- **LLM**: 大语言模型（Large Language Model），用于文档理解和结构化
- **OCR_Engine**: 光学字符识别引擎（Tesseract）
- **PageIndex**: 页面索引机制，记录内容与页面的映射关系
- **Vector_Store**: 向量存储服务（LanceDB）
- **Structured_Document**: 结构化文档，包含标题、段落、列表等语义信息的 Markdown 格式文档
- **Semantic_Chunk**: 语义分片，保持语义完整性的文档片段
- **Page_Reference**: 页面引用，指向原始文档特定页面的索引信息
- **Hybrid_Search**: 混合检索，结合向量相似度、关键词匹配和 pageindex 的检索策略
- **Embedding_Service**: 向量嵌入服务，使用 Ollama 的 bge-m3 模型
- **Reranker**: 重排序模型，使用 Ollama 的 bge-reranker-v2-m3 模型

## 需求

### 需求 1: 文档预处理与页面索引

**用户故事**: 作为系统管理员，我希望在 OCR 提取后自动建立页面索引，以便后续能够精准定位信息来源。

#### 验收标准

1. WHEN OCR_Engine 完成文本提取 THEN THE System SHALL 为每个页面创建唯一的 pageindex 记录
2. WHEN 创建 pageindex 记录 THEN THE System SHALL 存储页面编号、页面内容哈希和原始文本
3. WHEN 页面内容超过 4096 个字符 THEN THE System SHALL 将页面内容分段存储并保持页面引用
4. THE System SHALL 在数据库中维护 pageindex 表，包含字段：document_id、page_number、content_hash、raw_text、created_at
5. WHEN 文档处理失败 THEN THE System SHALL 保留已创建的 pageindex 记录以支持部分恢复

### 需求 2: LLM 文档结构化处理

**用户故事**: 作为开发者，我希望使用 LLM 将 OCR 提取的原始文本转换为结构化的 Markdown 格式，以便保留文档的语义层次结构。

#### 验收标准

1. WHEN 接收到 OCR 原始文本 THEN THE System SHALL 调用 LLM 进行结构化分析
2. THE System SHALL 识别并标记文档中的标题（H1-H6）、段落、列表、表格和代码块
3. WHEN 生成结构化 Markdown THEN THE System SHALL 保留原始文本的语义关系和层次结构
4. THE System SHALL 在 Markdown 中嵌入 pageindex 引用标记（格式：`[page:N]`）
5. WHEN LLM 处理超时（超过 90 秒）THEN THE System SHALL 降级为基础文本分段处理
6. THE System SHALL 将结构化 Markdown 保存为 content.md 文件到文档存储路径
7. WHEN 文档包含表格 THEN THE System SHALL 使用 Markdown 表格语法保留表格结构
8. WHEN 文档包含多级列表 THEN THE System SHALL 保留列表的嵌套层次关系

### 需求 3: 语义感知的智能分片

**用户故事**: 作为系统架构师，我希望基于 LLM 的语义理解进行文档分片，以便每个分片保持语义完整性和上下文连贯性。

#### 验收标准

1. WHEN 对结构化 Markdown 进行分片 THEN THE System SHALL 使用 LLM 识别语义边界
2. THE System SHALL 确保每个分片包含完整的语义单元（完整段落、完整列表项或完整表格）
3. WHEN 分片大小超过配置的 chunk_size THEN THE System SHALL 在语义边界处分割而非强制截断
4. THE System SHALL 为每个分片保留其所属的 pageindex 引用列表
5. WHEN 分片跨越多个页面 THEN THE System SHALL 记录所有相关的页面编号
6. THE System SHALL 在分片元数据中存储：chunk_type、semantic_tags、page_references、parent_section
7. WHEN 分片包含标题 THEN THE System SHALL 在元数据中记录标题层级和标题文本
8. THE System SHALL 为相邻分片保留重叠区域（overlap_size），以保持上下文连续性

### 需求 4: 向量嵌入与存储

**用户故事**: 作为开发者，我希望为每个语义分片生成向量嵌入并存储到 LanceDB，以便支持向量相似度检索。

#### 验收标准

1. WHEN 语义分片完成 THEN THE System SHALL 调用 Embedding_Service 生成向量嵌入
2. THE System SHALL 使用 Ollama 的 bge-m3:f16 模型生成 1024 维向量
3. WHEN 批量生成嵌入 THEN THE System SHALL 每批处理 10 个分片以避免超时
4. THE System SHALL 将向量嵌入存储到 Vector_Store 并关联 chunk_id
5. WHEN 嵌入生成失败 THEN THE System SHALL 记录错误并重试最多 3 次
6. THE System SHALL 在向量记录中存储：chunk_id、embedding、model_name、created_at
7. WHEN 重试 3 次后仍失败 THEN THE System SHALL 标记该分片为 embedding_failed 状态

### 需求 5: PageIndex 索引构建

**用户故事**: 作为系统管理员，我希望基于结构化 Markdown 构建 pageindex 索引，以便支持快速的页面级检索。

#### 验收标准

1. WHEN 结构化 Markdown 生成完成 THEN THE System SHALL 解析文档结构并创建 pageindex 条目
2. THE System SHALL 为每个标题、段落和列表项创建独立的 pageindex 条目
3. WHEN 创建 pageindex 条目 THEN THE System SHALL 记录 section_path（章节路径数组）
4. THE System SHALL 在 pageindex 条目中存储：document_id、section_path、content、structure_type、semantic_tags、page_references
5. WHEN 内容包含 pageindex 引用标记 THEN THE System SHALL 提取页面编号并存储到 page_references 数组
6. THE System SHALL 为 pageindex 条目生成语义标签（semantic_tags）以支持标签检索
7. WHEN pageindex 条目超过 1000 个 THEN THE System SHALL 使用批量插入以提升性能

### 需求 6: 混合检索策略

**用户故事**: 作为用户，我希望系统使用混合检索策略，以便获得更精准和全面的检索结果。

#### 验收标准

1. WHEN 接收到检索查询 THEN THE System SHALL 并行执行向量检索、关键词检索和 pageindex 检索
2. THE System SHALL 使用 Embedding_Service 将查询转换为向量并在 Vector_Store 中检索
3. THE System SHALL 在 pageindex 表中使用全文检索查找相关条目
4. THE System SHALL 使用 Reranker 模型对初步检索结果进行重排序
5. WHEN 合并检索结果 THEN THE System SHALL 根据配置的权重计算综合得分
6. THE System SHALL 支持配置检索权重：vector_weight、keyword_weight、pageindex_weight
7. WHEN 检索结果少于 5 条 THEN THE System SHALL 降低相似度阈值并重新检索
8. THE System SHALL 在检索结果中包含 page_references 以支持页面定位

### 需求 7: LLM 答案生成与页面引用

**用户故事**: 作为用户，我希望系统基于检索结果生成带页面引用的答案，以便我能够验证信息来源。

#### 验收标准

1. WHEN 检索完成 THEN THE System SHALL 将 top-K 结果传递给 LLM 生成答案
2. THE System SHALL 在 LLM 提示词中包含检索结果的内容和 page_references
3. WHEN LLM 生成答案 THEN THE System SHALL 在答案中嵌入页面引用标记（格式：`[来源: 文档名, 第N页]`）
4. THE System SHALL 确保每个关键信息点都有对应的页面引用
5. WHEN 多个检索结果来自同一页面 THEN THE System SHALL 合并页面引用避免重复
6. THE System SHALL 在答案末尾附加完整的引用列表
7. WHEN LLM 生成超时（超过 30 秒）THEN THE System SHALL 返回检索结果摘要而非完整答案
8. THE System SHALL 支持流式输出答案以提升用户体验

### 需求 8: 性能优化与并发处理

**用户故事**: 作为系统架构师，我希望系统支持高并发处理和性能优化，以便满足生产环境的性能要求。

#### 验收标准

1. THE System SHALL 支持并发处理多个文档，每个文档独立处理
2. WHEN 系统负载超过 80% THEN THE System SHALL 限制新文档的接收并返回 429 状态码
3. THE System SHALL 使用批量操作处理数据库插入和向量嵌入
4. WHEN 批量操作失败 THEN THE System SHALL 降级为逐条处理并记录失败项
5. THE System SHALL 实现超时控制：OCR 120秒、LLM 结构化 90秒、嵌入生成 60秒、检索 10秒
6. THE System SHALL 使用连接池管理数据库连接，最大连接数 20
7. WHEN 检索请求 THEN THE System SHALL 在 200ms 内返回首字响应
8. THE System SHALL 在 2 秒内完成完整的检索和答案生成流程

### 需求 9: 错误处理与降级策略

**用户故事**: 作为系统管理员，我希望系统具备完善的错误处理和降级策略，以便在部分服务失败时仍能提供基础功能。

#### 验收标准

1. WHEN LLM 结构化处理失败 THEN THE System SHALL 降级为基础文本分段处理
2. WHEN 向量嵌入生成失败 THEN THE System SHALL 继续处理并标记文档为 partial_indexed 状态
3. WHEN pageindex 创建失败 THEN THE System SHALL 记录错误但不中断文档处理流程
4. WHEN 检索服务部分失败 THEN THE System SHALL 使用可用的检索结果继续处理
5. THE System SHALL 记录所有错误到日志系统并包含上下文信息
6. WHEN 发生错误 THEN THE System SHALL 通过进度管理器发送错误通知
7. THE System SHALL 支持失败文档的重新处理功能
8. WHEN 重新处理文档 THEN THE System SHALL 跳过已成功的处理步骤

### 需求 10: 监控与可观测性

**用户故事**: 作为运维人员，我希望系统提供完善的监控和日志记录，以便快速定位和解决问题。

#### 验收标准

1. THE System SHALL 记录每个处理阶段的耗时和状态
2. WHEN 处理文档 THEN THE System SHALL 通过进度管理器实时发送进度更新
3. THE System SHALL 记录关键指标：处理耗时、分片数量、向量维度、检索精度
4. THE System SHALL 使用结构化日志格式（JSON）记录所有操作
5. WHEN 检索完成 THEN THE System SHALL 记录检索模式、结果数量和响应时间
6. THE System SHALL 支持按 document_id 和 dataset_id 过滤日志
7. THE System SHALL 在日志中包含 correlation_id 以追踪完整的处理链路
8. WHEN 性能指标异常 THEN THE System SHALL 记录警告日志

### 需求 11: 配置管理与灵活性

**用户故事**: 作为系统管理员，我希望系统支持灵活的配置管理，以便根据不同场景调整处理策略。

#### 验收标准

1. THE System SHALL 支持通过环境变量配置 LLM 服务地址和模型名称
2. THE System SHALL 支持配置文档分片参数：chunk_size、chunk_overlap、max_chunk_size
3. THE System SHALL 支持配置检索权重：vector_weight、keyword_weight、pageindex_weight
4. THE System SHALL 支持配置超时时间：ocr_timeout、llm_timeout、embedding_timeout、search_timeout
5. THE System SHALL 支持配置批处理大小：batch_size、max_concurrent_documents
6. THE System SHALL 支持配置降级策略开关：enable_fallback、fallback_to_basic_chunking
7. WHEN 配置更新 THEN THE System SHALL 在下次处理时应用新配置而无需重启
8. THE System SHALL 验证配置参数的有效性并在启动时报告配置错误

### 需求 12: 数据完整性与一致性

**用户故事**: 作为数据库管理员，我希望系统确保数据的完整性和一致性，以便数据可靠且可追溯。

#### 验收标准

1. THE System SHALL 使用事务确保文档、分片和向量记录的原子性创建
2. WHEN 创建 pageindex 条目 THEN THE System SHALL 验证 document_id 和 page_number 的有效性
3. THE System SHALL 为每个分片计算 content_hash 以检测内容变更
4. WHEN 文档重新处理 THEN THE System SHALL 删除旧的分片和向量记录
5. THE System SHALL 维护外键约束：chunks.document_id → documents.id
6. THE System SHALL 维护外键约束：pageindex.document_id → documents.id
7. WHEN 删除文档 THEN THE System SHALL 级联删除相关的分片、向量和 pageindex 记录
8. THE System SHALL 定期验证数据一致性并生成验证报告

### 需求 13: 实时日志与前端反馈

**用户故事**: 作为用户，我希望在文档处理过程中能够实时看到详细的日志输出和处理进度，以便了解处理状态和及时发现问题。

#### 验收标准

1. THE System SHALL 通过 WebSocket 实时推送处理日志到前端界面
2. WHEN 处理阶段变更 THEN THE System SHALL 在 100ms 内发送进度更新事件
3. THE System SHALL 在日志中包含：时间戳、阶段名称、状态、详细消息、元数据
4. THE System SHALL 支持日志级别过滤：debug、info、warn、error
5. WHEN 发生错误 THEN THE System SHALL 在前端显示错误详情和建议的解决方案
6. THE System SHALL 在前端显示处理进度条，包含：当前阶段、完成百分比、预计剩余时间
7. THE System SHALL 保存完整的处理日志到数据库，保留期限 30 天
8. WHEN 用户刷新页面 THEN THE System SHALL 恢复当前文档的处理进度显示

### 需求 14: 自动化处理结果验证

**用户故事**: 作为系统管理员，我希望系统自动验证文档处理结果的完整性和正确性，以便确保处理质量符合要求。

#### 验收标准

1. WHEN 文档处理完成 THEN THE System SHALL 自动执行验证流程
2. THE System SHALL 验证 Markdown 文件是否成功生成且内容长度大于原始文本的 50%
3. THE System SHALL 验证分片数量是否在合理范围内（原始文本长度 / chunk_size 的 0.8-1.5 倍）
4. THE System SHALL 验证每个分片是否包含有效的 page_references
5. THE System SHALL 验证向量嵌入是否全部生成成功（embedding_count == chunk_count）
6. THE System SHALL 验证 pageindex 条目数量是否大于 0
7. THE System SHALL 验证数据库记录的一致性：document → chunks → embeddings → pageindex
8. WHEN 任何验证项失败 THEN THE System SHALL 将文档状态设置为 verification_failed 并记录失败原因
9. WHEN 所有验证项通过 THEN THE System SHALL 将文档状态设置为 completed 并启用检索
10. THE System SHALL 生成验证报告并存储到数据库，包含：验证项、验证结果、验证时间

### 需求 15: 前端文档处理页面

**用户故事**: 作为用户，我希望有一个直观的文档处理页面，以便上传文档、查看处理进度和管理文档。

#### 验收标准

1. THE System SHALL 提供文档上传界面，支持拖拽上传和批量上传
2. THE System SHALL 在上传前验证文件类型和大小，并显示验证结果
3. WHEN 文档上传后 THEN THE System SHALL 显示实时处理进度和日志输出
4. THE System SHALL 显示文档列表，包含：文件名、状态、处理进度、创建时间、操作按钮
5. THE System SHALL 支持按状态过滤文档：全部、处理中、待审核、已完成、失败
6. THE System SHALL 支持搜索文档名称和按时间范围筛选
7. WHEN 点击文档 THEN THE System SHALL 显示文档详情，包含：元数据、处理日志、分片预览
8. THE System SHALL 支持文档操作：重新处理、删除、下载原始文件、下载 Markdown

### 需求 16: 前端检索页面增强

**用户故事**: 作为用户，我希望检索页面能够显示页面引用和结构化结果，以便快速定位信息来源。

#### 验收标准

1. THE System SHALL 在检索结果中显示页面引用标记（格式：`[第N页]`）
2. WHEN 点击页面引用 THEN THE System SHALL 跳转到原始文档的对应页面
3. THE System SHALL 显示检索结果的结构化信息：标题层级、所属章节、内容类型
4. THE System SHALL 支持按文档、按页面、按章节分组显示检索结果
5. THE System SHALL 高亮显示检索关键词在结果中的位置
6. THE System SHALL 显示检索模式：向量检索、关键词检索、pageindex 检索、混合检索
7. THE System SHALL 显示每个结果的相关性得分和得分构成（向量分、关键词分、pageindex 分）
8. THE System SHALL 支持调整检索权重并实时更新结果

### 需求 17: 前端验证结果展示页面

**用户故事**: 作为用户，我希望有一个专门的验证结果展示页面，以便查看文档处理的验证结果和检索精度测试。

#### 验收标准

1. THE System SHALL 提供文档列表，显示每个文档的验证状态：已验证、验证失败、待验证
2. WHEN 选择文档 THEN THE System SHALL 显示验证报告，包含：验证项、验证结果、失败原因
3. THE System SHALL 并排显示：原始文档预览、结构化 Markdown、分片列表
4. THE System SHALL 在 Markdown 预览中高亮显示 pageindex 引用标记
5. THE System SHALL 显示文档处理统计：总页数、分片数、向量数、pageindex 条目数、验证通过率
6. THE System SHALL 提供检索精度测试工具，输入测试查询并显示检索结果
7. WHEN 执行检索测试 THEN THE System SHALL 显示：检索结果、页面引用、相关性得分、响应时间
8. THE System SHALL 支持导出验证报告，包含：文档统计、验证结果、检索测试结果
9. WHEN 验证失败 THEN THE System SHALL 提供重新处理按钮以触发文档重新处理
