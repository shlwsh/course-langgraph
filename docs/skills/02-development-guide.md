# Skills 开发指南

## 1. 快速开始

### 1.1 创建第一个技能

#### 步骤 1：创建目录结构

```bash
cd skills
mkdir -p my-first-skill/scripts
cd my-first-skill
```

#### 步骤 2：编写 SKILL.md

```bash
touch SKILL.md
```

```markdown
---
name: "我的第一个技能"
description: "将输入文本转换为大写"
version: "1.0.0"
author: "Your Name"
---

## 功能说明

这是一个简单的示例技能，演示如何将用户输入的文本转换为大写。

## 使用场景

- "把这段文字转换为大写"
- "将文本大写化"

## 参数说明

- `text`: 要转换的文本（字符串，必需）

## 返回值

返回转换后的大写文本字符串。

## 示例

输入：
```json
{
  "text": "hello world"
}
```

输出：
```json
{
  "success": true,
  "data": "HELLO WORLD"
}
```
```

#### 步骤 3：实现执行脚本

```bash
touch scripts/process.ts
```

```typescript
// scripts/process.ts

export interface MySkillParams {
    text: string;
}

export interface MySkillResult {
    success: boolean;
    data?: string;
    error?: string;
}

export async function execute(params: MySkillParams): Promise<MySkillResult> {
    try {
        // 参数验证
        if (!params.text) {
            return {
                success: false,
                error: "Missing required parameter: text"
            };
        }

        // 业务逻辑
        const result = params.text.toUpperCase();

        // 返回结果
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
```

#### 步骤 4：重启服务

```bash
# 在项目根目录
cd packages/agent-service
bun run dev
```

技能将自动被加载并注册到系统中。

### 1.2 测试技能

通过 API 测试：

```bash
curl -X POST http://localhost:3000/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "把 hello world 转换为大写"
  }'
```

## 2. 技能开发规范

### 2.1 命名规范

#### 技能 ID（目录名）
- 使用小写字母和连字符
- 语义化命名
- 示例：`file-manager`, `log-viewer`, `db-departments`

#### 技能名称（metadata.name）
- 使用中文或英文
- 简洁明了
- 示例：`"文件管理器"`, `"日志查看器"`

#### 函数命名
- 必须导出 `execute` 函数
- 使用 async/await
- 参数和返回值使用 TypeScript 接口

### 2.2 参数设计

#### 基本原则
1. **明确性**：参数名称清晰表达用途
2. **必需性**：区分必需参数和可选参数
3. **验证**：在脚本中验证参数有效性
4. **兼容性**：考虑向后兼容

#### 参数接口示例

```typescript
export interface SkillParams {
    // 必需参数
    action: 'create' | 'read' | 'update' | 'delete';
    id: string;
    
    // 可选参数
    name?: string;
    description?: string;
    
    // 配置参数
    options?: {
        recursive?: boolean;
        maxDepth?: number;
    };
}
```

#### 参数验证

```typescript
export async function execute(params: SkillParams) {
    // 1. 验证必需参数
    if (!params.action) {
        return { success: false, error: "Missing required parameter: action" };
    }
    
    // 2. 验证参数值
    const validActions = ['create', 'read', 'update', 'delete'];
    if (!validActions.includes(params.action)) {
        return { success: false, error: `Invalid action: ${params.action}` };
    }
    
    // 3. 验证条件参数
    if (params.action === 'create' && !params.name) {
        return { success: false, error: "Parameter 'name' is required for create action" };
    }
    
    // 继续执行...
}
```

### 2.3 返回值规范

#### 统一格式

```typescript
export interface SkillResult {
    success: boolean;      // 执行是否成功
    data?: any;            // 成功时的数据
    error?: string;        // 失败时的错误信息
}
```

#### 成功响应

```typescript
return {
    success: true,
    data: {
        id: 123,
        name: "示例数据",
        items: [...]
    }
};
```

#### 失败响应

```typescript
return {
    success: false,
    error: "具体的错误描述"
};
```

#### 格式化输出

对于需要特定格式的输出（表格、树形结构等），直接返回格式化字符串：

```typescript
// 表格格式
const tableOutput = `
| ID | 名称 | 状态 |
|----|------|------|
| 1  | 项目A | 进行中 |
| 2  | 项目B | 已完成 |
`;

return {
    success: true,
    data: tableOutput
};

// 树形结构
const treeOutput = `
project/
├── src/
│   ├── index.ts
│   └── utils/
└── package.json
`;

return {
    success: true,
    data: treeOutput
};
```

### 2.4 错误处理

#### 分层错误处理

```typescript
export async function execute(params: SkillParams) {
    try {
        // 1. 参数验证错误
        if (!params.id) {
            return { success: false, error: "Missing parameter: id" };
        }
        
        // 2. 业务逻辑错误
        const item = await fetchItem(params.id);
        if (!item) {
            return { success: false, error: `Item not found: ${params.id}` };
        }
        
        // 3. 操作执行错误
        const result = await processItem(item);
        
        return { success: true, data: result };
        
    } catch (error: any) {
        // 4. 系统级错误
        console.error("[skill-name] Unexpected error:", error);
        return {
            success: false,
            error: `System error: ${error.message}`
        };
    }
}
```

#### 错误信息最佳实践

```typescript
// ❌ 不好的错误信息
return { success: false, error: "Error" };
return { success: false, error: "Something went wrong" };

// ✅ 好的错误信息
return { success: false, error: "File not found: /path/to/file" };
return { success: false, error: "Invalid action: 'xyz'. Valid actions: create, read, update, delete" };
return { success: false, error: "Database connection failed: timeout after 5s" };
```

## 3. 高级特性

### 3.1 使用 Bun 特性

#### Shell 命令执行

```typescript
import { $ } from 'bun';

export async function execute(params: any) {
    try {
        // 执行 shell 命令
        const output = await $`ls -la ${params.path}`.text();
        
        return { success: true, data: output };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
```

#### 文件操作

```typescript
import * as fs from 'fs';
import * as path from 'path';

export async function execute(params: any) {
    try {
        // 读取文件
        const content = fs.readFileSync(params.filePath, 'utf-8');
        
        // 写入文件
        fs.writeFileSync(params.outputPath, content);
        
        return { success: true, data: "File processed successfully" };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
```

### 3.2 集成外部工具

#### 调用 Rust 工具

```typescript
import { $ } from 'bun';

export async function execute(params: any) {
    try {
        // 调用编译好的 Rust 二进制
        const toolPath = path.join(process.cwd(), '../../tools/my-tool/target/release/my-tool');
        
        const result = await $`${toolPath} ${params.command}`.json();
        
        return { success: true, data: result };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
```

#### 调用 Python 脚本

```typescript
import { $ } from 'bun';

export async function execute(params: any) {
    try {
        const scriptPath = path.join(__dirname, '../resources/script.py');
        const output = await $`python3 ${scriptPath} ${params.input}`.text();
        
        return { success: true, data: output };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
```

### 3.3 使用 LangChain 配置

技能可以接收 `RunnableConfig` 参数，用于追踪和回调：

```typescript
import { dispatchCustomEvent } from "@langchain/core/callbacks/dispatch";
import type { RunnableConfig } from "@langchain/core/runnables";

export async function execute(
    params: SkillParams,
    config?: RunnableConfig
): Promise<SkillResult> {
    try {
        // 分发自定义事件（用于追踪）
        if (config) {
            await dispatchCustomEvent("skill_started", {
                skillName: "my-skill",
                params
            }, config);
        }
        
        // 执行业务逻辑
        const result = await processLogic(params);
        
        // 分发完成事件
        if (config) {
            await dispatchCustomEvent("skill_completed", {
                skillName: "my-skill",
                result
            }, config);
        }
        
        return { success: true, data: result };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
```

### 3.4 资源文件管理

#### 使用资源文件

```
my-skill/
├── SKILL.md
├── scripts/
│   └── process.ts
└── resources/
    ├── config.json
    ├── template.txt
    └── data.csv
```

```typescript
import * as path from 'path';
import * as fs from 'fs';

export async function execute(params: any) {
    // 获取资源文件路径
    const resourcePath = path.join(__dirname, '../resources/config.json');
    
    // 读取资源
    const config = JSON.parse(fs.readFileSync(resourcePath, 'utf-8'));
    
    // 使用资源
    const result = processWithConfig(params, config);
    
    return { success: true, data: result };
}
```

## 4. Schema 定义

### 4.1 在 tools.ts 中定义 Schema

为了让 LLM 正确调用技能，需要在 `packages/agent-service/src/agents/tools.ts` 中定义参数 schema：

```typescript
import { z } from "zod";

export async function loadSkillTools() {
    const skills = await loadSkills();
    
    return skills.map((skill) => {
        let schema: z.ZodObject<any>;
        
        // 根据技能 ID 定义不同的 schema
        if (skill.id === 'my-first-skill') {
            schema = z.object({
                text: z.string().describe("要转换的文本")
            });
        } else if (skill.id === 'file-manager') {
            schema = z.object({
                action: z.enum(['ls', 'read', 'create', 'delete', 'mkdir', 'find', 'tree'])
                    .describe("操作类型"),
                path: z.string().describe("目标路径"),
                content: z.string().optional().describe("文件内容（仅 create 操作需要）"),
                recursive: z.boolean().optional().describe("是否递归"),
                detailed: z.boolean().optional().describe("是否显示详细信息"),
                maxDepth: z.number().optional().describe("最大递归深度")
            });
        } else {
            // 默认 schema
            schema = z.object({
                input: z.any().optional().describe("输入参数")
            });
        }
        
        return tool(
            async (params: any, config: any) => {
                const result = await executeSkill(skill, params, config);
                return formatResult(result);
            },
            {
                name: skill.id.replace(/-/g, "_"),
                description: skill.metadata.description,
                schema
            }
        );
    });
}
```

### 4.2 Schema 设计原则

1. **精确性**：准确描述每个参数的类型和用途
2. **完整性**：包含所有可能的参数
3. **描述性**：使用 `.describe()` 提供清晰的说明
4. **约束性**：使用 `enum`、`min`、`max` 等约束参数值

## 5. 测试

### 5.1 单元测试

创建 `test.ts` 文件：

```typescript
// skills/my-skill/test.ts

import { execute } from './scripts/process';

async function runTests() {
    console.log("Testing my-skill...");
    
    // 测试 1：正常情况
    const result1 = await execute({ text: "hello" });
    console.assert(result1.success === true, "Test 1 failed");
    console.assert(result1.data === "HELLO", "Test 1 failed");
    
    // 测试 2：缺少参数
    const result2 = await execute({} as any);
    console.assert(result2.success === false, "Test 2 failed");
    console.assert(result2.error?.includes("Missing"), "Test 2 failed");
    
    console.log("All tests passed!");
}

runTests();
```

运行测试：

```bash
cd skills/my-skill
bun test.ts
```

### 5.2 集成测试

通过 API 测试完整流程：

```bash
# 测试脚本
curl -X POST http://localhost:3000/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "使用我的技能处理 hello world"
  }'
```

## 6. 调试技巧

### 6.1 日志输出

在脚本中使用 `console.log` 输出调试信息：

```typescript
export async function execute(params: any) {
    console.log("[my-skill] Received params:", params);
    
    try {
        const result = await processLogic(params);
        console.log("[my-skill] Result:", result);
        
        return { success: true, data: result };
    } catch (error: any) {
        console.error("[my-skill] Error:", error);
        return { success: false, error: error.message };
    }
}
```

### 6.2 查看系统日志

```bash
# 查看 API 服务日志
tail -f packages/agent-service/logs/app.log

# 或使用日志查看技能
curl -X POST http://localhost:3000/agent/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "查看最近的日志"}'
```

### 6.3 使用 Langfuse 追踪

系统集成了 Langfuse 追踪，可以在 Langfuse 控制台查看：
- 技能调用时间
- 参数传递
- 执行结果
- 错误堆栈

## 7. 最佳实践

### 7.1 性能优化

```typescript
// ✅ 使用异步操作
export async function execute(params: any) {
    const results = await Promise.all([
        fetchData1(),
        fetchData2(),
        fetchData3()
    ]);
    return { success: true, data: results };
}

// ❌ 避免同步阻塞
export async function execute(params: any) {
    const data1 = await fetchData1();
    const data2 = await fetchData2();  // 串行执行，效率低
    const data3 = await fetchData3();
    return { success: true, data: [data1, data2, data3] };
}
```

### 7.2 安全考虑

```typescript
// ✅ 路径安全检查
function resolvePath(userPath: string): string {
    const projectRoot = path.resolve(process.cwd(), '../..');
    const resolved = path.resolve(projectRoot, userPath);
    
    // 确保路径在项目目录内
    if (!resolved.startsWith(projectRoot)) {
        throw new Error("Invalid path: outside project directory");
    }
    
    return resolved;
}

// ✅ 输入验证
function validateInput(input: string): boolean {
    // 防止命令注入
    const dangerousChars = /[;&|`$()]/;
    return !dangerousChars.test(input);
}
```

### 7.3 代码组织

```typescript
// 将复杂逻辑拆分为多个函数

async function execute(params: SkillParams) {
    try {
        // 1. 验证
        const validationError = validateParams(params);
        if (validationError) {
            return { success: false, error: validationError };
        }
        
        // 2. 准备
        const context = await prepareContext(params);
        
        // 3. 执行
        const result = await performAction(context);
        
        // 4. 格式化
        const formatted = formatResult(result);
        
        return { success: true, data: formatted };
    } catch (error: any) {
        return handleError(error);
    }
}

function validateParams(params: SkillParams): string | null {
    // 验证逻辑
}

async function prepareContext(params: SkillParams) {
    // 准备逻辑
}

async function performAction(context: any) {
    // 执行逻辑
}

function formatResult(result: any): string {
    // 格式化逻辑
}

function handleError(error: Error) {
    // 错误处理逻辑
}
```

## 8. 常见问题

### Q1: 技能没有被加载？

**检查清单**：
1. 目录名是否符合规范（小写+连字符）
2. `SKILL.md` 是否存在且格式正确
3. frontmatter 是否包含 `name` 和 `description`
4. 查看服务启动日志是否有错误

### Q2: 技能被调用但没有执行？

**检查清单**：
1. `scripts/process.ts` 是否存在
2. 是否导出了 `execute` 函数
3. 函数签名是否正确
4. 查看执行日志中的错误信息

### Q3: LLM 没有选择我的技能？

**优化方向**：
1. 改进 `description`，使其更匹配用户意图
2. 在 `SKILL.md` 中添加更多使用场景示例
3. 在 `tools.ts` 中定义更精确的 schema
4. 检查是否有其他技能的描述与之冲突

### Q4: 如何调试技能执行过程？

**调试方法**：
1. 在脚本中添加 `console.log`
2. 查看 `packages/agent-service/logs/app.log`
3. 使用 Langfuse 查看完整追踪
4. 编写单元测试独立验证逻辑

## 9. 示例项目

参考现有技能实现：

- **file-manager**: 复杂参数处理、多操作类型
- **log-viewer**: 简单文件读取
- **db-departments**: 外部工具集成
- **system-monitor**: 系统信息收集

## 10. 下一步

- 阅读 [安全机制设计](./03-security.md)
- 查看 [最佳实践](./04-best-practices.md)
- 参考 [内置技能文档](./05-builtin-skills.md)

---

**维护者**: TraeWork Team  
**最后更新**: 2026-01-26
