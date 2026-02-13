# 需求文档

## 引言

本文档定义了工作流设计器优化增强功能的需求。当前项目已实现基于 Vue Flow 的工作流设计器，但需要参考 Dify Workflow 的设计实现方案，特别是 DSL 规范的兼容性和设计器功能的完善性。

## 术语表

- **WorkflowDesigner**: 工作流设计器组件，基于 Vue Flow 实现的可视化工作流编排界面
- **DSL**: Domain Specific Language，领域特定语言，用于定义工作流结构的 JSON 格式规范
- **Node**: 节点，工作流中的基本执行单元
- **Edge**: 边，连接节点的数据流或控制流
- **VueFlow**: 基于 Vue 3 的图形编辑引擎库
- **Dify**: 参考的开源 LLM 应用开发平台
- **ValueSelector**: 变量选择器，用于引用节点输出变量的数组格式 `[nodeId, variableName, ...path]`
- **VariableReference**: 变量引用语法，在文本中引用变量的格式 `{{#nodeId.variable#}}`
- **BlockEnum**: 节点类型枚举，定义所有支持的节点类型
- **ErrorHandleTypeEnum**: 错误处理策略枚举
- **VarType**: 变量类型枚举

## 需求

### 需求 1: DSL 规范扩展与兼容

**用户故事**: 作为开发者，我希望工作流 DSL 规范与 Dify 保持兼容，以便支持更丰富的节点类型和配置选项。

#### 验收标准

1. WHEN 定义节点类型时，THE System SHALL 支持 Dify DSL 规范中定义的所有基础节点类型（Start, End, Answer, LLM, Agent, IfElse, Code, HttpRequest, KnowledgeRetrieval, Iteration, Loop）
2. WHEN 定义节点数据结构时，THE System SHALL 包含 CommonNodeType 中定义的所有字段（title, desc, type, error_strategy, retry_config, default_value）
3. WHEN 引用变量时，THE System SHALL 支持 ValueSelector 数组格式和 VariableReference 文本格式两种方式
4. WHEN 配置错误处理时，THE System SHALL 支持四种错误策略（terminated, continue-on-error, fail-branch, default-value）
5. WHEN 定义变量类型时，THE System SHALL 支持 VarType 枚举中的所有类型（string, number, boolean, object, array, file, secret 等）
6. WHEN 保存工作流时，THE System SHALL 生成符合 Dify DSL 规范的 JSON 结构
7. WHEN 加载工作流时，THE System SHALL 能够解析符合 Dify DSL 规范的 JSON 结构
8. WHEN 节点包含嵌套信息时，THE System SHALL 正确处理 isInIteration, iteration_id, isInLoop, loop_id 等字段

### 需求 2: 节点类型扩展

**用户故事**: 作为工作流设计者，我希望使用更多类型的节点来构建复杂的工作流，以满足不同的业务场景需求。

#### 验收标准

1. WHEN 添加 LLM 节点时，THE System SHALL 支持配置模型提供商、模型名称、提示词模板、记忆配置、上下文配置和视觉配置
2. WHEN 添加 Agent 节点时，THE System SHALL 支持配置 Agent 策略、工具列表和迭代限制
3. WHEN 添加 IfElse 节点时，THE System SHALL 支持配置逻辑运算符（and/or）、多个条件和多个分支情况
4. WHEN 添加 Code 节点时，THE System SHALL 支持 Python 和 JavaScript 两种语言，并能定义输入变量和输出结构
5. WHEN 添加 HttpRequest 节点时，THE System SHALL 支持配置 HTTP 方法、URL、认证、请求头、请求体和超时设置
6. WHEN 添加 KnowledgeRetrieval 节点时，THE System SHALL 支持配置查询变量、数据集 ID、检索模式和重排序模型
7. WHEN 添加 Iteration 节点时，THE System SHALL 自动创建 IterationStart 子节点并支持并行执行配置
8. WHEN 添加 Loop 节点时，THE System SHALL 自动创建 LoopStart 子节点并支持循环条件和最大迭代次数配置
9. WHEN 添加 TemplateTransform 节点时，THE System SHALL 支持 Jinja2 模板语法进行数据转换
10. WHEN 添加 VariableAssigner 节点时，THE System SHALL 支持变量赋值和类型转换
11. WHEN 添加 ParameterExtractor 节点时，THE System SHALL 支持从文本中提取结构化参数
12. WHEN 添加 QuestionClassifier 节点时，THE System SHALL 支持问题分类和多分支路由

### 需求 3: 变量系统增强

**用户故事**: 作为工作流设计者，我希望有完善的变量管理系统，以便在节点间传递和引用数据。

#### 验收标准

1. WHEN 引用节点输出变量时，THE System SHALL 支持 ValueSelector 数组格式 `[nodeId, variableName, ...nestedKeys]`
2. WHEN 在文本中引用变量时，THE System SHALL 支持 VariableReference 语法 `{{#nodeId.variable#}}`
3. WHEN 定义环境变量时，THE System SHALL 支持 string 和 secret 两种类型，并能通过 `{{#env.VAR_NAME#}}` 引用
4. WHEN 使用系统变量时，THE System SHALL 提供预定义的系统变量（sys.query, sys.files, sys.conversation_id, sys.user_id 等）
5. WHEN 在 Chat 模式下时，THE System SHALL 支持会话变量（conversation variables）的定义和引用
6. WHEN 选择变量时，THE System SHALL 提供变量选择器 UI 组件，显示所有可用变量及其类型
7. WHEN 验证变量引用时，THE System SHALL 检查变量是否存在、类型是否匹配
8. WHEN 节点输出变量时，THE System SHALL 根据节点类型自动推断输出变量的类型和结构

### 需求 4: 状态管理架构优化

**用户故事**: 作为开发者，我希望有清晰的状态管理架构，以便更好地维护和扩展工作流设计器功能。

#### 验收标准

1. WHEN 管理工作流状态时，THE System SHALL 采用模块化 Slice 架构分离不同功能域
2. WHEN 更新节点状态时，THE System SHALL 使用 Immer 确保不可变状态更新
3. WHEN 管理历史记录时，THE System SHALL 使用专门的 HistorySlice 处理撤销/重做逻辑
4. WHEN 管理节点数据时，THE System SHALL 使用 NodeSlice 集中管理节点的增删改查
5. WHEN 管理边数据时，THE System SHALL 使用 EdgeSlice 集中管理边的增删改查
6. WHEN 管理变量数据时，THE System SHALL 使用 VariableSlice 集中管理环境变量和会话变量
7. WHEN 管理面板状态时，THE System SHALL 使用 PanelSlice 管理侧边面板的显示和隐藏
8. WHEN 管理运行状态时，THE System SHALL 使用 WorkflowRunSlice 管理工作流的执行状态和结果

### 需求 5: 节点交互系统增强

**用户故事**: 作为工作流设计者，我希望有流畅的节点交互体验，以便快速构建和调整工作流。

#### 验收标准

1. WHEN 拖拽节点时，THE System SHALL 显示辅助对齐线，帮助节点对齐到其他节点的边缘或中心
2. WHEN 连接节点时，THE System SHALL 实时验证连接的有效性，并显示错误提示
3. WHEN 连接节点时，THE System SHALL 检测并阻止形成循环依赖（除了 Loop 节点）
4. WHEN 悬停在节点上时，THE System SHALL 高亮显示该节点的所有连接
5. WHEN 选中节点时，THE System SHALL 在右侧面板显示节点配置表单
6. WHEN 删除节点时，THE System SHALL 同时删除与该节点相关的所有连接
7. WHEN 复制节点时，THE System SHALL 保留节点配置但生成新的节点 ID
8. WHEN 粘贴节点时，THE System SHALL 在原位置偏移一定距离放置新节点
9. WHEN 双击节点类型时，THE System SHALL 在画布中心或下一个网格位置创建该类型节点
10. WHEN 拖拽节点到画布时，THE System SHALL 在鼠标释放位置创建节点

### 需求 6: 连接验证系统

**用户故事**: 作为工作流设计者，我希望系统能够验证节点连接的合法性，以避免创建无效的工作流。

#### 验收标准

1. WHEN 连接两个节点时，THE System SHALL 验证源节点和目标节点是否存在
2. WHEN 连接两个节点时，THE System SHALL 验证源端口和目标端口的类型是否兼容
3. WHEN 连接两个节点时，THE System SHALL 检测是否会形成循环依赖
4. WHEN 连接到 Input 节点时，THE System SHALL 阻止连接（Input 节点不应有输入）
5. WHEN 从 Output 节点连接时，THE System SHALL 阻止连接（Output 节点不应有输出）
6. WHEN 连接到已有输入的端口时，THE System SHALL 根据端口配置决定是否允许多个输入
7. WHEN 连接形成循环时，THE System SHALL 显示错误消息并阻止连接
8. WHEN 类型不兼容时，THE System SHALL 显示类型不匹配的错误消息

### 需求 7: 历史记录系统完善

**用户故事**: 作为工作流设计者，我希望能够撤销和重做我的操作，以便在设计过程中自由试错。

#### 验收标准

1. WHEN 执行节点操作时，THE System SHALL 自动保存历史状态（防抖 500ms）
2. WHEN 按下 Ctrl+Z 时，THE System SHALL 撤销上一次操作
3. WHEN 按下 Ctrl+Y 或 Ctrl+Shift+Z 时，THE System SHALL 重做上一次撤销的操作
4. WHEN 历史记录超过 50 条时，THE System SHALL 自动删除最早的记录
5. WHEN 执行新操作时，THE System SHALL 清除当前索引之后的所有历史记录
6. WHEN 撤销或重做时，THE System SHALL 恢复节点和边的完整状态
7. WHEN 历史状态相同时，THE System SHALL 使用深度比较避免创建重复历史记录
8. WHEN 记录历史时，THE System SHALL 标记操作类型（NodeAdd, NodeDelete, NodeChange, EdgeAdd, EdgeDelete 等）

### 需求 8: 工作流初始化与预处理

**用户故事**: 作为开发者，我希望系统能够正确初始化和预处理工作流数据，以确保数据的完整性和一致性。

#### 验收标准

1. WHEN 加载工作流时，THE System SHALL 验证 DSL 数据的结构完整性
2. WHEN 加载工作流时，THE System SHALL 检测并移除形成循环的边
3. WHEN 加载包含 Iteration 节点的工作流时，THE System SHALL 自动创建 IterationStart 子节点
4. WHEN 加载包含 Loop 节点的工作流时，THE System SHALL 自动创建 LoopStart 子节点
5. WHEN 加载工作流时，THE System SHALL 建立节点的父子关系（parentId）
6. WHEN 加载工作流时，THE System SHALL 计算节点的连接关系（\_connectedSourceHandleIds, \_connectedTargetHandleIds）
7. WHEN 加载工作流时，THE System SHALL 处理遗留数据的兼容性转换
8. WHEN 加载失败时，THE System SHALL 显示详细的错误信息和修复建议

### 需求 9: 草稿同步机制

**用户故事**: 作为工作流设计者，我希望我的工作能够自动保存，以避免意外丢失数据。

#### 验收标准

1. WHEN 节点拖拽结束时，THE System SHALL 自动同步草稿（防抖 500ms）
2. WHEN 节点连接或断开时，THE System SHALL 自动同步草稿
3. WHEN 节点属性修改时，THE System SHALL 自动同步草稿
4. WHEN 视口变化结束时，THE System SHALL 自动同步草稿
5. WHEN 页面可见性变化时，THE System SHALL 刷新草稿状态
6. WHEN 页面卸载前时，THE System SHALL 强制同步草稿
7. WHEN 同步失败时，THE System SHALL 根据配置决定是否刷新页面
8. WHEN 同步成功时，THE System SHALL 调用回调函数通知上层组件

### 需求 10: 错误处理配置

**用户故事**: 作为工作流设计者，我希望能够为每个节点配置错误处理策略，以提高工作流的健壮性。

#### 验收标准

1. WHEN 配置节点时，THE System SHALL 提供错误处理策略选项（terminated, continue-on-error, fail-branch, default-value）
2. WHEN 选择 terminated 策略时，THE System SHALL 在节点失败时终止整个工作流执行
3. WHEN 选择 continue-on-error 策略时，THE System SHALL 在节点失败时继续执行后续节点
4. WHEN 选择 fail-branch 策略时，THE System SHALL 在节点失败时执行失败分支
5. WHEN 选择 default-value 策略时，THE System SHALL 在节点失败时使用配置的默认值
6. WHEN 配置重试时，THE System SHALL 支持设置最大重试次数、重试间隔和重试条件
7. WHEN 配置默认值时，THE System SHALL 支持为每个输出变量设置默认值
8. WHEN 节点执行失败时，THE System SHALL 根据配置的策略执行相应的错误处理逻辑

### 需求 11: 节点验证系统

**用户故事**: 作为工作流设计者，我希望系统能够验证节点配置的完整性和正确性，以避免运行时错误。

#### 验收标准

1. WHEN 保存工作流时，THE System SHALL 验证所有节点的必填字段是否已填写
2. WHEN 保存工作流时，THE System SHALL 验证所有变量引用是否指向有效的节点和变量
3. WHEN 保存工作流时，THE System SHALL 验证所有节点的配置是否符合类型要求
4. WHEN 保存工作流时，THE System SHALL 检测是否存在孤立节点（没有连接的节点）
5. WHEN 保存工作流时，THE System SHALL 检测是否存在循环依赖
6. WHEN 验证失败时，THE System SHALL 显示详细的错误列表和修复建议
7. WHEN 验证通过但有警告时，THE System SHALL 显示警告列表并询问是否继续保存
8. WHEN 节点配置变化时，THE System SHALL 实时验证并在 UI 上显示验证状态

### 需求 12: 运行时状态管理

**用户故事**: 作为工作流设计者，我希望能够查看工作流的运行状态和每个节点的执行结果，以便调试和优化工作流。

#### 验收标准

1. WHEN 工作流开始执行时，THE System SHALL 将工作流状态设置为 Running
2. WHEN 节点开始执行时，THE System SHALL 将节点状态设置为 Running 并显示加载动画
3. WHEN 节点执行成功时，THE System SHALL 将节点状态设置为 Succeeded 并显示成功标记
4. WHEN 节点执行失败时，THE System SHALL 将节点状态设置为 Failed 并显示错误标记
5. WHEN 工作流执行完成时，THE System SHALL 将工作流状态设置为 Succeeded 或 Failed
6. WHEN 查看节点执行结果时，THE System SHALL 在侧边面板显示节点的输入、输出和执行时间
7. WHEN 查看工作流执行追踪时，THE System SHALL 显示所有节点的执行顺序和时间线
8. WHEN 工作流运行时，THE System SHALL 禁用编辑功能，防止数据不一致

### 需求 13: 视口状态持久化

**用户故事**: 作为工作流设计者，我希望系统能够记住我的画布视口状态（缩放和位置），以便下次打开时恢复到上次的视图。

#### 验收标准

1. WHEN 视口变化时，THE System SHALL 自动保存视口状态到 localStorage（防抖 500ms）
2. WHEN 打开工作流时，THE System SHALL 从 localStorage 恢复上次的视口状态
3. WHEN 保存视口状态时，THE System SHALL 包含 zoom、x、y 三个属性
4. WHEN 没有保存的视口状态时，THE System SHALL 使用默认视口状态（zoom: 1, x: 0, y: 0）
5. WHEN 切换不同的 Skill 时，THE System SHALL 为每个 Skill 独立保存和恢复视口状态
6. WHEN 组件卸载时，THE System SHALL 清理视口保存定时器，避免内存泄漏

### 需求 14: 辅助线对齐系统

**用户故事**: 作为工作流设计者，我希望在拖拽节点时能够看到辅助对齐线，以便精确对齐节点。

#### 验收标准

1. WHEN 拖拽节点时，THE System SHALL 检测与其他节点的水平对齐（Y 轴）
2. WHEN 拖拽节点时，THE System SHALL 检测与其他节点的垂直对齐（X 轴）
3. WHEN 检测到对齐时，THE System SHALL 显示辅助线（水平线或垂直线）
4. WHEN 检测到对齐时，THE System SHALL 自动吸附到对齐位置（容差 5px）
5. WHEN 拖拽结束时，THE System SHALL 隐藏辅助线
6. WHEN 拖拽入口节点时，THE System SHALL 补偿状态指示器的高度偏移（21px）
7. WHEN 多个节点对齐时，THE System SHALL 显示所有对齐线

### 需求 15: 键盘快捷键支持

**用户故事**: 作为工作流设计者，我希望能够使用键盘快捷键快速执行常用操作，以提高工作效率。

#### 验收标准

1. WHEN 按下 Delete 键时，THE System SHALL 删除当前选中的节点或边
2. WHEN 按下 Ctrl+Z 时，THE System SHALL 撤销上一次操作
3. WHEN 按下 Ctrl+Y 或 Ctrl+Shift+Z 时，THE System SHALL 重做上一次撤销的操作
4. WHEN 按下 Ctrl+C 时，THE System SHALL 复制当前选中的节点
5. WHEN 按下 Ctrl+V 时，THE System SHALL 粘贴复制的节点
6. WHEN 按下 Ctrl+A 时，THE System SHALL 选中所有节点
7. WHEN 按下 Escape 键时，THE System SHALL 取消当前操作或关闭面板
8. WHEN 组件卸载时，THE System SHALL 移除键盘事件监听器

## 迭代和反馈规则

- 本需求文档需要用户明确批准后才能进入设计阶段
- 如果用户提出修改意见，需要更新文档并重新请求批准
- 如果发现需求不完整或不清晰，需要与用户沟通澄清
- 所有需求必须可测试、可验证
