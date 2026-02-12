# Skill 规范

## 1. 概述

Skill 是系统中可执行的功能单元，支持脚本模式和工作流模式两种执行方式。

## 2. 文件结构

每个 Skill 位于 `skills/` 目录下的独立文件夹中：

```
skills/
  {skill-id}/
    SKILL.md              # Skill 元数据和文档（必需）
    scripts/
      process.ts          # 脚本文件（脚本模式必需）
    workflow.yaml         # 工作流定义（工作流模式必需）
    examples/
      example1.json       # 示例文件（可选）
```

### 2.1 必需文件

- `SKILL.md`: Skill 的元数据和文档说明

### 2.2 可选文件

- `scripts/process.ts`: 脚本模式的执行文件
- `workflow.yaml`: 工作流模式的定义文件
- `examples/`: 示例文件目录

## 3. SKILL.md 格式

### 3.1 基本结构

```markdown
---
name: skill-name
description: Skill 描述
version: 1.0.0
author: 作者名称
workflowFile: workflow.wf
---

# Skill 标题

Skill 的详细说明文档。

## 使用方法

...

## 参数说明

...
```

### 3.2 Frontmatter 字段

#### 3.2.1 必填字段

| 字段        | 类型   | 说明                          | 示例               |
| ----------- | ------ | ----------------------------- | ------------------ |
| name        | string | Skill 名称（kebab-case 格式） | `example-skill`    |
| description | string | Skill 简短描述                | `这是一个示例技能` |
| version     | string | 版本号（语义化版本）          | `1.0.0`            |
| author      | string | 作者名称                      | `开发者`           |

#### 3.2.2 可选字段

| 字段              | 类型   | 说明                                | 示例                  |
| ----------------- | ------ | ----------------------------------- | --------------------- |
| workflowFile      | string | 工作流文件路径（相对于 Skill 目录） | `workflow.yaml`       |
| tags              | array  | 标签列表                            | `["数据处理", "API"]` |
| parameters        | object | 参数定义                            | 见下文                |
| returnType        | string | 返回类型                            | `object`              |
| returnDescription | string | 返回值描述                          | `处理结果`            |

### 3.3 参数定义

```yaml
parameters:
  - name: text
    type: string
    description: 输入文本
    required: true
    default: ""
  - name: count
    type: number
    description: 处理次数
    required: false
    default: 1
```

参数字段说明：

- `name`: 参数名称
- `type`: 参数类型（string | number | boolean | object | array）
- `description`: 参数描述
- `required`: 是否必需
- `default`: 默认值（可选）

## 4. 执行模式

### 4.1 脚本模式

#### 4.1.1 适用场景

- 简单的数据处理逻辑
- 单一的执行流程
- 不需要复杂的流程控制

#### 4.1.2 脚本文件格式

```typescript
// scripts/process.ts

/**
 * Skill 执行函数
 * @param params 输入参数
 * @returns 执行结果
 */
export async function execute(params: any): Promise<any> {
  // 参数验证
  if (!params.text) {
    throw new Error("缺少必需参数: text");
  }

  // 业务逻辑
  const result = processText(params.text);

  // 返回结果
  return {
    success: true,
    data: result,
  };
}

function processText(text: string): string {
  // 处理逻辑
  return text.toUpperCase();
}
```

#### 4.1.3 脚本要求

- 必须导出 `execute` 函数
- `execute` 函数必须是异步函数（async）
- 参数通过 `params` 对象传入
- 返回值可以是任意类型
- 错误通过抛出异常处理

### 4.2 工作流模式

#### 4.2.1 适用场景

- 复杂的业务流程
- 需要条件判断和分支
- 需要调用其他 Skill
- 需要并行处理

#### 4.2.2 工作流文件引用

在 SKILL.md 的 frontmatter 中添加：

```yaml
workflowFile: workflow.yaml
```

#### 4.2.3 工作流文件格式

详见《工作流规范》文档。

### 4.3 执行优先级

如果 Skill 同时包含脚本文件和工作流文件：

1. **优先使用工作流模式**：如果存在 `workflowFile` 引用且文件有效
2. **回退到脚本模式**：如果工作流文件不存在或无效
3. **报错**：如果两者都不存在

## 5. 命名规范

### 5.1 Skill ID

- 使用 kebab-case 格式
- 只包含小写字母、数字和连字符
- 必须唯一
- 示例：`example-skill`、`data-processor`、`api-caller`

### 5.2 文件命名

- SKILL.md: 固定名称
- workflow.yaml: 默认名称（可自定义）
- scripts/process.ts: 固定路径和名称

## 6. 版本管理

### 6.1 版本号格式

使用语义化版本（Semantic Versioning）：

```
主版本号.次版本号.修订号
```

- **主版本号**：不兼容的 API 修改
- **次版本号**：向下兼容的功能性新增
- **修订号**：向下兼容的问题修正

示例：`1.0.0`、`1.2.3`、`2.0.0`

### 6.2 版本更新规则

- 修复 bug：修订号 +1
- 新增功能：次版本号 +1
- 破坏性变更：主版本号 +1

## 7. 最佳实践

### 7.1 文档编写

- 提供清晰的使用说明
- 包含完整的参数说明
- 提供使用示例
- 说明返回值格式

### 7.2 错误处理

- 验证输入参数
- 使用有意义的错误消息
- 记录详细的错误日志
- 优雅地处理异常

### 7.3 日志记录

```typescript
export async function execute(params: any): Promise<any> {
  console.log("[Skill] 开始执行", { params });

  try {
    const result = await processData(params);
    console.log("[Skill] 执行成功", { result });
    return result;
  } catch (error: any) {
    console.error("[Skill] 执行失败", { error: error.message });
    throw error;
  }
}
```

### 7.4 性能优化

- 避免不必要的计算
- 使用缓存减少重复操作
- 合理设置超时时间
- 处理大数据时使用流式处理

## 8. 示例

### 8.1 简单脚本模式 Skill

```yaml
---
name: text-processor
description: 文本处理工具
version: 1.0.0
author: 开发者
parameters:
  - name: text
    type: string
    description: 输入文本
    required: true
  - name: operation
    type: string
    description: 操作类型（uppercase | lowercase | reverse）
    required: true
returnType: string
returnDescription: 处理后的文本
---

# 文本处理工具

对输入文本进行各种处理操作。

## 支持的操作

- uppercase: 转换为大写
- lowercase: 转换为小写
- reverse: 反转文本
```

对应的 `scripts/process.ts`:

```typescript
export async function execute(params: any): Promise<string> {
  const { text, operation } = params;

  switch (operation) {
    case "uppercase":
      return text.toUpperCase();
    case "lowercase":
      return text.toLowerCase();
    case "reverse":
      return text.split("").reverse().join("");
    default:
      throw new Error(`不支持的操作: ${operation}`);
  }
}
```

### 8.2 工作流模式 Skill

```yaml
---
name: data-pipeline
description: 数据处理流水线
version: 1.0.0
author: 开发者
workflowFile: workflow.yaml
parameters:
  - name: data
    type: array
    description: 输入数据
    required: true
returnType: object
returnDescription: 处理结果统计
---

# 数据处理流水线

使用工作流处理数据，包含验证、转换、存储等步骤。

## 工作流说明

工作流定义在 `workflow.yaml` 文件中，包含以下节点：

1. 输入节点：接收数据
2. 验证节点：验证数据格式
3. 转换节点：数据转换
4. 存储节点：保存结果
5. 输出节点：返回统计信息
```

## 9. 常见问题

### 9.1 如何选择执行模式？

- **简单逻辑**：使用脚本模式
- **复杂流程**：使用工作流模式
- **需要调用其他 Skill**：使用工作流模式
- **需要条件分支**：使用工作流模式

### 9.2 可以同时使用两种模式吗？

可以，但系统会优先使用工作流模式。建议只使用一种模式以避免混淆。

### 9.3 如何调试 Skill？

- 使用 Skill 编辑器的测试功能
- 查看执行日志
- 使用 console.log 输出调试信息
- 在工作流设计器中查看节点执行状态

## 10. 相关文档

- [工作流规范](./workflow-specification.md)
- [Skill 开发指南](../docs/skill-development-guide.md)
- [API 文档](../docs/api-documentation.md)
