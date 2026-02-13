# 工作流 DSL 规范文档

## 概述

本文档定义了工作流 DSL（Domain Specific Language）的完整规范，包括数据结构、节点类型、边类型和验证规则。

## DSL 版本

当前版本：1.0

## 顶层结构

```typescript
interface WorkflowDSL {
  version: string; // DSL 版本号
  source: string; // 来源标识
  variables: Record<string, any>; // 全局变量
  nodes: WorkflowDSLNode[]; // 节点列表
  edges: WorkflowDSLEdge[]; // 边列表
}
```

## 节点定义

### 基础节点结构

```typescript
interface WorkflowDSLNode {
  id: string; // 节点唯一标识
  type: BlockEnum; // 节点类型
  label: string; // 节点标签
  position: Position; // 节点位置
  config: NodeConfig; // 节点配置

  // 可选字段
  isInIteration?: boolean; // 是否在迭代中
  iteration_id?: string; // 所属迭代节点 ID
  isInLoop?: boolean; // 是否在循环中
  loop_id?: string; // 所属循环节点 ID
}

interface Position {
  x: number;
  y: number;
}
```

### 节点类型枚举

```typescript
enum BlockEnum {
  // 基础节点
  Start = "start",
  End = "end",
  Answer = "answer",

  // 逻辑控制
  IfElse = "if-else",
  QuestionClassifier = "question-classifier",
  Iteration = "iteration",
  Loop = "loop",
  Parallel = "parallel",

  // AI 模型
  LLM = "llm",
  Agent = "agent",
  KnowledgeRetrieval = "knowledge-retrieval",

  // 数据处理
  Code = "code",
  TemplateTransform = "template-transform",
  VariableAggregator = "variable-aggregator",
  VariableAssigner = "variable-assigner",
  ParameterExtractor = "parameter-extractor",

  // 集成服务
  HttpRequest = "http-request",
  Tool = "tool",

  // 高级功能
  IterationStart = "iteration-start",
  LoopStart = "loop-start",
}
```

## 节点配置

### LLM 节点配置

```typescript
interface LLMNodeConfig {
  provider: string; // 提供商：openai, anthropic, azure_openai, ollama
  model_name: string; // 模型名称
  mode: "chat" | "completion"; // 模式

  // 完成参数
  temperature: number; // 温度 (0-2)
  max_tokens: number; // 最大令牌数
  top_p: number; // Top P (0-1)
  frequency_penalty: number; // 频率惩罚 (0-2)
  presence_penalty: number; // 存在惩罚 (0-2)

  // 提示词
  system_prompt: string; // 系统提示词
  user_prompt: string; // 用户提示词

  // 记忆配置
  memory_enabled: boolean; // 启用记忆
  memory_window: number; // 记忆窗口大小

  // 上下文
  context: Array<{
    key: string;
    value: string;
  }>;

  // 视觉配置
  vision_enabled: boolean; // 启用视觉
  vision_detail: "auto" | "low" | "high"; // 图像详细程度
}
```

### 条件分支节点配置

```typescript
interface IfElseNodeConfig {
  logical_operator: "and" | "or"; // 逻辑运算符
  conditions: Condition[]; // 条件列表
  true_case_label?: string; // True 分支标签
  false_case_label?: string; // False 分支标签
}

interface Condition {
  variable_selector: string; // 变量选择器
  comparison_operator: ComparisonOperator; // 比较运算符
  value: string; // 比较值
}

type ComparisonOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "ends_with"
  | "greater_than"
  | "less_than"
  | "greater_than_or_equal"
  | "less_than_or_equal"
  | "is_empty"
  | "is_not_empty"
  | "is_null"
  | "is_not_null";
```

### 迭代节点配置

```typescript
interface IterationNodeConfig {
  iterator_selector: string; // 迭代器变量
  output_selector: string; // 输出变量
  output_type: "array" | "string"; // 输出类型
  separator?: string; // 分隔符（字符串类型时）

  // 执行配置
  is_parallel: boolean; // 并行执行
  parallelism?: number; // 并行度

  // 错误处理
  error_handle_mode: ErrorHandleMode;
  retry_enabled: boolean; // 启用重试
  max_retries?: number; // 最大重试次数
  retry_delay?: number; // 重试延迟（秒）

  // 高级选项
  max_iterations: number; // 最大迭代次数（0=无限制）
  timeout: number; // 超时时间（秒，0=无限制）
}

type ErrorHandleMode =
  | "terminated" // 终止
  | "continue-on-error" // 继续
  | "remove-abnormal-output"; // 移除异常
```

### 代码执行节点配置

```typescript
interface CodeNodeConfig {
  language: "javascript" | "python" | "typescript";
  code: string; // 代码内容
  input_variables: string[]; // 输入变量
  output_variable: string; // 输出变量
  timeout: number; // 超时时间（秒）
}
```

### HTTP 请求节点配置

```typescript
interface HttpRequestNodeConfig {
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  url: string; // 请求 URL
  headers: Record<string, string>; // 请求头
  params: Record<string, any>; // 查询参数
  body: any; // 请求体
  timeout: number; // 超时时间（秒）
  retry_enabled: boolean; // 启用重试
  max_retries?: number; // 最大重试次数
}
```

### 模板转换节点配置

```typescript
interface TemplateTransformNodeConfig {
  template: string; // 模板内容
  variables: Record<string, string>; // 变量映射
}
```

## 边定义

```typescript
interface WorkflowDSLEdge {
  id: string; // 边唯一标识
  source: string; // 源节点 ID
  target: string; // 目标节点 ID
  sourceHandle?: string; // 源端口 ID
  targetHandle?: string; // 目标端口 ID
  type?: string; // 边类型
  label?: string; // 边标签
}
```

## 变量系统

### 变量类型

```typescript
enum VarType {
  String = "string",
  Number = "number",
  Boolean = "boolean",
  Object = "object",
  Array = "array",
  ArrayString = "array[string]",
  ArrayNumber = "array[number]",
  ArrayObject = "array[object]",
}
```

### 变量定义

```typescript
interface Variable {
  name: string; // 变量名
  type: VarType; // 变量类型
  value?: any; // 变量值
  description?: string; // 变量描述
}
```

### 变量引用

变量引用使用 `{{#nodeId.variable#}}` 格式：

```
{{#start.query#}}                  # 简单引用
{{#llm-1.text#}}                   # 节点输出引用
{{#code-1.result.data.value#}}     # 嵌套属性引用
```

### ValueSelector

```typescript
type ValueSelector = string[]; // 变量路径数组

// 示例
["start", "query"][("code-1", "result", "data")]; // 对应 {{#start.query#}} // 对应 {{#code-1.result.data#}}
```

## 错误处理

### 错误处理类型

```typescript
enum ErrorHandleTypeEnum {
  Terminated = "terminated", // 终止执行
  ContinueOnError = "continue-on-error", // 继续执行
  FailBranch = "fail-branch", // 失败分支
  DefaultValue = "default-value", // 默认值
}
```

### 重试配置

```typescript
interface RetryConfig {
  max_retries: number; // 最大重试次数
  retry_delay: number; // 重试延迟（秒）
  backoff_multiplier: number; // 退避倍数
  max_retry_delay: number; // 最大重试延迟（秒）
}
```

## 验证规则

### 节点验证

1. **必填字段**：id、type、label、position
2. **ID 唯一性**：节点 ID 必须唯一
3. **类型有效性**：type 必须是 BlockEnum 中的值
4. **位置有效性**：position.x 和 position.y 必须是数字
5. **配置完整性**：config 必须符合节点类型的配置接口

### 边验证

1. **必填字段**：id、source、target
2. **ID 唯一性**：边 ID 必须唯一
3. **节点存在性**：source 和 target 必须是存在的节点 ID
4. **端口有效性**：sourceHandle 和 targetHandle 必须是有效的端口 ID
5. **类型兼容性**：源端口和目标端口类型必须兼容

### 连接规则

1. **输出节点**：不能有出边
2. **输入节点**：不能有入边
3. **循环依赖**：不能形成循环（除非使用循环节点）
4. **端口类型**：源端口和目标端口类型必须兼容

### 端口类型兼容性

| 源类型   | 目标类型 | 兼容性 |
| -------- | -------- | ------ |
| any      | any      | ✓      |
| string   | string   | ✓      |
| number   | number   | ✓      |
| number   | string   | ✓      |
| integer  | number   | ✓      |
| array    | array    | ✓      |
| array[T] | array    | ✓      |
| object   | any      | ✓      |

## 示例

### 简单工作流

```json
{
  "version": "1.0",
  "source": "workflow",
  "variables": {},
  "nodes": [
    {
      "id": "start",
      "type": "start",
      "label": "开始",
      "position": { "x": 0, "y": 0 },
      "config": {}
    },
    {
      "id": "llm-1",
      "type": "llm",
      "label": "LLM 处理",
      "position": { "x": 200, "y": 0 },
      "config": {
        "provider": "openai",
        "model_name": "gpt-4",
        "mode": "chat",
        "temperature": 0.7,
        "max_tokens": 2000,
        "system_prompt": "你是一个有帮助的助手",
        "user_prompt": "{{#start.query#}}"
      }
    },
    {
      "id": "end",
      "type": "end",
      "label": "结束",
      "position": { "x": 400, "y": 0 },
      "config": {}
    }
  ],
  "edges": [
    {
      "id": "e1",
      "source": "start",
      "target": "llm-1"
    },
    {
      "id": "e2",
      "source": "llm-1",
      "target": "end"
    }
  ]
}
```

### 条件分支工作流

```json
{
  "version": "1.0",
  "source": "workflow",
  "variables": {},
  "nodes": [
    {
      "id": "start",
      "type": "start",
      "label": "开始",
      "position": { "x": 0, "y": 0 },
      "config": {}
    },
    {
      "id": "if-1",
      "type": "if-else",
      "label": "条件判断",
      "position": { "x": 200, "y": 0 },
      "config": {
        "logical_operator": "and",
        "conditions": [
          {
            "variable_selector": "{{#start.query#}}",
            "comparison_operator": "contains",
            "value": "hello"
          }
        ]
      }
    },
    {
      "id": "llm-true",
      "type": "llm",
      "label": "True 分支",
      "position": { "x": 400, "y": -100 },
      "config": {
        "provider": "openai",
        "model_name": "gpt-4",
        "user_prompt": "处理 hello 相关问题"
      }
    },
    {
      "id": "llm-false",
      "type": "llm",
      "label": "False 分支",
      "position": { "x": 400, "y": 100 },
      "config": {
        "provider": "openai",
        "model_name": "gpt-4",
        "user_prompt": "处理其他问题"
      }
    },
    {
      "id": "end",
      "type": "end",
      "label": "结束",
      "position": { "x": 600, "y": 0 },
      "config": {}
    }
  ],
  "edges": [
    {
      "id": "e1",
      "source": "start",
      "target": "if-1"
    },
    {
      "id": "e2",
      "source": "if-1",
      "target": "llm-true",
      "sourceHandle": "true"
    },
    {
      "id": "e3",
      "source": "if-1",
      "target": "llm-false",
      "sourceHandle": "false"
    },
    {
      "id": "e4",
      "source": "llm-true",
      "target": "end"
    },
    {
      "id": "e5",
      "source": "llm-false",
      "target": "end"
    }
  ]
}
```

## 版本历史

### 1.0 (2026-02-12)

- 初始版本
- 定义基础 DSL 结构
- 支持 20+ 种节点类型
- 完整的验证规则
- 变量引用系统
- 错误处理机制

## 相关文档

- [工作流设计器使用指南](./工作流设计器使用指南.md)
- [节点类型参考](./节点类型参考文档.md)
- [API 文档](./API文档.md)
