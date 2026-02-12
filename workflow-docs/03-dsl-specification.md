# Dify Workflow DSL 规范

## 1. 概述

Dify Workflow DSL (Domain Specific Language) 是一种基于 JSON 的声明式语言，用于定义工作流的结构、节点配置和执行逻辑。

## 2. 顶层结构

### 2.1 完整示例

```json
{
  "nodes": [
    {
      "id": "start-node-id",
      "type": "start",
      "position": { "x": 100, "y": 100 },
      "data": {
        "title": "开始",
        "type": "start",
        "variables": []
      }
    },
    {
      "id": "llm-node-id",
      "type": "llm",
      "position": { "x": 300, "y": 100 },
      "data": {
        "title": "LLM",
        "type": "llm",
        "model": {
          "provider": "openai",
          "name": "gpt-4",
          "mode": "chat",
          "completion_params": {}
        },
        "prompt_template": []
      }
    }
  ],
  "edges": [
    {
      "id": "edge-1",
      "source": "start-node-id",
      "target": "llm-node-id",
      "sourceHandle": "source",
      "targetHandle": "target"
    }
  ],
  "viewport": {
    "x": 0,
    "y": 0,
    "zoom": 1
  }
}
```

### 2.2 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| nodes | Array | 是 | 节点数组 |
| edges | Array | 是 | 边数组 |
| viewport | Object | 否 | 视口配置 |

## 3. Node (节点) 规范

### 3.1 通用节点结构

```typescript
interface Node {
  id: string                    // 节点唯一标识
  type: BlockEnum               // 节点类型
  position: {                   // 节点位置
    x: number
    y: number
  }
  data: CommonNodeType          // 节点数据
  parentId?: string             // 父节点 ID (用于嵌套)
  width?: number                // 节点宽度
  height?: number               // 节点高度
}
```


### 3.2 CommonNodeType (通用节点数据)

```typescript
interface CommonNodeType<T = {}> {
  // 基础信息
  title: string                           // 节点标题
  desc: string                            // 节点描述
  type: BlockEnum                         // 节点类型
  
  // 错误处理
  error_strategy?: ErrorHandleTypeEnum    // 错误策略
  retry_config?: WorkflowRetryConfig      // 重试配置
  default_value?: DefaultValueForm[]      // 默认值
  
  // 运行时状态 (前端使用，不持久化)
  _runningStatus?: NodeRunningStatus      // 运行状态
  _connectedSourceHandleIds?: string[]    // 连接的源句柄
  _connectedTargetHandleIds?: string[]    // 连接的目标句柄
  _isSingleRun?: boolean                  // 是否单节点运行
  _isCandidate?: boolean                  // 是否候选节点
  
  // 嵌套信息
  isInIteration?: boolean                 // 是否在迭代中
  iteration_id?: string                   // 迭代 ID
  isInLoop?: boolean                      // 是否在循环中
  loop_id?: string                        // 循环 ID
  
  // 节点特定数据
  ...T
}
```

### 3.3 BlockEnum (节点类型枚举)

```typescript
enum BlockEnum {
  // 基础节点
  Start = 'start',
  End = 'end',
  Answer = 'answer',
  
  // AI 节点
  LLM = 'llm',
  Agent = 'agent',
  ParameterExtractor = 'parameter-extractor',
  
  // 逻辑节点
  IfElse = 'if-else',
  QuestionClassifier = 'question-classifier',
  
  // 数据处理
  Code = 'code',
  TemplateTransform = 'template-transform',
  VariableAssigner = 'variable-assigner',
  VariableAggregator = 'variable-aggregator',
  Assigner = 'assigner',
  
  // 外部集成
  HttpRequest = 'http-request',
  Tool = 'tool',
  KnowledgeRetrieval = 'knowledge-retrieval',
  KnowledgeBase = 'knowledge-index',
  
  // 流程控制
  Iteration = 'iteration',
  IterationStart = 'iteration-start',
  Loop = 'loop',
  LoopStart = 'loop-start',
  LoopEnd = 'loop-end',
  
  // 触发器
  TriggerSchedule = 'trigger-schedule',
  TriggerWebhook = 'trigger-webhook',
  TriggerPlugin = 'trigger-plugin',
  
  // 其他
  DataSource = 'datasource',
  DocExtractor = 'document-extractor',
  ListFilter = 'list-operator'
}
```

## 4. 具体节点类型规范

### 4.1 Start Node (开始节点)

```json
{
  "id": "start",
  "type": "start",
  "data": {
    "title": "开始",
    "type": "start",
    "variables": [
      {
        "variable": "query",
        "type": "text-input",
        "label": "用户输入",
        "required": true,
        "max_length": 1000
      },
      {
        "variable": "files",
        "type": "files",
        "label": "文件",
        "required": false,
        "allowed_file_types": ["image", "document"],
        "max_length": 10
      }
    ]
  }
}
```

**字段说明**:
- `variables`: 输入变量定义数组
  - `variable`: 变量名
  - `type`: 输入类型 (text-input, paragraph, select, number, files 等)
  - `label`: 显示标签
  - `required`: 是否必填
  - `max_length`: 最大长度
  - `options`: 选项列表 (select 类型)
  - `allowed_file_types`: 允许的文件类型 (files 类型)

### 4.2 LLM Node (大语言模型节点)

```json
{
  "id": "llm-1",
  "type": "llm",
  "data": {
    "title": "LLM",
    "type": "llm",
    "model": {
      "provider": "openai",
      "name": "gpt-4",
      "mode": "chat",
      "completion_params": {
        "temperature": 0.7,
        "max_tokens": 1000,
        "top_p": 1,
        "frequency_penalty": 0,
        "presence_penalty": 0
      }
    },
    "prompt_template": [
      {
        "role": "system",
        "text": "You are a helpful assistant."
      },
      {
        "role": "user",
        "text": "{{#start.query#}}"
      }
    ],
    "memory": {
      "role_prefix": {
        "user": "User",
        "assistant": "Assistant"
      },
      "window": {
        "enabled": true,
        "size": 10
      }
    },
    "context": {
      "enabled": false,
      "variable_selector": []
    },
    "vision": {
      "enabled": false,
      "configs": {
        "variable_selector": [],
        "detail": "high"
      }
    }
  }
}
```

**字段说明**:
- `model`: 模型配置
  - `provider`: 模型提供商 (openai, anthropic, azure_openai 等)
  - `name`: 模型名称
  - `mode`: 模式 (chat, completion)
  - `completion_params`: 完成参数
- `prompt_template`: 提示词模板数组
  - `role`: 角色 (system, user, assistant)
  - `text`: 文本内容，支持变量引用 `{{#node_id.variable#}}`
- `memory`: 记忆配置
- `context`: 上下文配置
- `vision`: 视觉配置


### 4.3 If-Else Node (条件分支节点)

```json
{
  "id": "if-else-1",
  "type": "if-else",
  "data": {
    "title": "条件判断",
    "type": "if-else",
    "logical_operator": "and",
    "conditions": [
      {
        "id": "condition-1",
        "variable_selector": ["start", "query"],
        "comparison_operator": "contains",
        "value": "hello"
      }
    ],
    "cases": [
      {
        "case_id": "true",
        "logical_operator": "and",
        "conditions": []
      },
      {
        "case_id": "false",
        "logical_operator": "and",
        "conditions": []
      }
    ]
  }
}
```

**字段说明**:
- `logical_operator`: 逻辑运算符 (and, or)
- `conditions`: 条件数组
  - `variable_selector`: 变量选择器 `[node_id, variable_name]`
  - `comparison_operator`: 比较运算符
    - `is`, `is not`, `contains`, `not contains`
    - `start with`, `end with`
    - `is empty`, `is not empty`
    - `=`, `≠`, `>`, `<`, `≥`, `≤`
  - `value`: 比较值
- `cases`: 分支情况

### 4.4 Code Node (代码执行节点)

```json
{
  "id": "code-1",
  "type": "code",
  "data": {
    "title": "代码执行",
    "type": "code",
    "variables": [
      {
        "variable": "input",
        "value_selector": ["start", "query"]
      }
    ],
    "code_language": "python3",
    "code": "def main(input: str) -> dict:\n    return {\n        \"result\": input.upper()\n    }",
    "outputs": {
      "result": {
        "type": "string",
        "children": null
      }
    }
  }
}
```

**字段说明**:
- `variables`: 输入变量映射
- `code_language`: 代码语言 (python3, javascript)
- `code`: 代码内容
- `outputs`: 输出定义

### 4.5 HTTP Request Node (HTTP 请求节点)

```json
{
  "id": "http-1",
  "type": "http-request",
  "data": {
    "title": "HTTP 请求",
    "type": "http-request",
    "method": "post",
    "url": "https://api.example.com/endpoint",
    "authorization": {
      "type": "api-key",
      "config": {
        "type": "bearer",
        "api_key": "{{#env.API_KEY#}}"
      }
    },
    "headers": "Content-Type: application/json",
    "params": "",
    "body": {
      "type": "json",
      "data": "{\"query\": \"{{#start.query#}}\"}"
    },
    "timeout": {
      "connect": 10,
      "read": 30,
      "write": 30
    }
  }
}
```

**字段说明**:
- `method`: HTTP 方法 (get, post, put, delete, patch, head)
- `url`: 请求 URL
- `authorization`: 认证配置
  - `type`: 认证类型 (no-auth, api-key, bearer)
  - `config`: 认证配置
- `headers`: 请求头
- `params`: 查询参数
- `body`: 请求体
  - `type`: 类型 (none, form-data, x-www-form-urlencoded, raw-text, json)
  - `data`: 数据内容
- `timeout`: 超时配置

### 4.6 Knowledge Retrieval Node (知识检索节点)

```json
{
  "id": "knowledge-1",
  "type": "knowledge-retrieval",
  "data": {
    "title": "知识检索",
    "type": "knowledge-retrieval",
    "query_variable_selector": ["start", "query"],
    "dataset_ids": ["dataset-id-1", "dataset-id-2"],
    "retrieval_mode": "multiple",
    "multiple_retrieval_config": {
      "top_k": 3,
      "score_threshold": 0.7,
      "reranking_model": {
        "provider": "cohere",
        "model": "rerank-english-v2.0"
      }
    }
  }
}
```

**字段说明**:
- `query_variable_selector`: 查询变量选择器
- `dataset_ids`: 数据集 ID 数组
- `retrieval_mode`: 检索模式 (single, multiple)
- `multiple_retrieval_config`: 多路检索配置
  - `top_k`: 返回结果数量
  - `score_threshold`: 分数阈值
  - `reranking_model`: 重排序模型

### 4.7 Iteration Node (迭代节点)

```json
{
  "id": "iteration-1",
  "type": "iteration",
  "data": {
    "title": "迭代",
    "type": "iteration",
    "iterator_selector": ["start", "items"],
    "output_selector": ["llm-1", "text"],
    "output_type": "array",
    "is_parallel": false,
    "parallel_nums": 10,
    "error_handle_mode": "terminated"
  }
}
```

**字段说明**:
- `iterator_selector`: 迭代器变量选择器 (必须是数组类型)
- `output_selector`: 输出变量选择器
- `output_type`: 输出类型 (string, array)
- `is_parallel`: 是否并行执行
- `parallel_nums`: 并行数量
- `error_handle_mode`: 错误处理模式

### 4.8 Loop Node (循环节点)

```json
{
  "id": "loop-1",
  "type": "loop",
  "data": {
    "title": "循环",
    "type": "loop",
    "loop_condition": {
      "enabled": true,
      "variable_selector": ["code-1", "continue"],
      "comparison_operator": "=",
      "value": "true"
    },
    "max_iterations": 10
  }
}
```

**字段说明**:
- `loop_condition`: 循环条件
  - `enabled`: 是否启用条件
  - `variable_selector`: 条件变量选择器
  - `comparison_operator`: 比较运算符
  - `value`: 比较值
- `max_iterations`: 最大迭代次数

### 4.9 Answer Node (回答节点)

```json
{
  "id": "answer-1",
  "type": "answer",
  "data": {
    "title": "回答",
    "type": "answer",
    "answer": "{{#llm-1.text#}}",
    "variables": [
      {
        "variable": "llm-1.text",
        "value_selector": ["llm-1", "text"]
      }
    ]
  }
}
```

**字段说明**:
- `answer`: 回答模板，支持变量引用
- `variables`: 变量映射数组

### 4.10 End Node (结束节点)

```json
{
  "id": "end-1",
  "type": "end",
  "data": {
    "title": "结束",
    "type": "end",
    "outputs": [
      {
        "variable": "result",
        "value_selector": ["llm-1", "text"]
      }
    ]
  }
}
```

**字段说明**:
- `outputs`: 输出变量映射数组
  - `variable`: 输出变量名
  - `value_selector`: 值选择器

## 5. Edge (边) 规范

### 5.1 基本边结构

```json
{
  "id": "edge-1",
  "source": "start",
  "target": "llm-1",
  "sourceHandle": "source",
  "targetHandle": "target",
  "type": "custom",
  "data": {
    "sourceType": "start",
    "targetType": "llm"
  }
}
```

**字段说明**:
- `id`: 边唯一标识
- `source`: 源节点 ID
- `target`: 目标节点 ID
- `sourceHandle`: 源句柄 ID
- `targetHandle`: 目标句柄 ID
- `type`: 边类型
- `data`: 边数据

### 5.2 条件分支边

```json
{
  "id": "edge-2",
  "source": "if-else-1",
  "target": "llm-1",
  "sourceHandle": "true",
  "targetHandle": "target",
  "data": {
    "sourceType": "if-else",
    "targetType": "llm"
  }
}
```

**sourceHandle 值**:
- If-Else 节点: `true`, `false`
- Question Classifier 节点: `class-1`, `class-2`, ...
- 其他节点: `source`

## 6. 变量系统

### 6.1 变量选择器 (ValueSelector)

变量选择器是一个字符串数组，用于引用节点的输出变量：

```typescript
type ValueSelector = string[]  // [node_id, variable_name, ...nested_keys]
```

**示例**:
```typescript
["start", "query"]              // 引用 start 节点的 query 变量
["llm-1", "text"]               // 引用 llm-1 节点的 text 输出
["code-1", "result", "data"]    // 引用 code-1 节点的 result.data
["start", "files", "0", "url"]  // 引用 start 节点的 files[0].url
```

### 6.2 变量引用语法

在文本中引用变量使用双花括号和井号：

```
{{#node_id.variable_name#}}
```

**示例**:
```
"Hello {{#start.query#}}"
"Result: {{#llm-1.text#}}"
"File URL: {{#start.files.0.url#}}"
```

### 6.3 变量类型 (VarType)

```typescript
enum VarType {
  string = 'string',
  number = 'number',
  integer = 'integer',
  secret = 'secret',
  boolean = 'boolean',
  object = 'object',
  file = 'file',
  array = 'array',
  arrayString = 'array[string]',
  arrayNumber = 'array[number]',
  arrayObject = 'array[object]',
  arrayFile = 'array[file]',
  any = 'any'
}
```


### 6.4 环境变量 (Environment Variables)

```json
{
  "environment_variables": [
    {
      "id": "env-1",
      "name": "API_KEY",
      "value": "sk-xxx",
      "value_type": "secret",
      "description": "API 密钥"
    },
    {
      "id": "env-2",
      "name": "BASE_URL",
      "value": "https://api.example.com",
      "value_type": "string",
      "description": "基础 URL"
    }
  ]
}
```

**引用方式**:
```
{{#env.API_KEY#}}
{{#env.BASE_URL#}}
```

### 6.5 会话变量 (Conversation Variables)

仅在 Chat 模式下可用：

```json
{
  "conversation_variables": [
    {
      "id": "conv-1",
      "name": "user_name",
      "value_type": "string",
      "value": "",
      "description": "用户名称"
    },
    {
      "id": "conv-2",
      "name": "conversation_count",
      "value_type": "number",
      "value": 0,
      "description": "对话次数"
    }
  ]
}
```

**引用方式**:
```
{{#conversation.user_name#}}
{{#conversation.conversation_count#}}
```

### 6.6 系统变量 (System Variables)

系统自动提供的变量：

| 变量名 | 类型 | 说明 |
|--------|------|------|
| `sys.query` | string | 用户查询 |
| `sys.files` | array[file] | 上传文件 |
| `sys.conversation_id` | string | 会话 ID |
| `sys.user_id` | string | 用户 ID |
| `sys.app_id` | string | 应用 ID |
| `sys.workflow_id` | string | 工作流 ID |
| `sys.workflow_run_id` | string | 工作流运行 ID |
| `sys.timestamp` | number | 时间戳 |

**引用方式**:
```
{{#sys.query#}}
{{#sys.conversation_id#}}
```

## 7. Features (特性配置)

### 7.1 完整示例

```json
{
  "features": {
    "opening_statement": "你好！我是 AI 助手，有什么可以帮你的吗？",
    "suggested_questions": [
      "如何使用这个功能？",
      "有什么限制吗？"
    ],
    "suggested_questions_after_answer": {
      "enabled": true
    },
    "speech_to_text": {
      "enabled": false
    },
    "text_to_speech": {
      "enabled": false,
      "voice": "",
      "language": ""
    },
    "retriever_resource": {
      "enabled": true
    },
    "sensitive_word_avoidance": {
      "enabled": false,
      "type": "",
      "configs": []
    },
    "file_upload": {
      "image": {
        "enabled": true,
        "number_limits": 3,
        "transfer_methods": ["remote_url", "local_file"]
      },
      "document": {
        "enabled": false,
        "number_limits": 0,
        "transfer_methods": []
      }
    }
  }
}
```

### 7.2 字段说明

| 字段 | 类型 | 说明 |
|------|------|------|
| opening_statement | string | 开场白 |
| suggested_questions | array | 建议问题列表 |
| suggested_questions_after_answer | object | 回答后建议问题配置 |
| speech_to_text | object | 语音转文字配置 |
| text_to_speech | object | 文字转语音配置 |
| retriever_resource | object | 检索资源配置 |
| sensitive_word_avoidance | object | 敏感词过滤配置 |
| file_upload | object | 文件上传配置 |

## 8. 错误处理

### 8.1 错误策略

```typescript
enum ErrorHandleTypeEnum {
  Terminated = 'terminated',              // 终止执行
  ContinueOnError = 'continue-on-error',  // 继续执行
  FailBranch = 'fail-branch',             // 失败分支
  DefaultValue = 'default-value'          // 默认值
}
```

### 8.2 重试配置

```json
{
  "retry_config": {
    "enabled": true,
    "max_retries": 3,
    "retry_interval": 1000,
    "retry_on_errors": ["timeout", "rate_limit"]
  }
}
```

### 8.3 默认值配置

```json
{
  "default_value": [
    {
      "variable": "result",
      "value": "默认结果"
    }
  ]
}
```

## 9. 完整工作流示例

### 9.1 简单问答工作流

```json
{
  "nodes": [
    {
      "id": "start",
      "type": "start",
      "position": { "x": 100, "y": 200 },
      "data": {
        "title": "开始",
        "type": "start",
        "variables": [
          {
            "variable": "query",
            "type": "text-input",
            "label": "用户问题",
            "required": true
          }
        ]
      }
    },
    {
      "id": "llm-1",
      "type": "llm",
      "position": { "x": 300, "y": 200 },
      "data": {
        "title": "LLM",
        "type": "llm",
        "model": {
          "provider": "openai",
          "name": "gpt-4",
          "mode": "chat",
          "completion_params": {
            "temperature": 0.7
          }
        },
        "prompt_template": [
          {
            "role": "system",
            "text": "你是一个有帮助的 AI 助手。"
          },
          {
            "role": "user",
            "text": "{{#start.query#}}"
          }
        ]
      }
    },
    {
      "id": "answer",
      "type": "answer",
      "position": { "x": 500, "y": 200 },
      "data": {
        "title": "回答",
        "type": "answer",
        "answer": "{{#llm-1.text#}}"
      }
    }
  ],
  "edges": [
    {
      "id": "edge-1",
      "source": "start",
      "target": "llm-1",
      "sourceHandle": "source",
      "targetHandle": "target"
    },
    {
      "id": "edge-2",
      "source": "llm-1",
      "target": "answer",
      "sourceHandle": "source",
      "targetHandle": "target"
    }
  ],
  "viewport": {
    "x": 0,
    "y": 0,
    "zoom": 1
  }
}
```

### 9.2 带条件分支的工作流

```json
{
  "nodes": [
    {
      "id": "start",
      "type": "start",
      "position": { "x": 100, "y": 200 },
      "data": {
        "title": "开始",
        "type": "start",
        "variables": [
          {
            "variable": "query",
            "type": "text-input",
            "label": "用户输入",
            "required": true
          }
        ]
      }
    },
    {
      "id": "if-else-1",
      "type": "if-else",
      "position": { "x": 300, "y": 200 },
      "data": {
        "title": "判断类型",
        "type": "if-else",
        "logical_operator": "and",
        "conditions": [
          {
            "id": "cond-1",
            "variable_selector": ["start", "query"],
            "comparison_operator": "contains",
            "value": "技术"
          }
        ]
      }
    },
    {
      "id": "llm-tech",
      "type": "llm",
      "position": { "x": 500, "y": 100 },
      "data": {
        "title": "技术回答",
        "type": "llm",
        "model": {
          "provider": "openai",
          "name": "gpt-4"
        },
        "prompt_template": [
          {
            "role": "system",
            "text": "你是一个技术专家。"
          },
          {
            "role": "user",
            "text": "{{#start.query#}}"
          }
        ]
      }
    },
    {
      "id": "llm-general",
      "type": "llm",
      "position": { "x": 500, "y": 300 },
      "data": {
        "title": "通用回答",
        "type": "llm",
        "model": {
          "provider": "openai",
          "name": "gpt-4"
        },
        "prompt_template": [
          {
            "role": "system",
            "text": "你是一个通用助手。"
          },
          {
            "role": "user",
            "text": "{{#start.query#}}"
          }
        ]
      }
    },
    {
      "id": "answer",
      "type": "answer",
      "position": { "x": 700, "y": 200 },
      "data": {
        "title": "回答",
        "type": "answer",
        "answer": "{{#llm-tech.text#}}{{#llm-general.text#}}"
      }
    }
  ],
  "edges": [
    {
      "id": "edge-1",
      "source": "start",
      "target": "if-else-1"
    },
    {
      "id": "edge-2",
      "source": "if-else-1",
      "target": "llm-tech",
      "sourceHandle": "true"
    },
    {
      "id": "edge-3",
      "source": "if-else-1",
      "target": "llm-general",
      "sourceHandle": "false"
    },
    {
      "id": "edge-4",
      "source": "llm-tech",
      "target": "answer"
    },
    {
      "id": "edge-5",
      "source": "llm-general",
      "target": "answer"
    }
  ]
}
```

## 10. 验证规则

### 10.1 图结构验证

- 必须有且仅有一个根节点 (Start 或 Trigger 节点)
- 不能有循环依赖 (除了 Loop 节点)
- 所有节点必须可达
- 边的 source 和 target 必须存在

### 10.2 节点验证

- 节点 ID 必须唯一
- 节点类型必须有效
- 必填字段不能为空
- 变量选择器必须指向有效节点

### 10.3 变量验证

- 变量名必须符合命名规范 (字母、数字、下划线)
- 变量引用必须存在
- 变量类型必须匹配

## 11. 最佳实践

### 11.1 节点命名

- 使用描述性的标题
- 避免使用特殊字符
- 保持简洁明了

### 11.2 变量管理

- 使用有意义的变量名
- 避免过深的嵌套
- 合理使用环境变量

### 11.3 错误处理

- 为关键节点配置错误处理
- 使用重试机制处理临时故障
- 提供有意义的默认值

### 11.4 性能优化

- 避免不必要的节点
- 合理使用并行执行
- 控制迭代次数

## 12. 版本兼容性

### 12.1 版本号

DSL 版本遵循语义化版本规范：`MAJOR.MINOR.PATCH`

### 12.2 向后兼容

- 新增字段保持可选
- 废弃字段保留一段时间
- 提供迁移工具

### 12.3 升级指南

详见各版本的升级文档。
