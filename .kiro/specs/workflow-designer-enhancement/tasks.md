# 实施计划: 工作流设计器优化增强

## 概述

本实施计划将工作流设计器优化增强功能分解为可执行的编码任务。所有任务按照依赖关系组织，确保每个任务都可以独立完成并集成到现有系统中。

## 任务列表

- [x] 1. 扩展 DSL 类型定义
  - 创建 `packages/web/src/types/workflow-dsl-enhanced.ts` 文件
  - 定义 BlockEnum 枚举，包含所有 Dify DSL 节点类型
  - 定义 CommonNodeType 接口，包含错误处理和嵌套信息字段
  - 定义 VarType 枚举和 Variable 接口
  - 定义 ErrorHandleTypeEnum 和 RetryConfig 接口
  - 定义各节点类型的配置接口（LLMNodeConfig, IfElseNodeConfig 等）
  - _需求: 1.1, 1.2, 1.4, 1.5_

- [x] 2. 实现 DSL 解析器
  - [x] 2.1 创建 DSL 解析器核心类
    - 创建 `packages/web/src/utils/workflow-dsl-parser-enhanced.ts` 文件
    - 实现 WorkflowDSLParser 类的 parse 方法
    - 实现节点转换逻辑（parseNodes）
    - 实现边转换逻辑（parseEdges）
    - 添加详细的中文日志记录
    - _需求: 1.7, 8.1_
  - [x] 2.2 实现预处理功能
    - 实现 preprocess 方法处理 Iteration 和 Loop 节点
    - 实现 createIterationStartNode 方法
    - 实现 createLoopStartNode 方法
    - 建立父子关系（parentId, isInIteration, iteration_id 等）
    - _需求: 1.8, 8.3, 8.4_
  - [x] 2.3 实现循环检测和移除
    - 集成 CycleDetector 检测循环边
    - 实现循环边的自动移除逻辑
    - 添加警告日志记录被移除的边
    - _需求: 8.2_

- [x] 3. 实现 DSL 序列化器
  - 创建 `packages/web/src/utils/workflow-dsl-serializer-enhanced.ts` 文件
  - 实现 WorkflowDSLSerializer 类的 serialize 方法
  - 过滤自动生成的子节点
  - 转换节点为 DSL 格式（保留嵌套信息）
  - 转换边为 DSL 格式
  - 添加详细的中文日志记录
  - _需求: 1.6_

- [x] 4. 实现循环检测系统
  - 创建 `packages/web/src/utils/cycle-detector.ts` 文件
  - 实现 CycleDetector 类
  - 实现 DFS 算法和颜色标记
  - 实现 buildAdjacencyList 方法
  - 返回所有循环路径
  - 添加详细的中文日志记录
  - _需求: 5.3, 6.3, 8.2_

- [x] 5. 实现连接验证系统
  - 创建 `packages/web/src/utils/connection-validator-enhanced.ts` 文件
  - 实现 ConnectionValidator 类的 validate 方法
  - 实现输出节点不能有出边的检查
  - 实现输入节点不能有入边的检查
  - 实现端口类型兼容性检查
  - 实现循环依赖检查
  - 实现 isTypeCompatible 方法
  - 添加详细的错误消息和建议
  - _需求: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_

- [x] 6. 实现变量引用解析器
  - 创建 `packages/web/src/utils/variable-reference-parser.ts` 文件
  - 实现 VariableReferenceParser 类
  - 实现 parse 方法解析 `{{#nodeId.variable#}}` 语法
  - 实现 replace 方法替换变量引用
  - 实现 ValueSelector 和 VariableReference 格式互转
  - 添加详细的中文日志记录
  - _需求: 1.3, 3.1, 3.2_

- [x] 7. 创建 Pinia Store - 工作流主状态
  - 创建 `packages/web/src/stores/workflow/index.ts` 文件
  - 定义 WorkflowState 接口
  - 实现 useWorkflowStore
  - 实现 state: nodes, edges, viewport, selectedNodeId, isRunning 等
  - 实现 actions: addNode, removeNode, updateNode, addEdge, removeEdge 等
  - 实现 getters: selectedNode, canSave 等
  - 使用 Immer 确保不可变更新
  - 添加详细的中文日志记录
  - _需求: 4.1, 4.2, 4.3_

- [x] 8. 创建 Pinia Store - 历史记录
  - 创建 `packages/web/src/stores/history/index.ts` 文件
  - 定义 HistoryState 和 HistorySnapshot 接口
  - 实现 useHistoryStore
  - 实现 saveSnapshot 方法（防抖 500ms）
  - 实现 undo 和 redo 方法
  - 实现深度相等检查避免重复快照
  - 限制历史记录数量为 50
  - 添加详细的中文日志记录
  - _需求: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_

- [x] 9. 创建 Pinia Store - 变量管理
  - 创建 `packages/web/src/stores/variable/index.ts` 文件
  - 定义 VariableState 接口
  - 实现 useVariableStore
  - 实现环境变量管理（environmentVariables）
  - 实现会话变量管理（conversationVariables）
  - 实现系统变量管理（systemVariables）
  - 实现变量查询和验证方法
  - 添加详细的中文日志记录
  - _需求: 3.3, 3.4, 3.5_

- [x] 10. 实现辅助线对齐系统
  - 创建 `packages/web/src/utils/helpline-manager.ts` 文件
  - 实现 HelpLineManager 类
  - 实现 calculateHelpLines 方法
  - 实现 checkHorizontalAlignment 方法（顶部、中心、底部对齐）
  - 实现 checkVerticalAlignment 方法（左边、中心、右边对齐）
  - 实现 getNodeRect 方法（处理入口节点偏移）
  - 设置对齐容差为 5px
  - 添加详细的中文日志记录
  - _需求: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7_

- [x] 11. 实现草稿管理系统
  - 创建 `packages/web/src/utils/draft-manager-enhanced.ts` 文件
  - 实现 DraftManager 类
  - 实现 saveDraft 方法（防抖 500ms）
  - 实现 loadDraft 方法（检查过期）
  - 实现 clearDraft 方法
  - 实现 cleanupExpiredDrafts 方法
  - 设置草稿过期时间为 24 小时
  - 添加详细的中文日志记录
  - _需求: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_

- [x] 12. 实现错误处理系统
  - 创建 `packages/web/src/utils/error-handler.ts` 文件
  - 实现 ErrorHandler 类
  - 实现 handleNodeError 方法处理四种错误策略
  - 实现 retryExecution 方法（指数退避）
  - 定义 ErrorHandlingConfig 和 ErrorHandlingResult 接口
  - 添加详细的中文日志记录
  - _需求: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8_

- [x] 13. 扩展节点配置组件 - LLM 节点
  - 创建 `packages/web/src/components/workflow-nodes/LLMNodeConfig.vue` 文件
  - 实现模型选择（provider, name, mode）
  - 实现完成参数配置（temperature, max_tokens 等）
  - 实现提示词模板编辑器（支持多角色）
  - 实现记忆配置
  - 实现上下文配置
  - 实现视觉配置
  - 集成变量选择器组件
  - 添加表单验证
  - _需求: 2.1_

- [x] 14. 扩展节点配置组件 - IfElse 节点
  - 创建 `packages/web/src/components/workflow-nodes/IfElseNodeConfig.vue` 文件
  - 实现逻辑运算符选择（and/or）
  - 实现条件列表编辑（可添加/删除）
  - 实现比较运算符选择
  - 实现变量选择器集成
  - 实现分支情况配置
  - 添加表单验证
  - _需求: 2.3_

- [x] 15. 扩展节点配置组件 - Iteration 节点
  - 创建 `packages/web/src/components/workflow-nodes/IterationNodeConfig.vue` 文件
  - 实现迭代器变量选择
  - 实现输出变量选择
  - 实现输出类型选择（string/array）
  - 实现并行执行配置
  - 实现错误处理模式选择
  - 添加表单验证
  - _需求: 2.7_

- [x] 16. 创建变量选择器组件
  - 创建 `packages/web/src/components/VariableSelector.vue` 文件
  - 实现变量树形结构显示
  - 实现变量搜索功能
  - 实现变量类型图标显示
  - 实现变量路径选择
  - 支持多选和单选模式
  - 集成 useVariableStore
  - 添加详细的中文日志记录
  - _需求: 3.6_

- [x] 17. 创建 WorkflowDesigner 集成指南文档（仅文档）
  - [x] 17.1 编写 Pinia Stores 集成指南
  - [x] 17.2 编写 DSL 解析器和序列化器集成指南
  - [x] 17.3 编写连接验证集成指南
  - [x] 17.4 编写辅助线系统集成指南
  - [x] 17.5 编写历史记录集成指南
  - [x] 17.6 编写草稿同步集成指南
  - **注意**: 此任务仅创建了集成指南文档，实际的 WorkflowDesigner 组件集成在任务 32 中完成

- [x] 18. 实现视口状态持久化
  - 更新 `packages/web/src/utils/mode-switcher.ts` 中的 saveViewport 和 getViewport
  - 在 WorkflowDesigner 中监听 viewport 变化
  - 实现防抖保存（500ms）
  - 在组件挂载时恢复视口状态
  - 为每个 skillId 独立保存状态
  - 添加详细的中文日志记录
  - _需求: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6_

- [x] 19. 实现键盘快捷键系统
  - 在 WorkflowDesigner 中实现 handleKeyDown 方法
  - 实现 Delete 键删除
  - 实现 Ctrl+Z 撤销
  - 实现 Ctrl+Y/Ctrl+Shift+Z 重做
  - 实现 Ctrl+C 复制
  - 实现 Ctrl+V 粘贴
  - 实现 Escape 取消操作
  - 在组件挂载时添加事件监听
  - 在组件卸载时移除事件监听
  - _需求: 15.1, 15.2, 15.3, 15.4, 15.5, 15.7, 15.8_

- [x] 20. 增强工作流验证器
  - 更新 `packages/web/src/utils/workflow-validator-enhanced.ts`
  - 实现节点配置完整性检查
  - 实现变量引用有效性检查
  - 实现孤立节点检测
  - 实现可达性分析
  - 为每种节点类型实现特定验证
  - 提供详细的错误消息和修复建议
  - 添加详细的中文日志记录
  - _需求: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_

- [x] 21. 实现工具函数
  - [x] 21.1 创建防抖和节流工具
    - 创建 `packages/web/src/utils/debounce.ts` 文件
    - 实现 debounce 函数
    - 实现 throttle 函数
    - 添加 TypeScript 类型定义
    - _需求: 性能优化_
  - [x] 21.2 创建深度比较工具
    - 创建 `packages/web/src/utils/deep-equal.ts` 文件
    - 实现 isEqual 函数（或使用 lodash.isequal）
    - 处理循环引用
    - _需求: 7.7_

- [x] 22. 更新节点类型注册
  - 更新 WorkflowDesigner 中的 nodeTypes 数组
  - 添加所有新节点类型（LLM, Agent, IfElse 等）
  - 为每种节点类型配置图标和颜色
  - 更新 nodeTypesConfig 映射
  - _需求: 2.1-2.12_

- [x] 23. 实现节点端口配置
  - 更新 getDefaultInputs 和 getDefaultOutputs 方法
  - 为每种节点类型定义正确的输入输出端口
  - 为 IfElse 节点添加 true/false 端口
  - 为 Iteration 节点添加特殊端口
  - _需求: 2.1-2.12_

- [x] 24. 添加日志系统
  - 创建 `packages/web/src/utils/workflow-logger.ts` 文件
  - 实现统一的日志接口
  - 实现日志级别过滤（debug, info, warn, error）
  - 实现日志格式化（包含时间戳、模块名）
  - 在所有核心模块中集成日志系统
  - _需求: 项目规则 - 日志规范_

- [x] 25. 优化性能
  - [x] 25.1 实现组件懒加载
    - 为节点配置组件实现动态导入
    - 创建 loadNodeConfig 工具函数
    - 更新 WorkflowDesigner 使用懒加载
    - _需求: 性能优化_
  - [x] 25.2 优化大型工作流渲染
    - 实现节点虚拟化（如果节点数量 > 100）
    - 使用 Vue 的 KeepAlive 缓存组件
    - 优化边的渲染性能
    - _需求: 性能优化_

- [x] 26. 添加错误边界
  - 创建 `packages/web/src/components/ErrorBoundary.vue` 组件
  - 捕获组件渲染错误
  - 显示友好的错误消息
  - 提供重试和重置选项
  - 记录错误日志
  - _需求: 错误处理_

- [x] 27. 更新类型定义文件
  - 更新 `packages/web/src/types/workflow.ts`
  - 确保与 workflow-dsl-enhanced.ts 兼容
  - 导出所有新类型
  - 添加 JSDoc 注释
  - _需求: 1.1, 1.2_

- [x] 28. 编写单元测试
  - [x] 28.1 测试 DSL 解析器
    - 测试基本节点解析
    - 测试边解析
    - 测试预处理功能
    - 测试错误处理
    - _需求: 测试策略_
  - [x] 28.2 测试循环检测器
    - 测试简单循环检测
    - 测试复杂循环检测
    - 测试无循环情况
    - _需求: 测试策略_
  - [x] 28.3 测试连接验证器
    - 测试类型兼容性
    - 测试循环依赖检测
    - 测试特殊节点规则
    - _需求: 测试策略_
  - [x] 28.4 测试变量引用解析器
    - 测试变量引用解析
    - 测试变量引用替换
    - 测试格式互转
    - _需求: 测试策略_

- [x] 29. 编写集成测试
  - 创建 `packages/web/tests/workflow-designer.spec.ts` 文件
  - 测试完整的工作流创建流程
  - 测试节点添加和连接
  - 测试撤销/重做功能
  - 测试保存和加载
  - 测试验证功能
  - _需求: 测试策略_

- [x] 30. 更新文档
  - 在 `docs/` 目录创建当前日期子文件夹
  - 创建工作流设计器使用指南
  - 创建 DSL 规范文档
  - 创建节点类型参考文档
  - 创建 API 文档
  - 所有文档使用中文编写
  - _需求: 项目规则 - 文档生成规则_

- [x] 31. 创建剩余节点配置组件
  - [x] 31.1 创建 Agent 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/AgentNodeConfig.vue`
    - 实现 Agent 策略选择（function_call, react）
    - 实现工具列表配置
    - 实现最大迭代次数配置
    - 实现模型配置
    - _需求: 2.2_
  - [x] 31.2 创建 Code 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/CodeNodeConfig.vue`
    - 实现语言选择（Python, JavaScript）
    - 实现代码编辑器
    - 实现输入变量配置
    - 实现输出结构定义
    - _需求: 2.4_
  - [x] 31.3 创建 HttpRequest 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/HttpRequestNodeConfig.vue`
    - 实现 HTTP 方法选择
    - 实现 URL 配置
    - 实现认证配置
    - 实现请求头和请求体配置
    - _需求: 2.5_
  - [x] 31.4 创建 KnowledgeRetrieval 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/KnowledgeRetrievalNodeConfig.vue`
    - 实现查询变量选择
    - 实现数据集选择
    - 实现检索模式配置
    - 实现重排序模型配置
    - _需求: 2.6_
  - [x] 31.5 创建 Loop 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/LoopNodeConfig.vue`
    - 实现循环条件配置
    - 实现最大迭代次数配置
    - _需求: 2.8_
  - [x] 31.6 创建 TemplateTransform 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/TemplateTransformNodeConfig.vue`
    - 实现模板编辑器
    - 实现变量选择
    - _需求: 2.9_
  - [x] 31.7 创建 VariableAssigner 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/VariableAssignerNodeConfig.vue`
    - 实现变量赋值列表配置
    - _需求: 2.10_
  - [x] 31.8 创建 ParameterExtractor 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/ParameterExtractorNodeConfig.vue`
    - 实现参数定义列表
    - 实现模型配置
    - _需求: 2.11_
  - [x] 31.9 创建 QuestionClassifier 节点配置组件
    - 创建 `packages/web/src/components/workflow-nodes/QuestionClassifierNodeConfig.vue`
    - 实现分类列表配置
    - 实现模型配置
    - _需求: 2.12_

- [x] 32. 实际集成 WorkflowDesigner 组件
  - [x] 32.1 查找并读取现有的 WorkflowDesigner 组件
    - 定位 WorkflowDesigner.vue 文件
    - 分析现有实现
  - [x] 32.2 集成 Pinia Stores
    - 导入并使用 useWorkflowStore, useHistoryStore, useVariableStore
    - 替换本地状态为 store 状态
  - [x] 32.3 集成 DSL 解析器和序列化器
    - 在 workflow prop watch 中使用 WorkflowDSLParser
    - 在 saveWorkflow 方法中使用 WorkflowDSLSerializer
  - [x] 32.4 集成连接验证
    - 在 onConnect 方法中使用 ConnectionValidator
  - [x] 32.5 集成辅助线系统
    - 在 handleNodeDrag 中使用 HelpLineManager
  - [x] 32.6 集成历史记录
    - 实现 undo 和 redo 功能
  - [x] 32.7 集成草稿同步
    - 实现自动保存草稿
  - [x] 32.8 集成视口持久化
    - 实现视口状态保存和恢复
  - [x] 32.9 集成键盘快捷键
    - 实现所有快捷键功能
  - [x] 32.10 集成节点配置组件
    - 动态加载节点配置组件
    - 在侧边面板显示配置表单

- [x] 33. 最终检查点
  - 运行所有测试确保通过
  - 检查所有日志记录是否完整
  - 检查所有错误消息是否使用中文
  - 检查代码风格是否符合项目规范
  - 验证所有需求是否已实现
  - 验证所有节点类型都可以在前端使用
  - 询问用户是否有问题或需要调整

- [ ] 34. 完善 E2E 测试覆盖
  - [ ] 34.1 测试所有节点类型的配置面板
    - 验证每种节点类型的配置面板能正确打开
    - 验证必填字段验证功能
    - 验证配置保存功能
    - _需求: 2.1-2.12_
  - [ ] 34.2 测试工作流完整生命周期
    - 测试创建新工作流
    - 测试添加多种节点类型
    - 测试节点连接和验证
    - 测试保存和加载工作流
    - 测试撤销/重做功能
    - _需求: 4.1-4.3, 7.1-7.8_
  - [ ] 34.3 测试变量系统
    - 测试变量选择器组件
    - 测试变量引用解析
    - 测试环境变量配置
    - _需求: 3.1-3.8_
  - [ ] 34.4 测试错误处理和验证
    - 测试循环依赖检测
    - 测试连接验证规则
    - 测试节点配置验证
    - 测试错误提示显示
    - _需求: 5.1-5.3, 6.1-6.8, 11.1-11.8_
  - [ ] 34.5 测试交互功能
    - 测试辅助线对齐
    - 测试键盘快捷键
    - 测试拖拽节点
    - 测试视口持久化
    - _需求: 14.1-14.7, 15.1-15.8, 13.1-13.6_

- [ ] 35. 性能测试和优化验证
  - [ ] 35.1 测试大型工作流性能
    - 创建包含 50+ 节点的工作流
    - 验证渲染性能
    - 验证操作响应时间
    - _需求: 性能优化_
  - [ ] 35.2 测试防抖和节流效果
    - 验证草稿自动保存防抖
    - 验证历史记录保存防抖
    - 验证视口状态保存防抖
    - _需求: 9.1-9.8, 13.1-13.6_
  - [ ] 35.3 测试懒加载功能
    - 验证节点配置组件按需加载
    - 验证初始加载时间
    - _需求: 性能优化_

- [ ] 36. 文档完善和示例补充
  - [ ] 36.1 补充 API 使用示例
    - 为每个核心 API 添加代码示例
    - 添加常见使用场景说明
    - _需求: 文档完整性_
  - [ ] 36.2 创建故障排查指南
    - 记录常见问题和解决方案
    - 添加调试技巧
    - _需求: 文档完整性_
  - [ ] 36.3 补充节点配置示例
    - 为每种节点类型添加配置示例
    - 说明各配置项的作用
    - _需求: 2.1-2.12_

## 注意事项

1. **任务顺序**: 按照依赖关系执行任务，确保基础功能先完成
2. **增量开发**: 每个任务完成后立即测试，确保功能正常
3. **日志记录**: 所有核心功能必须包含详细的中文日志
4. **错误处理**: 所有异步操作必须包含 try-catch 和错误日志
5. **类型安全**: 所有函数必须有完整的 TypeScript 类型定义
6. **代码注释**: 关键逻辑必须有中文注释说明
7. **测试覆盖**: 核心功能必须有单元测试覆盖

## 可选任务

以下任务标记为可选，可以在核心功能完成后根据时间和需求决定是否实施：

- [ ]\* 37. 实现协作编辑功能
  - 实现 WebSocket 实时同步
  - 实现操作冲突解决
  - 实现用户光标显示
  - _需求: 未来扩展_

- [ ]\* 38. 实现版本控制功能
  - 实现版本历史查看
  - 实现版本对比
  - 实现版本回滚
  - _需求: 未来扩展_

- [ ]\* 39. 实现工作流模板功能
  - 实现模板保存
  - 实现模板加载
  - 实现模板分享
  - _需求: 未来扩展_

- [ ]\* 40. AI 辅助设计功能
  - 实现自然语言生成工作流
  - 实现工作流优化建议
  - 实现错误自动修复
  - _需求: 未来扩展_

## 实施状态总结

### 已完成的核心功能 ✅

1. **DSL 系统** (任务 1-3): 完整的 DSL 类型定义、解析器和序列化器
2. **验证系统** (任务 4-6): 循环检测、连接验证、变量引用解析
3. **状态管理** (任务 7-9): Pinia stores (workflow, history, variable)
4. **辅助功能** (任务 10-12): 辅助线对齐、草稿管理、错误处理
5. **节点配置** (任务 13-16, 31): 所有节点类型的配置组件
6. **集成指南** (任务 17): 完整的集成文档
7. **交互功能** (任务 18-19): 视口持久化、键盘快捷键
8. **验证增强** (任务 20): 增强的工作流验证器
9. **工具函数** (任务 21): 防抖、节流、深度比较
10. **节点系统** (任务 22-23): 节点类型注册和端口配置
11. **日志系统** (任务 24): 统一的日志接口
12. **性能优化** (任务 25): 组件懒加载和渲染优化
13. **错误边界** (任务 26): 错误捕获组件
14. **类型定义** (任务 27): 完整的 TypeScript 类型
15. **单元测试** (任务 28): DSL 解析器、循环检测器、连接验证器、变量解析器测试
16. **集成测试** (任务 29): 工作流设计器集成测试
17. **文档** (任务 30): 使用指南、DSL 规范、节点参考、API 文档
18. **WorkflowDesigner 集成** (任务 32): 完整集成所有功能到主组件
19. **最终检查** (任务 33): 代码质量和功能验证

### 待完成的任务 📋

1. **E2E 测试** (任务 34): 需要补充全面的端到端测试覆盖
2. **性能测试** (任务 35): 需要验证大型工作流性能和优化效果
3. **文档补充** (任务 36): 需要添加更多示例和故障排查指南

### 可选扩展 🔮

- 协作编辑功能 (任务 37)
- 版本控制功能 (任务 38)
- 工作流模板功能 (任务 39)
- AI 辅助设计功能 (任务 40)

## 下一步行动

建议按以下优先级执行剩余任务：

1. **高优先级**: 任务 34 (E2E 测试) - 确保所有功能在真实环境中正常工作
2. **中优先级**: 任务 35 (性能测试) - 验证性能优化效果
3. **低优先级**: 任务 36 (文档补充) - 提升文档完整性和可用性
4. **可选**: 任务 37-40 - 根据业务需求决定是否实施
