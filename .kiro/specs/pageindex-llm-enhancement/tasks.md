# PageIndex LLM 增强功能任务分解

> 功能名称：pageindex-llm-enhancement  
> 创建日期：2026-02-24  
> 状态：任务规划阶段

## 任务概述

本文档将 PageIndex LLM 增强功能分解为可执行的开发任务。任务按照依赖关系和优先级组织，分为三个阶段：

- **阶段一（基础）**：数据库迁移、配置接入、chunk_id 关联修复
- **阶段二（核心）**：LLM 增强器实现、异步触发机制、管理 API
- **阶段三（优化）**：搜索 SQL 增强、摘要向量化、效果评估

## 任务列表

### 阶段一：基础修复（前置条件）

- [ ] 1. 数据库迁移脚本
  - [ ] 1.1 创建迁移脚本文件
    - 创建 `packages/knowledge-service/migrations/005_pageindex_llm_enhancement.sql`
    - 添加 7 个新字段到 page_index_entries 表
    - 创建 5 个索引（摘要全文、实体、未处理、主题、向量）
    - 添加字段注释
    - 确保所有 DDL 使用 IF NOT EXISTS（幂等）
    - _需求：6.1, 6.2_
  - [ ] 1.2 创建回滚脚本
    - 创建 `packages/knowledge-service/migrations/005_pageindex_llm_enhancement_down.sql`
    - 删除所有新增索引
    - 删除所有新增字段
    - _需求：6.3_
  - [ ] 1.3 测试迁移脚本
    - 在测试数据库执行迁移
    - 验证字段和索引创建成功
    - 测试幂等性（重复执行无报错）
    - 测试回滚脚本
    - _需求：6.3_

- [ ] 2. 配置项接入
  - [ ] 2.1 添加环境变量配置
    - 在 `.env.example` 中添加 PAGEINDEX\_\* 配置项
    - 添加配置说明注释
    - _需求：NFR-7_
  - [ ] 2.2 更新配置文件
    - 修改 `packages/knowledge-service/src/config/index.ts`
    - 添加 6 个配置项的解析和默认值
    - 导出配置常量
    - _需求：NFR-7_
  - [ ] 2.3 验证配置加载
    - 编写配置加载测试
    - 验证默认值正确
    - 验证环境变量覆盖
    - _需求：NFR-7_

- [ ] 3. 修复 chunk_id 关联逻辑
  - [ ] 3.1 分析现有关联逻辑
    - 阅读 `packages/knowledge-service/src/core/pageindex-builder.ts`
    - 定位 chunk_id 关联代码（第 237 行附近）
    - 理解现有数据结构
    - _需求：NFR-6_
  - [ ] 3.2 实现关联修复
    - 修改 PageIndexBuilder.build() 方法
    - 接收 chunkIdMap 参数（内容哈希 → chunk UUID）
    - 实现三级匹配策略：精确匹配 → 内容包含 → sectionPath 匹配
    - _需求：NFR-6_
  - [ ] 3.3 更新 document-service 调用
    - 修改 `packages/knowledge-service/src/core/document-service.ts`
    - 在保存 PageIndex 时传入 chunkIdMap
    - _需求：NFR-6_
  - [ ] 3.4 验证关联修复
    - 上传测试文档
    - 验证 chunk_id 非空率 > 80%
    - _验收：7.3_

### 阶段二：LLM 语义增强（核心）

- [ ] 4. 实现 LLMPageIndexEnhancer 核心类
  - [ ] 4.1 创建类文件和基础结构
    - 创建 `packages/knowledge-service/src/core/llm-pageindex-enhancer.ts`
    - 定义 LLMEnhancedData 接口
    - 定义 EnhancerOptions 接口
    - 创建 LLMPageIndexEnhancer 类骨架
    - 初始化依赖（LLM、EmbeddingService、Repository、Logger）
    - _需求：FR-1, FR-2, FR-3, FR-4_
  - [ ] 4.2 实现 getPendingEntries 方法
    - 查询 llm_processed=false 的条目
    - 按 document_id 过滤
    - 按 created_at 排序
    - _需求：FR-7_
  - [ ] 4.3 实现 buildBatchPrompt 方法
    - 构造批量提取 Prompt
    - 包含 DSL 规范说明
    - 包含节点映射规则
    - 包含示例
    - 限制内容长度（500 字/条目）
    - _需求：FR-1, FR-2, FR-3, FR-4_
  - [ ] 4.4 实现 parseLLMResponse 方法
    - 清理代码块标记
    - 解析 JSON
    - 容错处理（数组长度不匹配、字段缺失）
    - 返回 LLMEnhancedData 数组
    - _需求：NFR-5_
  - [ ] 4.5 实现 processBatch 方法
    - 调用 buildBatchPrompt
    - 调用 LLM（带重试）
    - 调用 parseLLMResponse
    - 指数退避重试（最多 3 次）
    - 记录详细日志
    - _需求：FR-6, NFR-5_
  - [ ] 4.6 实现 applyEnhancements 方法
    - 遍历增强数据
    - 调用 EmbeddingService 向量化摘要
    - 调用 Repository 更新数据库
    - 向量化失败不影响文本字段更新
    - 单条目失败不影响其他条目
    - _需求：FR-9, NFR-5_
  - [ ] 4.7 实现 enhanceDocument 方法
    - 查询待处理条目
    - 分批处理（8 条/批）
    - 批次间延迟（500ms）
    - 批次失败不影响其他批次
    - 记录完整流程日志
    - _需求：FR-5, FR-6_
  - [ ] 4.8 实现辅助方法
    - createBatches：创建批次
    - delay：延迟函数
    - checkLLMAvailability：检查 LLM 可用性
    - _需求：NFR-4_

- [ ] 5. 扩展 PageIndexRepository
  - [ ] 5.1 实现 findPendingEntries 方法
    - 查询待处理条目
    - 使用部分索引加速
    - _需求：FR-7_
  - [ ] 5.2 实现 updateEnhancement 方法
    - 更新 7 个增强字段
    - 设置 llm_processed=true
    - 设置 llm_processed_at
    - 设置 llm_model
    - _需求：FR-1, FR-2, FR-3, FR-4_
  - [ ] 5.3 实现 getEnhancementProgress 方法
    - 统计总数、已处理、待处理、失败数
    - 支持按 datasetId 过滤
    - _需求：FR-11_
  - [ ] 5.4 实现 findPendingDocuments 方法
    - 查询有待处理条目的文档
    - 支持按 datasetId 过滤
    - 支持限制数量
    - _需求：FR-10_

- [ ] 6. 集成到 DocumentService
  - [ ] 6.1 修改 processDocument 方法
    - 在 PageIndex 基础构建后添加异步触发
    - 使用 setImmediate 异步执行
    - 检查 PAGEINDEX_LLM_ENHANCE_ENABLED 配置
    - _需求：FR-5_
  - [ ] 6.2 实现 schedulePageIndexEnhancement 方法
    - 创建 LLMPageIndexEnhancer 实例
    - 调用 enhanceDocument
    - 捕获错误并记录日志
    - 不阻塞主流程
    - _需求：FR-5_
  - [ ] 6.3 验证异步触发
    - 上传测试文档
    - 验证文档立即可搜索
    - 验证后台增强任务执行
    - 验证增强完成后 llm_processed=true
    - _验收：7.1, 7.2_

- [ ] 7. 实现管理 API
  - [ ] 7.1 创建管理路由文件
    - 创建 `packages/knowledge-service/src/routes/admin.ts`（如不存在）
    - 设置路由前缀 `/api/admin`
    - _需求：FR-10, FR-11_
  - [ ] 7.2 实现手动触发增强 API
    - POST /api/admin/pageindex/enhance
    - 接收 datasetId、documentId、force 参数
    - 查询待处理文档
    - 异步调度增强任务
    - 返回任务 ID 和预估时间
    - _需求：FR-10_
  - [ ] 7.3 实现增强进度查询 API
    - GET /api/admin/pageindex/enhance/status
    - 接收 datasetId 查询参数
    - 调用 Repository.getEnhancementProgress
    - 计算处理速率和预估时间
    - 返回进度统计
    - _需求：FR-11_
  - [ ] 7.4 添加 API 文档
    - 在 docs 目录创建 API 文档
    - 说明请求参数和响应格式
    - 提供示例
    - _需求：文档完整性_

- [ ] 8. 实现日志记录
  - [ ] 8.1 添加关键日志点
    - 增强任务开始/完成
    - 批次处理开始/完成
    - LLM 调用/响应
    - 向量化成功/失败
    - 数据库更新成功/失败
    - _需求：FR-12, NFR-9_
  - [ ] 8.2 实现日志格式化
    - 包含时间戳
    - 包含模块名
    - 包含上下文信息（documentId、batchIndex 等）
    - 使用统一的 KnowledgeLogger
    - _需求：FR-12_
  - [ ] 8.3 配置日志级别
    - debug：详细步骤
    - info：正常流程
    - warn：降级、重试
    - error：失败
    - _需求：FR-12_

### 阶段三：搜索优化（效果提升）

- [ ] 9. 更新 SearchService
  - [ ] 9.1 修改 pageIndexSearch 方法
    - 修改 `packages/knowledge-service/src/core/search-service.ts`
    - 添加摘要全文搜索（summary_rank，权重 0.3）
    - 添加实体精确匹配（entity_boost=3.0）
    - 更新综合得分计算公式
    - 返回新增字段（llm_summary、entities、topic_category）
    - _需求：FR-8_
  - [ ] 9.2 验证搜索 SQL 性能
    - 使用 EXPLAIN ANALYZE 分析查询计划
    - 验证索引使用情况
    - 验证搜索响应时间 < 500ms（P95）
    - _验收：7.5, NFR-3_
  - [ ] 9.3 测试搜索功能
    - 测试语义标签匹配
    - 测试实体精确匹配
    - 测试摘要全文搜索
    - 测试综合排序
    - _验收：7.1_

- [ ] 10. 实现摘要向量化（可选）
  - [ ] 10.1 在 applyEnhancements 中添加向量化
    - 检查摘要长度 > 10
    - 调用 EmbeddingService.embed
    - 写入 summary_embedding 字段
    - 向量化失败不影响文本字段
    - _需求：FR-9_
  - [ ] 10.2 实现摘要向量搜索（可选）
    - 创建 pageIndexSummaryVectorSearch 方法
    - 使用 cosine_similarity 计算相似度
    - 只查询 llm_processed=true 的条目
    - _需求：FR-9_
  - [ ] 10.3 集成到混合搜索（可选）
    - 在 hybridSearch 中添加第四路召回
    - 权重分配：PageIndex 结构 20% + 摘要向量 10%
    - _需求：FR-9_

- [ ] 11. 效果评估
  - [ ] 11.1 准备测试数据集
    - 选择 20-50 个测试查询
    - 标注相关文档
    - 覆盖不同查询类型
    - _验收：7.4_
  - [ ] 11.2 对比增强前后效果
    - 统计语义标签命中率
    - 统计 tag_boost 触发比例
    - 统计实体匹配命中率
    - 计算 MRR@10 指标
    - _验收：7.4_
  - [ ] 11.3 质量抽检
    - 随机抽取 20 条增强结果
    - 人工评估语义标签准确率
    - 人工评估摘要质量
    - 人工评估实体提取准确率
    - _验收：7.4_
  - [ ] 11.4 生成评估报告
    - 记录关键指标
    - 对比增强前后数据
    - 分析改进效果
    - 提出优化建议
    - _需求：文档完整性_

### 阶段四：测试与文档

- [ ] 12. 单元测试
  - [ ] 12.1 测试 LLMPageIndexEnhancer
    - 测试 buildBatchPrompt
    - 测试 parseLLMResponse（正常、容错、异常）
    - 测试 processBatch（成功、重试、失败）
    - 测试 enhanceDocument（完整流程、降级）
    - _需求：NFR-8_
  - [ ] 12.2 测试 PageIndexRepository
    - 测试 findPendingEntries
    - 测试 updateEnhancement
    - 测试 getEnhancementProgress
    - 测试 findPendingDocuments
    - _需求：NFR-8_
  - [ ] 12.3 测试 SearchService
    - 测试增强后的 pageIndexSearch
    - 测试语义标签匹配
    - 测试实体匹配
    - 测试摘要搜索
    - _需求：NFR-8_

- [ ] 13. 集成测试
  - [ ] 13.1 测试完整增强流程
    - 上传文档
    - 等待 PageIndex 基础构建
    - 触发 LLM 增强
    - 验证增强结果
    - 验证搜索功能
    - _验收：7.1, 7.2_
  - [ ] 13.2 测试历史数据补偿
    - 创建未增强的条目
    - 调用补偿 API
    - 验证增强结果
    - _验收：7.1_
  - [ ] 13.3 测试降级机制
    - 模拟 LLM 不可用
    - 验证文档入库不受影响
    - 验证保留基础标签
    - _验收：7.3_
  - [ ] 13.4 测试错误处理
    - 测试 LLM 超时
    - 测试 LLM 返回格式错误
    - 测试向量化失败
    - 测试数据库写入失败
    - _验收：7.3_

- [ ] 14. 性能测试
  - [ ] 14.1 测试文档入库性能
    - 对比增强前后入库耗时
    - 验证耗时增加 < 5%
    - _验收：7.2, NFR-1_
  - [ ] 14.2 测试增强处理性能
    - 测试单文档（100 页）增强耗时
    - 验证耗时 < 5 分钟
    - 测试批量增强吞吐量
    - _验收：7.2, NFR-2_
  - [ ] 14.3 测试搜索性能
    - 测试增强后搜索响应时间
    - 验证 P95 < 500ms
    - 使用 EXPLAIN ANALYZE 验证查询计划
    - _验收：7.5, NFR-3_

- [ ] 15. 文档编写
  - [ ] 15.1 更新数据库设计文档
    - 在 `docs/DATABASE_DESIGN_V2.md` 中添加新字段说明
    - 添加索引说明
    - 添加迁移脚本说明
    - _需求：文档完整性_
  - [ ] 15.2 创建功能使用文档
    - 在 `docs/20260224/` 目录创建使用指南
    - 说明功能特性
    - 说明配置方法
    - 说明管理 API 使用
    - 提供示例
    - _需求：文档完整性_
  - [ ] 15.3 创建故障排查指南
    - 记录常见问题和解决方案
    - 添加调试技巧
    - 添加日志分析方法
    - _需求：文档完整性_
  - [ ] 15.4 更新 API 文档
    - 记录新增的管理 API
    - 提供请求/响应示例
    - 说明错误码
    - _需求：文档完整性_

### 阶段五：部署与验收

- [ ] 16. 部署准备
  - [ ] 16.1 准备部署脚本
    - 创建数据库迁移脚本
    - 创建配置模板
    - 创建部署检查脚本
    - _需求：部署_
  - [ ] 16.2 准备回滚方案
    - 创建回滚脚本
    - 测试回滚流程
    - 记录回滚步骤
    - _需求：部署_
  - [ ] 16.3 准备监控告警
    - 配置关键指标监控
    - 配置告警规则
    - 测试告警通知
    - _需求：NFR-9_

- [ ] 17. 灰度发布
  - [ ] 17.1 阶段 1：数据库迁移
    - 执行迁移脚本
    - 验证字段和索引创建
    - 不启用增强功能
    - _需求：部署_
  - [ ] 17.2 阶段 2：小规模测试
    - 对少量文档启用增强
    - 观察处理效果
    - 收集性能数据
    - 验证搜索质量
    - _需求：部署_
  - [ ] 17.3 阶段 3：全量发布
    - 启用自动增强
    - 批量补偿历史数据
    - 持续监控指标
    - _需求：部署_

- [ ] 18. 最终验收
  - [ ] 18.1 功能验收
    - 验证所有功能需求
    - 验证所有非功能需求
    - 验证所有验收标准
    - _验收：第 7 节_
  - [ ] 18.2 性能验收
    - 验证文档入库性能
    - 验证增强处理性能
    - 验证搜索性能
    - _验收：第 7 节_
  - [ ] 18.3 质量验收
    - 验证语义标签质量
    - 验证摘要质量
    - 验证实体提取质量
    - 验证搜索质量提升
    - _验收：第 7 节_
  - [ ] 18.4 文档验收
    - 验证所有文档完整
    - 验证文档准确性
    - 验证示例可用性
    - _验收：第 7 节_

## 任务依赖关系

```
阶段一（基础）
├─ 任务 1（数据库迁移）─┐
├─ 任务 2（配置接入）───┤
└─ 任务 3（chunk_id 修复）─┘
                          │
                          ▼
阶段二（核心）            │
├─ 任务 4（LLMPageIndexEnhancer）◄─┘
├─ 任务 5（PageIndexRepository）
├─ 任务 6（DocumentService 集成）
├─ 任务 7（管理 API）
└─ 任务 8（日志记录）
                          │
                          ▼
阶段三（优化）            │
├─ 任务 9（SearchService）◄─┘
├─ 任务 10（摘要向量化）
└─ 任务 11（效果评估）
                          │
                          ▼
阶段四（测试）            │
├─ 任务 12（单元测试）◄───┘
├─ 任务 13（集成测试）
├─ 任务 14（性能测试）
└─ 任务 15（文档编写）
                          │
                          ▼
阶段五（部署）            │
├─ 任务 16（部署准备）◄───┘
├─ 任务 17（灰度发布）
└─ 任务 18（最终验收）
```

## 优先级说明

### P0（高优先级）- 必须完成

- 任务 1：数据库迁移脚本
- 任务 2：配置项接入
- 任务 4：LLMPageIndexEnhancer 核心实现
- 任务 5：PageIndexRepository 扩展
- 任务 6：DocumentService 集成
- 任务 7：管理 API
- 任务 9：SearchService 更新

### P1（中优先级）- 建议完成

- 任务 3：chunk_id 关联修复
- 任务 8：日志记录
- 任务 11：效果评估
- 任务 12：单元测试
- 任务 13：集成测试
- 任务 15：文档编写

### P2（低优先级）- 可选完成

- 任务 10：摘要向量化
- 任务 14：性能测试

## 预估工作量

| 阶段     | 任务数 | 预估工时    | 说明            |
| -------- | ------ | ----------- | --------------- |
| 阶段一   | 3      | 8 小时      | 基础准备工作    |
| 阶段二   | 5      | 24 小时     | 核心功能开发    |
| 阶段三   | 3      | 12 小时     | 搜索优化和评估  |
| 阶段四   | 4      | 16 小时     | 测试和文档      |
| 阶段五   | 3      | 8 小时      | 部署和验收      |
| **总计** | **18** | **68 小时** | 约 8.5 个工作日 |

## 里程碑

| 里程碑       | 完成标志                 | 预计时间 |
| ------------ | ------------------------ | -------- |
| M1：基础完成 | 数据库迁移、配置接入完成 | Day 1    |
| M2：核心完成 | LLM 增强器实现并集成     | Day 4    |
| M3：优化完成 | 搜索增强、效果评估完成   | Day 6    |
| M4：测试完成 | 所有测试通过             | Day 8    |
| M5：发布完成 | 灰度发布、最终验收       | Day 9    |

## 风险与应对

| 风险           | 概率 | 影响 | 应对措施               |
| -------------- | ---- | ---- | ---------------------- |
| LLM API 不稳定 | 中   | 高   | 完善重试和降级机制     |
| 向量维度不匹配 | 低   | 中   | 迁移前确认嵌入模型维度 |
| 性能不达标     | 中   | 中   | 优化批次大小和并发数   |
| 测试覆盖不足   | 低   | 中   | 优先完成核心功能测试   |

## 注意事项

1. **任务顺序**：严格按照依赖关系执行任务
2. **增量开发**：每个任务完成后立即测试
3. **日志记录**：所有核心功能必须包含详细日志
4. **错误处理**：所有异步操作必须包含 try-catch
5. **类型安全**：所有函数必须有完整的 TypeScript 类型定义
6. **代码注释**：关键逻辑必须有中文注释说明
7. **测试覆盖**：核心功能必须有单元测试覆盖

---

**文档版本**：v1.0  
**最后更新**：2026-02-24  
**状态**：待执行
