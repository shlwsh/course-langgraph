# 需求文档

## 引言

本文档定义了 Skill 工作流编排系统的功能需求。该系统旨在为现有的 Skill 管理界面增加结构化的工作流定义能力，实现文本编辑模式与可视化工作流设计模式的无缝切换，并通过 LLM 智能辅助降低模式转换的门槛。

### 系统背景

当前系统已具备：
- 基于 Monaco Editor 的文本编辑模式（SKILL.md + process.ts 双面板）
- 基于 Vue Flow 的工作流可视化设计器（WorkflowDesigner.vue）
- 双向转换工具（workflow-converter.ts）：Workflow → Code 和 Code → Workflow
- 工作流验证器（workflow-validator.ts）：拓扑排序、循环检测、连接验证
- 7 种节点类型支持（input/output/condition/transform/api/loop/parallel）
- 完整的 REST API（skills.ts）和 Pinia 状态管理（skillStore.ts）
- 数据库已预留 `skills_metadata.workflow` JSONB 字段

### 当前系统的关键限制

1. **格式一致性差**：SKILL.md 的 YAML frontmatter 格式自由度过高，不同技能的元数据结构差异大，工作流转换时信息丢失或不完整
2. **双模式割裂**：文本模式编写的技能无法可靠地转换为工作流，两种模式实质上是独立的
3. **缺乏结构化约束**：技能内容缺少统一的工作流 DSL 规范，不同开发者编写的技能格式不一致
4. **智能辅助不足**：文本模式下缺少 LLM 辅助的格式校验与自动转换，从文本模式切换到工作流模式的门槛高
5. **用户体验断裂**：切换模式时可能丢失未保存内容或转换失败，用户不敢轻易切换模式

### 目标用户

- **Skill 开发者**：需要在文本编辑和工作流设计之间灵活切换
- **系统管理员**：需要标准化的技能格式管理

### 分阶段交付策略

需求按优先级分为三个阶段：

- **P0（核心）**：工作流 DSL 规范、格式校验、模式切换核心机制
- **P1（增强）**：LLM 智能转换、节点配置增强、工作流预览调试
- **P2（远期）**：自定义节点类型、工作流模板市场、团队协作设计

## 术语表

- **Workflow_DSL**：工作流描述语言，嵌入 SKILL.md frontmatter 中的结构化 YAML 工作流定义
- **DSL_Parser**：DSL 解析器，将 YAML 格式的工作流定义解析为内存数据结构
- **DSL_Serializer**：DSL 序列化器，将内存中的工作流数据结构序列化为 YAML 格式
- **Format_Validator**：格式校验器，实时验证工作流 DSL 的语法和语义正确性
- **LLM_Converter**：LLM 转换器，通过大语言模型将自由格式的技能代码转换为标准工作流 DSL
- **Mode_Switcher**：模式切换器，管理文本编辑模式和工作流设计模式之间的转换
- **Compatibility_Detector**：兼容性检测器，判断技能是否支持工作流模式
- **Workflow_Designer**：可视化工作流设计器，基于 Vue Flow 的画布组件
- **Text_Editor**：基于 Monaco Editor 的代码编辑器
- **Skill_System**：后端技能管理系统
- **Frontend**：前端应用

---

## P0 需求（核心）

### 需求 1：工作流 DSL 规范定义

**用户故事：** 作为 Skill 开发者，我想在 SKILL.md 中以结构化的 YAML 格式定义工作流，使得文本编辑模式和工作流设计模式共享同一份数据源，从而实现无缝切换。

**背景**：当前的 WorkflowData 仅在前端内存中使用，缺少一种可持久化、可编辑的文本表示。此需求定义统一的 DSL 规范，作为所有工作流相关功能的基础。

#### 验收标准

1. THE Workflow_DSL SHALL 嵌入 SKILL.md 的 YAML frontmatter 中，作为可选的 `workflow` 字段
2. THE Workflow_DSL SHALL 包含以下必要结构：`version`（DSL 版本号）、`source`（来源标记：workflow/text/imported）、`nodes`（节点数组）、`edges`（连接数组）
3. THE Workflow_DSL SHALL 支持可选的 `variables` 字段定义全局变量
4. WHEN SKILL.md 不包含 `workflow` 字段 THEN THE Skill_System SHALL 按旧格式正常加载和执行（向后兼容）
5. THE Workflow_DSL SHALL 支持 7 种节点类型：input、output、condition、transform、api、loop、parallel
6. 每个节点 SHALL 包含 `id`（唯一标识）、`type`（节点类型）、`label`（显示标签）、`position`（画布位置）和 `config`（类型特定配置）
7. 每条连接 SHALL 包含 `id`、`source`（源节点 ID）、`target`（目标节点 ID），可选 `sourceHandle`、`targetHandle`、`type`、`label`
8. THE DSL_Parser SHALL 能从 YAML 文本解析出完整的 WorkflowData 内存对象
9. THE DSL_Serializer SHALL 能将 WorkflowData 内存对象序列化为 YAML 文本，且序列化后的文本 re-parse 结果与原数据一致

#### 测试验证

- **TV-1.1**：解析包含有效 workflow 字段的 SKILL.md，验证解析结果的数据完整性
- **TV-1.2**：解析不包含 workflow 字段的旧格式 SKILL.md，验证向后兼容无异常
- **TV-1.3**：序列化 → 反序列化往返测试，验证数据零丢失
- **TV-1.4**：解析包含语法错误的 workflow YAML，验证返回明确错误信息
- **TV-1.5**：覆盖 7 种节点类型的解析测试，每种节点的 config 字段完整提取
- **TV-1.6**：变量引用解析测试（`${variable}`、`${input.param}`、`nodeId.field`）

### 需求 2：工作流格式实时校验

**用户故事：** 作为 Skill 开发者，我在文本编辑模式下编写工作流定义时，希望获得实时的格式校验反馈，减少错误并提高编辑效率。

#### 验收标准

1. WHEN 用户在文本编辑模式下编辑 SKILL.md THEN THE Format_Validator SHALL 在用户停止输入 300ms 后自动执行校验
2. THE Format_Validator SHALL 执行以下校验：
   - YAML 语法正确性
   - 必填字段完整性（name、description）
   - workflow 结构校验：节点 ID 唯一性、edge 引用的节点存在、input 节点仅一个、output 节点仅一个
   - 节点配置校验：各节点类型的必填 config 项
   - 连接有效性：无循环依赖、output 节点无出边、input 节点无入边
3. WHEN 校验发现错误 THEN THE Frontend SHALL 在 Monaco Editor 中通过红色波浪线标记错误位置，悬停时显示错误详情
4. WHEN 校验发现警告 THEN THE Frontend SHALL 在 Monaco Editor 中通过黄色波浪线标记，不阻止保存
5. THE Frontend SHALL 在编辑器底部状态栏显示校验状态：错误数量、警告数量和"通过"状态
6. 校验延迟 SHALL < 200ms，不阻塞编辑器输入

#### 测试验证

- **TV-2.1**：输入有效的工作流 YAML，验证校验结果为 0 错误 0 警告
- **TV-2.2**：输入缺少 input 节点的工作流，验证报告错误
- **TV-2.3**：输入包含循环依赖的工作流，验证报告循环错误
- **TV-2.4**：输入节点 ID 重复的工作流，验证报告唯一性错误
- **TV-2.5**：输入 edge 引用不存在节点的工作流，验证报告引用错误
- **TV-2.6**：性能测试：50 节点工作流的校验完成时间 < 200ms
- **TV-2.7**：连续快速输入时验证防抖机制正常工作（300ms 后才触发校验）

### 需求 3：格式自动修复建议

**用户故事：** 作为 Skill 开发者，当校验发现格式问题时，我希望系统能提供一键修复建议，而非只告诉我错误。

#### 验收标准

1. WHEN 格式校验发现可自动修复的错误 THEN THE Frontend SHALL 在错误提示旁显示"快速修复"操作
2. 可自动修复的错误类型 SHALL 包括：
   - 缺少必填字段 → 自动添加默认值
   - 节点 ID 重复 → 自动重命名（添加后缀）
   - 缺少 input 节点 → 自动添加默认 input 节点
   - 缺少 output 节点 → 自动添加默认 output 节点
   - 缺少 edge 的 id 字段 → 自动生成 ID
3. 修复操作 SHALL 以 diff 预览方式展示修改内容，用户确认后应用
4. THE Frontend SHALL 提供"全部修复"按钮，一键应用所有可修复项
5. 不可自动修复的错误 SHALL 显示修复建议文本，引导用户手动修复

#### 测试验证

- **TV-3.1**：缺少 input 节点时触发自动修复，验证修复后的 YAML 包含有效 input 节点
- **TV-3.2**：节点 ID 重复时触发自动修复，验证修复后 ID 唯一且引用关系更新
- **TV-3.3**：批量修复测试：同时存在 3 种可修复错误，一键全部修复后校验通过
- **TV-3.4**：不可修复错误（如循环依赖）不显示自动修复按钮，仅显示建议文本

### 需求 4：双模式无缝切换

**用户故事：** 作为 Skill 开发者，我想在文本编辑模式和工作流设计模式之间自由切换，且不丢失任何内容。

#### 验收标准

1. THE Frontend SHALL 在编辑器顶部工具栏显示模式切换按钮组，包含"文本编辑"和"工作流"两个按钮，当前激活模式高亮显示
2. **工作流模式 → 文本模式**：
   - THE Mode_Switcher SHALL 将当前画布的节点和连接实时序列化为 YAML 格式
   - 生成的 YAML SHALL 合并回 SKILL.md 的 frontmatter 中
   - process.ts SHALL 根据工作流同步重新生成
   - 切换耗时 SHALL < 300ms
3. **文本模式 → 工作流模式**：
   - IF SKILL.md 中包含有效的 `workflow` 定义 THEN THE Mode_Switcher SHALL 直接解析并渲染到画布
   - IF `workflow` 定义格式错误 THEN THE Frontend SHALL 显示具体错误列表并阻止切换，引导用户修正
   - IF 没有 `workflow` 定义 THEN THE Frontend SHALL 显示选项面板：
     a. "LLM 智能转换"：调用 LLM 分析代码生成工作流
     b. "创建空白工作流"：新建含 input + output 的最小工作流
4. WHEN 切换时有未保存的更改 THEN THE Frontend SHALL 弹出确认对话框，提供"保存并切换"、"放弃更改"、"取消"三个选项
5. THE Frontend SHALL 自动保存草稿到 localStorage，key 为 `skill_draft_${skillId}_${mode}`
6. 切换失败时 SHALL 自动恢复到切换前的状态，不丢失任何内容

#### 测试验证

- **TV-4.1**：工作流模式 → 文本模式，验证 YAML 内容与画布数据完全一致
- **TV-4.2**：文本模式（含有效 workflow）→ 工作流模式，验证画布渲染与 YAML 定义一致
- **TV-4.3**：文本模式（workflow 格式错误）→ 工作流模式，验证阻止切换并显示错误
- **TV-4.4**：文本模式（无 workflow）→ 工作流模式，验证显示选项面板
- **TV-4.5**：切换时有未保存更改，验证确认对话框正常弹出并按选项执行
- **TV-4.6**：切换失败回滚测试：模拟解析失败后验证恢复到切换前状态
- **TV-4.7**：草稿保存/恢复测试：切换前保存到 localStorage，浏览器刷新后能恢复
- **TV-4.8**：往返测试：文本 → 工作流 → 文本，验证内容无差异

### 需求 5：模式切换状态同步

**用户故事：** 作为 Skill 开发者，我在一种模式中做的修改在切换到另一种模式时应完整保留。

#### 验收标准

1. 工作流模式下修改节点配置后切换到文本模式 THEN YAML 中 SHALL 反映所有配置变更
2. 文本模式下修改 workflow YAML 后切换到工作流模式 THEN 画布 SHALL 反映所有变更（包括节点位置、配置、连接）
3. THE Frontend SHALL 维护"最后编辑模式"状态到 localStorage，下次打开技能时默认进入上次使用的模式
4. 工作流模式下的画布布局（缩放级别、平移偏移）SHALL 在切换回工作流模式时恢复

#### 测试验证

- **TV-5.1**：在工作流模式修改 api 节点的 url 配置，切换到文本模式，验证 YAML 中 url 已更新
- **TV-5.2**：在文本模式添加新节点 YAML，切换到工作流模式，验证新节点出现在画布上
- **TV-5.3**：在文本模式修改 edge 的 target，切换到工作流模式，验证连接关系已更新
- **TV-5.4**：验证最后编辑模式记忆功能

### 需求 6：格式兼容性智能检测

**用户故事：** 作为 Skill 开发者，我想知道当前技能是否支持工作流模式，以及如何使其支持。

#### 验收标准

1. THE Compatibility_Detector SHALL 在技能详情页和编辑器中显示兼容状态标签：
   - **"已支持"**（绿色）：SKILL.md 包含有效的 workflow 定义
   - **"可转换"**（黄色）：代码结构简单，LLM 可自动转换
   - **"需手动适配"**（灰色）：代码复杂度超出自动转换能力
   - **"旧格式"**（灰色）：无 workflow 字段的旧技能
2. "可转换"状态 SHALL 在工作流模式切换按钮旁显示"一键转换"提示
3. "需手动适配"状态 SHALL 显示具体原因列表（如"包含递归调用"、"使用了类定义"等）
4. THE Compatibility_Detector SHALL 检测以下不支持的代码模式：递归函数、类定义、生成器函数、eval/Function、装饰器

#### 测试验证

- **TV-6.1**：包含有效 workflow 的技能显示"已支持"
- **TV-6.2**：简单 fetch + if 结构的技能显示"可转换"
- **TV-6.3**：包含递归函数的技能显示"需手动适配"，原因列表包含"递归调用"
- **TV-6.4**：无 workflow 字段的旧技能显示"旧格式"

### 需求 7：YAML 智能自动补全

**用户故事：** 作为 Skill 开发者，我在文本编辑模式中编写工作流 YAML 时，希望有智能的代码补全来加速编写。

#### 验收标准

1. WHEN 用户在 workflow YAML 区域输入 THEN Monaco Editor SHALL 提供以下补全：
   - 节点类型补全：输入 `type:` 后提示 input/output/condition/transform/api/loop/parallel
   - 配置字段补全：根据当前节点类型提示可用的 config 字段（如 api 节点提示 url/method/headers/body/timeout/retry）
   - 变量引用补全：输入 `${` 后提示已定义的全局变量和上游节点输出
   - 节点 ID 补全：输入 `source:` 或 `target:` 后提示已定义的节点 ID 列表
2. 补全项 SHALL 包含描述信息和类型标注
3. 补全触发延迟 SHALL < 100ms

#### 测试验证

- **TV-7.1**：在 `type:` 后触发补全，验证列表包含 7 种节点类型
- **TV-7.2**：在 api 节点的 `config:` 下触发补全，验证包含 url/method 等字段
- **TV-7.3**：在 `source:` 后触发补全，验证列表包含所有已定义的节点 ID
- **TV-7.4**：输入 `${` 后触发补全，验证包含全局变量名

### 需求 8：工作流代码片段

**用户故事：** 作为 Skill 开发者，我想快速插入常用的工作流代码片段。

#### 验收标准

1. THE Text_Editor SHALL 注册以下代码片段（Snippets）：
   - `wf-node-input`：输入节点模板
   - `wf-node-output`：输出节点模板
   - `wf-node-api`：API 调用节点模板
   - `wf-node-condition`：条件分支节点模板
   - `wf-node-transform`：数据转换节点模板
   - `wf-node-loop`：循环节点模板
   - `wf-node-parallel`：并行执行节点模板
   - `wf-edge`：连接模板
   - `wf-full`：完整工作流骨架（input → output）
2. 代码片段 SHALL 包含 Tab Stop，支持按 Tab 键快速跳转到下一个待填位置
3. 插入代码片段后自动定位到第一个 Tab Stop

#### 测试验证

- **TV-8.1**：输入 `wf-node-api` 触发片段，验证插入完整的 api 节点 YAML
- **TV-8.2**：输入 `wf-full` 触发片段，验证插入包含 input + output + edge 的完整骨架
- **TV-8.3**：验证 Tab Stop 跳转功能正常

---

## P1 需求（增强）

### 需求 9：LLM 辅助格式转换

**用户故事：** 作为 Skill 开发者，我编写了自由格式的 SKILL.md 和 process.ts，想要快速将其转换为标准的工作流 DSL 格式，以便在工作流设计器中使用。

#### 验收标准

1. WHEN 用户在文本编辑模式下点击"转换为工作流格式"按钮 THEN THE LLM_Converter SHALL 调用 LLM 分析当前 SKILL.md 和 process.ts 内容
2. 转换过程 SHALL 以进度对话框方式展示，包含步骤指示：分析技能 → 识别逻辑 → 生成节点 → 构建连接 → 验证
3. 转换结果 SHALL 在左右对比预览面板中展示（原始 | 转换结果）
4. THE Frontend SHALL 提供"应用转换"、"修改后应用"和"取消"三个操作
5. WHEN LLM 转换无法处理复杂逻辑时 THEN THE LLM_Converter SHALL 标记不支持的代码段并给出建议
6. 转换响应时间 SHALL < 5s（首 token），< 15s（完成）
7. WHEN LLM 服务不可用 THEN THE Frontend SHALL 提示"AI 转换服务暂不可用"，不影响其他功能

#### 测试验证

- **TV-9.1**：对简单的 fetch + 条件判断技能执行 LLM 转换，验证生成有效的 workflow DSL
- **TV-9.2**：对复杂技能执行转换，验证不支持的代码段被标记
- **TV-9.3**：模拟 LLM 超时，验证 15s 后显示超时错误并允许重试
- **TV-9.4**：模拟 LLM 服务不可用，验证友好提示

### 需求 10：增强节点配置面板

**用户故事：** 作为 Skill 开发者，我在工作流设计器中配置节点时，希望有更友好的配置界面和上下文感知的输入辅助。

#### 验收标准

1. 每种节点类型 SHALL 有专用的配置面板，基于 config schema 动态渲染表单
2. api 节点配置面板 SHALL 包含：URL 输入框（支持变量补全）、HTTP 方法选择器、Headers 键值对编辑器、Body 编辑器（JSON 格式化和变量高亮）、超时/重试/错误处理配置
3. condition 节点配置面板 SHALL 包含：表达式编辑器（代码高亮 + 变量补全）、可视化条件构建器（简单条件的下拉式配置）
4. transform 节点配置面板 SHALL 包含：操作类型选择器（map/filter/reduce/custom）、表达式编辑器
5. 所有配置面板 SHALL 实时验证输入并显示错误提示
6. 配置变更 SHALL 实时反映到工作流的 YAML 定义中

#### 测试验证

- **TV-10.1**：api 节点配置面板各字段渲染正确，method 为下拉选择器
- **TV-10.2**：condition 节点表达式输入后实时验证
- **TV-10.3**：修改 api 节点的 url 后，序列化的 YAML 立即反映变更
- **TV-10.4**：headers 键值对编辑器支持添加、删除、编辑操作

### 需求 11：节点模板与预设

**用户故事：** 作为 Skill 开发者，我想快速从常用模板添加预配置好的节点。

#### 验收标准

1. THE Workflow_Designer SHALL 在节点面板中提供以下预设模板：
   - HTTP GET 请求：预配置 method=GET 的 api 节点
   - HTTP POST 请求：预配置 method=POST + Content-Type:application/json 的 api 节点
   - 数据过滤：预配置 operation=filter 的 transform 节点
   - 数据映射：预配置 operation=map 的 transform 节点
   - 空值检查：预配置 `data != null` 的 condition 节点
   - 数组遍历：预配置的 loop 节点
2. 节点面板 SHALL 区分"基础节点"和"模板节点"两个分组
3. 用户 SHALL 可以将当前配置好的节点保存为自定义模板（存储在 localStorage）
4. 自定义模板 SHALL 支持导出/导入（JSON 格式）

#### 测试验证

- **TV-11.1**：从模板拖拽"HTTP POST 请求"到画布，验证节点 method=POST，headers 包含 Content-Type
- **TV-11.2**：保存自定义模板后刷新页面，验证模板仍然存在
- **TV-11.3**：导出 → 导入自定义模板，验证数据完整

### 需求 12：工作流预览与调试

**用户故事：** 作为 Skill 开发者，我想在工作流设计器中预览执行流程和模拟数据流转。

#### 验收标准

1. WHEN 用户点击"预览执行"按钮 THEN THE Workflow_Designer SHALL 以动画方式高亮显示执行路径（按拓扑序依次点亮节点和连接线）
2. 用户 SHALL 可以输入模拟参数，系统根据工作流定义模拟数据在节点间的流转
3. 每个节点 SHALL 在预览时显示模拟输入和模拟输出的数据气泡
4. condition 节点 SHALL 根据模拟数据显示实际走的分支（另一分支变灰）
5. 预览动画速度 SHALL 可调节：慢速 2s/节点、正常 0.5s/节点、快速 0.1s/节点

#### 测试验证

- **TV-12.1**：3 节点线性工作流的预览动画按正确顺序播放
- **TV-12.2**：包含 condition 分支的工作流，模拟数据为 true 时正确高亮 true 分支
- **TV-12.3**：速度调节功能测试：切换到快速模式后动画间隔缩短

### 需求 13：撤销/重做增强

**用户故事：** 作为 Skill 开发者，我希望在工作流设计模式下也有完善的撤销/重做支持。

#### 验收标准

1. 文本编辑模式 SHALL 使用 Monaco Editor 内置的撤销/重做
2. 工作流设计模式 SHALL 维护独立的操作历史栈（最多 50 步），支持的操作：添加/删除节点、添加/删除连接、移动节点、修改配置
3. 模式切换时操作历史 SHALL 重置（模式切换本身是一个完整的状态转换）
4. 快捷键：`Ctrl+Z`（撤销）、`Ctrl+Shift+Z` 或 `Ctrl+Y`（重做）
5. 工具栏的撤销/重做按钮 SHALL 在无可撤销/重做操作时禁用

#### 测试验证

- **TV-13.1**：在工作流模式添加节点 → 撤销，验证节点被移除
- **TV-13.2**：撤销 → 重做，验证节点恢复
- **TV-13.3**：超过 50 步后验证最早的操作被丢弃
- **TV-13.4**：模式切换后验证操作历史已重置

---

## P2 需求（远期愿景）

> 以下需求为远期规划，当前阶段不实施。记录在此以指导架构设计时预留扩展点。

### 需求 14：自定义节点类型注册

#### 概要

- 用户可以定义自定义节点类型（如 "database-query"、"send-email"）
- 自定义节点包含配置 schema 和代码生成模板
- 节点类型注册后自动出现在节点面板中

### 需求 15：工作流模板市场

#### 概要

- 提供预制的工作流模板（如"API 聚合"、"数据清洗"、"审批流程"）
- 用户可以从模板创建新技能
- 支持社区分享工作流模板

### 需求 16：团队协作设计

#### 概要

- 多用户同时编辑同一工作流
- 实时光标和操作同步
- 基于 WebSocket 的协作基础设施

---

## 非功能需求

### 性能指标

| 指标 | 目标值 | 测量方式 |
|------|--------|---------|
| YAML 格式校验延迟 | < 200ms | 从内容变更到校验结果显示 |
| 模式切换（无 LLM）延迟 | < 500ms | 从点击切换到目标模式渲染完成 |
| LLM 格式转换响应时间 | < 5s（首 token），< 15s（完成） | 从发起请求到完成 |
| 自动补全响应 | < 100ms | 从触发补全到菜单显示 |
| 工作流画布渲染（100 节点） | < 1s | 从数据加载到画布渲染完成 |
| 草稿自动保存间隔 | 内容变更后 3s | localStorage 写入 |

### 稳定性要求

| 场景 | 要求 |
|------|------|
| 模式切换数据完整性 | 切换前后数据 100% 一致 |
| 异常恢复 | 浏览器崩溃/刷新后可从 localStorage 草稿恢复 |
| LLM 服务不可用 | 不影响文本编辑和手动工作流设计 |
| 大工作流 | 支持最多 200 个节点 |

### 兼容性要求

| 项目 | 要求 |
|------|------|
| 现有技能 | 不影响任何现有技能的加载、解析和执行 |
| SKILL.md 格式 | 新增的 workflow 字段为可选 |
| API 接口 | 现有 REST API 保持不变 |
| 数据库 | 复用已有的 skills_metadata.workflow JSONB 字段 |
