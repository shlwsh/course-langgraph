# 设计文档

## 概述

Skill 可视化管理系统是一个基于 Web 的管理界面，为现有的 Skill 系统提供双模式编辑（文本编辑和 Workflow 可视化设计）和 AI 智能辅助功能。系统采用前后端分离架构，前端使用 Vue 3 + TypeScript + Element Plus，后端扩展现有的 Agent Service（Bun + Hono）。

### 设计目标

1. **易用性**：提供直观的用户界面，降低 Skill 创建和管理的门槛
2. **灵活性**：支持文本编辑和可视化设计两种模式，满足不同用户需求
3. **智能化**：集成 AI 辅助功能，提高开发效率和代码质量
4. **性能**：确保在大量 Skill 的情况下仍能快速响应
5. **可扩展性**：采用模块化设计，便于未来功能扩展

### 技术栈

**前端：**
- Vue 3 + TypeScript
- Element Plus UI 组件库
- Vite 构建工具
- Monaco Editor（代码编辑器）
- Vue Flow（Workflow 可视化）
- Pinia（状态管理）

**后端：**
- Bun 运行时
- Hono Web 框架
- PostgreSQL（数据持久化）
- LangGraph（AI 功能）
- Ollama（本地 AI 模型）

## 架构设计

### 系统架构图

```mermaid
graph TB
    subgraph "前端层"
        UI[Vue 3 UI]
        Editor[Monaco Editor]
        Designer[Vue Flow Designer]
        AIPanel[AI 助手面板]
    end
    
    subgraph "API 层"
        SkillAPI[Skill API]
        AIAPI[AI API]
        AuthAPI[认证 API]
    end
    
    subgraph "业务逻辑层"
        SkillService[Skill 服务]
        AIService[AI 服务]
        ValidationService[验证服务]
        VersionService[版本服务]
    end
    
    subgraph "数据层"
        FileSystem[文件系统]
        PG[(PostgreSQL)]
        Cache[缓存层]
    end
    
    subgraph "AI 层"
        LangGraph[LangGraph Agent]
        Ollama[Ollama 模型]
    end
    
    UI --> SkillAPI
    Editor --> SkillAPI
    Designer --> SkillAPI
    AIPanel --> AIAPI
    
    SkillAPI --> SkillService
    AIAPI --> AIService
    
    SkillService --> FileSystem
    SkillService --> PG
    SkillService --> Cache
    SkillService --> ValidationService
    SkillService --> VersionService
    
    AIService --> LangGraph
    LangGraph --> Ollama
    AIService --> PG
```

### 模块划分

#### 前端模块

1. **Skill 列表模块**
   - 列表展示组件
   - 搜索和过滤组件
   - 卡片/列表视图切换

2. **Skill 编辑模块**
   - 文本编辑器组件
   - Workflow 设计器组件
   - 模式切换组件

3. **AI 助手模块**
   - AI 生成对话框
   - AI 完善建议面板
   - 中央 AI 助手面板

4. **版本管理模块**
   - 版本历史列表
   - 差异对比视图
   - 回滚确认对话框

5. **测试模块**
   - 参数输入表单
   - 结果展示组件
   - 测试历史记录

#### 后端模块

1. **Skill 管理模块**
   - CRUD 操作
   - 导入导出
   - 缓存管理

2. **AI 服务模块**
   - Skill 生成
   - 代码分析
   - 智能建议

3. **验证模块**
   - YAML 验证
   - TypeScript 语法检查
   - 语义验证

4. **版本控制模块**
   - 快照创建
   - 版本查询
   - 回滚操作

5. **协作模块**
   - WebSocket 连接管理
   - 实时状态同步
   - 冲突检测

## 组件和接口

### 前端组件

#### SkillList 组件

```typescript
interface SkillListProps {
  // 视图模式：卡片或列表
  viewMode: 'card' | 'list';
  // 搜索关键词
  searchQuery: string;
  // 过滤条件
  filters: SkillFilter;
}

interface SkillFilter {
  // 按作者过滤
  author?: string;
  // 按标签过滤
  tags?: string[];
  // 按版本过滤
  version?: string;
}

interface SkillListEmits {
  // 选择 Skill
  (e: 'select', skillId: string): void;
  // 刷新列表
  (e: 'refresh'): void;
  // 创建新 Skill
  (e: 'create'): void;
}
```

#### SkillEditor 组件

```typescript
interface SkillEditorProps {
  // Skill ID
  skillId: string;
  // 编辑模式：文本或 Workflow
  mode: 'text' | 'workflow';
  // 只读模式
  readonly: boolean;
}

interface SkillEditorEmits {
  // 保存
  (e: 'save', skill: SkillData): void;
  // 切换模式
  (e: 'mode-change', mode: 'text' | 'workflow'): void;
  // 请求 AI 辅助
  (e: 'ai-assist', type: 'generate' | 'improve'): void;
}

interface SkillData {
  id: string;
  metadata: SkillMetadata;
  content: string;
  script: string;
  workflow?: WorkflowData;
}
```

#### WorkflowDesigner 组件

```typescript
interface WorkflowDesignerProps {
  // Workflow 数据
  workflow: WorkflowData;
  // 只读模式
  readonly: boolean;
}

interface WorkflowData {
  // 节点列表
  nodes: WorkflowNode[];
  // 边列表
  edges: WorkflowEdge[];
  // 全局变量定义
  variables?: Record<string, any>;
  // Workflow 元数据
  metadata?: {
    version: string;
    description?: string;
  };
}

interface WorkflowNode {
  id: string;
  type: 'input' | 'output' | 'condition' | 'transform' | 'api' | 'loop' | 'parallel';
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

interface WorkflowNodeData {
  // 节点标签
  label: string;
  // 节点配置
  config: Record<string, any>;
  // 输入端口定义
  inputs?: PortDefinition[];
  // 输出端口定义
  outputs?: PortDefinition[];
  // 参数 Schema（用于验证和表单生成）
  paramSchema?: ParameterSchema;
}

interface PortDefinition {
  id: string;
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'any';
  required: boolean;
}

interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  // 源端口 ID
  sourceHandle?: string;
  // 目标端口 ID
  targetHandle?: string;
  label?: string;
  // 边的类型（数据流或控制流）
  type?: 'data' | 'control';
}

/**
 * 参数 Schema 定义
 * 基于 JSON Schema 标准，用于参数验证和表单自动生成
 */
interface ParameterSchema {
  type: 'object';
  properties: Record<string, PropertySchema>;
  required?: string[];
  // 额外的 UI 提示
  uiSchema?: Record<string, UISchema>;
}

interface PropertySchema {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  title?: string;
  description?: string;
  default?: any;
  // 字符串类型的约束
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: 'email' | 'uri' | 'date' | 'date-time' | 'uuid';
  // 数字类型的约束
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  // 数组类型的约束
  items?: PropertySchema;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  // 枚举值
  enum?: any[];
  // 对象类型的嵌套属性
  properties?: Record<string, PropertySchema>;
  // 条件 Schema
  oneOf?: PropertySchema[];
  anyOf?: PropertySchema[];
  allOf?: PropertySchema[];
}

interface UISchema {
  // UI 组件类型
  'ui:widget'?: 'text' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'date' | 'file' | 'password';
  // 占位符文本
  'ui:placeholder'?: string;
  // 帮助文本
  'ui:help'?: string;
  // 是否禁用
  'ui:disabled'?: boolean;
  // 是否只读
  'ui:readonly'?: boolean;
  // 自定义选项（用于 select、radio 等）
  'ui:options'?: {
    label?: string;
    inline?: boolean;
    rows?: number;
  };
}
```

**参数 Schema 示例：**

```typescript
// 示例 1：API 调用节点的参数 Schema
const apiNodeSchema: ParameterSchema = {
  type: 'object',
  properties: {
    url: {
      type: 'string',
      title: 'API 地址',
      description: '要调用的 API 端点 URL',
      format: 'uri',
      minLength: 1
    },
    method: {
      type: 'string',
      title: 'HTTP 方法',
      enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
      default: 'GET'
    },
    headers: {
      type: 'object',
      title: '请求头',
      description: 'HTTP 请求头键值对',
      properties: {},
      default: {}
    },
    body: {
      type: 'string',
      title: '请求体',
      description: 'HTTP 请求体（JSON 格式）'
    },
    timeout: {
      type: 'integer',
      title: '超时时间',
      description: '请求超时时间（毫秒）',
      minimum: 1000,
      maximum: 60000,
      default: 30000
    }
  },
  required: ['url', 'method'],
  uiSchema: {
    url: {
      'ui:placeholder': 'https://api.example.com/endpoint'
    },
    method: {
      'ui:widget': 'select'
    },
    body: {
      'ui:widget': 'textarea',
      'ui:options': {
        rows: 5
      }
    }
  }
};

// 示例 2：数据转换节点的参数 Schema
const transformNodeSchema: ParameterSchema = {
  type: 'object',
  properties: {
    operation: {
      type: 'string',
      title: '转换操作',
      enum: ['map', 'filter', 'reduce', 'sort', 'group'],
      default: 'map'
    },
    expression: {
      type: 'string',
      title: '转换表达式',
      description: 'JavaScript 表达式或函数体',
      minLength: 1
    },
    outputField: {
      type: 'string',
      title: '输出字段名',
      description: '转换结果存储的字段名',
      pattern: '^[a-zA-Z_][a-zA-Z0-9_]*$'
    }
  },
  required: ['operation', 'expression'],
  uiSchema: {
    expression: {
      'ui:widget': 'textarea',
      'ui:options': {
        rows: 8
      },
      'ui:help': '例如：item => item.value * 2'
    }
  }
};

// 示例 3：条件节点的参数 Schema
const conditionNodeSchema: ParameterSchema = {
  type: 'object',
  properties: {
    condition: {
      type: 'string',
      title: '条件表达式',
      description: '返回布尔值的 JavaScript 表达式',
      minLength: 1
    },
    operator: {
      type: 'string',
      title: '比较操作符',
      enum: ['==', '!=', '>', '<', '>=', '<=', 'includes', 'startsWith', 'endsWith'],
      default: '=='
    },
    value: {
      type: 'string',
      title: '比较值',
      description: '用于比较的值'
    }
  },
  required: ['condition'],
  uiSchema: {
    condition: {
      'ui:placeholder': 'data.status === "active"',
      'ui:help': '可以使用 data 访问输入数据'
    },
    operator: {
      'ui:widget': 'select'
    }
  }
};
```

#### AIAssistant 组件

```typescript
interface AIAssistantProps {
  // 当前上下文
  context: AIContext;
  // 可用功能
  features: AIFeature[];
}

interface AIContext {
  // 当前 Skill
  currentSkill?: SkillData;
  // 用户历史
  userHistory: UserAction[];
}

interface AIFeature {
  id: string;
  name: string;
  description: string;
  icon: string;
}

interface AIAssistantEmits {
  // 执行 AI 功能
  (e: 'execute', featureId: string, params: any): void;
  // 应用建议
  (e: 'apply-suggestion', suggestion: AISuggestion): void;
}
```

### 后端 API 接口

#### Skill 管理 API

```typescript
// GET /api/skills - 获取 Skill 列表
interface GetSkillsRequest {
  // 搜索关键词
  search?: string;
  // 语义搜索
  semanticSearch?: boolean;
  // 分页参数
  page?: number;
  limit?: number;
  // 排序
  sortBy?: 'name' | 'created' | 'updated';
  sortOrder?: 'asc' | 'desc';
}

interface GetSkillsResponse {
  skills: SkillBrief[];
  total: number;
  page: number;
  limit: number;
  // AI 推荐
  recommendations?: SkillBrief[];
}

// GET /api/skills/:id - 获取 Skill 详情
interface GetSkillResponse {
  skill: SkillDetail;
  // 依赖关系图
  dependencies?: DependencyGraph;
  // 最近变更
  recentChanges?: ChangeLog[];
}

// POST /api/skills - 创建 Skill
interface CreateSkillRequest {
  id: string;
  name: string;
  description: string;
  // 创建方式
  method: 'template' | 'ai' | 'blank';
  // 模板 ID（如果从模板创建）
  templateId?: string;
  // AI 描述（如果 AI 生成）
  aiDescription?: string;
}

// PUT /api/skills/:id - 更新 Skill
interface UpdateSkillRequest {
  metadata?: SkillMetadata;
  content?: string;
  script?: string;
  workflow?: WorkflowData;
}

// DELETE /api/skills/:id - 删除 Skill
interface DeleteSkillRequest {
  // 是否软删除
  soft?: boolean;
}

// POST /api/skills/:id/test - 测试 Skill
interface TestSkillRequest {
  params: Record<string, any>;
}

interface TestSkillResponse {
  success: boolean;
  output: any;
  duration: number;
  error?: string;
  stackTrace?: string;
}

// POST /api/skills/import - 导入 Skill
interface ImportSkillRequest {
  // ZIP 文件（multipart/form-data）
  file: File;
  // 如果存在是否覆盖
  overwrite?: boolean;
}

// GET /api/skills/:id/export - 导出 Skill
// 返回 ZIP 文件流
```

#### AI 服务 API

```typescript
// POST /api/ai/generate - AI 生成 Skill
interface AIGenerateRequest {
  description: string;
  language: 'zh' | 'en';
  // 参考示例
  examples?: string[];
  // 用户偏好
  preferences?: UserPreferences;
}

interface AIGenerateResponse {
  metadata: SkillMetadata;
  content: string;
  script: string;
  // 生成日志
  log: string[];
}

// POST /api/ai/improve - AI 改进建议
interface AIImproveRequest {
  skillId: string;
  // 检查方面
  aspects: ('quality' | 'error-handling' | 'performance' | 'security' | 'documentation')[];
}

interface AIImproveResponse {
  suggestions: AISuggestion[];
}

interface AISuggestion {
  id: string;
  type: string;
  priority: 'high' | 'medium' | 'low';
  description: string;
  // 修改内容
  changes: CodeChange[];
}

interface CodeChange {
  file: 'metadata' | 'script';
  // 旧内容
  oldContent: string;
  // 新内容
  newContent: string;
  // 行号范围
  lineRange: [number, number];
}

// POST /api/ai/validate - AI 验证
interface AIValidateRequest {
  metadata?: string;
  script?: string;
}

interface AIValidateResponse {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  // AI 建议的修复
  fixes?: CodeFix[];
}

// POST /api/ai/convert - 转换模式
interface AIConvertRequest {
  from: 'text' | 'workflow';
  to: 'text' | 'workflow';
  data: SkillData | WorkflowData;
}

interface AIConvertResponse {
  success: boolean;
  result: SkillData | WorkflowData;
  // 转换问题
  issues?: ConversionIssue[];
}

// POST /api/ai/chat - AI 助手对话
interface AIChatRequest {
  // 对话消息
  message: string;
  // 当前上下文
  context: {
    skillId?: string;
    currentCode?: string;
    selectedText?: string;
  };
  // 对话历史
  history?: ChatMessage[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface AIChatResponse {
  // AI 回复
  reply: string;
  // 建议的代码修改
  suggestedChanges?: CodeChange[];
  // 相关文档链接
  references?: string[];
}
```

#### 版本管理 API

```typescript
// GET /api/skills/:id/versions - 获取版本历史
interface GetVersionsResponse {
  versions: SkillVersion[];
}

interface SkillVersion {
  id: string;
  timestamp: string;
  author: string;
  // AI 生成的描述
  description: string;
  // 变更摘要
  changes: string[];
}

// GET /api/skills/:id/versions/:versionId - 获取特定版本
interface GetVersionResponse {
  version: SkillVersion;
  data: SkillData;
}

// POST /api/skills/:id/rollback - 回滚版本
interface RollbackRequest {
  versionId: string;
}

interface RollbackResponse {
  success: boolean;
  // AI 风险评估
  risks?: string[];
}
```

#### 协作 API

```typescript
// WebSocket /api/ws/skills/:id
interface WSMessage {
  type: 'join' | 'leave' | 'edit' | 'save' | 'cursor' | 'lock';
  userId: string;
  data: any;
}

// 用户加入
interface JoinMessage {
  type: 'join';
  userId: string;
  userName: string;
}

// 编辑事件
interface EditMessage {
  type: 'edit';
  userId: string;
  file: 'metadata' | 'script';
  changes: TextChange[];
}

// 光标位置
interface CursorMessage {
  type: 'cursor';
  userId: string;
  file: 'metadata' | 'script';
  position: { line: number; column: number };
}
```

## 数据模型

### Workflow 转换算法

#### Workflow → 代码转换算法

将可视化 Workflow 转换为 SKILL.md 和 TypeScript 代码的算法：

```pseudocode
function workflowToCode(workflow: WorkflowData): { metadata: string, script: string }
  // 第一步：拓扑排序节点，确定执行顺序
  sortedNodes = topologicalSort(workflow.nodes, workflow.edges)
  
  // 第二步：生成 SKILL.md 元数据
  metadata = generateMetadata(workflow)
  
  // 第三步：生成 TypeScript 接口定义
  interfaces = generateInterfaces(workflow)
  
  // 第四步：生成执行函数
  executeFunction = generateExecuteFunction(sortedNodes, workflow.edges)
  
  // 第五步：组合完整脚本
  script = combineScript(interfaces, executeFunction)
  
  return { metadata, script }

function topologicalSort(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[]
  // 构建邻接表和入度表
  adjacencyList = buildAdjacencyList(edges)
  inDegree = calculateInDegree(nodes, edges)
  
  // Kahn 算法进行拓扑排序
  queue = []
  result = []
  
  // 将所有入度为 0 的节点加入队列
  for each node in nodes
    if inDegree[node.id] == 0
      queue.push(node)
  
  while queue is not empty
    current = queue.shift()
    result.push(current)
    
    // 遍历当前节点的所有邻居
    for each neighbor in adjacencyList[current.id]
      inDegree[neighbor]--
      if inDegree[neighbor] == 0
        queue.push(getNodeById(neighbor))
  
  // 检测循环依赖
  if result.length != nodes.length
    throw new Error("检测到循环依赖")
  
  return result

function generateMetadata(workflow: WorkflowData): string
  // 提取输入节点的参数定义
  inputNode = workflow.nodes.find(n => n.type == 'input')
  paramSchema = inputNode.data.paramSchema
  
  // 提取输出节点的返回类型
  outputNode = workflow.nodes.find(n => n.type == 'output')
  returnType = outputNode.data.config.returnType || 'any'
  
  // 生成 YAML frontmatter
  yaml = `---
name: ${workflow.metadata.name}
description: ${workflow.metadata.description}
version: ${workflow.metadata.version}
author: ${workflow.metadata.author}
parameters:
${generateParameterYaml(paramSchema)}
returns: ${returnType}
---`
  
  return yaml

function generateInterfaces(workflow: WorkflowData): string
  inputNode = workflow.nodes.find(n => n.type == 'input')
  paramSchema = inputNode.data.paramSchema
  
  // 从 JSON Schema 生成 TypeScript 接口
  interfaces = `export interface Params {
${generateInterfaceProperties(paramSchema.properties, paramSchema.required)}
}

export interface Result {
  success: boolean;
  data?: any;
  error?: string;
}`
  
  return interfaces

function generateInterfaceProperties(properties: Record<string, PropertySchema>, required: string[]): string
  lines = []
  
  for each [key, schema] in properties
    isRequired = required.includes(key)
    tsType = jsonSchemaTypeToTypeScript(schema.type)
    optional = isRequired ? '' : '?'
    comment = schema.description ? `  // ${schema.description}\n` : ''
    
    lines.push(`${comment}  ${key}${optional}: ${tsType};`)
  
  return lines.join('\n')

function jsonSchemaTypeToTypeScript(type: string): string
  mapping = {
    'string': 'string',
    'number': 'number',
    'integer': 'number',
    'boolean': 'boolean',
    'array': 'any[]',
    'object': 'Record<string, any>'
  }
  return mapping[type] || 'any'

function generateExecuteFunction(sortedNodes: WorkflowNode[], edges: WorkflowEdge[]): string
  functionBody = `export async function execute(params: Params): Promise<Result> {
  try {
${generateNodeExecutions(sortedNodes, edges)}
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}`
  
  return functionBody

function generateNodeExecutions(sortedNodes: WorkflowNode[], edges: WorkflowEdge[]): string
  lines = []
  variableMap = {}  // 跟踪每个节点的输出变量
  
  for each node in sortedNodes
    switch node.type
      case 'input':
        // 输入节点：验证参数
        lines.push('    // 验证输入参数')
        lines.push('    const input = params;')
        variableMap[node.id] = 'input'
        
      case 'transform':
        // 转换节点：应用转换逻辑
        inputVar = getInputVariable(node, edges, variableMap)
        outputVar = `transform_${node.id}`
        expression = node.data.config.expression
        
        lines.push(`    // 转换: ${node.data.label}`)
        lines.push(`    const ${outputVar} = (${expression})(${inputVar});`)
        variableMap[node.id] = outputVar
        
      case 'condition':
        // 条件节点：生成 if-else 分支
        inputVar = getInputVariable(node, edges, variableMap)
        condition = node.data.config.condition
        
        lines.push(`    // 条件判断: ${node.data.label}`)
        lines.push(`    if (${condition}) {`)
        
        // 处理 true 分支
        trueBranch = getOutgoingNodes(node, edges, 'true')
        lines.push(generateNodeExecutions(trueBranch, edges))
        
        lines.push('    } else {')
        
        // 处理 false 分支
        falseBranch = getOutgoingNodes(node, edges, 'false')
        lines.push(generateNodeExecutions(falseBranch, edges))
        
        lines.push('    }')
        
      case 'api':
        // API 调用节点
        inputVar = getInputVariable(node, edges, variableMap)
        outputVar = `api_${node.id}`
        config = node.data.config
        
        lines.push(`    // API 调用: ${node.data.label}`)
        lines.push(`    const ${outputVar} = await fetch('${config.url}', {`)
        lines.push(`      method: '${config.method}',`)
        lines.push(`      headers: ${JSON.stringify(config.headers)},`)
        if config.body
          lines.push(`      body: JSON.stringify(${config.body}),`)
        lines.push(`    }).then(res => res.json());`)
        variableMap[node.id] = outputVar
        
      case 'loop':
        // 循环节点
        inputVar = getInputVariable(node, edges, variableMap)
        outputVar = `loop_${node.id}`
        iteratorVar = node.data.config.iterator || 'item'
        
        lines.push(`    // 循环: ${node.data.label}`)
        lines.push(`    const ${outputVar} = [];`)
        lines.push(`    for (const ${iteratorVar} of ${inputVar}) {`)
        
        // 处理循环体
        loopBody = getOutgoingNodes(node, edges, 'body')
        lines.push(generateNodeExecutions(loopBody, edges))
        
        lines.push(`      ${outputVar}.push(result);`)
        lines.push('    }')
        variableMap[node.id] = outputVar
        
      case 'output':
        // 输出节点：返回结果
        inputVar = getInputVariable(node, edges, variableMap)
        lines.push('    // 返回结果')
        lines.push(`    return {`)
        lines.push(`      success: true,`)
        lines.push(`      data: ${inputVar}`)
        lines.push(`    };`)
  
  return lines.join('\n')

function getInputVariable(node: WorkflowNode, edges: WorkflowEdge[], variableMap: Record<string, string>): string
  // 找到连接到当前节点的边
  incomingEdge = edges.find(e => e.target == node.id)
  
  if not incomingEdge
    throw new Error(`节点 ${node.id} 没有输入`)
  
  // 返回源节点的输出变量
  return variableMap[incomingEdge.source]
```

**转换限制和约束：**

1. **支持的节点类型**：input, output, transform, condition, api, loop, parallel
2. **不支持的模式**：
   - 循环依赖（会抛出错误）
   - 多个输入节点或输出节点
   - 未连接的孤立节点
3. **边的约束**：
   - 每个节点（除 input）必须至少有一条输入边
   - 每个节点（除 output）必须至少有一条输出边
   - 条件节点必须有两条输出边（true 和 false）

#### 代码 → Workflow 转换算法

将 SKILL.md 和 TypeScript 代码解析为可视化 Workflow 的算法：

```pseudocode
function codeToWorkflow(metadata: string, script: string): WorkflowData
  // 第一步：解析 YAML frontmatter
  yamlData = parseYaml(metadata)
  
  // 第二步：解析 TypeScript AST
  ast = parseTypeScript(script)
  
  // 第三步：提取接口定义
  paramsInterface = extractInterface(ast, 'Params')
  resultInterface = extractInterface(ast, 'Result')
  
  // 第四步：提取执行函数
  executeFunction = extractFunction(ast, 'execute')
  
  // 第五步：分析函数体，构建节点和边
  { nodes, edges } = analyzeFunctionBody(executeFunction, paramsInterface)
  
  // 第六步：布局节点位置
  layoutNodes(nodes, edges)
  
  return {
    nodes,
    edges,
    metadata: {
      version: '1.0',
      description: yamlData.description
    }
  }

function analyzeFunctionBody(functionNode: FunctionNode, paramsInterface: InterfaceNode): { nodes: WorkflowNode[], edges: WorkflowEdge[] }
  nodes = []
  edges = []
  nodeIdCounter = 0
  
  // 创建输入节点
  inputNode = {
    id: `node_${nodeIdCounter++}`,
    type: 'input',
    position: { x: 0, y: 0 },
    data: {
      label: '输入',
      paramSchema: interfaceToJsonSchema(paramsInterface)
    }
  }
  nodes.push(inputNode)
  
  currentNode = inputNode
  
  // 遍历函数体的语句
  for each statement in functionNode.body.statements
    { newNodes, newEdges, lastNode } = analyzeStatement(statement, currentNode, nodeIdCounter)
    
    nodes.push(...newNodes)
    edges.push(...newEdges)
    currentNode = lastNode
    nodeIdCounter += newNodes.length
  
  // 创建输出节点
  outputNode = {
    id: `node_${nodeIdCounter++}`,
    type: 'output',
    position: { x: 0, y: 0 },
    data: {
      label: '输出'
    }
  }
  nodes.push(outputNode)
  
  // 连接最后一个节点到输出节点
  edges.push({
    id: `edge_${edges.length}`,
    source: currentNode.id,
    target: outputNode.id
  })
  
  return { nodes, edges }

function analyzeStatement(statement: Statement, previousNode: WorkflowNode, nodeIdCounter: number): { newNodes: WorkflowNode[], newEdges: WorkflowEdge[], lastNode: WorkflowNode }
  newNodes = []
  newEdges = []
  
  switch statement.type
    case 'VariableDeclaration':
      // 分析变量声明，可能是转换或 API 调用
      if statement.init.type == 'CallExpression'
        if statement.init.callee.name == 'fetch'
          // API 调用节点
          node = createApiNode(statement, nodeIdCounter)
        else
          // 转换节点
          node = createTransformNode(statement, nodeIdCounter)
      else
        // 简单赋值，创建转换节点
        node = createTransformNode(statement, nodeIdCounter)
      
      newNodes.push(node)
      newEdges.push({
        id: `edge_${newEdges.length}`,
        source: previousNode.id,
        target: node.id
      })
      
      return { newNodes, newEdges, lastNode: node }
    
    case 'IfStatement':
      // 条件节点
      conditionNode = {
        id: `node_${nodeIdCounter++}`,
        type: 'condition',
        position: { x: 0, y: 0 },
        data: {
          label: '条件判断',
          config: {
            condition: statement.test.toString()
          }
        }
      }
      newNodes.push(conditionNode)
      
      // 连接到条件节点
      newEdges.push({
        id: `edge_${newEdges.length}`,
        source: previousNode.id,
        target: conditionNode.id
      })
      
      // 分析 true 分支
      { newNodes: trueNodes, newEdges: trueEdges, lastNode: trueLastNode } = 
        analyzeBlock(statement.consequent, conditionNode, nodeIdCounter)
      
      newNodes.push(...trueNodes)
      newEdges.push(...trueEdges)
      
      // 分析 false 分支
      if statement.alternate
        { newNodes: falseNodes, newEdges: falseEdges, lastNode: falseLastNode } = 
          analyzeBlock(statement.alternate, conditionNode, nodeIdCounter + trueNodes.length)
        
        newNodes.push(...falseNodes)
        newEdges.push(...falseEdges)
      
      // 创建合并节点
      mergeNode = {
        id: `node_${nodeIdCounter + newNodes.length}`,
        type: 'transform',
        position: { x: 0, y: 0 },
        data: {
          label: '合并',
          config: {}
        }
      }
      newNodes.push(mergeNode)
      
      // 连接分支到合并节点
      newEdges.push({
        id: `edge_${newEdges.length}`,
        source: trueLastNode.id,
        target: mergeNode.id,
        label: 'true'
      })
      
      if statement.alternate
        newEdges.push({
          id: `edge_${newEdges.length}`,
          source: falseLastNode.id,
          target: mergeNode.id,
          label: 'false'
        })
      
      return { newNodes, newEdges, lastNode: mergeNode }
    
    case 'ForStatement':
    case 'ForOfStatement':
      // 循环节点
      loopNode = {
        id: `node_${nodeIdCounter++}`,
        type: 'loop',
        position: { x: 0, y: 0 },
        data: {
          label: '循环',
          config: {
            iterator: statement.left?.name || 'item'
          }
        }
      }
      newNodes.push(loopNode)
      
      newEdges.push({
        id: `edge_${newEdges.length}`,
        source: previousNode.id,
        target: loopNode.id
      })
      
      // 分析循环体
      { newNodes: bodyNodes, newEdges: bodyEdges } = 
        analyzeBlock(statement.body, loopNode, nodeIdCounter)
      
      newNodes.push(...bodyNodes)
      newEdges.push(...bodyEdges)
      
      return { newNodes, newEdges, lastNode: loopNode }
    
    case 'ReturnStatement':
      // 返回语句，不创建新节点
      return { newNodes: [], newEdges: [], lastNode: previousNode }
  
  return { newNodes, newEdges, lastNode: previousNode }

function createApiNode(statement: VariableDeclaration, nodeId: number): WorkflowNode
  // 从 fetch 调用中提取配置
  fetchCall = statement.init
  url = fetchCall.arguments[0].value
  options = fetchCall.arguments[1]
  
  return {
    id: `node_${nodeId}`,
    type: 'api',
    position: { x: 0, y: 0 },
    data: {
      label: 'API 调用',
      config: {
        url: url,
        method: options.properties.find(p => p.key == 'method')?.value || 'GET',
        headers: parseObjectLiteral(options.properties.find(p => p.key == 'headers')?.value),
        body: options.properties.find(p => p.key == 'body')?.value
      },
      paramSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', format: 'uri' },
          method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'DELETE'] },
          headers: { type: 'object' },
          body: { type: 'string' }
        },
        required: ['url', 'method']
      }
    }
  }

function createTransformNode(statement: VariableDeclaration, nodeId: number): WorkflowNode
  return {
    id: `node_${nodeId}`,
    type: 'transform',
    position: { x: 0, y: 0 },
    data: {
      label: '数据转换',
      config: {
        expression: statement.init.toString()
      },
      paramSchema: {
        type: 'object',
        properties: {
          expression: { 
            type: 'string',
            description: '转换表达式'
          }
        },
        required: ['expression']
      }
    }
  }

function layoutNodes(nodes: WorkflowNode[], edges: WorkflowEdge[]): void
  // 使用 Sugiyama 分层布局算法
  // 第一步：分配层级
  layers = assignLayers(nodes, edges)
  
  // 第二步：减少边交叉
  minimizeCrossings(layers, edges)
  
  // 第三步：分配坐标
  NODE_WIDTH = 200
  NODE_HEIGHT = 80
  HORIZONTAL_SPACING = 100
  VERTICAL_SPACING = 100
  
  for each [layerIndex, layer] in layers
    y = layerIndex * (NODE_HEIGHT + VERTICAL_SPACING)
    
    for each [nodeIndex, node] in layer
      x = nodeIndex * (NODE_WIDTH + HORIZONTAL_SPACING)
      node.position = { x, y }

function assignLayers(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[][]
  layers = []
  visited = new Set()
  
  // 找到输入节点（入度为 0）
  inputNodes = nodes.filter(n => !edges.some(e => e.target == n.id))
  
  currentLayer = inputNodes
  layers.push(currentLayer)
  
  for each node in currentLayer
    visited.add(node.id)
  
  // BFS 遍历
  while currentLayer.length > 0
    nextLayer = []
    
    for each node in currentLayer
      // 找到所有子节点
      children = edges
        .filter(e => e.source == node.id)
        .map(e => nodes.find(n => n.id == e.target))
        .filter(n => !visited.has(n.id))
      
      for each child in children
        if !nextLayer.includes(child)
          nextLayer.push(child)
          visited.add(child.id)
    
    if nextLayer.length > 0
      layers.push(nextLayer)
    
    currentLayer = nextLayer
  
  return layers
```

**解析限制和约束：**

1. **支持的代码模式**：
   - 简单的顺序执行
   - if-else 条件分支
   - for/for-of 循环
   - fetch API 调用
   - 变量赋值和转换
2. **不支持的模式**：
   - 复杂的嵌套逻辑
   - 递归函数
   - 异步并发（Promise.all）
   - 动态代码生成
   - 复杂的错误处理
3. **最佳实践**：
   - 保持函数体简单和线性
   - 使用清晰的变量命名
   - 避免过度嵌套
   - 每个语句对应一个明确的操作

### PostgreSQL 数据模型

#### skills_metadata 表（扩展）

```sql
CREATE TABLE IF NOT EXISTS skills_metadata (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    metadata JSONB,
    script_path TEXT,
    -- 新增字段
    workflow JSONB,  -- Workflow 数据
    tags TEXT[],  -- 标签数组
    author VARCHAR(255),  -- 作者
    is_deleted BOOLEAN DEFAULT FALSE,  -- 软删除标记
    deleted_at TIMESTAMPTZ,  -- 删除时间
    created_by VARCHAR(255),  -- 创建者
    updated_by VARCHAR(255),  -- 更新者
    access_level VARCHAR(50) DEFAULT 'private',  -- 访问级别
    dependencies TEXT[],  -- 依赖的其他 Skill
    usage_count INTEGER DEFAULT 0,  -- 使用次数
    last_used_at TIMESTAMPTZ,  -- 最后使用时间
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_skills_metadata_tags ON skills_metadata USING GIN(tags);
CREATE INDEX idx_skills_metadata_author ON skills_metadata(author);
CREATE INDEX idx_skills_metadata_deleted ON skills_metadata(is_deleted);
CREATE INDEX idx_skills_metadata_usage ON skills_metadata(usage_count DESC);
```

#### skill_versions 表（新增）

```sql
CREATE TABLE IF NOT EXISTS skill_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL REFERENCES skills_metadata(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    metadata JSONB NOT NULL,
    content TEXT NOT NULL,
    script TEXT NOT NULL,
    workflow JSONB,
    -- AI 生成的描述
    ai_description TEXT,
    -- 变更摘要
    changes JSONB,
    created_by VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(skill_id, version_number)
);

CREATE INDEX idx_skill_versions_skill ON skill_versions(skill_id);
CREATE INDEX idx_skill_versions_created ON skill_versions(created_at DESC);
```

#### skill_test_history 表（新增）

```sql
CREATE TABLE IF NOT EXISTS skill_test_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL REFERENCES skills_metadata(id) ON DELETE CASCADE,
    params JSONB NOT NULL,
    result JSONB,
    success BOOLEAN NOT NULL,
    duration INTEGER,  -- 毫秒
    error TEXT,
    stack_trace TEXT,
    tested_by VARCHAR(255),
    tested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_skill_test_history_skill ON skill_test_history(skill_id);
CREATE INDEX idx_skill_test_history_tested ON skill_test_history(tested_at DESC);
```

#### skill_ai_suggestions 表（新增）

```sql
CREATE TABLE IF NOT EXISTS skill_ai_suggestions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL REFERENCES skills_metadata(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    priority VARCHAR(20) NOT NULL,
    description TEXT NOT NULL,
    changes JSONB NOT NULL,
    -- 用户反馈
    user_rating INTEGER,  -- 1-5
    applied BOOLEAN DEFAULT FALSE,
    applied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_skill_ai_suggestions_skill ON skill_ai_suggestions(skill_id);
CREATE INDEX idx_skill_ai_suggestions_applied ON skill_ai_suggestions(applied);
```

#### user_preferences 表（新增）

```sql
CREATE TABLE IF NOT EXISTS user_preferences (
    user_id VARCHAR(255) PRIMARY KEY,
    -- 偏好设置
    favorite_skills TEXT[],
    recent_skills TEXT[],
    language VARCHAR(10) DEFAULT 'zh',
    theme VARCHAR(20) DEFAULT 'light',
    editor_settings JSONB,
    -- AI 学习数据
    ai_learning_data JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### skill_collaborations 表（新增）

```sql
CREATE TABLE IF NOT EXISTS skill_collaborations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id VARCHAR(255) NOT NULL REFERENCES skills_metadata(id) ON DELETE CASCADE,
    user_id VARCHAR(255) NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    action VARCHAR(50) NOT NULL,  -- 'join', 'edit', 'save', 'leave'
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_skill_collaborations_skill ON skill_collaborations(skill_id);
CREATE INDEX idx_skill_collaborations_user ON skill_collaborations(user_id);
CREATE INDEX idx_skill_collaborations_created ON skill_collaborations(created_at DESC);
```

### LanceDB 向量模型

#### skill_embeddings 表

```typescript
interface SkillEmbedding {
  skill_id: string;
  name: string;
  description: string;
  content: string;
  // 向量嵌入（bge-m3，1024 维）
  vector: number[];
  tags: string[];
  author: string;
  created_at: number;  // Unix 时间戳
}
```

### 文件系统结构

```
skills/
├── skill-id-1/
│   ├── SKILL.md           # Skill 定义
│   ├── scripts/
│   │   └── process.ts     # 执行脚本
│   ├── examples/          # 示例数据
│   │   └── example.json
│   └── .versions/         # 版本快照
│       ├── v1.json
│       ├── v2.json
│       └── ...
├── skill-id-2/
│   └── ...
└── .templates/            # 模板目录
    ├── basic/
    ├── api-call/
    └── data-transform/
```

## 正确性属性

*属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性作为人类可读规范和机器可验证的正确性保证之间的桥梁。*


### 属性 1：Skill 列表完整性
*对于任意* Skill 列表，每个列表项都应包含名称、描述、版本和作者信息字段
**验证需求：1.2**

### 属性 2：缓存刷新一致性
*对于任意* Skill 系统状态，执行刷新操作后，缓存中的 Skill 列表应与文件系统中的 Skill 目录完全一致
**验证需求：1.4**

### 属性 3：搜索结果匹配性
*对于任意* 搜索关键词和 Skill 列表，返回的所有 Skill 的名称或描述都应包含该关键词
**验证需求：1.5**

### 属性 4：语义搜索相关性
*对于任意* 语义搜索查询，返回的 Skill 描述向量与查询向量的相似度应高于设定阈值
**验证需求：1.6**

### 属性 5：Skill 详情完整性
*对于任意* Skill ID，获取的详情应包含 SKILL.md 内容和 Process_Script 源代码
**验证需求：2.2, 2.3**

### 属性 6：YAML 格式验证正确性
*对于任意* YAML frontmatter 字符串，验证器应正确识别格式是否有效
**验证需求：3.3**

### 属性 7：无效 YAML 拒绝
*对于任意* 格式无效的 YAML frontmatter，保存操作应被阻止并返回错误信息
**验证需求：3.4**

### 属性 8：TypeScript 语法验证
*对于任意* TypeScript 代码字符串，验证器应正确识别语法错误
**验证需求：3.5, 3.6, 3.7**

### 属性 9：保存后数据一致性
*对于任意* Skill，保存成功后，文件系统和数据库缓存中的内容应完全一致
**验证需求：3.8, 20.1**

### 属性 10：Workflow 连接有效性验证
*对于任意* 两个 Workflow 节点，连接验证器应根据节点类型和端口类型正确判断连接是否有效
**验证需求：4.4**

### 属性 11：无效连接拒绝
*对于任意* 无效的节点连接，系统应阻止连接并返回错误提示
**验证需求：4.5**

### 属性 12：Workflow 到代码转换正确性
*对于任意* 有效的 Workflow 数据，转换后的 SKILL.md 和 Process_Script 应能正确表达 Workflow 的逻辑
**验证需求：4.6**

### 属性 13：转换后数据持久化
*对于任意* Workflow 转换结果，保存后文件系统和缓存应包含转换后的内容
**验证需求：4.7**

### 属性 14：文本到 Workflow 解析正确性
*对于任意* 符合规范的 SKILL.md 和 Process_Script，解析后的 Workflow 应能正确表达代码逻辑
**验证需求：5.2**

### 属性 15：Workflow 到文本转换正确性
*对于任意* Workflow 数据，转换为文本后再转换回 Workflow 应得到等价的结构（往返属性）
**验证需求：5.4**

### 属性 16：必需字段验证
*对于任意* Skill 数据，验证器应检查所有必需字段（name、description、execute 函数）是否存在
**验证需求：8.6**

### 属性 17：Skill ID 唯一性验证
*对于任意* 新创建的 Skill ID，如果系统中已存在相同 ID，创建操作应被拒绝
**验证需求：9.5, 9.6**

### 属性 18：Skill 创建后文件存在性
*对于任意* 成功创建的 Skill，文件系统中应存在对应的目录和 SKILL.md、process.ts 文件
**验证需求：9.7**

### 属性 19：创建后缓存更新
*对于任意* 新创建的 Skill，数据库缓存应立即包含该 Skill 的元数据
**验证需求：9.8**

### 属性 20：依赖检查阻止删除
*对于任意* 被其他 Skill 依赖的 Skill，删除操作应被警告或阻止
**验证需求：10.5**

### 属性 21：导出 ZIP 完整性
*对于任意* Skill，导出的 ZIP 文件应包含 SKILL.md、scripts/process.ts 和所有示例文件
**验证需求：11.1**

### 属性 22：无效 ZIP 拒绝
*对于任意* 格式无效或内容不完整的 ZIP 文件，导入操作应被拒绝并返回错误
**验证需求：11.4, 11.5**

### 属性 23：导入后 Skill 可用性
*对于任意* 成功导入的 Skill，系统应能正常加载和执行该 Skill
**验证需求：11.6**

### 属性 24：导入后数据同步
*对于任意* 导入的 Skill，文件系统和数据库缓存应同时更新
**验证需求：11.8**

### 属性 25：Skill 执行正确性
*对于任意* 有效的 Skill 和参数，执行应返回结果或错误信息
**验证需求：12.3**

### 属性 26：执行结果包含时间
*对于任意* 成功执行的 Skill，返回结果应包含执行时间
**验证需求：12.4**

### 属性 27：权限验证正确性
*对于任意* 用户和操作，系统应根据用户权限级别正确允许或拒绝操作
**验证需求：13.1, 13.3**

### 属性 28：权限级别完整性
*对于任意* Skill，系统应支持查看、编辑、删除、执行四种权限级别
**验证需求：13.4**

### 属性 29：管理员全权限
*对于任意* 管理员用户，所有 Skill 操作都应被允许
**验证需求：13.5**

### 属性 30：版本快照自动创建
*对于任意* Skill 保存操作，系统应自动创建版本快照
**验证需求：14.1**

### 属性 31：版本回滚正确性
*对于任意* 历史版本，回滚后 Skill 内容应与该版本完全一致
**验证需求：14.5**

### 属性 32：回滚后数据同步
*对于任意* 版本回滚操作，文件系统和缓存应同时更新为历史版本内容
**验证需求：14.6**

### 属性 33：版本数量限制
*对于任意* Skill，系统应最多保留 10 个版本快照，超过时删除最旧的版本
**验证需求：14.7**

### 属性 34：列表响应时间
*对于任意* Skill 列表请求，系统应在 500ms 内返回结果
**验证需求：16.5**

### 属性 35：错误日志记录完整性
*对于任意* 失败的 Skill 操作，系统应记录包含时间戳、操作类型、错误信息和堆栈跟踪的日志
**验证需求：17.1, 17.2**

### 属性 36：文件系统和缓存事务性
*对于任意* Skill 保存操作，如果文件系统更新失败，数据库更改应被回滚
**验证需求：20.2**

### 属性 37：数据库和文件系统事务性
*对于任意* Skill 保存操作，如果数据库更新失败，文件系统更改应被回滚
**验证需求：20.3**

### 属性 38：启动时一致性检查
*对于任意* 系统启动，应验证文件系统和缓存的一致性
**验证需求：20.4**

### 属性 39：不一致时自动修复
*对于任意* 检测到的数据不一致，系统应以文件系统为准更新缓存
**验证需求：20.5**

### 属性 40：传输数据加密
*对于任意* Skill 代码传输，数据应使用 TLS/SSL 加密
**验证需求：23.1**

### 属性 41：参数 Schema 验证正确性
*对于任意* 参数值和对应的 JSON Schema，验证器应正确判断参数是否符合 Schema 定义
**验证需求：4.1, 9.1**

### 属性 42：参数 Schema 自动生成表单
*对于任意* 有效的参数 Schema，系统应能自动生成包含所有必需字段和验证规则的表单
**验证需求：4.2, 12.1**

### 属性 43：参数 Schema 向后兼容性
*对于任意* Schema 更新，如果只添加可选字段或放宽约束，旧版本的参数数据应仍然有效
**验证需求：14.8**

### 属性 44：Workflow 节点连接类型匹配
*对于任意* 两个连接的节点，源节点的输出端口类型应与目标节点的输入端口类型兼容
**验证需求：4.4**

### 属性 45：Workflow 转换保留语义
*对于任意* Workflow，转换为代码后再转换回 Workflow，应保留原始的执行语义（即使结构可能不同）
**验证需求：4.6, 5.2**

### 属性 46：AI 生成代码语法正确性
*对于任意* AI 生成的 Skill 代码，应通过 TypeScript 语法验证
**验证需求：6.3, 6.4**

### 属性 47：AI 建议应用幂等性
*对于任意* AI 建议，应用两次应与应用一次产生相同的结果
**验证需求：7.3**

## AI 服务集成设计

### LangGraph Agent 调用架构

系统使用 LangGraph 构建 AI Agent，提供智能代码生成、分析和建议功能。

```mermaid
graph TB
    subgraph "前端"
        UI[用户界面]
        AIPanel[AI 助手面板]
    end
    
    subgraph "后端 AI 服务"
        AIService[AI 服务层]
        PromptManager[Prompt 管理器]
        ContextBuilder[上下文构建器]
        ResponseParser[响应解析器]
    end
    
    subgraph "LangGraph Agent"
        Agent[LangGraph Agent]
        Tools[工具集]
        Memory[对话记忆]
    end
    
    subgraph "AI 模型"
        Ollama[Ollama 本地模型]
        Embedding[嵌入模型]
    end
    
    UI --> AIPanel
    AIPanel --> AIService
    AIService --> PromptManager
    AIService --> ContextBuilder
    PromptManager --> Agent
    ContextBuilder --> Agent
    Agent --> Tools
    Agent --> Memory
    Agent --> Ollama
    Tools --> Embedding
    Agent --> ResponseParser
    ResponseParser --> AIService
```

### AI 服务输入输出格式

**1. Skill 生成服务**

```typescript
// 输入格式
interface GenerateSkillInput {
  // 用户描述
  description: string;
  // 语言偏好
  language: 'zh' | 'en';
  // 参考示例（可选）
  examples?: {
    input: any;
    output: any;
    description: string;
  }[];
  // 用户偏好
  preferences?: {
    // 代码风格
    codeStyle?: 'functional' | 'object-oriented';
    // 错误处理策略
    errorHandling?: 'throw' | 'return-error';
    // 是否包含日志
    includeLogging?: boolean;
  };
}

// 输出格式
interface GenerateSkillOutput {
  // 生成的元数据
  metadata: {
    name: string;
    description: string;
    version: string;
    author: string;
    parameters: ParameterDefinition[];
    returns: string;
  };
  // 生成的脚本代码
  script: string;
  // 生成日志（用于调试）
  log: {
    step: string;
    timestamp: string;
    details: string;
  }[];
  // 置信度评分（0-1）
  confidence: number;
}
```

**2. 代码改进服务**

```typescript
// 输入格式
interface ImproveSkillInput {
  // Skill ID
  skillId: string;
  // 当前代码
  currentCode: {
    metadata: string;
    script: string;
  };
  // 检查方面
  aspects: ('quality' | 'error-handling' | 'performance' | 'security' | 'documentation')[];
  // 上下文信息
  context?: {
    // 最近的错误
    recentErrors?: string[];
    // 使用统计
    usageStats?: {
      executionCount: number;
      averageDuration: number;
      errorRate: number;
    };
  };
}

// 输出格式
interface ImproveSkillOutput {
  // 改进建议列表
  suggestions: {
    id: string;
    // 建议类型
    type: 'refactor' | 'bug-fix' | 'optimization' | 'security' | 'documentation';
    // 优先级
    priority: 'high' | 'medium' | 'low';
    // 标题
    title: string;
    // 详细描述
    description: string;
    // 代码变更
    changes: {
      file: 'metadata' | 'script';
      // 旧代码
      oldCode: string;
      // 新代码
      newCode: string;
      // 行号范围
      lineRange: [number, number];
    }[];
    // 预期收益
    benefits: string[];
    // 潜在风险
    risks?: string[];
  }[];
  // 整体评分
  overallScore: {
    quality: number;  // 0-100
    maintainability: number;
    performance: number;
    security: number;
  };
}
```

**3. 代码验证服务**

```typescript
// 输入格式
interface ValidateSkillInput {
  metadata?: string;
  script?: string;
  // 验证级别
  level: 'syntax' | 'semantic' | 'full';
}

// 输出格式
interface ValidateSkillOutput {
  valid: boolean;
  // 错误列表
  errors: {
    code: string;
    message: string;
    severity: 'error' | 'warning';
    location: {
      file: 'metadata' | 'script';
      line: number;
      column: number;
    };
    // AI 建议的修复
    suggestedFix?: {
      description: string;
      code: string;
    };
  }[];
  // 警告列表
  warnings: {
    code: string;
    message: string;
    location: {
      file: 'metadata' | 'script';
      line: number;
      column: number;
    };
  }[];
}
```

**4. 对话服务**

```typescript
// 输入格式
interface ChatInput {
  // 用户消息
  message: string;
  // 对话历史
  history: {
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
  }[];
  // 当前上下文
  context: {
    skillId?: string;
    currentCode?: string;
    selectedText?: string;
    cursorPosition?: {
      line: number;
      column: number;
    };
  };
}

// 输出格式
interface ChatOutput {
  // AI 回复
  reply: string;
  // 建议的操作
  suggestedActions?: {
    type: 'insert' | 'replace' | 'delete' | 'navigate';
    description: string;
    code?: string;
    location?: {
      line: number;
      column: number;
    };
  }[];
  // 相关文档链接
  references?: {
    title: string;
    url: string;
    snippet: string;
  }[];
}
```

### LangGraph Agent 实现

```typescript
import { StateGraph, END } from '@langchain/langgraph';
import { ChatOllama } from '@langchain/community/chat_models/ollama';
import { PromptTemplate } from '@langchain/core/prompts';

/**
 * Skill 生成 Agent 状态
 */
interface SkillGenerationState {
  // 用户输入
  userDescription: string;
  examples?: any[];
  preferences?: any;
  
  // 中间状态
  parsedRequirements?: {
    inputs: string[];
    outputs: string[];
    steps: string[];
  };
  generatedMetadata?: string;
  generatedScript?: string;
  validationResult?: any;
  
  // 输出
  finalMetadata?: string;
  finalScript?: string;
  log: any[];
}

/**
 * 创建 Skill 生成 Agent
 */
function createSkillGenerationAgent() {
  // 初始化 LLM
  const llm = new ChatOllama({
    baseUrl: process.env.OLLAMA_URL,
    model: 'qwen2.5-coder:7b',
    temperature: 0.7,
  });
  
  // 定义状态图
  const workflow = new StateGraph<SkillGenerationState>({
    channels: {
      userDescription: null,
      examples: null,
      preferences: null,
      parsedRequirements: null,
      generatedMetadata: null,
      generatedScript: null,
      validationResult: null,
      finalMetadata: null,
      finalScript: null,
      log: null,
    }
  });
  
  // 节点 1：需求分析
  workflow.addNode('analyze_requirements', async (state) => {
    const prompt = PromptTemplate.fromTemplate(REQUIREMENT_ANALYSIS_PROMPT);
    const chain = prompt.pipe(llm);
    
    const result = await chain.invoke({
      description: state.userDescription,
      examples: JSON.stringify(state.examples || []),
    });
    
    const parsed = parseRequirements(result.content);
    
    return {
      ...state,
      parsedRequirements: parsed,
      log: [...state.log, {
        step: 'analyze_requirements',
        timestamp: new Date().toISOString(),
        details: '需求分析完成'
      }]
    };
  });
  
  // 节点 2：生成元数据
  workflow.addNode('generate_metadata', async (state) => {
    const prompt = PromptTemplate.fromTemplate(METADATA_GENERATION_PROMPT);
    const chain = prompt.pipe(llm);
    
    const result = await chain.invoke({
      requirements: JSON.stringify(state.parsedRequirements),
      preferences: JSON.stringify(state.preferences || {}),
    });
    
    return {
      ...state,
      generatedMetadata: result.content,
      log: [...state.log, {
        step: 'generate_metadata',
        timestamp: new Date().toISOString(),
        details: '元数据生成完成'
      }]
    };
  });
  
  // 节点 3：生成脚本
  workflow.addNode('generate_script', async (state) => {
    const prompt = PromptTemplate.fromTemplate(SCRIPT_GENERATION_PROMPT);
    const chain = prompt.pipe(llm);
    
    const result = await chain.invoke({
      metadata: state.generatedMetadata,
      requirements: JSON.stringify(state.parsedRequirements),
      examples: JSON.stringify(state.examples || []),
      preferences: JSON.stringify(state.preferences || {}),
    });
    
    return {
      ...state,
      generatedScript: result.content,
      log: [...state.log, {
        step: 'generate_script',
        timestamp: new Date().toISOString(),
        details: '脚本生成完成'
      }]
    };
  });
  
  // 节点 4：验证和修复
  workflow.addNode('validate_and_fix', async (state) => {
    // 验证生成的代码
    const validation = await validateCode(state.generatedMetadata!, state.generatedScript!);
    
    if (validation.valid) {
      return {
        ...state,
        finalMetadata: state.generatedMetadata,
        finalScript: state.generatedScript,
        validationResult: validation,
        log: [...state.log, {
          step: 'validate_and_fix',
          timestamp: new Date().toISOString(),
          details: '验证通过'
        }]
      };
    }
    
    // 如果验证失败，尝试修复
    const prompt = PromptTemplate.fromTemplate(FIX_CODE_PROMPT);
    const chain = prompt.pipe(llm);
    
    const result = await chain.invoke({
      metadata: state.generatedMetadata,
      script: state.generatedScript,
      errors: JSON.stringify(validation.errors),
    });
    
    const fixed = parseFixedCode(result.content);
    
    return {
      ...state,
      finalMetadata: fixed.metadata,
      finalScript: fixed.script,
      validationResult: validation,
      log: [...state.log, {
        step: 'validate_and_fix',
        timestamp: new Date().toISOString(),
        details: '代码已修复'
      }]
    };
  });
  
  // 定义边
  workflow.addEdge('analyze_requirements', 'generate_metadata');
  workflow.addEdge('generate_metadata', 'generate_script');
  workflow.addEdge('generate_script', 'validate_and_fix');
  workflow.addEdge('validate_and_fix', END);
  
  // 设置入口点
  workflow.setEntryPoint('analyze_requirements');
  
  return workflow.compile();
}
```

### AI Prompt 模板

**1. 需求分析 Prompt**

```typescript
const REQUIREMENT_ANALYSIS_PROMPT = `你是一个专业的需求分析师。请分析用户的 Skill 需求描述，提取关键信息。

用户描述：
{description}

参考示例：
{examples}

请以 JSON 格式输出分析结果，包含以下字段：
- inputs: 输入参数列表，每个参数包含 name、type、description
- outputs: 输出结果的类型和描述
- steps: 执行步骤列表，描述处理逻辑

要求：
1. 准确识别所有输入参数及其类型
2. 明确输出结果的结构
3. 将处理逻辑分解为清晰的步骤
4. 使用中文描述

输出格式：
\`\`\`json
{
  "inputs": [
    { "name": "参数名", "type": "类型", "description": "描述", "required": true }
  ],
  "outputs": {
    "type": "类型",
    "description": "描述"
  },
  "steps": [
    "步骤1描述",
    "步骤2描述"
  ]
}
\`\`\``;

/**
 * 2. 元数据生成 Prompt
 */
const METADATA_GENERATION_PROMPT = `你是一个 Skill 元数据生成专家。请根据需求分析结果生成 SKILL.md 的 YAML frontmatter。

需求分析结果：
{requirements}

用户偏好：
{preferences}

请生成符合以下格式的 YAML frontmatter：

\`\`\`yaml
---
name: skill-name
description: 简短描述
version: 1.0.0
author: 作者名
parameters:
  - name: 参数名
    type: 类型
    description: 描述
    required: true/false
    default: 默认值（可选）
returns:
  type: 返回类型
  description: 返回值描述
tags:
  - 标签1
  - 标签2
---
\`\`\`

要求：
1. name 使用 kebab-case 格式
2. description 简洁明了，不超过 100 字
3. parameters 完整定义所有输入参数
4. returns 明确返回值类型和结构
5. tags 添加 2-5 个相关标签
6. 使用中文描述`;

/**
 * 3. 脚本生成 Prompt
 */
const SCRIPT_GENERATION_PROMPT = `你是一个 TypeScript 代码生成专家。请根据元数据和需求生成 Skill 的执行脚本。

元数据：
{metadata}

需求分析：
{requirements}

参考示例：
{examples}

用户偏好：
{preferences}

请生成符合以下结构的 TypeScript 代码：

\`\`\`typescript
/**
 * 参数接口定义
 */
export interface Params {
  // 根据元数据定义参数
}

/**
 * 返回结果接口定义
 */
export interface Result {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * 执行函数
 * @param params 输入参数
 * @returns 执行结果
 */
export async function execute(params: Params): Promise<Result> {
  try {
    // 1. 参数验证
    
    // 2. 执行业务逻辑
    
    // 3. 返回结果
    return {
      success: true,
      data: result
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}
\`\`\`

要求：
1. 使用 TypeScript 严格类型
2. 包含完整的错误处理
3. 添加详细的中文注释
4. 代码风格符合用户偏好
5. 实现所有需求步骤
6. 确保代码可以直接运行`;

/**
 * 4. 代码修复 Prompt
 */
const FIX_CODE_PROMPT = `你是一个代码调试专家。以下代码存在错误，请修复。

元数据：
{metadata}

脚本：
{script}

错误信息：
{errors}

请修复所有错误，并返回完整的修复后代码。

输出格式：
\`\`\`json
{
  "metadata": "修复后的元数据",
  "script": "修复后的脚本"
}
\`\`\`

要求：
1. 修复所有语法错误
2. 确保类型定义正确
3. 保持原有功能不变
4. 添加必要的注释说明修复内容`;

/**
 * 5. 代码改进 Prompt
 */
const CODE_IMPROVEMENT_PROMPT = `你是一个代码审查专家。请分析以下 Skill 代码，提供改进建议。

当前代码：
元数据：
{metadata}

脚本：
{script}

检查方面：
{aspects}

上下文信息：
{context}

请从以下方面分析代码：
1. 代码质量：可读性、可维护性、代码风格
2. 错误处理：异常捕获、错误信息、边界情况
3. 性能：算法效率、资源使用、优化机会
4. 安全性：输入验证、注入风险、权限检查
5. 文档：注释完整性、类型定义、使用说明

输出格式：
\`\`\`json
{
  "suggestions": [
    {
      "type": "refactor|bug-fix|optimization|security|documentation",
      "priority": "high|medium|low",
      "title": "建议标题",
      "description": "详细描述",
      "changes": [
        {
          "file": "metadata|script",
          "oldCode": "旧代码",
          "newCode": "新代码",
          "lineRange": [起始行, 结束行]
        }
      ],
      "benefits": ["收益1", "收益2"],
      "risks": ["风险1"]
    }
  ],
  "overallScore": {
    "quality": 85,
    "maintainability": 90,
    "performance": 80,
    "security": 95
  }
}
\`\`\``;
```

### 错误处理和重试机制

```typescript
/**
 * AI 服务错误处理配置
 */
interface AIServiceConfig {
  // 超时时间（毫秒）
  timeout: number;
  // 最大重试次数
  maxRetries: number;
  // 重试延迟（毫秒）
  retryDelay: number;
  // 降级策略
  fallbackStrategy: 'cache' | 'simple' | 'none';
}

const DEFAULT_AI_CONFIG: AIServiceConfig = {
  timeout: 90000,  // 90 秒
  maxRetries: 3,
  retryDelay: 2000,  // 2 秒
  fallbackStrategy: 'simple'
};

/**
 * AI 服务调用包装器
 */
async function callAIServiceWithRetry<T>(
  serviceFn: () => Promise<T>,
  config: AIServiceConfig = DEFAULT_AI_CONFIG
): Promise<T> {
  let lastError: Error;
  
  for (let attempt = 0; attempt < config.maxRetries; attempt++) {
    try {
      // 设置超时
      const result = await Promise.race([
        serviceFn(),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('AI 服务超时')), config.timeout)
        )
      ]);
      
      return result;
    } catch (error: any) {
      lastError = error;
      
      // 记录错误
      logger.warn(`AI 服务调用失败 (尝试 ${attempt + 1}/${config.maxRetries})`, {
        error: error.message
      });
      
      // 如果不是最后一次尝试，等待后重试
      if (attempt < config.maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, config.retryDelay));
      }
    }
  }
  
  // 所有重试都失败，执行降级策略
  logger.error('AI 服务调用失败，执行降级策略', {
    strategy: config.fallbackStrategy,
    error: lastError!.message
  });
  
  return handleAIServiceFallback<T>(config.fallbackStrategy, lastError!);
}

/**
 * AI 服务降级处理
 */
function handleAIServiceFallback<T>(strategy: string, error: Error): T {
  switch (strategy) {
    case 'cache':
      // 返回缓存的结果
      return getCachedAIResult<T>();
    
    case 'simple':
      // 返回简单的默认结果
      return getSimpleDefaultResult<T>();
    
    case 'none':
    default:
      // 抛出错误
      throw new Error(`AI 服务不可用: ${error.message}`);
  }
}
```

## 错误处理

### 错误分类

1. **验证错误**
   - YAML 格式错误
   - TypeScript 语法错误
   - 必需字段缺失
   - 数据类型不匹配

2. **业务逻辑错误**
   - Skill ID 重复
   - 权限不足
   - 依赖冲突
   - 版本不存在

3. **系统错误**
   - 文件系统访问失败
   - 数据库连接失败
   - AI 服务不可用
   - 网络超时

4. **并发错误**
   - 编辑冲突
   - 版本冲突
   - 锁获取失败

### 错误处理策略

#### 验证错误处理

```typescript
interface ValidationError {
  field: string;
  message: string;
  code: string;
  // 建议的修复
  suggestedFix?: string;
}

// 验证错误应该：
// 1. 阻止操作继续
// 2. 返回详细的错误信息
// 3. 提供修复建议
// 4. 不记录到错误日志（这是预期的用户输入错误）
```

#### 业务逻辑错误处理

```typescript
interface BusinessError {
  code: string;
  message: string;
  details?: Record<string, any>;
}

// 业务错误应该：
// 1. 返回友好的错误消息
// 2. 记录到日志（info 级别）
// 3. 提供可能的解决方案
```

#### 系统错误处理

```typescript
interface SystemError {
  code: string;
  message: string;
  originalError: Error;
  timestamp: string;
}

// 系统错误应该：
// 1. 记录详细的错误日志（error 级别）
// 2. 返回通用的错误消息给用户
// 3. 触发重试机制（如果适用）
// 4. 发送警报给管理员（严重错误）
```

#### 并发错误处理

```typescript
interface ConcurrencyError {
  code: string;
  message: string;
  conflictingUser?: string;
  conflictingChanges?: any;
}

// 并发错误应该：
// 1. 提供冲突解决界面
// 2. 显示冲突的具体内容
// 3. 允许用户选择解决方案
// 4. 记录冲突事件
```

### 重试策略

```typescript
interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

// 默认重试配置
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  initialDelay: 1000,  // 1 秒
  maxDelay: 10000,     // 10 秒
  backoffMultiplier: 2
};

// 需要重试的操作：
// - 文件系统操作
// - 数据库操作
// - AI 服务调用
// - 网络请求

// 不需要重试的操作：
// - 验证错误
// - 权限错误
// - 业务逻辑错误
```

### 错误日志格式

```typescript
interface ErrorLog {
  id: string;
  timestamp: string;
  level: 'error' | 'warn' | 'info';
  category: 'validation' | 'business' | 'system' | 'concurrency';
  operation: string;
  userId?: string;
  skillId?: string;
  message: string;
  details: Record<string, any>;
  stackTrace?: string;
}
```

## 测试策略

### 双重测试方法

系统采用单元测试和属性测试相结合的方式：

**单元测试**：
- 验证特定示例和边界情况
- 测试错误条件
- 测试集成点

**属性测试**：
- 验证跨所有输入的通用属性
- 通过随机化实现全面的输入覆盖

两者互补，共同确保全面覆盖：单元测试捕获具体错误，属性测试验证一般正确性。

### 属性测试配置

- 使用 fast-check 库进行属性测试
- 每个属性测试最少运行 100 次迭代
- 每个测试必须引用设计文档中的属性
- 标签格式：**Feature: skill-visual-management, Property {number}: {property_text}**
- 每个正确性属性必须由单个属性测试实现

### 测试覆盖范围

#### 前端测试

1. **组件测试**
   - 使用 Vitest + Vue Test Utils
   - 测试组件渲染和交互
   - 测试状态管理

2. **集成测试**
   - 测试组件间交互
   - 测试 API 调用
   - 测试路由导航

3. **E2E 测试**
   - 使用 Playwright
   - 测试关键用户流程
   - 测试跨浏览器兼容性

#### 后端测试

1. **单元测试**
   - 测试业务逻辑
   - 测试数据验证
   - 测试错误处理

2. **属性测试**
   - 测试数据一致性
   - 测试转换正确性
   - 测试并发安全性

3. **集成测试**
   - 测试 API 端点
   - 测试数据库操作
   - 测试文件系统操作

4. **性能测试**
   - 测试响应时间
   - 测试并发处理
   - 测试资源使用

### 测试数据生成

#### 使用 fast-check 生成器

```typescript
import * as fc from 'fast-check';

// Skill ID 生成器
const skillIdArbitrary = fc.stringOf(
  fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789-'.split('')),
  { minLength: 3, maxLength: 50 }
);

// Skill 元数据生成器
const skillMetadataArbitrary = fc.record({
  name: fc.string({ minLength: 1, maxLength: 255 }),
  description: fc.string({ maxLength: 1000 }),
  version: fc.string({ minLength: 1 }),
  author: fc.string({ minLength: 1 })
});

// YAML frontmatter 生成器
const yamlFrontmatterArbitrary = fc.string().map(content => {
  return `---\nname: Test\ndescription: Test\n---\n${content}`;
});

// Workflow 节点生成器
const workflowNodeArbitrary = fc.record({
  id: fc.uuid(),
  type: fc.constantFrom('input', 'output', 'condition', 'transform', 'api'),
  position: fc.record({ x: fc.integer(), y: fc.integer() }),
  data: fc.dictionary(fc.string(), fc.anything())
});

// Workflow 生成器
const workflowArbitrary = fc.record({
  nodes: fc.array(workflowNodeArbitrary, { minLength: 2, maxLength: 20 }),
  edges: fc.array(fc.record({
    id: fc.uuid(),
    source: fc.uuid(),
    target: fc.uuid()
  }))
});
```

### 测试示例

#### 属性测试示例

```typescript
import { test } from 'vitest';
import * as fc from 'fast-check';

/**
 * Feature: skill-visual-management
 * Property 9: 保存后数据一致性
 * 
 * 对于任意 Skill，保存成功后，文件系统和数据库缓存中的内容应完全一致
 */
test('Property 9: Save consistency between filesystem and cache', () => {
  fc.assert(
    fc.asyncProperty(
      skillIdArbitrary,
      skillMetadataArbitrary,
      fc.string(),
      async (skillId, metadata, script) => {
        // 保存 Skill
        await skillService.save(skillId, metadata, script);
        
        // 从文件系统读取
        const fsData = await fileSystem.readSkill(skillId);
        
        // 从缓存读取
        const cacheData = await cache.getSkill(skillId);
        
        // 验证一致性
        expect(fsData.metadata).toEqual(cacheData.metadata);
        expect(fsData.script).toEqual(cacheData.script);
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * Feature: skill-visual-management
 * Property 15: Workflow 到文本转换正确性（往返属性）
 * 
 * 对于任意 Workflow 数据，转换为文本后再转换回 Workflow 应得到等价的结构
 */
test('Property 15: Workflow round-trip conversion', () => {
  fc.assert(
    fc.property(
      workflowArbitrary,
      (workflow) => {
        // Workflow -> 文本
        const { metadata, script } = workflowConverter.toText(workflow);
        
        // 文本 -> Workflow
        const reconstructed = workflowConverter.toWorkflow(metadata, script);
        
        // 验证等价性（节点和边的数量和类型应相同）
        expect(reconstructed.nodes.length).toBe(workflow.nodes.length);
        expect(reconstructed.edges.length).toBe(workflow.edges.length);
        
        // 验证节点类型匹配
        const originalTypes = workflow.nodes.map(n => n.type).sort();
        const reconstructedTypes = reconstructed.nodes.map(n => n.type).sort();
        expect(reconstructedTypes).toEqual(originalTypes);
      }
    ),
    { numRuns: 100 }
  );
});
```

#### 单元测试示例

```typescript
import { describe, test, expect } from 'vitest';

describe('Skill Validation', () => {
  test('should reject invalid YAML frontmatter', () => {
    const invalidYaml = '---\ninvalid yaml: [unclosed\n---\n';
    
    const result = validator.validateYaml(invalidYaml);
    
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].message).toContain('YAML');
  });
  
  test('should reject Skill without execute function', () => {
    const script = `
      export interface Params {
        input: string;
      }
      // Missing execute function
    `;
    
    const result = validator.validateScript(script);
    
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.code === 'MISSING_EXECUTE')).toBe(true);
  });
  
  test('should handle file system failure gracefully', async () => {
    // 模拟文件系统错误
    fileSystem.writeFile = vi.fn().mockRejectedValue(new Error('Disk full'));
    
    const result = await skillService.save('test-skill', metadata, script);
    
    expect(result.success).toBe(false);
    expect(result.error).toContain('文件系统');
    
    // 验证数据库没有被更新（回滚）
    const cached = await cache.getSkill('test-skill');
    expect(cached).toBeNull();
  });
});
```

### 测试环境

#### 开发环境

```bash
# 运行所有测试
bun test

# 运行属性测试
bun test:property

# 运行单元测试
bun test:unit

# 运行集成测试
bun test:integration

# 运行 E2E 测试
bun test:e2e

# 生成覆盖率报告
bun test:coverage
```

#### CI/CD 环境

- 每次提交自动运行单元测试和属性测试
- 每次 PR 运行集成测试
- 每日运行 E2E 测试和性能测试
- 测试覆盖率要求：80% 以上

## 部署和运维

### 部署架构

```
┌─────────────────┐
│   Nginx/Caddy   │  反向代理 + TLS
└────────┬────────┘
         │
┌────────┴────────┐
│   Frontend      │  Vue 3 静态文件
│   (Vite Build)  │
└─────────────────┘
         │
┌────────┴────────┐
│   Backend       │  Bun + Hono
│   Agent Service │
└────────┬────────┘
         │
    ┌────┴────┬──────────┬──────────┐
    │         │          │          │
┌───┴───┐ ┌──┴──┐  ┌────┴────┐ ┌──┴──┐
│  PG   │ │Files│  │ LangGraph│ │Ollama│
└───────┘ └─────┘  └─────────┘ └─────┘
```

### 环境变量

```bash
# 服务配置
PORT=3000
HOST=0.0.0.0

# 数据库配置
DATABASE_URL=postgresql://user:pass@localhost:5432/personnel_db

# 文件系统配置
SKILLS_DIR=/path/to/skills
BACKUP_DIR=/path/to/backups

# AI 配置
OLLAMA_URL=http://localhost:11434
EMBEDDING_MODEL=qllama/bge-m3:f16
RERANKER_MODEL=qllama/bge-reranker-v2-m3:latest

# 安全配置
JWT_SECRET=your-secret-key
ENABLE_TLS=true

# 性能配置
CACHE_TTL=3600
MAX_UPLOAD_SIZE=10485760  # 10MB
```

### 监控指标

1. **性能指标**
   - API 响应时间
   - 数据库查询时间
   - 文件系统操作时间
   - AI 服务响应时间

2. **业务指标**
   - Skill 创建数量
   - Skill 执行次数
   - AI 功能使用率
   - 用户活跃度

3. **错误指标**
   - 错误率
   - 错误类型分布
   - 失败的操作类型

4. **资源指标**
   - CPU 使用率
   - 内存使用率
   - 磁盘使用率
   - 网络流量

### 备份策略

1. **数据库备份**
   - 每日全量备份
   - 每小时增量备份
   - 保留 30 天

2. **文件系统备份**
   - 每日备份 Skill 目录
   - 保留 7 天
   - 支持手动触发备份

3. **版本快照**
   - 自动保留最近 10 个版本
   - 重要版本手动标记永久保留

### 灾难恢复

1. **数据恢复流程**
   - 从最近的备份恢复数据库
   - 从备份恢复文件系统
   - 验证数据一致性
   - 重建缓存

2. **恢复时间目标（RTO）**
   - 数据库：< 1 小时
   - 文件系统：< 30 分钟
   - 完整系统：< 2 小时

3. **恢复点目标（RPO）**
   - 数据库：< 1 小时
   - 文件系统：< 24 小时

## 安全考虑

### 认证和授权

1. **用户认证**
   - 使用 JWT 进行身份验证
   - Token 有效期：24 小时
   - 支持刷新 Token

2. **权限控制**
   - 基于角色的访问控制（RBAC）
   - 细粒度的操作权限
   - 审计日志记录

### 数据安全

1. **传输加密**
   - 使用 TLS 1.3
   - 强制 HTTPS

2. **存储加密**
   - 敏感数据加密存储
   - 密钥管理

3. **输入验证**
   - 所有用户输入验证
   - SQL 注入防护
   - XSS 防护

### 代码安全

1. **依赖扫描**
   - 定期扫描依赖漏洞
   - 及时更新依赖

2. **代码审查**
   - AI 辅助安全审查
   - 人工代码审查

3. **沙箱执行**
   - Skill 在隔离环境执行
   - 资源限制

## 性能优化

### 前端优化

1. **代码分割**
   - 路由级别代码分割
   - 组件懒加载

2. **资源优化**
   - 图片压缩和懒加载
   - 字体子集化
   - Gzip 压缩

3. **缓存策略**
   - 浏览器缓存
   - Service Worker
   - CDN 加速

### 后端优化

1. **数据库优化**
   - 索引优化
   - 查询优化
   - 连接池管理

2. **缓存策略**
   - Redis 缓存热点数据
   - 本地内存缓存
   - 缓存预热

3. **并发处理**
   - 异步 I/O
   - 批量操作
   - 请求限流

### AI 服务优化

1. **模型缓存**
   - 缓存常用模型
   - 预加载模型

2. **批量处理**
   - 批量嵌入生成
   - 批量推理

3. **超时控制**
   - 设置合理超时
   - 降级策略

## 未来扩展

### 短期计划（3-6 个月）

1. **Git 集成**
   - 支持 Git 版本控制
   - 支持分支和合并
   - 支持远程仓库

2. **协作增强**
   - 实时协作编辑
   - 评论和讨论
   - 变更通知

3. **AI 功能增强**
   - 更智能的代码生成
   - 自动化测试生成
   - 性能优化建议

### 中期计划（6-12 个月）

1. **插件系统**
   - 支持自定义节点类型
   - 支持第三方集成
   - 插件市场

2. **多租户支持**
   - 租户隔离
   - 资源配额
   - 计费系统

3. **高级分析**
   - Skill 使用分析
   - 性能分析
   - 用户行为分析

### 长期计划（12+ 个月）

1. **云原生部署**
   - Kubernetes 支持
   - 自动扩缩容
   - 多区域部署

2. **AI 模型训练**
   - 基于用户数据训练模型
   - 个性化 AI 助手
   - 持续学习

3. **生态系统**
   - Skill 市场
   - 社区贡献
   - 认证体系
