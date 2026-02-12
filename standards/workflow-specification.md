# 工作流规范

## 1. 概述

工作流是一种声明式的流程定义方式，通过节点和连接描述数据处理流程。

## 2. 文件格式

### 2.1 基本信息

- **文件扩展名**: `.yaml` 或 `.yml`
- **格式**: YAML
- **编码**: UTF-8
- **位置**: Skill 目录下

### 2.2 文件结构

```yaml
version: "1.0"
source: workflow
variables: {}
nodes: []
edges: []
```

## 3. 字段说明

### 3.1 必填字段

| 字段    | 类型   | 说明         | 示例         |
| ------- | ------ | ------------ | ------------ |
| version | string | 工作流版本   | `"1.0"`      |
| source  | string | 数据来源标记 | `"workflow"` |
| nodes   | array  | 节点列表     | 见下文       |
| edges   | array  | 连接列表     | 见下文       |

### 3.2 可选字段

| 字段      | 类型   | 说明     | 示例                 |
| --------- | ------ | -------- | -------------------- |
| variables | object | 全局变量 | `{ timeout: 30000 }` |

## 4. 节点类型

### 4.1 输入节点 (input)

接收工作流的输入参数。

```yaml
- id: input_1
  type: input
  label: 输入
  position:
    x: 100
    y: 100
  config:
    parameters:
      - name: text
        type: string
        description: 输入文本
        required: true
      - name: count
        type: number
        description: 处理次数
        required: false
        default: 1
```

**配置字段**：

- `parameters`: 参数列表
  - `name`: 参数名称
  - `type`: 参数类型（string | number | boolean | object | array）
  - `description`: 参数描述
  - `required`: 是否必需
  - `default`: 默认值（可选）

### 4.2 输出节点 (output)

定义工作流的返回结果。

```yaml
- id: output_1
  type: output
  label: 输出
  position:
    x: 100
    y: 400
  config:
    returnType: object
    returnDescription: 处理结果
```

**配置字段**：

- `returnType`: 返回类型
- `returnDescription`: 返回值描述

### 4.3 转换节点 (transform)

对数据进行转换处理。

```yaml
- id: transform_1
  type: transform
  label: 数据处理
  position:
    x: 100
    y: 250
  config:
    operation: custom
    expression: "{{input_1.out}}"
    description: 数据转换逻辑
```

**配置字段**：

- `operation`: 操作类型
  - `custom`: 自定义表达式
  - `map`: 映射操作
  - `filter`: 过滤操作
  - `reduce`: 归约操作
- `expression`: 转换表达式
- `description`: 操作描述（可选）

### 4.4 条件节点 (condition)

根据条件进行分支判断。

```yaml
- id: condition_1
  type: condition
  label: 条件判断
  position:
    x: 100
    y: 250
  config:
    expression: "{{input_1.out.count}} > 10"
    trueLabel: 大于10
    falseLabel: 小于等于10
```

**配置字段**：

- `expression`: 条件表达式（返回 boolean）
- `trueLabel`: true 分支标签（可选）
- `falseLabel`: false 分支标签（可选）

### 4.5 循环节点 (loop)

遍历数组或集合。

```yaml
- id: loop_1
  type: loop
  label: 循环处理
  position:
    x: 100
    y: 250
  config:
    iterator: item
    source: "{{input_1.out.items}}"
    maxIterations: 100
```

**配置字段**：

- `iterator`: 迭代变量名
- `source`: 数据源表达式
- `maxIterations`: 最大迭代次数（可选，默认无限制）

### 4.6 并行节点 (parallel)

并行执行多个任务。

```yaml
- id: parallel_1
  type: parallel
  label: 并行执行
  position:
    x: 100
    y: 250
  config:
    errorStrategy: allSettled
    timeout: 30000
```

**配置字段**：

- `errorStrategy`: 错误处理策略
  - `all`: 所有任务成功才成功
  - `allSettled`: 等待所有任务完成
  - `race`: 任一任务完成即完成
- `timeout`: 超时时间（毫秒）

### 4.7 API 节点 (api)

调用外部 API。

```yaml
- id: api_1
  type: api
  label: API 调用
  position:
    x: 100
    y: 250
  config:
    url: "https://api.example.com/data"
    method: POST
    headers:
      Content-Type: application/json
    body: "{{input_1.out}}"
    timeout: 30000
```

**配置字段**：

- `url`: API 地址
- `method`: HTTP 方法（GET | POST | PUT | DELETE | PATCH）
- `headers`: 请求头（可选）
- `body`: 请求体（可选）
- `timeout`: 超时时间（毫秒，可选）

### 4.8 Skill 节点 (skill)

调用其他 Skill。

```yaml
- id: skill_1
  type: skill
  label: 调用 Skill
  position:
    x: 100
    y: 250
  config:
    skillId: "text-processor"
    parameters:
      text: "{{input_1.out.text}}"
      operation: "uppercase"
    timeout: 30000
    errorHandling: continue
```

**配置字段**：

- `skillId`: Skill ID
- `parameters`: 参数映射（对象）
- `timeout`: 超时时间（毫秒，可选）
- `errorHandling`: 错误处理策略
  - `continue`: 继续执行
  - `stop`: 停止执行
  - `retry`: 重试

### 4.9 脚本节点 (script)

执行自定义脚本。

```yaml
- id: script_1
  type: script
  label: 脚本执行
  position:
    x: 100
    y: 250
  config:
    language: javascript
    code: |
      const input = context.input;
      return input.text.toUpperCase();
```

**配置字段**：

- `language`: 脚本语言（javascript | typescript）
- `code`: 脚本代码

### 4.10 数据库节点 (database)

执行数据库查询。

```yaml
- id: db_1
  type: database
  label: 数据库查询
  position:
    x: 100
    y: 250
  config:
    connection: default
    query: "SELECT * FROM users WHERE id = {{input_1.out.userId}}"
    parameters: []
```

**配置字段**：

- `connection`: 数据库连接名称
- `query`: SQL 查询语句
- `parameters`: 查询参数（可选）

## 5. 连接定义

### 5.1 基本格式

```yaml
- id: edge_1
  source: input_1
  target: transform_1
  sourceHandle: out
  targetHandle: in
  type: data
  label: 数据流
```

### 5.2 字段说明

| 字段         | 类型   | 说明             | 必填 |
| ------------ | ------ | ---------------- | ---- |
| id           | string | 连接唯一标识     | 是   |
| source       | string | 源节点 ID        | 是   |
| target       | string | 目标节点 ID      | 是   |
| sourceHandle | string | 源节点输出端口   | 否   |
| targetHandle | string | 目标节点输入端口 | 否   |
| type         | string | 连接类型         | 否   |
| label        | string | 连接标签         | 否   |

### 5.3 连接类型

- `data`: 数据流连接（默认）
- `control`: 控制流连接
- `true`: 条件节点的 true 分支
- `false`: 条件节点的 false 分支

## 6. 表达式语法

### 6.1 基本语法

使用 `{{expression}}` 格式引用数据：

```yaml
expression: "{{node_id.out.field}}"
```

### 6.2 引用节点输出

```yaml
# 引用整个输出
"{{input_1.out}}"

# 引用输出的特定字段
"{{input_1.out.text}}"

# 引用嵌套字段
"{{transform_1.out.result.data}}"
```

### 6.3 引用全局变量

```yaml
# 引用 variables 中定义的变量
"{{variables.timeout}}"
```

### 6.4 表达式运算

```yaml
# 字符串拼接
"{{input_1.out.firstName}} {{input_1.out.lastName}}"

# 数值运算
"{{input_1.out.count}} + 10"

# 比较运算
"{{input_1.out.value}} > 100"

# 逻辑运算
"{{input_1.out.enabled}} && {{input_1.out.valid}}"
```

## 7. 节点位置

### 7.1 坐标系统

- 原点 (0, 0) 在画布左上角
- X 轴向右为正
- Y 轴向下为正
- 单位：像素

### 7.2 位置定义

```yaml
position:
  x: 100
  y: 200
```

### 7.3 布局建议

- 输入节点：x=100, y=100
- 中间节点：y 间隔 150-200
- 输出节点：最下方
- 并行分支：x 方向展开

## 8. 完整示例

### 8.1 简单数据处理流程

```yaml
version: "1.0"
source: workflow
variables:
  timeout: 30000

nodes:
  # 输入节点
  - id: input_1
    type: input
    label: 输入
    position:
      x: 100
      y: 100
    config:
      parameters:
        - name: text
          type: string
          description: 输入文本
          required: true

  # 转换节点
  - id: transform_1
    type: transform
    label: 转大写
    position:
      x: 100
      y: 250
    config:
      operation: custom
      expression: "{{input_1.out.text}}.toUpperCase()"

  # 输出节点
  - id: output_1
    type: output
    label: 输出
    position:
      x: 100
      y: 400
    config:
      returnType: string
      returnDescription: 转换后的文本

edges:
  - id: edge_1
    source: input_1
    target: transform_1
    type: data

  - id: edge_2
    source: transform_1
    target: output_1
    type: data
```

### 8.2 条件分支流程

```yaml
version: "1.0"
source: workflow
variables: {}

nodes:
  - id: input_1
    type: input
    label: 输入
    position:
      x: 100
      y: 100
    config:
      parameters:
        - name: value
          type: number
          description: 数值
          required: true

  - id: condition_1
    type: condition
    label: 判断大小
    position:
      x: 100
      y: 250
    config:
      expression: "{{input_1.out.value}} > 10"

  - id: transform_large
    type: transform
    label: 大数值处理
    position:
      x: 50
      y: 400
    config:
      operation: custom
      expression: "{{input_1.out.value}} * 2"

  - id: transform_small
    type: transform
    label: 小数值处理
    position:
      x: 250
      y: 400
    config:
      operation: custom
      expression: "{{input_1.out.value}} + 10"

  - id: output_1
    type: output
    label: 输出
    position:
      x: 100
      y: 550
    config:
      returnType: number
      returnDescription: 处理结果

edges:
  - id: edge_1
    source: input_1
    target: condition_1
    type: data

  - id: edge_2
    source: condition_1
    target: transform_large
    type: true

  - id: edge_3
    source: condition_1
    target: transform_small
    type: false

  - id: edge_4
    source: transform_large
    target: output_1
    type: data

  - id: edge_5
    source: transform_small
    target: output_1
    type: data
```

### 8.3 调用其他 Skill

```yaml
version: "1.0"
source: workflow
variables: {}

nodes:
  - id: input_1
    type: input
    label: 输入
    position:
      x: 100
      y: 100
    config:
      parameters:
        - name: text
          type: string
          description: 输入文本
          required: true

  - id: skill_1
    type: skill
    label: 文本处理
    position:
      x: 100
      y: 250
    config:
      skillId: "text-processor"
      parameters:
        text: "{{input_1.out.text}}"
        operation: "uppercase"
      timeout: 30000
      errorHandling: continue

  - id: output_1
    type: output
    label: 输出
    position:
      x: 100
      y: 400
    config:
      returnType: string
      returnDescription: 处理结果

edges:
  - id: edge_1
    source: input_1
    target: skill_1
    type: data

  - id: edge_2
    source: skill_1
    target: output_1
    type: data
```

## 9. 验证规则

### 9.1 结构验证

- 必须包含 version、source、nodes、edges 字段
- nodes 和 edges 必须是数组
- 每个节点必须有唯一的 id
- 每个连接的 source 和 target 必须存在

### 9.2 节点验证

- 必须包含 id、type、label、position、config 字段
- position 必须包含 x 和 y 坐标
- config 内容根据节点类型验证

### 9.3 连接验证

- 必须包含 id、source、target 字段
- source 和 target 必须引用存在的节点
- 不能形成循环依赖（除非是循环节点）

### 9.4 表达式验证

- 表达式中引用的节点必须存在
- 表达式语法必须正确
- 类型必须匹配

## 10. 最佳实践

### 10.1 节点命名

- 使用有意义的 ID：`input_user`、`transform_data`
- 使用清晰的 label：`用户输入`、`数据转换`
- 保持命名一致性

### 10.2 流程设计

- 保持流程简洁明了
- 避免过深的嵌套
- 合理使用并行节点提高性能
- 添加适当的错误处理

### 10.3 表达式编写

- 使用简单的表达式
- 避免复杂的计算逻辑
- 复杂逻辑使用脚本节点

### 10.4 性能优化

- 合理设置超时时间
- 避免不必要的节点
- 使用并行节点处理独立任务
- 缓存重复计算的结果

## 11. 常见问题

### 11.1 如何调试工作流？

- 使用工作流设计器的可视化界面
- 查看每个节点的执行日志
- 使用测试数据验证流程
- 逐步执行检查中间结果

### 11.2 如何处理错误？

- 在节点配置中设置 errorHandling
- 使用条件节点检查错误状态
- 添加错误处理分支
- 记录详细的错误日志

### 11.3 如何优化性能？

- 使用并行节点
- 减少不必要的数据传输
- 合理设置超时时间
- 缓存重复计算

## 12. 相关文档

- [Skill 规范](./skill-specification.md)
- [工作流设计指南](../docs/workflow-design-guide.md)
- [表达式语法参考](../docs/expression-syntax.md)
