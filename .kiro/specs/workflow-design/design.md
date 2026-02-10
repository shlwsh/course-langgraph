# 设计文档

## 概述

Skill 工作流编排系统是在现有 Skill 可视化管理系统基础上的增强，核心目标是通过引入统一的工作流 DSL 规范，实现文本编辑模式与工作流设计模式的真正无缝切换。系统延续现有技术栈，前端使用 Vue 3 + TypeScript + Element Plus，后端扩展 Agent Service（Bun + Hono）。

### 设计目标

1. **统一数据模型**：通过 Workflow DSL 消除文本和工作流两种模式的数据隔阂
2. **人性化交互**：大胆简洁的界面设计，所有操作路径不超过 3 步
3. **稳定可靠**：模式切换零数据丢失，异常场景有完善的降级和恢复策略
4. **高性能**：格式校验 < 200ms，模式切换 < 500ms
5. **渐进式**：完全兼容现有技能格式，新功能不破坏已有系统

### 技术栈

**前端（延用现有）：**
- Vue 3 + TypeScript + Vite
- Element Plus UI 组件库
- Monaco Editor（代码编辑器）
- Vue Flow（工作流可视化画布）
- Pinia（状态管理）

**后端（延用现有）：**
- Bun 运行时 + Hono 框架
- PostgreSQL（skills_metadata.workflow JSONB 字段）
- DashScope LLM（LLM 转换功能）

---

## 架构设计

### 系统架构图

```mermaid
graph TB
    subgraph "前端层"
        TextEditor[文本编辑模式<br/>Monaco Editor]
        WFDesigner[工作流设计模式<br/>Vue Flow]
        ModeSwitcher[模式切换器]
    end

    subgraph "DSL 层（新增核心）"
        DSLParser[DSL 解析器]
        DSLSerializer[DSL 序列化器]
        FormatValidator[格式校验器]
        CompatDetector[兼容性检测器]
        AutoComplete[自动补全引擎]
        AutoFixer[自动修复引擎]
    end

    subgraph "AI 层"
        LLMConverter[LLM 转换器]
        DashScope[DashScope API]
    end

    subgraph "已有基础设施"
        SkillAPI[Skill REST API]
        FileSystem[文件系统]
        PG[(PostgreSQL)]
        SkillStore[Pinia Store]
    end

    TextEditor -->|YAML 文本| DSLParser
    DSLParser -->|WorkflowData| WFDesigner
    WFDesigner -->|WorkflowData| DSLSerializer
    DSLSerializer -->|YAML 文本| TextEditor

    ModeSwitcher --> DSLParser
    ModeSwitcher --> DSLSerializer
    ModeSwitcher --> FormatValidator

    TextEditor --> FormatValidator
    TextEditor --> AutoComplete
    TextEditor --> AutoFixer
    FormatValidator --> CompatDetector

    LLMConverter --> DashScope
    ModeSwitcher -->|无 workflow 时| LLMConverter

    SkillAPI --> FileSystem
    SkillAPI --> PG
    SkillStore --> SkillAPI
```

### 数据流架构

```
┌── 文本编辑模式 ──┐          ┌── 工作流设计模式 ──┐
│                   │          │                     │
│  Monaco Editor    │          │  Vue Flow 画布      │
│  (YAML 编辑)      │          │  (可视化节点)        │
│                   │          │                     │
└────────┬──────────┘          └──────────┬──────────┘
         │                                │
    DSL Serializer                   DSL Parser
    (WorkflowData → YAML)           (YAML → WorkflowData)
         │                                │
         └────────────┬───────────────────┘
                      │
         ┌────────────▼───────────────────┐
         │    统一数据模型 WorkflowDSL      │
         │                                 │
         │  SKILL.md frontmatter:          │
         │    workflow:                     │
         │      version: "1.0"             │
         │      source: "workflow"          │
         │      nodes: [...]               │
         │      edges: [...]               │
         │      variables: {...}           │
         │                                 │
         └────────────┬───────────────────┘
                      │
              ┌───────▼───────┐
              │  持久化存储     │
              │  文件系统(主)   │
              │  PostgreSQL    │
              │  localStorage  │
              └───────────────┘
```

### 模块划分

#### 新增前端模块

1. **DSL 核心模块**
   - `workflow-dsl.ts` — WorkflowDSL 类型定义
   - `workflow-dsl-parser.ts` — YAML 解析器
   - `workflow-dsl-serializer.ts` — YAML 序列化器

2. **格式校验模块**
   - `workflow-format-validator.ts` — 增强格式校验器
   - `workflow-auto-fixer.ts` — 自动修复引擎

3. **编辑辅助模块**
   - `workflow-completion-provider.ts` — Monaco 自动补全
   - `workflow-snippets.ts` — 代码片段注册

4. **模式切换模块**
   - `mode-switcher.ts` — 模式切换核心逻辑
   - `compatibility-detector.ts` — 兼容性检测

5. **LLM 转换模块**
   - `workflow-llm-converter.ts` — LLM 辅助转换

#### 修改现有模块

| 模块 | 修改内容 |
|------|---------|
| `SkillEditor.vue` | 集成格式校验面板、模式切换增强、自动补全 |
| `WorkflowDesigner.vue` | 增强节点配置面板、预览功能、节点模板 |
| `workflow-converter.ts` | 适配新 DSL 格式（保留现有转换逻辑作为降级） |
| `workflow-validator.ts` | 增加 DSL 语义校验规则 |
| `parser.ts`（后端） | 支持解析 workflow 字段 |
| `skills.ts`（后端路由） | 新增 LLM 转换和 DSL 校验端点 |

---

## 组件和接口

### 前端组件

#### WorkflowDSL 类型定义

```typescript
// packages/web/src/types/workflow-dsl.ts

/** DSL 版本 */
type WorkflowDSLVersion = '1.0';

/** 数据来源标记 */
type WorkflowSource = 'workflow' | 'text' | 'imported';

/** 输入参数定义 */
interface InputParameter {
  name: string;
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description: string;
  required: boolean;
  default?: any;
  validation?: {
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    minimum?: number;
    maximum?: number;
    enum?: any[];
  };
}

/** Input 节点配置 */
interface InputNodeConfig {
  parameters: InputParameter[];
}

/** Output 节点配置 */
interface OutputNodeConfig {
  returnType: string;
  returnDescription: string;
  fields?: Array<{ name: string; type: string; description?: string }>;
}

/** Condition 节点配置 */
interface ConditionNodeConfig {
  expression: string;
  description?: string;
}

/** Transform 节点配置 */
interface TransformNodeConfig {
  operation: 'map' | 'filter' | 'reduce' | 'custom';
  expression: string;
  description?: string;
}

/** API 节点配置 */
interface ApiNodeConfig {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: string;
  timeout?: number;
  retry?: number;
  retryDelay?: number;
  errorHandler?: 'throw' | 'ignore' | 'fallback';
  fallbackValue?: any;
}

/** Loop 节点配置 */
interface LoopNodeConfig {
  iterator: string;
  indexVar?: string;
  source: string;
  maxIterations?: number;
  breakCondition?: string;
}

/** Parallel 节点配置 */
interface ParallelNodeConfig {
  concurrency?: number;
  errorStrategy: 'all' | 'allSettled' | 'race';
  timeout?: number;
}

/** 节点配置联合类型 */
type NodeConfig =
  | InputNodeConfig
  | OutputNodeConfig
  | ConditionNodeConfig
  | TransformNodeConfig
  | ApiNodeConfig
  | LoopNodeConfig
  | ParallelNodeConfig;

/** 工作流 DSL 节点 */
interface WorkflowDSLNode {
  id: string;
  type: 'input' | 'output' | 'condition' | 'transform' | 'api' | 'loop' | 'parallel';
  label: string;
  position: { x: number; y: number };
  config: NodeConfig;
}

/** 工作流 DSL 连接 */
interface WorkflowDSLEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  type?: 'data' | 'control' | 'default';
  label?: string;
}

/** 工作流 DSL 定义 */
interface WorkflowDSL {
  version: WorkflowDSLVersion;
  source: WorkflowSource;
  variables?: Record<string, any>;
  nodes: WorkflowDSLNode[];
  edges: WorkflowDSLEdge[];
}

/** SKILL.md 增强的 frontmatter */
interface SkillFrontmatter {
  name: string;
  description: string;
  version?: string;
  author?: string;
  workflow?: WorkflowDSL;
  params?: ParameterSchema;
  tags?: string[];
}

/** 格式校验结果 */
interface FormatValidationResult {
  valid: boolean;
  errors: FormatError[];
  warnings: FormatWarning[];
  fixable: FixSuggestion[];
}

interface FormatError {
  type: 'syntax' | 'structure' | 'reference' | 'cycle' | 'config';
  message: string;
  line?: number;
  column?: number;
  nodeId?: string;
}

interface FormatWarning {
  type: 'unused' | 'deprecated' | 'performance';
  message: string;
  line?: number;
}

interface FixSuggestion {
  errorIndex: number;
  description: string;
  patch: { line: number; oldText: string; newText: string };
}

/** 兼容性检测结果 */
type CompatibilityStatus = 'supported' | 'convertible' | 'manual' | 'legacy';

interface CompatibilityResult {
  status: CompatibilityStatus;
  reasons?: string[];
}
```

#### DSL 解析器接口

```typescript
// packages/web/src/utils/workflow-dsl-parser.ts

/**
 * 从 SKILL.md 的 YAML frontmatter 中提取 WorkflowDSL
 * @param yamlContent - YAML frontmatter 文本
 * @returns 解析结果（包含数据或错误）
 */
function parseWorkflowDSL(yamlContent: string): {
  success: boolean;
  data?: WorkflowDSL;
  errors?: FormatError[];
}

/**
 * 将 WorkflowDSL 转换为现有的 WorkflowData 格式（兼容 Vue Flow）
 */
function dslToWorkflowData(dsl: WorkflowDSL): WorkflowData

/**
 * 将现有的 WorkflowData 转换为 WorkflowDSL 格式
 */
function workflowDataToDSL(data: WorkflowData, source?: WorkflowSource): WorkflowDSL
```

#### DSL 序列化器接口

```typescript
// packages/web/src/utils/workflow-dsl-serializer.ts

/**
 * 将 WorkflowDSL 序列化为 YAML 文本
 * @param dsl - 工作流 DSL 对象
 * @returns YAML 格式文本
 */
function serializeWorkflowDSL(dsl: WorkflowDSL): string

/**
 * 将 WorkflowDSL 合并到 SKILL.md 的 frontmatter 中
 * @param existingFrontmatter - 现有的 frontmatter 文本
 * @param dsl - 要合并的工作流 DSL
 * @returns 合并后的 frontmatter 文本
 */
function mergeWorkflowToFrontmatter(existingFrontmatter: string, dsl: WorkflowDSL): string
```

#### 格式校验器接口

```typescript
// packages/web/src/utils/workflow-format-validator.ts

/**
 * 校验工作流 DSL 格式
 * @param yamlContent - YAML 文本
 * @returns 校验结果（错误列表、警告列表、可修复项）
 */
function validateWorkflowFormat(yamlContent: string): FormatValidationResult

/**
 * 应用自动修复
 * @param yamlContent - 原始 YAML
 * @param fixIndex - 要应用的修复项索引（-1 为全部）
 * @returns 修复后的 YAML
 */
function applyFix(yamlContent: string, fixIndex: number): string
```

#### 模式切换器接口

```typescript
// packages/web/src/utils/mode-switcher.ts

interface SwitchResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * 从工作流模式切换到文本模式
 * @param workflowData - 当前画布数据
 * @param existingMetadata - 现有 SKILL.md frontmatter
 * @returns 更新后的 SKILL.md 内容和 process.ts 代码
 */
function switchToTextMode(
  workflowData: WorkflowData,
  existingMetadata: string
): SwitchResult & { metadata?: string; script?: string }

/**
 * 从文本模式切换到工作流模式
 * @param metadata - SKILL.md frontmatter
 * @returns 工作流数据或错误信息
 */
function switchToWorkflowMode(
  metadata: string
): SwitchResult & { workflowData?: WorkflowData }

/**
 * 保存草稿到 localStorage
 */
function saveDraft(skillId: string, mode: string, content: any): void

/**
 * 恢复草稿
 */
function loadDraft(skillId: string, mode: string): any | null
```

#### 兼容性检测器接口

```typescript
// packages/web/src/utils/compatibility-detector.ts

/**
 * 检测技能的工作流兼容性
 * @param metadata - SKILL.md frontmatter
 * @param script - process.ts 内容
 * @returns 兼容性状态和原因
 */
function detectCompatibility(metadata: string, script?: string): CompatibilityResult
```

### 后端 API 接口

#### 新增端点

```typescript
// POST /api/skills/:id/convert-to-workflow (SSE 流式)
// LLM 辅助转换为工作流格式
interface ConvertToWorkflowRequest {
  metadata: string;   // SKILL.md 内容
  script: string;     // process.ts 内容
}
// 响应：SSE 流
// event: progress  data: { step: string, progress: number }
// event: result    data: { workflow: WorkflowDSL, issues: ConversionIssue[] }
// event: error     data: { message: string }

// POST /api/skills/validate-workflow
// 校验工作流 DSL 格式（后端校验，用于保存前最终确认）
interface ValidateWorkflowRequest {
  yaml: string;
}
interface ValidateWorkflowResponse {
  valid: boolean;
  errors: FormatError[];
  warnings: FormatWarning[];
}
```

---

## 前端界面设计

### 设计原则

- **大胆简洁**：去除冗余元素，重要操作醒目突出
- **人性化**：操作路径短，状态可见，错误可恢复
- **一致性**：与现有 Element Plus 主题保持一致

### 编辑器整体布局

#### 文本编辑模式

```
┌──────────────────────────────────────────────────────────────┐
│  ← │ 技能名 (skill-id) │ [文本编辑][工作流] │ [测试][保存]    │
│     │                   │  ▲ 当前模式高亮    │                │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐    │
│  │  ● 已支持工作流模式              0 错误  0 警告  ✓    │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  ┌── 文件 ──┐  ┌── 编辑器 ──────────────────────────────┐   │
│  │           │  │                                        │   │
│  │  SKILL.md │  │  ---                                   │   │
│  │  ●        │  │  name: "搜索技能"                      │   │
│  │           │  │  description: "通过 API 搜索"           │   │
│  │  process  │  │  workflow:                              │   │
│  │  .ts      │  │    version: "1.0"                      │   │
│  │           │  │    source: "workflow"                   │   │
│  │  [+]      │  │    nodes:                              │   │
│  │           │  │      - id: input_1                     │   │
│  └───────────┘  │        type: input                     │   │
│                  │        ...                             │   │
│                  └────────────────────────────────────────┘   │
│                                                              │
│  ┌── 校验/修复 ──────────────────────────────────────────┐   │
│  │  [转换为工作流格式]  [快速修复(2)]  [全部修复]          │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

**设计要点**：

1. **顶部工具栏**：左侧导航 + 技能信息，中间模式切换（药丸按钮组），右侧核心操作
2. **状态提示条**：紧凑的单行状态条，左侧兼容性标签（彩色圆点 + 文字），右侧校验计数
3. **左侧文件树**：极简列表，活跃文件高亮，修改标记（●），底部 [+] 添加
4. **编辑器主体**：占满剩余空间，YAML 高亮 + 错误波浪线 + 自动补全
5. **底部操作栏**：LLM 转换按钮 + 修复操作，常态隐藏（无错误时不显示修复按钮）

#### 工作流设计模式

```
┌──────────────────────────────────────────────────────────────┐
│  ← │ 技能名 (skill-id) │ [文本编辑][工作流] │ [测试][保存]    │
│     │                   │           ▲        │                │
├──────────────────────────────────────────────────────────────┤
│  ┌── 工具栏 ────────────────────────────────────────────┐    │
│  │ [+节点▼] [删除] │ [撤销][重做] │ [预览▶] │ [⊕][⊖][◎] │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  ┌── Vue Flow 画布 ────────────────────────────────────┐     │
│  │                                                      │     │
│  │     ┌─────────┐         ┌─────────┐                 │     │
│  │     │  Input   │────────▶│  API    │                 │     │
│  │     │ 接收参数  │         │ 调用搜索 │                 │     │
│  │     └─────────┘         └────┬────┘                 │     │
│  │                              │                       │     │
│  │                         ┌────▼────┐                 │     │
│  │                         │ Condtn  │                 │     │
│  │                         │ 检查结果 │                 │     │
│  │                         └──┬───┬──┘                 │     │
│  │                     true   │   │  false             │     │
│  │                   ┌────────┘   └────────┐           │     │
│  │              ┌────▼────┐          ┌─────▼───┐       │     │
│  │              │Transform│          │ Output  │       │     │
│  │              │ 格式化   │──────────▶│ 返回结果 │       │     │
│  │              └─────────┘          └─────────┘       │     │
│  │                                                      │     │
│  │  ┌─────────┐                                        │     │
│  │  │ MiniMap │                                        │     │
│  │  └─────────┘                                        │     │
│  └──────────────────────────────────────────────────────┘     │
│                                                              │
│  ┌── 节点配置（右侧浮层，点击节点时展开） ───────────────┐     │
│  │  API 调用节点                                  [×]  │     │
│  │  ─────────────────────────────────────────────────   │     │
│  │  标签: [ 调用搜索 API            ]                   │     │
│  │  URL:  [ https://api.example.com ▼补全]              │     │
│  │  方法: [POST ▼]                                     │     │
│  │  Headers:                                            │     │
│  │    Content-Type  │  application/json   [−]           │     │
│  │    [+ 添加 Header]                                  │     │
│  │  Body:                                              │     │
│  │  ┌─ JSON 编辑器 ─────────────────────┐              │     │
│  │  │ { "q": "${input.query}" }         │              │     │
│  │  └────────────────────────────────────┘              │     │
│  │  超时: [30000] ms   重试: [3] 次                     │     │
│  └───────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────┘
```

**设计要点**：

1. **工具栏**：分为 3 组——节点操作 | 历史操作 | 预览与缩放，图标 + 文字
2. **画布**：占据最大空间，白色背景 + 淡色网格，节点采用圆角卡片风格
3. **节点样式**：
   - 每种类型有独特的边框色（input=蓝、output=绿、api=紫、condition=橙、transform=青、loop=黄、parallel=红）
   - 节点显示类型图标 + 标签名
   - 选中态有阴影加深效果
4. **节点配置面板**：右侧抽屉式浮层（400px），只在选中节点时显示，顶部节点类型 + 关闭按钮
5. **MiniMap**：左下角半透明小地图

### 模式切换交互

#### 切换按钮设计

```
┌──────────────────────────────┐
│  ┌──────────┬──────────┐     │
│  │  < > 文本 │ ◇ 工作流 │     │  ← 药丸按钮组，激活态深色填充
│  │  编辑     │          │     │
│  └──────────┴──────────┘     │
└──────────────────────────────┘
```

- 当前模式按钮：深色背景 + 白色文字
- 非当前模式按钮：浅色背景 + 深色文字
- 切换动画：0.2s 滑动过渡

#### 切换确认对话框

```
┌──────────────────────────────────────────┐
│                                          │
│      ⚠ 有未保存的更改                     │
│                                          │
│   切换模式前，请选择如何处理当前更改：       │
│                                          │
│   ┌────────────────────────────────────┐ │
│   │  保存并切换                  →     │ │  ← 主要操作，蓝色按钮
│   │  保存当前内容，然后切换到目标模式   │ │
│   └────────────────────────────────────┘ │
│   ┌────────────────────────────────────┐ │
│   │  放弃更改                         │ │  ← 次要操作，灰色按钮
│   │  丢弃未保存的修改                  │ │
│   └────────────────────────────────────┘ │
│                                          │
│              [取消]                       │  ← 文字链接
│                                          │
└──────────────────────────────────────────┘
```

**设计要点**：选项卡片式布局（非传统弹窗按钮），每个选项有描述文字，减少决策负担。

#### 无 workflow 时的选项面板

```
┌──────────────────────────────────────────┐
│                                          │
│      此技能尚未定义工作流                  │
│      请选择如何开始：                      │
│                                          │
│   ┌────────────────────────────────────┐ │
│   │  ✦ AI 智能转换               →     │ │  ← 推荐选项，带渐变高亮
│   │  让 AI 分析现有代码自动生成工作流   │ │
│   │  约 5-15 秒                        │ │
│   └────────────────────────────────────┘ │
│   ┌────────────────────────────────────┐ │
│   │  ⊞ 创建空白工作流                   │ │  ← 普通选项
│   │  从 Input → Output 最小模板开始     │ │
│   └────────────────────────────────────┘ │
│                                          │
│              [留在文本模式]               │
│                                          │
└──────────────────────────────────────────┘
```

### LLM 转换交互

#### 转换进度对话框

```
┌──────────────────────────────────────────┐
│                                          │
│      AI 正在分析技能代码...               │
│                                          │
│   ███████████████░░░░░░░░░░░  60%        │
│                                          │
│   ✓ 分析技能定义                          │
│   ✓ 识别逻辑结构                          │
│   ◉ 生成工作流节点...                     │  ← 当前步骤旋转图标
│   ○ 构建连接关系                          │
│   ○ 验证一致性                            │
│                                          │
│              [取消]                       │
│                                          │
└──────────────────────────────────────────┘
```

#### 转换结果对比面板

```
┌──────────────────────────────────────────────────────────────┐
│  转换结果预览                                          [×]   │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌── 原始代码 ──────────────┐  ┌── 工作流 DSL ─────────────┐ │
│  │                          │  │                            │ │
│  │ const res = await fetch  │  │ workflow:                  │ │
│  │   ('https://...',        │  │   version: "1.0"           │ │
│  │    { method: 'POST' })   │  │   nodes:                  │ │
│  │                          │  │     - id: api_1            │ │
│  │ if (res.data.length > 0) │  │       type: api            │ │
│  │   return format(res)     │  │       config:              │ │
│  │ else                     │  │         url: "https://..." │ │
│  │   return { error: '...'} │  │     - id: condition_1      │ │
│  │                          │  │       type: condition       │ │
│  │                          │  │       ...                  │ │
│  └──────────────────────────┘  └────────────────────────────┘ │
│                                                              │
│  ⚠ 1 处需要手动确认：                                        │
│    • api_1 节点的请求体表达式需要核实                         │
│                                                              │
│  [应用转换]        [修改后应用]        [取消]                  │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 格式校验状态栏

```
                          无错误时：
┌──────────────────────────────────────────────────────────────┐
│  ● 已支持                                     ✓ 校验通过    │
└──────────────────────────────────────────────────────────────┘

                          有错误时：
┌──────────────────────────────────────────────────────────────┐
│  ● 已支持  │ ✕ 2 错误  ⚠ 1 警告  │ [快速修复(2)] [全部修复]  │
└──────────────────────────────────────────────────────────────┘

                          转换提示：
┌──────────────────────────────────────────────────────────────┐
│  ● 可转换  │ ✓ 校验通过    │ [✦ 一键转换为工作流格式]        │
└──────────────────────────────────────────────────────────────┘
```

### 节点配置面板详细设计

#### API 节点配置面板

```
┌── API 调用节点配置 ──────────────────────────── [×] ──┐
│                                                        │
│  基本信息                                               │
│  ───────────────────────────────────────────────        │
│  标签    [ 调用搜索 API                          ]      │
│  说明    [ 通过关键词搜索内容                     ]      │
│                                                        │
│  请求配置                                               │
│  ───────────────────────────────────────────────        │
│  URL     [ https://api.example.com/search        ]      │
│          支持变量: ${baseUrl}, ${input.query}            │
│                                                        │
│  方法    [ POST          ▼ ]                            │
│                                                        │
│  Headers                                       [+添加]  │
│  ┌────────────────────┬────────────────────┬───┐        │
│  │ Content-Type       │ application/json    │ − │        │
│  ├────────────────────┼────────────────────┼───┤        │
│  │ Authorization      │ Bearer ${token}    │ − │        │
│  └────────────────────┴────────────────────┴───┘        │
│                                                        │
│  Body (JSON)                                            │
│  ┌─────────────────────────────────────────────┐        │
│  │ {                                           │        │
│  │   "query": "${input.query}",                │        │
│  │   "limit": ${input.limit}                   │        │
│  │ }                                           │        │
│  └─────────────────────────────────────────────┘        │
│                                                        │
│  高级设置                                    [展开 ▼]    │
│  ───────────────────────────────────────────────        │
│  超时    [ 30000 ] ms                                   │
│  重试    [ 3     ] 次     间隔 [ 1000 ] ms              │
│  错误处理  ( ) 抛出异常  (●) 忽略  ( ) 降级默认值        │
│                                                        │
└────────────────────────────────────────────────────────┘
```

#### Condition 节点配置面板

```
┌── 条件分支节点配置 ──────────────────────────── [×] ──┐
│                                                        │
│  基本信息                                               │
│  ───────────────────────────────────────────────        │
│  标签    [ 检查搜索结果                          ]      │
│  说明    [ 判断搜索是否返回了有效数据              ]      │
│                                                        │
│  条件配置                                               │
│  ───────────────────────────────────────────────        │
│                                                        │
│  配置方式:  (●) 可视化  ( ) 表达式                       │
│                                                        │
│  ┌── 可视化条件构建器 ───────────────────────┐           │
│  │                                           │           │
│  │  变量  [ api_1.data        ▼ ]            │           │
│  │  操作  [ .length > 0       ▼ ]            │           │
│  │                                           │           │
│  │  预览: api_1.data.length > 0              │           │
│  │                                           │           │
│  └───────────────────────────────────────────┘           │
│                                                        │
│  或直接编写表达式:                                       │
│  ┌─────────────────────────────────────────────┐        │
│  │ api_1.data.length > 0                       │        │
│  └─────────────────────────────────────────────┘        │
│                                                        │
│  ┌──────────┐  ┌──────────┐                             │
│  │ true 分支 │  │ false 分支│                             │
│  │ → 格式化  │  │ → 返回空  │                             │
│  └──────────┘  └──────────┘                             │
│                                                        │
└────────────────────────────────────────────────────────┘
```

#### Transform 节点配置面板

```
┌── 数据转换节点配置 ──────────────────────────── [×] ──┐
│                                                        │
│  基本信息                                               │
│  ───────────────────────────────────────────────        │
│  标签    [ 格式化搜索结果                        ]      │
│                                                        │
│  转换配置                                               │
│  ───────────────────────────────────────────────        │
│                                                        │
│  操作类型:                                              │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                  │
│  │ map  │ │filter│ │reduce│ │custom│                  │
│  │  ▲   │ │      │ │      │ │      │                  │
│  └──────┘ └──────┘ └──────┘ └──────┘                  │
│                                                        │
│  转换表达式:                                            │
│  ┌─────────────────────────────────────────────┐        │
│  │ item => ({                                  │        │
│  │   title: item.name,                         │        │
│  │   score: item.relevance                     │        │
│  │ })                                          │        │
│  └─────────────────────────────────────────────┘        │
│                                                        │
│  ┌── 数据预览 ──────────────────────────────┐           │
│  │  输入: [{ name: "...", relevance: 0.9 }] │           │
│  │  输出: [{ title: "...", score: 0.9 }]    │           │
│  └──────────────────────────────────────────┘           │
│                                                        │
└────────────────────────────────────────────────────────┘
```

### 节点面板设计（添加节点）

```
┌── 添加节点 ──────────────────────── [×] ──┐
│                                            │
│  基础节点                                   │
│  ──────────────────────────────────         │
│  ┌────────┐ ┌────────┐ ┌────────┐          │
│  │ ⊙ 输入 │ │ ⊙ 输出 │ │ ◇ 条件 │          │
│  └────────┘ └────────┘ └────────┘          │
│  ┌────────┐ ┌────────┐ ┌────────┐          │
│  │ ⟳ 转换 │ │ ⇆ API  │ │ ↻ 循环 │          │
│  └────────┘ └────────┘ └────────┘          │
│  ┌────────┐                                │
│  │ ∥ 并行 │                                │
│  └────────┘                                │
│                                            │
│  快捷模板                                   │
│  ──────────────────────────────────         │
│  ┌──────────────────────────────┐          │
│  │ 📡 HTTP GET 请求              │  拖拽    │
│  │    预配置 GET 方法的 API 节点  │  到画布  │
│  └──────────────────────────────┘          │
│  ┌──────────────────────────────┐          │
│  │ 📤 HTTP POST 请求             │          │
│  │    预配置 POST + JSON 头      │          │
│  └──────────────────────────────┘          │
│  ┌──────────────────────────────┐          │
│  │ 🔍 空值检查                   │          │
│  │    预配置 data != null        │          │
│  └──────────────────────────────┘          │
│  ┌──────────────────────────────┐          │
│  │ 📋 数据映射                   │          │
│  │    预配置 map 操作            │          │
│  └──────────────────────────────┘          │
│                                            │
│  自定义模板                         [管理]  │
│  ──────────────────────────────────         │
│  (空)  点击"管理"导入或创建                  │
│                                            │
└────────────────────────────────────────────┘
```

### 工作流预览动画

```
                          执行预览模式：

┌── 预览工具条 ────────────────────────────────────────────┐
│  ▶ 播放中  │ ⏸ 暂停 │ ⏹ 停止 │ 速度: [慢][中][快]  │ 步骤 2/5 │
└──────────────────────────────────────────────────────────┘

节点状态样式：
  ○ 待执行：浅灰色，虚线边框
  ◉ 执行中：主题色脉冲动画，实线边框
  ● 已完成：绿色，实线边框 + 数据气泡
  ✕ 执行失败：红色，实线边框 + 错误气泡

  数据气泡（已完成节点上方浮出）：
  ┌─────────────────────┐
  │ { "results": [...] } │
  │ 3 items              │
  └─────────────────────┘
```

---

## 数据存储设计

### 复用现有表结构

本系统复用已有的 `skills_metadata` 表中的 `workflow` JSONB 字段，无需新建表。

**workflow 字段存储内容**：

```json
{
  "version": "1.0",
  "source": "workflow",
  "variables": { "baseUrl": "https://..." },
  "nodes": [
    { "id": "input_1", "type": "input", "label": "...", "position": { "x": 100, "y": 100 }, "config": { ... } }
  ],
  "edges": [
    { "id": "e1", "source": "input_1", "target": "api_1", "type": "data" }
  ]
}
```

### localStorage 存储

| Key | 内容 | 过期 |
|-----|------|------|
| `skill_draft_${id}_text` | 文本模式草稿（metadata + script） | 24h |
| `skill_draft_${id}_workflow` | 工作流模式草稿（WorkflowData JSON） | 24h |
| `skill_last_mode_${id}` | 最后使用的编辑模式（text/workflow） | 永久 |
| `skill_viewport_${id}` | 画布视口状态（zoom, x, y） | 永久 |
| `workflow_node_templates` | 用户自定义节点模板 | 永久 |

---

## 错误处理策略

### 模式切换错误处理

| 错误场景 | 处理方式 |
|---------|---------|
| YAML 解析失败 | 阻止切换，在状态栏标红显示具体错误位置 |
| DSL 验证不通过 | 阻止切换，弹出错误列表面板，提供快速修复 |
| 序列化失败 | 阻止切换，提示"内部错误"并记录日志 |
| LLM 转换超时 | 显示超时提示，提供"重试"和"创建空白工作流"两个选项 |
| LLM 服务不可用 | 隐藏"AI 智能转换"选项，仅显示"创建空白工作流" |

### 数据一致性保障

1. **切换前**：自动保存草稿到 localStorage
2. **切换中**：先执行校验和转换，确认无误后才更新 UI
3. **切换后**：清除旧草稿，保存新草稿
4. **切换失败**：恢复到切换前的 UI 状态和数据

---

## 性能优化策略

| 优化项 | 实现方式 |
|--------|---------|
| 校验防抖 | 300ms debounce，避免频繁触发校验 |
| 序列化缓存 | 对未修改的工作流数据缓存序列化结果 |
| 补全异步加载 | 补全数据按需计算，不阻塞主线程 |
| Vue Flow 懒加载 | 工作流设计器组件使用 `defineAsyncComponent` |
| 大工作流优化 | 超过 50 节点时启用 Vue Flow 虚拟化 |
| LLM 流式输出 | 使用 SSE 流式展示转换进度 |
