# Workflow 设计器使用指南

> 创建日期：2026-02-08  
> 版本：1.0  
> 状态：✅ 已完成

## 概述

Workflow 设计器是 Skill 可视化管理系统的核心功能之一,提供了直观的可视化界面来设计和编辑 Skill 的执行流程。本指南将详细介绍如何使用 Workflow 设计器。

## 快速开始

### 1. 打开 Workflow 设计器

在 Skill 编辑页面,点击"切换到 Workflow 模式"按钮即可进入 Workflow 设计器。

### 2. 添加节点

从左侧节点面板拖拽节点到画布上：
- **输入节点**：定义 Skill 的输入参数
- **输出节点**：定义 Skill 的返回结果
- **条件判断节点**：根据条件执行不同分支
- **数据转换节点**：对数据进行转换处理
- **API 调用节点**：调用外部 API
- **循环节点**：对数组进行循环处理

### 3. 连接节点

点击节点的输出端口,拖拽到目标节点的输入端口,即可创建连接。

### 4. 配置节点

点击节点,在右侧配置面板中设置节点参数。

### 5. 保存 Workflow

点击"保存"按钮,系统会自动将 Workflow 转换为代码并保存。

## 节点类型详解

### 1. 输入节点（Input Node）

**用途**：定义 Skill 的输入参数

**配置项**：
- **参数 Schema**：定义输入参数的结构
  - 参数名称
  - 参数类型（string、number、boolean、object、array）
  - 是否必需
  - 默认值
  - 描述

**示例配置**：
```json
{
  "paramSchema": {
    "type": "object",
    "properties": {
      "name": {
        "type": "string",
        "title": "姓名",
        "description": "用户姓名",
        "minLength": 1
      },
      "age": {
        "type": "integer",
        "title": "年龄",
        "description": "用户年龄",
        "minimum": 0,
        "maximum": 150
      }
    },
    "required": ["name"]
  }
}
```

**生成的代码**：
```typescript
export interface Params {
  name: string;
  age?: number;
}
```

### 2. 输出节点（Output Node）

**用途**：定义 Skill 的返回结果

**配置项**：
- **返回类型**：定义返回值的类型
- **返回描述**：描述返回值的含义

**示例配置**：
```json
{
  "returnType": "object",
  "description": "处理结果"
}
```

**生成的代码**：
```typescript
export interface Result {
  success: boolean;
  data?: any;
  error?: string;
}
```

### 3. 条件判断节点（Condition Node）

**用途**：根据条件执行不同的分支

**配置项**：
- **条件表达式**：JavaScript 表达式,返回布尔值
- **比较操作符**：==、!=、>、<、>=、<=、includes、startsWith、endsWith
- **比较值**：用于比较的值

**示例配置**：
```json
{
  "condition": "data.age >= 18",
  "operator": ">=",
  "value": "18"
}
```

**生成的代码**：
```typescript
if (data.age >= 18) {
  // true 分支
} else {
  // false 分支
}
```

**连接规则**：
- 条件节点必须有两条输出边
- 一条标记为 "true",一条标记为 "false"

### 4. 数据转换节点（Transform Node）

**用途**：对数据进行转换处理

**配置项**：
- **转换操作**：map、filter、reduce、sort、group
- **转换表达式**：JavaScript 表达式或函数体
- **输出字段名**：转换结果存储的字段名

**示例配置**：
```json
{
  "operation": "map",
  "expression": "item => item.value * 2",
  "outputField": "doubledValues"
}
```

**生成的代码**：
```typescript
const doubledValues = input.map(item => item.value * 2);
```

**支持的操作**：
- **map**：对数组每个元素进行转换
- **filter**：过滤数组元素
- **reduce**：聚合数组元素
- **sort**：排序数组元素
- **group**：分组数组元素

### 5. API 调用节点（API Node）

**用途**：调用外部 API

**配置项**：
- **API 地址**：要调用的 API 端点 URL
- **HTTP 方法**：GET、POST、PUT、DELETE、PATCH
- **请求头**：HTTP 请求头键值对
- **请求体**：HTTP 请求体（JSON 格式）
- **超时时间**：请求超时时间（毫秒）

**示例配置**：
```json
{
  "url": "https://api.example.com/users",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json",
    "Authorization": "Bearer token"
  },
  "body": "{\"name\": \"John\"}",
  "timeout": 30000
}
```

**生成的代码**：
```typescript
const api_result = await fetch('https://api.example.com/users', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer token'
  },
  body: JSON.stringify({"name": "John"}),
}).then(res => res.json());
```

### 6. 循环节点（Loop Node）

**用途**：对数组进行循环处理

**配置项**：
- **迭代器变量名**：循环变量的名称（默认 "item"）
- **循环体**：循环内部的处理逻辑

**示例配置**：
```json
{
  "iterator": "user"
}
```

**生成的代码**：
```typescript
const loop_result = [];
for (const user of input) {
  // 循环体处理
  loop_result.push(result);
}
```

## 连接规则

### 1. 端口类型匹配

连接时,源节点的输出端口类型必须与目标节点的输入端口类型兼容：

**兼容规则**：
- `any` 类型可以连接到任何类型
- 相同类型可以连接
- `number` 可以连接到 `string`（自动转换）
- `object` 可以连接到 `any`
- `array` 可以连接到 `any`

**不兼容示例**：
- `string` 不能连接到 `number`
- `boolean` 不能连接到 `object`

### 2. 连接数量限制

- **输入节点**：无输入端口,一个输出端口
- **输出节点**：一个输入端口,无输出端口
- **条件节点**：一个输入端口,两个输出端口（true/false）
- **其他节点**：一个输入端口,一个输出端口

### 3. 循环依赖检测

系统会自动检测循环依赖,如果检测到循环,会阻止连接并显示错误提示。

## Workflow 转换

### Workflow → 代码转换

**转换步骤**：
1. **拓扑排序**：确定节点的执行顺序
2. **元数据生成**：生成 SKILL.md 的 YAML frontmatter
3. **接口生成**：生成 TypeScript 接口定义
4. **执行函数生成**：生成 execute 函数

**转换算法**：
```
1. 构建邻接表和入度表
2. 使用 Kahn 算法进行拓扑排序
3. 检测循环依赖
4. 按顺序生成代码
```

**支持的模式**：
- ✅ 顺序执行
- ✅ 条件分支（if-else）
- ✅ 循环（for-of）
- ✅ API 调用（fetch）
- ✅ 数据转换（map、filter 等）

**不支持的模式**：
- ❌ 循环依赖
- ❌ 多个输入/输出节点
- ❌ 未连接的孤立节点

### 代码 → Workflow 转换

**转换步骤**：
1. **YAML 解析**：解析 SKILL.md 的 frontmatter
2. **AST 解析**：解析 TypeScript 代码为抽象语法树
3. **接口提取**：提取 Params 和 Result 接口
4. **函数体分析**：分析 execute 函数的语句
5. **节点构建**：根据语句类型创建节点
6. **边构建**：根据数据流创建连接
7. **布局算法**：使用 Sugiyama 算法布局节点

**支持的代码模式**：
- ✅ 简单的顺序执行
- ✅ if-else 条件分支
- ✅ for/for-of 循环
- ✅ fetch API 调用
- ✅ 变量赋值和转换

**不支持的代码模式**：
- ❌ 复杂的嵌套逻辑
- ❌ 递归函数
- ❌ 异步并发（Promise.all）
- ❌ 动态代码生成
- ❌ 复杂的错误处理

**转换限制**：
- 代码必须符合规范的结构
- 每个语句对应一个明确的操作
- 避免过度嵌套

## 快捷键

| 快捷键 | 功能 |
|--------|------|
| Delete | 删除选中的节点或连接 |
| Ctrl+Z | 撤销上一步操作 |
| Ctrl+Shift+Z | 重做上一步操作 |
| Ctrl+C | 复制选中的节点 |
| Ctrl+V | 粘贴节点 |
| Ctrl+A | 选择所有节点 |
| Ctrl+S | 保存 Workflow |

## 最佳实践

### 1. 节点命名

**好的命名**：
- "验证用户输入"
- "调用用户 API"
- "计算总价"

**不好的命名**：
- "节点1"
- "处理"
- "temp"

### 2. 节点组织

**建议**：
- 从左到右布局（输入 → 处理 → 输出）
- 相关节点放在一起
- 使用清晰的连接线
- 避免交叉连接

### 3. 复杂度控制

**建议**：
- 节点数量 < 50 个
- 嵌套深度 < 5 层
- 每个节点职责单一
- 复杂逻辑拆分为多个 Skill

### 4. 参数 Schema 设计

**建议**：
- 使用清晰的参数名称
- 提供详细的描述
- 设置合理的约束（minLength、maximum 等）
- 使用枚举值限制选项

### 5. 错误处理

**建议**：
- 在关键节点添加错误处理
- 使用条件节点检查错误
- 提供友好的错误信息
- 记录错误日志

## 常见问题

### Q1：如何创建条件分支？

**A**：
1. 添加条件判断节点
2. 配置条件表达式
3. 从条件节点拖拽两条连接
4. 一条标记为 "true",一条标记为 "false"
5. 连接到不同的处理节点

### Q2：如何处理数组？

**A**：
1. 使用循环节点遍历数组
2. 在循环体内添加处理节点
3. 循环节点会自动收集结果

### Q3：如何调用外部 API？

**A**：
1. 添加 API 调用节点
2. 配置 API 地址和方法
3. 设置请求头和请求体
4. 连接到后续处理节点

### Q4：为什么无法连接两个节点？

**A**：
可能的原因：
- 端口类型不兼容
- 会形成循环依赖
- 节点已达到连接数量限制

### Q5：如何将 Workflow 转换为代码？

**A**：
1. 点击"切换到文本模式"按钮
2. 系统会自动转换 Workflow 为代码
3. 如果转换失败,会显示错误提示

### Q6：代码转换为 Workflow 失败怎么办？

**A**：
可能的原因：
- 代码包含不支持的模式
- 代码结构不符合规范
- 代码过于复杂

**解决方案**：
- 简化代码结构
- 使用支持的代码模式
- 手动创建 Workflow

## 示例：创建一个用户验证 Skill

### 步骤 1：添加输入节点

配置参数 Schema：
```json
{
  "type": "object",
  "properties": {
    "username": {
      "type": "string",
      "title": "用户名",
      "minLength": 3,
      "maxLength": 20
    },
    "password": {
      "type": "string",
      "title": "密码",
      "minLength": 6
    }
  },
  "required": ["username", "password"]
}
```

### 步骤 2：添加验证节点

添加条件判断节点,配置条件：
```javascript
data.username.length >= 3 && data.password.length >= 6
```

### 步骤 3：添加 API 调用节点

配置 API 调用：
```json
{
  "url": "https://api.example.com/auth/login",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": "{\"username\": \"{{username}}\", \"password\": \"{{password}}\"}"
}
```

### 步骤 4：添加输出节点

配置返回类型：
```json
{
  "returnType": "object",
  "description": "登录结果"
}
```

### 步骤 5：连接节点

```
输入节点 → 验证节点
         ├─ true → API 调用节点 → 输出节点
         └─ false → 输出节点（错误）
```

### 步骤 6：保存并测试

点击"保存"按钮,系统会生成如下代码：

```typescript
export interface Params {
  username: string;
  password: string;
}

export interface Result {
  success: boolean;
  data?: any;
  error?: string;
}

export async function execute(params: Params): Promise<Result> {
  try {
    // 验证输入
    if (params.username.length >= 3 && params.password.length >= 6) {
      // 调用登录 API
      const api_result = await fetch('https://api.example.com/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: params.username,
          password: params.password
        }),
      }).then(res => res.json());
      
      return {
        success: true,
        data: api_result
      };
    } else {
      return {
        success: false,
        error: '用户名或密码格式不正确'
      };
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}
```

## 高级功能

### 1. 自定义节点类型（计划中）

未来将支持自定义节点类型,允许用户创建自己的节点。

### 2. 节点模板（计划中）

未来将提供常用节点模板,如：
- 数据库查询节点
- 文件操作节点
- 邮件发送节点
- 消息队列节点

### 3. 子 Workflow（计划中）

未来将支持将 Workflow 封装为子 Workflow,实现复用。

### 4. 调试功能（计划中）

未来将支持 Workflow 调试,包括：
- 断点设置
- 单步执行
- 变量查看
- 执行日志

## 相关文档

- [Skill 可视化管理系统 P1 完成报告](./SKILL_VISUAL_MANAGEMENT_P1_COMPLETE.md)
- [AI 服务集成文档](./AI_SERVICE_INTEGRATION.md)
- [设计文档](./.kiro/specs/skill-visual-management/design.md)

## 总结

Workflow 设计器提供了直观的可视化界面来设计 Skill 的执行流程,支持多种节点类型和智能转换功能。通过合理使用 Workflow 设计器,可以大大提升 Skill 的开发效率。

**核心特性**：
- ✅ 6 种节点类型
- ✅ 可视化连接和配置
- ✅ 智能转换（Workflow ↔ 代码）
- ✅ 连接验证和循环检测
- ✅ 快捷键支持

**使用建议**：
- 简单 Skill 使用文本模式
- 复杂流程使用 Workflow 模式
- 合理控制节点数量和复杂度
- 遵循最佳实践

---

**文档维护者**：系统架构团队  
**最后更新**：2026-02-08  
**版本**：1.0
