# 需求文档

## 引言

本文档定义了 Skill 可视化管理系统的功能需求。该系统旨在为现有的基于文件系统的 Skill 管理机制提供一个功能完善的可视化管理界面，支持双模式编辑（文本编辑和 Workflow 可视化设计）以及 AI 智能辅助功能。

### 系统背景

当前系统已具备：
- 基于文件系统的 Skill 加载机制（loader.ts）
- SKILL.md 解析器（parser.ts），支持 YAML frontmatter 的简单键值对解析
- Skill 执行引擎（executor.ts），通过动态 import 执行 process.ts
- 基础的 REST API（skills.ts），9 个端点，使用 `{ status, data, message }` 响应格式
- PostgreSQL 缓存机制（skills_metadata 表，字段：id, name, description, metadata, script_path, updated_at, created_at）
- Skill 导入器（importer.ts），支持从文件夹批量导入
- 6 个内置 Skill（example-skill, file-manager, log-viewer, system-monitor, personnel-search, db-departments）
- 前端 SkillManagement.vue 页面，提供基础的列表/搜索/导入/编辑/删除功能

### 当前系统的关键限制

1. **参数 Schema 硬编码**：Skill 的参数定义分散在 process.ts 的 TypeScript 接口（运行时不可用）和 tools.ts 的 Zod schema（硬编码 if-else）中，无法自动生成表单或验证
2. **无版本管理**：Skill 修改后无法回滚
3. **无可视化编辑**：只能通过文本方式编辑 SKILL.md 和 process.ts
4. **无 AI 辅助**：创建和完善 Skill 完全依赖手工
5. **无测试能力**：无法在管理界面中直接测试 Skill

### 目标用户

- **Skill 开发者**：需要快速创建和测试新 Skill
- **系统管理员**：需要管理和维护现有 Skill

### 分阶段交付策略

需求按优先级分为三个阶段：

- **P0（核心）**：最小可行产品，覆盖基础管理和编辑功能
- **P1（增强）**：Workflow 设计器、AI 辅助、版本管理等增强功能
- **P2（远期）**：多用户协作、国际化、移动端等远期功能

## 术语表

- **Skill_System**：技能管理系统，负责加载、解析、执行和管理技能
- **Skill**：一个可执行的技能单元，包含元数据（SKILL.md）和执行脚本（process.ts）
- **SKILL_md**：技能定义文件，使用 Markdown 格式和 YAML frontmatter
- **Process_Script**：技能执行脚本，TypeScript 文件，必须导出 `execute()` 函数
- **Param_Schema**：参数 Schema，在 SKILL.md 的 YAML frontmatter 中以结构化方式定义参数
- **Workflow_Designer**：可视化工作流设计器（P1）
- **Text_Editor**：基于 Monaco Editor 的代码编辑器组件
- **AI_Assistant**：AI 智能辅助模块，基于现有 LangGraph Agent 架构（P1）
- **Skill_Cache**：技能缓存，存储在 PostgreSQL 的 skills_metadata 表中
- **Frontend**：前端应用，使用 Vue 3 + TypeScript + Element Plus
- **Backend**：后端服务，位于 packages/agent-service，使用 Bun + Hono

---

## P0 需求（核心）

### 需求 0：参数 Schema 自描述 ⭐ 前置依赖

**用户故事：** 作为 Skill 开发者，我想在 SKILL.md 中声明式地定义参数 Schema，以便系统能自动生成测试表单、验证输入、并消除 tools.ts 中的硬编码。

**背景**：当前 Skill 参数定义分散在三处（process.ts 的 TS 接口、tools.ts 的 Zod schema、SKILL.md 的文字描述），导致不一致且无法自动化。此需求是测试（需求 8）、Workflow 设计器（需求 4）、AI 生成（需求 6）等功能的前置依赖。

#### 验收标准

1. WHEN 解析 SKILL.md THEN THE Skill_System SHALL 从 YAML frontmatter 的 `params` 字段提取结构化参数定义
2. THE Skill_System SHALL 支持以下参数类型：string、number、boolean、enum、object、array
3. WHEN 参数定义包含 `required: true` THEN THE Skill_System SHALL 在执行前验证该参数存在
4. WHEN 参数定义包含 `enum` 类型 THEN THE Skill_System SHALL 验证参数值在允许的值列表中
5. THE Skill_System SHALL 基于参数 Schema 自动生成 Zod 验证 schema，替代 tools.ts 中的硬编码
6. THE Frontend SHALL 基于参数 Schema 自动渲染测试参数输入表单
7. WHEN 参数 Schema 缺失 THEN THE Skill_System SHALL 回退到当前的硬编码 schema（向后兼容）
8. THE parser.ts SHALL 扩展 `SkillMetadata` 接口以包含 `params` 字段

### 需求 1：Skill 列表管理

**用户故事：** 作为系统管理员，我想查看所有可用的 Skill 列表，以便了解系统中有哪些技能可用。

#### 验收标准

1. WHEN 用户访问 Skill 管理页面 THEN THE Frontend SHALL 显示所有 Skill 的列表
2. WHEN 显示 Skill 列表 THEN THE Frontend SHALL 显示每个 Skill 的名称、描述、版本、作者和参数数量
3. WHEN Skill 列表加载失败 THEN THE Frontend SHALL 显示友好的错误提示信息，包含重试按钮
4. WHEN 用户点击刷新按钮 THEN THE Skill_System SHALL 从文件系统重新扫描并更新缓存
5. THE Frontend SHALL 支持按名称和描述进行关键词搜索
6. THE Frontend SHALL 支持卡片式和列表式两种布局切换
7. THE Skill_System SHALL 在 500ms 内返回 Skill 列表（从缓存读取）
8. WHEN 缓存为空 THEN THE Skill_System SHALL 自动从文件系统扫描并填充缓存

### 需求 2：Skill 详情查看

**用户故事：** 作为 Skill 开发者，我想查看 Skill 的详细信息，以便了解其功能和使用方法。

#### 验收标准

1. WHEN 用户点击某个 Skill THEN THE Frontend SHALL 在新标签页中打开该 Skill 的详情页面
2. WHEN 显示 Skill 详情 THEN THE Frontend SHALL 分区显示：元数据信息、SKILL.md 完整内容（Markdown 渲染）、Process_Script 源代码（语法高亮）
3. WHEN Skill 有 `examples/` 目录 THEN THE Frontend SHALL 显示示例数据
4. WHEN Skill 有参数 Schema THEN THE Frontend SHALL 显示参数列表及其类型、是否必需、默认值
5. THE Frontend SHALL 支持从详情页面直接进入编辑模式
6. THE Frontend SHALL 支持折叠和展开长代码块

### 需求 3：文本编辑模式

**用户故事：** 作为 Skill 开发者，我想通过代码编辑器编辑 Skill 定义和代码，以便精确控制 Skill 的实现细节。

#### 验收标准

1. WHEN 用户进入编辑模式 THEN THE Text_Editor SHALL 使用 Monaco Editor 显示 SKILL.md 和 Process_Script 的双面板编辑器
2. WHEN 用户编辑 SKILL.md THEN THE Text_Editor SHALL 提供 YAML frontmatter 语法高亮
3. WHEN 用户编辑 Process_Script THEN THE Text_Editor SHALL 提供 TypeScript 语法高亮
4. WHEN 用户保存 THEN THE Skill_System SHALL 先验证再写入（见需求 8）
5. WHEN 用户保存成功 THEN THE Skill_System SHALL 同时更新文件系统和数据库缓存
6. THE Text_Editor SHALL 支持撤销（Ctrl+Z）和重做（Ctrl+Shift+Z）操作
7. THE Text_Editor SHALL 提供 Skill 模板片段（execute 函数模板、常用 import 等）
8. WHEN 编辑器内容有未保存的更改 THEN THE Frontend SHALL 在标签页标题上显示修改标记（*）

### 需求 8：格式验证

**用户故事：** 作为 Skill 开发者，我想在保存前自动验证 Skill 的格式和内容，以便及早发现问题。

#### 验收标准

1. WHEN 用户编辑 SKILL.md THEN THE Skill_System SHALL 验证 YAML frontmatter 格式（键值对语法、必需字段 name 和 description）
2. WHEN 用户编辑 Process_Script THEN THE Skill_System SHALL 验证 TypeScript 基本语法（括号匹配、关键字正确性）
3. WHEN 验证发现错误 THEN THE Frontend SHALL 在编辑器中通过红色波浪线标记错误位置
4. WHEN 用户悬停在错误标记上 THEN THE Frontend SHALL 显示详细的错误信息
5. WHEN 用户尝试保存但存在错误 THEN THE Skill_System SHALL 阻止保存并在底部显示错误摘要
6. THE Skill_System SHALL 验证以下内容：name 和 description 字段存在、execute 函数导出存在、参数 Schema 格式正确（如果定义了）
7. WHEN 验证通过 THEN THE Skill_System SHALL 返回 `{ valid: true }`；WHEN 验证失败 THEN SHALL 返回 `{ valid: false, errors: ValidationError[] }`

### 需求 9：Skill 创建

**用户故事：** 作为 Skill 开发者，我想创建新的 Skill，以便扩展系统功能。

#### 验收标准

1. WHEN 用户点击创建 Skill 按钮 THEN THE Frontend SHALL 显示创建对话框
2. THE Frontend SHALL 支持以下创建方式：从模板创建、空白创建
3. WHEN 用户选择从模板创建 THEN THE Frontend SHALL 显示可用的模板列表（基于 `skills/.templates/` 目录）
4. WHEN 用户输入 Skill ID THEN THE Skill_System SHALL 验证 ID 格式（仅允许小写字母、数字、连字符）和唯一性
5. IF Skill ID 已存在 THEN THE Skill_System SHALL 返回 400 错误并阻止创建
6. WHEN 创建完成 THEN THE Skill_System SHALL 在文件系统中创建 `skills/{id}/SKILL.md` 和 `skills/{id}/scripts/process.ts`
7. WHEN 文件创建成功 THEN THE Skill_System SHALL 更新数据库缓存并在前端跳转到编辑页面
8. THE Frontend SHALL 在创建前显示预览（将要生成的文件内容）

### 需求 10：Skill 删除

**用户故事：** 作为系统管理员，我想删除不再需要的 Skill，以便保持系统整洁。

#### 验收标准

1. WHEN 用户点击删除 Skill 按钮 THEN THE Frontend SHALL 显示确认对话框，包含 Skill 名称和 ID
2. WHEN 用户确认删除 THEN THE Skill_System SHALL 将 Skill 目录移动到 `skills/.trash/{id}_{timestamp}/`（软删除）
3. WHEN 软删除成功 THEN THE Skill_System SHALL 从数据库缓存中移除该 Skill
4. WHEN 删除失败（如文件系统权限不足）THEN THE Frontend SHALL 显示具体的错误信息
5. THE Frontend SHALL 在确认对话框中显示 Skill 的基本信息（名称、描述、创建时间）

### 需求 12：Skill 测试

**用户故事：** 作为 Skill 开发者，我想在管理界面中测试 Skill，以便验证其功能是否正常。

#### 验收标准

1. WHEN 用户点击测试按钮 THEN THE Frontend SHALL 基于参数 Schema（需求 0）自动生成参数输入表单
2. WHEN 参数 Schema 不存在 THEN THE Frontend SHALL 显示 JSON 文本输入框作为回退
3. WHEN 用户提交测试 THEN THE Skill_System SHALL 调用 executor.ts 执行 Skill 并返回结果
4. WHEN 执行成功 THEN THE Frontend SHALL 显示执行结果（格式化 JSON）和执行耗时（毫秒）
5. WHEN 执行失败 THEN THE Frontend SHALL 显示错误信息和堆栈跟踪
6. THE Frontend SHALL 在 localStorage 中保存最近 10 条测试记录（按 Skill ID 分组）
7. THE Frontend SHALL 支持从历史记录中一键填充参数并重新执行
8. WHEN Skill 有 `examples/` 目录中的示例数据 THEN THE Frontend SHALL 提供"填充示例"按钮

### 需求 20：数据持久化

**用户故事：** 作为系统管理员，我想确保 Skill 数据的持久化和一致性，以便在系统重启后不丢失数据。

#### 验收标准

1. WHEN 用户保存 Skill THEN THE Skill_System SHALL 先写入文件系统，成功后再更新数据库缓存
2. WHEN 文件系统写入失败 THEN THE Skill_System SHALL 不更新数据库，并返回错误
3. WHEN 数据库更新失败 THEN THE Skill_System SHALL 记录警告日志但不回滚文件系统（文件系统为主数据源）
4. WHEN 系统启动 THEN THE Skill_System SHALL 对比文件系统和缓存，以文件系统为准更新缓存（现有 refreshSkillsCache 逻辑）
5. THE Skill_System SHALL 以文件系统为唯一数据源（Single Source of Truth），数据库仅作为性能缓存

---

## P1 需求（增强）

### 需求 4：Workflow 可视化设计模式

**用户故事：** 作为 Skill 开发者，我想通过可视化的方式设计 Skill 工作流，以便更直观地理解和创建 Skill 逻辑。

**约束**：仅通过 Workflow 设计器创建的 Skill 支持双向转换（文本 ↔ Workflow）。手写的 process.ts 不保证能反向解析为 Workflow。

#### 验收标准

1. WHEN 用户选择 Workflow 设计模式 THEN THE Workflow_Designer SHALL 使用 Vue Flow 显示可视化画布
2. THE Workflow_Designer SHALL 支持拖拽添加以下节点类型：输入节点、输出节点、条件判断节点、数据转换节点、API 调用节点
3. WHEN 用户添加节点 THEN THE Workflow_Designer SHALL 显示节点参数配置面板
4. WHEN 用户连接节点 THEN THE Workflow_Designer SHALL 验证连接有效性（如：输出节点不能有出边、输入节点不能有入边）
5. IF 连接无效 THEN THE Workflow_Designer SHALL 阻止连接并显示错误提示
6. WHEN 用户保存 Workflow THEN THE Skill_System SHALL 按照代码生成规范将 Workflow 转换为 SKILL.md 和 Process_Script
7. THE Workflow_Designer SHALL 在 Workflow JSON 中标记 `source: "workflow"`，以区分手写代码
8. THE Workflow_Designer SHALL 支持键盘快捷键（Delete 删除节点、Ctrl+Z 撤销、Ctrl+C/V 复制粘贴）

### 需求 5：双模式切换

**用户故事：** 作为 Skill 开发者，我想在文本编辑模式和 Workflow 设计模式之间切换。

#### 验收标准

1. WHEN 用户点击模式切换按钮 THEN THE Frontend SHALL 切换到另一种编辑模式
2. WHEN 从 Workflow 模式切换到文本模式 THEN THE Skill_System SHALL 将 Workflow 转换为代码并显示
3. WHEN 从文本模式切换到 Workflow 模式 THEN IF Skill 的 workflow 字段中 `source` 为 `"workflow"` THEN THE Skill_System SHALL 解析 Workflow JSON 并显示；OTHERWISE THE Frontend SHALL 显示警告"此 Skill 由文本模式创建，无法转换为 Workflow"
4. WHEN 切换模式时有未保存的更改 THEN THE Frontend SHALL 提示用户保存或放弃更改
5. THE Frontend SHALL 支持自动保存草稿到 localStorage

### 需求 6：AI 智能生成

**用户故事：** 作为 Skill 开发者，我想通过自然语言描述让 AI 自动生成 Skill，以便快速创建新的 Skill。

**实现方式**：基于现有 LangGraph Agent 架构，使用 DashScope LLM，参考现有 6 个 Skill 作为 few-shot 示例。

#### 验收标准

1. WHEN 用户在创建向导中选择"AI 生成" THEN THE Frontend SHALL 显示描述输入对话框
2. WHEN 用户输入 Skill 描述并提交 THEN THE AI_Assistant SHALL 调用 LLM 生成 SKILL.md（含参数 Schema）和 Process_Script
3. WHEN 生成完成 THEN THE Frontend SHALL 在编辑器中显示生成的内容，用户可修改后保存
4. WHEN 生成失败（如 LLM 超时）THEN THE Frontend SHALL 显示错误信息并允许用户重试
5. THE AI_Assistant SHALL 支持中文和英文描述输入
6. THE AI_Assistant SHALL 在 prompt 中包含现有 Skill 示例作为参考
7. WHEN 生成完成 THEN THE Frontend SHALL 提供"应用"和"重新生成"两个按钮

### 需求 7：AI 智能完善

**用户故事：** 作为 Skill 开发者，我想让 AI 分析现有 Skill 并提供改进建议。

#### 验收标准

1. WHEN 用户在编辑页面点击"AI 完善"按钮 THEN THE AI_Assistant SHALL 将当前 SKILL.md 和 Process_Script 发送给 LLM 分析
2. WHEN 分析完成 THEN THE AI_Assistant SHALL 返回改进建议列表，每条包含：类型（代码质量/错误处理/参数验证/文档完整性）、优先级（高/中/低）、描述、建议的代码修改
3. WHEN 用户选择应用某条建议 THEN THE Frontend SHALL 在编辑器中应用修改并高亮显示变更部分
4. THE Frontend SHALL 允许用户逐条选择是否应用建议
5. WHEN LLM 服务不可用 THEN THE Frontend SHALL 显示"AI 服务暂不可用"提示

### 需求 11：Skill 导入导出

**用户故事：** 作为 Skill 开发者，我想导入和导出 Skill，以便在不同环境之间共享。

#### 验收标准

1. WHEN 用户点击导出按钮 THEN THE Skill_System SHALL 将 Skill 目录打包为 ZIP 文件（包含 SKILL.md、scripts/、examples/）
2. WHEN 打包完成 THEN THE Frontend SHALL 触发浏览器文件下载
3. WHEN 用户点击导入按钮 THEN THE Frontend SHALL 显示文件选择对话框（接受 .zip 文件）
4. WHEN 用户选择 ZIP 文件 THEN THE Skill_System SHALL 验证 ZIP 内容（必须包含 SKILL.md）
5. IF ZIP 格式无效或缺少 SKILL.md THEN THE Skill_System SHALL 返回错误信息
6. IF 导入的 Skill ID 已存在 THEN THE Frontend SHALL 询问用户是否覆盖
7. WHEN 导入成功 THEN THE Skill_System SHALL 更新文件系统和缓存
8. THE Frontend SHALL 支持拖拽上传 ZIP 文件

### 需求 14：版本管理

**用户故事：** 作为 Skill 开发者，我想查看 Skill 的历史版本，以便在需要时回滚。

**实现方式**：使用文件系统的 `.versions/` 目录存储 JSON 快照，与现有"文件系统为主数据源"的架构一致。

#### 验收标准

1. WHEN 用户保存 Skill THEN THE Skill_System SHALL 在 `skills/{id}/.versions/` 目录创建版本快照（JSON 文件，包含 metadata、content、script、timestamp）
2. WHEN 用户点击版本历史按钮 THEN THE Frontend SHALL 显示所有历史版本列表（时间戳、版本号）
3. WHEN 用户选择某个历史版本 THEN THE Frontend SHALL 显示该版本内容与当前版本的差异对比
4. WHEN 用户点击回滚按钮 THEN THE Skill_System SHALL 用历史版本内容覆盖当前文件并更新缓存
5. THE Skill_System SHALL 保留最近 10 个版本快照，超过时删除最旧的
6. WHEN 回滚操作 THEN THE Skill_System SHALL 先创建当前版本的快照（防止误操作丢失数据）

### 需求 16：性能优化

**用户故事：** 作为系统管理员，我想确保 Skill 管理系统在 Skill 数量增长时仍能快速响应。

#### 验收标准

1. WHEN Skill 数量超过 50 个 THEN THE Frontend SHALL 使用虚拟滚动加载列表
2. WHEN 加载 Skill 列表 THEN THE Skill_System SHALL 优先从 PostgreSQL 缓存读取
3. WHEN 缓存未命中 THEN THE Skill_System SHALL 从文件系统扫描并更新缓存
4. THE Skill_System SHALL 在 500ms 内返回 Skill 列表
5. THE Text_Editor（Monaco Editor）SHALL 在 100ms 内响应用户输入
6. THE Frontend SHALL 在加载时显示骨架屏占位符
7. THE Frontend SHALL 对 Monaco Editor 和 Vue Flow 使用动态 import 懒加载

### 需求 17：错误处理和日志

**用户故事：** 作为系统管理员，我想查看 Skill 管理操作的错误日志，以便快速定位问题。

#### 验收标准

1. WHEN Skill 操作失败 THEN THE Skill_System SHALL 使用现有 logger 记录错误日志（包含时间戳、操作类型、错误信息、堆栈跟踪）
2. WHEN 记录日志 THEN THE Skill_System SHALL 按操作类型分类：create、update、delete、import、export、test、validate
3. THE Frontend SHALL 在 Skill 管理页面底部提供操作日志面板，显示最近 50 条操作记录
4. THE Frontend SHALL 支持按操作类型过滤日志
5. WHEN 操作失败 THEN THE Frontend SHALL 显示用户友好的错误消息（不暴露内部堆栈）

---

## P2 需求（远期愿景）

> 以下需求为远期规划，当前阶段不实施。记录在此以指导架构设计时预留扩展点。

### 需求 13：权限控制

**前置条件**：需要先建立用户认证系统（当前系统无用户认证）。

#### 概要

- 基于角色的访问控制（RBAC）：管理员、开发者、只读用户
- 权限级别：查看、编辑、删除、执行
- 审计日志记录所有敏感操作

### 需求 15：实时协作

**前置条件**：需要用户认证系统和 WebSocket 基础设施。

#### 概要

- 多用户同时编辑同一 Skill 时显示在线状态
- 编辑锁定机制防止冲突
- 基于乐观锁的冲突检测和解决

### 需求 18：国际化支持

#### 概要

- 支持中文和英文界面
- 使用 vue-i18n 实现
- 浏览器语言自动检测

### 需求 19：响应式设计

#### 概要

- 支持桌面和平板屏幕尺寸
- 移动端提供简化的只读视图

### 需求 21：中央 AI 助手面板

#### 概要

- 统一的 AI 助手侧边栏
- 支持自然语言对话交互
- 跨功能调用（从列表直接优化 Skill）

### 需求 23：安全加固

#### 概要

- Skill 代码执行沙箱（限制危险 API：child_process、fs.rm 等）
- 执行超时限制
- 文件系统操作限制在 Skill 目录内
- 传输加密（HTTPS）
- 审计日志

### 需求 24：可扩展性

#### 概要

- 自定义 Workflow 节点类型注册机制
- 第三方工具集成 API
- Git 集成进行版本控制
