# 实施计划：Skill 工作流编排系统

## 概述

本实施计划将 Skill 工作流编排系统的开发分为三个阶段：P0（核心功能）、P1（增强功能）和 P2（远期功能）。每个任务都追溯到需求文档中的具体需求编号和设计文档中的对应组件。

**技术栈：**
- 前端：Vue 3 + TypeScript + Element Plus + Vite + Monaco Editor + Vue Flow
- 后端：Bun + Hono + PostgreSQL
- AI：DashScope LLM（LLM 转换功能）
- 测试：bun:test

**实施原则：**
1. 优先实现 P0 核心功能，确保 DSL 规范和模式切换可用
2. 每个功能模块包含实现任务和测试任务
3. 测试任务标记为可选（*），可根据时间安排选择性实施
4. 增量开发，每个任务都可独立验证

---

## P0 阶段：核心功能

### 阶段目标
实现工作流 DSL 规范的类型定义、解析器、序列化器、格式校验器，以及双模式无缝切换的核心机制。

---

## 任务列表

- [x] 1. WorkflowDSL 类型定义
  - 创建 `packages/web/src/types/workflow-dsl.ts`
  - 定义 WorkflowDSLVersion、WorkflowSource、WorkflowDSLNode、WorkflowDSLEdge、WorkflowDSL 等核心类型
  - 定义各节点类型的 Config 接口：InputNodeConfig、OutputNodeConfig、ConditionNodeConfig、TransformNodeConfig、ApiNodeConfig、LoopNodeConfig、ParallelNodeConfig
  - 定义 SkillFrontmatter 增强接口（含可选 workflow 字段）
  - 定义 FormatValidationResult、FormatError、FormatWarning、FixSuggestion 校验结果类型
  - 定义 CompatibilityStatus、CompatibilityResult 兼容性类型
  - _需求：1.1, 1.2, 1.5, 1.6, 1.7_

- [x] 2. DSL 解析器实现
  - 创建 `packages/web/src/utils/workflow-dsl-parser.ts`
  - [x] 2.1 实现 parseWorkflowDSL 函数
    - 从 YAML frontmatter 文本中提取 workflow 字段
    - 解析节点数组，根据 type 字段验证 config 结构
    - 解析连接数组，验证 source/target 引用有效性
    - 解析 variables 全局变量
    - 返回 `{ success, data, errors }` 结构
    - _需求：1.8_
  - [x] 2.2 实现 dslToWorkflowData 函数
    - 将 WorkflowDSL 转换为现有的 WorkflowData 格式（兼容 Vue Flow 和 workflow-converter.ts）
    - 保留节点 position、config 等全部信息
    - _需求：1.5, 1.6_
  - [x] 2.3 实现 workflowDataToDSL 函数
    - 将 WorkflowData 转换为 WorkflowDSL
    - 设置 version 为 "1.0"，source 参数可指定
    - _需求：1.2_
  - [x] 2.4 编写 DSL 解析器测试
    - TV-1.1：有效 workflow 解析完整性
    - TV-1.2：旧格式向后兼容
    - TV-1.3：序列化 → 反序列化往返测试
    - TV-1.4：语法错误的 YAML 返回明确错误
    - TV-1.5：7 种节点类型解析覆盖
    - TV-1.6：变量引用解析
    - _验证需求：1.1-1.9_

- [x] 3. DSL 序列化器实现
  - 创建 `packages/web/src/utils/workflow-dsl-serializer.ts`
  - [x] 3.1 实现 serializeWorkflowDSL 函数
    - 将 WorkflowDSL 对象转换为格式化的 YAML 文本
    - 节点按 id 排序输出，保持稳定输出顺序
    - config 中的多行字符串使用 YAML 块标量语法
    - _需求：1.9_
  - [x] 3.2 实现 mergeWorkflowToFrontmatter 函数
    - 解析现有 frontmatter，保留 name、description、version、author 等基础字段
    - 替换或添加 workflow 字段
    - 同步更新 params 字段（从 input 节点的 parameters 生成）
    - _需求：4.2_
  - [x] 3.3 编写序列化器测试
    - 往返测试：serialize → parse 数据一致
    - merge 测试：保留原有基础字段，workflow 正确合并
    - _验证需求：1.9, 4.2_

- [x] 4. 格式校验器实现
  - 创建 `packages/web/src/utils/workflow-format-validator.ts`
  - [x] 4.1 实现 validateWorkflowFormat 函数
    - YAML 语法校验（捕获解析异常并定位行号）
    - 必填字段校验：name、description
    - workflow 结构校验：
      - 节点 ID 唯一性
      - edge 的 source/target 引用有效节点
      - 恰好一个 input 节点和一个 output 节点
      - 每种节点类型的必填 config 字段
    - 连接有效性校验：
      - 无循环依赖（复用现有 detectCycle 函数）
      - output 节点无出边
      - input 节点无入边
      - 端口类型兼容性
    - 返回 FormatValidationResult（errors、warnings、fixable）
    - _需求：2.1, 2.2_
  - [x] 4.2 实现 applyFix 函数
    - 缺少必填字段 → 添加默认值
    - 节点 ID 重复 → 重命名（添加 _2 后缀并更新 edge 引用）
    - 缺少 input/output 节点 → 添加默认节点
    - 缺少 edge id → 自动生成 `e_${source}_${target}`
    - 支持 fixIndex=-1 批量修复
    - _需求：3.1, 3.2, 3.3, 3.4_
  - [x] 4.3 编写格式校验器测试
    - TV-2.1：有效工作流 0 错误
    - TV-2.2：缺少 input 节点报错
    - TV-2.3：循环依赖报错
    - TV-2.4：ID 重复报错
    - TV-2.5：edge 引用不存在节点报错
    - TV-2.6：50 节点校验 < 200ms
    - TV-3.1：缺少 input 自动修复
    - TV-3.2：ID 重复自动修复
    - TV-3.3：批量修复
    - TV-3.4：不可修复错误无修复按钮
    - _验证需求：2.1-2.6, 3.1-3.5_

- [x] 5. 兼容性检测器实现
  - 创建 `packages/web/src/utils/compatibility-detector.ts`
  - 实现 detectCompatibility 函数
    - 有效 workflow → "supported"（已支持）
    - 无 workflow + 简单代码模式 → "convertible"（可转换）
    - 无 workflow + 复杂代码模式 → "manual"（需手动适配）
    - 无 workflow + 无 script → "legacy"（旧格式）
  - 实现不支持代码模式检测：递归函数、类定义、生成器、eval/Function、装饰器
  - _需求：6.1, 6.2, 6.3, 6.4_
  - [x] 5.1 编写兼容性检测器测试
    - TV-6.1 ~ TV-6.4 覆盖
    - _验证需求：6.1-6.4_

- [x] 6. 模式切换器核心实现
  - 创建 `packages/web/src/utils/mode-switcher.ts`
  - [x] 6.1 实现 switchToTextMode 函数
    - 接收 WorkflowData → 调用 DSL 序列化器 → 合并到 frontmatter
    - 调用现有 workflowToCode 生成 process.ts
    - 返回更新后的 metadata 和 script
    - _需求：4.2_
  - [x] 6.2 实现 switchToWorkflowMode 函数
    - 解析 frontmatter 中的 workflow YAML
    - 调用 DSL 解析器 → 转换为 WorkflowData
    - 校验有效性，返回 workflowData 或错误信息
    - _需求：4.3_
  - [x] 6.3 实现草稿管理（saveDraft / loadDraft / clearDraft）
    - localStorage 存储，24h 过期
    - key 格式：`skill_draft_${skillId}_${mode}`
    - _需求：4.5_
  - [x] 6.4 实现最后编辑模式记忆
    - localStorage 存储，key：`skill_last_mode_${skillId}`
    - _需求：5.3_
  - [x] 6.5 编写模式切换器测试
    - TV-4.1：工作流 → 文本数据一致
    - TV-4.2：文本（有效 workflow）→ 工作流数据一致
    - TV-4.8：往返测试
    - TV-5.1 ~ TV-5.3：状态同步测试
    - _验证需求：4.1-4.8, 5.1-5.4_

- [x] 7. 前端编辑器集成 — 格式校验
  - 修改 `packages/web/src/views/SkillEditor.vue`
  - [x] 7.1 集成实时格式校验
    - 在 Monaco Editor 的 onDidChangeModelContent 中添加 300ms 防抖的校验调用
    - 校验结果通过 Monaco markers API 标记到编辑器（红色波浪线=错误，黄色=警告）
    - _需求：2.1, 2.3, 2.4_
  - [x] 7.2 实现格式校验状态栏
    - 在编辑器区域与底部操作栏之间添加状态条组件
    - 左侧：兼容性状态标签（彩色圆点 + 文字）
    - 右侧：错误/警告计数 或 "✓ 校验通过"
    - _需求：2.5, 6.1_
  - [x] 7.3 实现快速修复功能
    - 有可修复错误时在状态栏显示"快速修复(N)"按钮
    - 点击弹出修复预览面板（diff 展示）
    - 提供"全部修复"一键操作
    - _需求：3.1, 3.3, 3.4_
  - [x] 7.4 实现兼容性提示与转换入口
    - "可转换"状态显示"一键转换为工作流格式"按钮
    - "需手动适配"显示原因列表
    - _需求：6.2, 6.3_

- [x] 8. 前端编辑器集成 — 模式切换增强
  - 修改 `packages/web/src/views/SkillEditor.vue`
  - [x] 8.1 重构模式切换按钮
    - 替换现有切换按钮为药丸按钮组（"文本编辑" | "工作流"）
    - 当前模式深色高亮，0.2s 过渡动画
    - _需求：4.1_
  - [x] 8.2 实现切换确认对话框
    - 检测未保存更改时弹出选项卡片式对话框
    - 三个选项：保存并切换、放弃更改、取消
    - _需求：4.4_
  - [x] 8.3 实现文本→工作流无 workflow 时的选项面板
    - 对话框展示两个选项卡片：AI 智能转换（推荐）、创建空白工作流
    - "留在文本模式"文字链接
    - _需求：4.3_
  - [x] 8.4 实现切换失败回滚
    - 切换前保存当前状态快照
    - 切换失败时恢复快照
    - 显示错误提示
    - _需求：4.6_
  - [x] 8.5 实现草稿自动保存与恢复
    - 内容变更后 3s 自动保存草稿
    - 页面加载时检测草稿并提示恢复
    - _需求：4.5, 5.3_
  - [x] 8.6 实现画布视口恢复
    - 切换到工作流模式时从 localStorage 恢复 zoom/pan 状态
    - _需求：5.4_

- [x] 9. 前端编辑器集成 — YAML 自动补全
  - [x] 9.1 创建 Monaco 自动补全 Provider
    - 创建 `packages/web/src/utils/workflow-completion-provider.ts`
    - 注册 Monaco CompletionItemProvider（语言：yaml/markdown）
    - 实现节点类型补全（`type:` 后提示 7 种节点类型）
    - 实现配置字段补全（根据当前节点 type 提示对应 config 字段）
    - 实现节点 ID 补全（`source:`/`target:` 后提示已定义的节点 ID）
    - 实现变量补全（`${` 后提示全局变量和上游节点引用）
    - 补全项包含描述文本和类型标注
    - _需求：7.1, 7.2, 7.3_
  - [x] 9.2 创建工作流代码片段
    - 创建 `packages/web/src/utils/workflow-snippets.ts`
    - 注册 9 个代码片段（wf-node-input/output/api/condition/transform/loop/parallel、wf-edge、wf-full）
    - 每个片段包含 Tab Stop
    - _需求：8.1, 8.2, 8.3_
  - [x] 9.3 在 SkillEditor.vue 中注册补全和片段
    - Monaco Editor 初始化时注册 CompletionProvider 和 Snippets
    - 仅在编辑 SKILL.md 文件时激活
    - _需求：7.1, 8.1_

- [x] 10. 后端支持 — DSL 解析与校验
  - [x] 10.1 修改 parser.ts 支持 workflow 字段
    - 修改 `packages/agent-service/src/skills/parser.ts`
    - 扩展 SkillMetadata 接口添加可选 workflow 字段
    - 解析 YAML frontmatter 时提取 workflow 对象
    - 无 workflow 字段时正常返回（向后兼容）
    - _需求：1.4_
  - [x] 10.2 新增 POST /api/skills/validate-workflow 端点
    - 修改 `packages/agent-service/src/routes/skills.ts`
    - 接收 YAML 文本，执行后端校验
    - 返回 `{ valid, errors, warnings }`
    - _需求：2.2_
  - [x] 10.3 编写后端测试
    - parser.ts 解析含 workflow 的 SKILL.md
    - validate-workflow 端点正常/异常场景
    - _验证需求：1.4, 2.2_

- [x] 11. P0 阶段检查点
  - 确保所有 P0 核心功能正常工作
  - 运行所有测试
  - 验证向后兼容性：现有技能加载、执行不受影响
  - 验证模式切换往返数据一致性
  - 验证格式校验响应时间 < 200ms
  - 验证模式切换响应时间 < 500ms

---

## P1 阶段：增强功能

### 阶段目标
实现 LLM 智能转换、增强节点配置面板、节点模板预设、工作流预览调试和撤销/重做增强。

---

- [x] 12. LLM 辅助转换 — 后端
  - [x] 12.1 新增 POST /api/skills/:id/convert-to-workflow 端点（SSE 流式）
    - 修改 `packages/agent-service/src/routes/skills.ts`
    - 接收 metadata + script，调用 DashScope LLM
    - 设计 LLM Prompt（包含 DSL 规范说明 + 节点映射规则 + few-shot 示例）
    - SSE 事件：progress（步骤进度）、result（转换结果）、error（错误）
    - 超时限制：15s
    - _需求：9.1, 9.6_
  - [x] 12.2 实现 LLM Prompt 模板
    - 创建 `packages/agent-service/src/skills/workflow-prompt.ts`
    - 包含 DSL 规范摘要、节点类型映射规则、现有技能的 few-shot 示例
    - 支持中英文输入
    - _需求：9.5_
  - [ ] 12.3 编写 LLM 转换测试
    - TV-9.1 ~ TV-9.4 覆盖
    - _验证需求：9.1-9.7_

- [x] 13. LLM 辅助转换 — 前端
  - [x] 13.1 实现转换进度对话框
    - 创建 `packages/web/src/components/WorkflowConvertDialog.vue`
    - 进度条 + 步骤列表（5 步）
    - 取消按钮
    - SSE 连接管理
    - _需求：9.2_
  - [x] 13.2 实现转换结果对比面板
    - 左右对比布局：原始代码 | 工作流 DSL
    - 标记不支持的代码段（黄色高亮）
    - 底部操作：应用转换、修改后应用、取消
    - _需求：9.3, 9.4, 9.5_
  - [x] 13.3 集成到 SkillEditor.vue
    - 在底部操作栏添加"转换为工作流格式"按钮
    - 在模式切换无 workflow 面板中集成 AI 转换入口
    - LLM 服务不可用时隐藏转换入口，显示提示
    - _需求：9.1, 9.7_

- [x] 14. 增强节点配置面板
  - 修改 `packages/web/src/components/WorkflowDesigner.vue`
  - [x] 14.1 重构 API 节点配置面板
    - 创建 `packages/web/src/components/node-configs/ApiNodeConfigPanel.vue`
    - URL 输入框（支持变量自动补全提示）
    - HTTP 方法下拉选择器
    - Headers 键值对编辑器（可添加/删除行）
    - Body JSON 编辑器（使用小型 Monaco Editor，支持变量高亮）
    - 高级设置折叠区（超时、重试、错误处理）
    - _需求：10.2_
  - [x] 14.2 重构 Condition 节点配置面板
    - 创建 `packages/web/src/components/node-configs/ConditionNodeConfigPanel.vue`
    - 双模式切换：可视化构建器 / 表达式编辑
    - 可视化构建器：变量选择器 + 操作符下拉 + 值输入
    - 实时表达式预览
    - true/false 分支目标节点显示
    - _需求：10.3_
  - [x] 14.3 重构 Transform 节点配置面板
    - 创建 `packages/web/src/components/node-configs/TransformNodeConfigPanel.vue`
    - 操作类型选择器（按钮组：map/filter/reduce/custom）
    - 表达式编辑器
    - 数据输入/输出预览区
    - _需求：10.4_
  - [x] 14.4 统一配置面板实时验证和同步
    - 配置变更实时校验，错误时输入框标红
    - 配置变更实时同步到 WorkflowDSL（通过 emit 事件）
    - _需求：10.5, 10.6_
  - [ ]* 14.5 编写节点配置面板测试
    - TV-10.1 ~ TV-10.4 覆盖
    - _验证需求：10.1-10.6_

- [x] 15. 节点模板与预设
  - 修改 `packages/web/src/components/WorkflowDesigner.vue`
  - [x] 15.1 重构节点面板布局
    - 分为三组：基础节点（7 种）、快捷模板（6 种预设）、自定义模板
    - 基础节点使用图标网格布局
    - 模板使用列表卡片布局（图标 + 名称 + 描述）
    - _需求：11.1, 11.2_
  - [x] 15.2 实现预设节点模板数据
    - 定义 6 种预设模板的默认配置
    - HTTP GET/POST、数据过滤/映射、空值检查、数组遍历
    - _需求：11.1_
  - [x] 15.3 实现自定义模板功能
    - 右键节点 → "保存为模板"
    - 模板管理面板：查看、删除、导出、导入
    - localStorage 存储
    - _需求：11.3, 11.4_
  - [ ]* 15.4 编写节点模板测试
    - TV-11.1 ~ TV-11.3 覆盖
    - _验证需求：11.1-11.4_

- [x] 16. 工作流预览与调试
  - 修改 `packages/web/src/components/WorkflowDesigner.vue`
  - [x] 16.1 实现执行路径预览动画
    - 拓扑排序获取执行顺序
    - 按顺序依次高亮节点和连接线（脉冲动画）
    - 节点状态样式：待执行（灰）、执行中（蓝脉冲）、已完成（绿）、失败（红）
    - _需求：12.1_
  - [x] 16.2 实现模拟参数输入
    - 预览前弹出参数输入面板（基于 input 节点的 parameters 生成表单）
    - 模拟数据在节点间流转
    - _需求：12.2_
  - [x] 16.3 实现数据气泡显示
    - 已完成节点上方显示数据预览气泡
    - condition 节点显示实际走的分支
    - _需求：12.3, 12.4_
  - [x] 16.4 实现预览速度控制
    - 工具栏添加预览控制条：播放/暂停/停止 + 速度选择（慢/中/快）
    - _需求：12.5_
  - [ ]* 16.5 编写预览功能测试
    - TV-12.1 ~ TV-12.3 覆盖
    - _验证需求：12.1-12.5_

- [x] 17. 撤销/重做增强
  - 修改 `packages/web/src/components/WorkflowDesigner.vue`
  - [x] 17.1 实现工作流操作历史栈
    - 创建 `packages/web/src/utils/workflow-history.ts`
    - 记录操作：添加/删除节点、添加/删除连接、移动节点、修改配置
    - 最多 50 步，超出丢弃最早的
    - _需求：13.2_
  - [x] 17.2 实现撤销/重做逻辑
    - undo：从历史栈弹出最近操作，反向执行
    - redo：从 redo 栈弹出操作，正向执行
    - 新操作清空 redo 栈
    - _需求：13.2, 13.4_
  - [x] 17.3 集成快捷键和工具栏
    - Ctrl+Z 撤销、Ctrl+Shift+Z / Ctrl+Y 重做
    - 工具栏按钮在无操作时 disabled
    - 模式切换时重置历史栈
    - _需求：13.3, 13.4, 13.5_
  - [ ]* 17.4 编写撤销/重做测试
    - TV-13.1 ~ TV-13.4 覆盖
    - _验证需求：13.1-13.5_

- [x] 18. 前端节点样式优化
  - [x] 18.1 设计节点卡片样式
    - 每种节点类型独有的边框/背景色
    - input=蓝、output=绿、api=紫、condition=橙、transform=青、loop=黄、parallel=红
    - 节点内显示类型图标 + 标签名
    - 选中态阴影加深
    - _设计文档：节点样式设计_
  - [x] 18.2 设计连接线样式
    - data 类型连接：实线
    - control 类型连接：虚线
    - condition 分支标签（true/false）
    - 连接悬停高亮效果
    - _设计文档：连接类型说明_

- [x] 19. P1 阶段检查点
  - 确保所有 P1 功能正常工作
  - LLM 转换端到端流程通畅
  - 节点配置面板覆盖所有 7 种节点类型
  - 工作流预览动画流畅
  - 撤销/重做功能稳定

---

## P2 阶段：远期功能

### 阶段目标
实现自定义节点类型、工作流模板市场和团队协作等高级功能。

---

- [ ] 20. 自定义节点类型注册
  - 设计节点类型注册机制
  - 自定义节点包含 config schema + 代码生成模板
  - 注册后自动出现在节点面板
  - _需求：14_

- [ ] 21. 工作流模板市场
  - 预制工作流模板（API 聚合、数据清洗等）
  - 从模板一键创建技能
  - _需求：15_

- [ ] 22. 团队协作设计
  - WebSocket 实时协作基础设施
  - 多用户同时编辑同一工作流
  - _需求：16_

---

## 需求追溯矩阵

| 需求编号 | 需求名称 | 对应任务 |
|---------|---------|---------|
| 需求 1 | 工作流 DSL 规范定义 | 任务 1, 2, 3, 10.1 |
| 需求 2 | 工作流格式实时校验 | 任务 4, 7.1, 7.2, 10.2 |
| 需求 3 | 格式自动修复建议 | 任务 4.2, 7.3 |
| 需求 4 | 双模式无缝切换 | 任务 6, 8.1-8.6 |
| 需求 5 | 模式切换状态同步 | 任务 6.4, 8.5, 8.6 |
| 需求 6 | 格式兼容性智能检测 | 任务 5, 7.2, 7.4 |
| 需求 7 | YAML 智能自动补全 | 任务 9.1 |
| 需求 8 | 工作流代码片段 | 任务 9.2 |
| 需求 9 | LLM 辅助格式转换 | 任务 12, 13 |
| 需求 10 | 增强节点配置面板 | 任务 14 |
| 需求 11 | 节点模板与预设 | 任务 15 |
| 需求 12 | 工作流预览与调试 | 任务 16 |
| 需求 13 | 撤销/重做增强 | 任务 17 |

## 测试验证追溯矩阵

| 测试编号 | 测试内容 | 对应任务 | 验证需求 |
|---------|---------|---------|---------|
| TV-1.1~1.6 | DSL 解析器测试 | 2.4 | 需求 1 |
| TV-2.1~2.7 | 格式校验器测试 | 4.3 | 需求 2 |
| TV-3.1~3.4 | 自动修复测试 | 4.3 | 需求 3 |
| TV-4.1~4.8 | 模式切换测试 | 6.5 | 需求 4 |
| TV-5.1~5.4 | 状态同步测试 | 6.5 | 需求 5 |
| TV-6.1~6.4 | 兼容性检测测试 | 5.1 | 需求 6 |
| TV-7.1~7.4 | 自动补全测试 | 9.1 | 需求 7 |
| TV-8.1~8.3 | 代码片段测试 | 9.2 | 需求 8 |
| TV-9.1~9.4 | LLM 转换测试 | 12.3 | 需求 9 |
| TV-10.1~10.4 | 节点配置面板测试 | 14.5 | 需求 10 |
| TV-11.1~11.3 | 节点模板测试 | 15.4 | 需求 11 |
| TV-12.1~12.3 | 工作流预览测试 | 16.5 | 需求 12 |
| TV-13.1~13.4 | 撤销/重做测试 | 17.4 | 需求 13 |
