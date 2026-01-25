# Skills 最佳实践

## 1. 设计原则

### 1.1 单一职责原则

每个技能应该专注于一个明确的功能领域。

#### ✅ 好的设计

```
file-manager/        # 专注于文件操作
├── SKILL.md
└── scripts/
    └── process.ts

log-viewer/          # 专注于日志查看
├── SKILL.md
└── scripts/
    └── process.ts

db-departments/      # 专注于部门管理
├── SKILL.md
└── scripts/
    └── process.ts
```

#### ❌ 不好的设计

```
super-tool/          # 功能过于复杂
├── SKILL.md         # 包含文件、日志、数据库、网络等所有功能
└── scripts/
    └── process.ts   # 一个脚本做所有事情
```

**原因**：
- 单一职责使技能更易维护
- 降低复杂度和耦合
- 提高可测试性
- 便于 LLM 理解和选择

### 1.2 接口清晰原则

技能的输入输出应该清晰、一致、可预测。

#### ✅ 好的接口

```typescript
// 清晰的参数定义
export interface FileManagerParams {
    action: 'ls' | 'read' | 'create' | 'delete';  // 明确的操作类型
    path: string;                                  // 必需参数
    content?: string;                              // 可选参数
    options?: {                                    // 配置选项
        recursive?: boolean;
        maxDepth?: number;
    };
}

// 统一的返回格式
export interface FileManagerResult {
    success: boolean;
    data?: any;
    error?: string;
}
```

#### ❌ 不好的接口

```typescript
// 模糊的参数定义
export interface BadParams {
    input: any;        // 类型不明确
    flags?: string;    // 用途不清
    misc?: any;        // 杂项参数
}

// 不一致的返回格式
// 有时返回字符串，有时返回对象，有时抛出异常
```

### 1.3 防御性编程

始终假设输入可能是错误的、恶意的或不完整的。

```typescript
export async function execute(params: any) {
    // 1. 参数存在性检查
    if (!params) {
        return { success: false, error: "Missing parameters" };
    }
    
    // 2. 类型检查
    if (typeof params.path !== 'string') {
        return { success: false, error: "Invalid parameter type: path" };
    }
    
    // 3. 值验证
    if (params.path.length === 0) {
        return { success: false, error: "Empty path" };
    }
    
    // 4. 范围检查
    if (params.maxDepth && (params.maxDepth < 1 || params.maxDepth > 10)) {
        return { success: false, error: "maxDepth must be between 1 and 10" };
    }
    
    // 5. 安全检查
    const safePath = resolvePath(params.path);
    
    // 6. 执行操作（在 try-catch 中）
    try {
        const result = await performOperation(safePath);
        return { success: true, data: result };
    } catch (error: any) {
        console.error("[skill] Error:", error);
        return { success: false, error: "Operation failed" };
    }
}
```

## 2. 性能优化

### 2.1 异步并发

充分利用 JavaScript 的异步特性。

#### ✅ 并发执行

```typescript
// 多个独立操作并发执行
export async function execute(params: any) {
    const [users, departments, projects] = await Promise.all([
        fetchUsers(),
        fetchDepartments(),
        fetchProjects()
    ]);
    
    return {
        success: true,
        data: { users, departments, projects }
    };
}
```

#### ❌ 串行执行

```typescript
// 串行执行，效率低
export async function execute(params: any) {
    const users = await fetchUsers();        // 等待 1s
    const departments = await fetchDepartments();  // 等待 1s
    const projects = await fetchProjects();  // 等待 1s
    // 总共 3s
    
    return {
        success: true,
        data: { users, departments, projects }
    };
}
```

### 2.2 懒加载和缓存

对于大型数据或昂贵操作，使用缓存。

```typescript
// 缓存示例
let cachedData: any = null;
let cacheTime: number = 0;
const CACHE_TTL = 60000; // 1 分钟

export async function execute(params: any) {
    const now = Date.now();
    
    // 检查缓存
    if (cachedData && (now - cacheTime) < CACHE_TTL) {
        console.log("[skill] Using cached data");
        return { success: true, data: cachedData };
    }
    
    // 获取新数据
    const data = await fetchExpensiveData();
    
    // 更新缓存
    cachedData = data;
    cacheTime = now;
    
    return { success: true, data };
}
```

### 2.3 流式处理

对于大文件或大量数据，使用流式处理。

```typescript
import { createReadStream } from 'fs';
import { createInterface } from 'readline';

export async function execute(params: any) {
    const results: string[] = [];
    
    // 流式读取大文件
    const fileStream = createReadStream(params.filePath);
    const rl = createInterface({
        input: fileStream,
        crlfDelay: Infinity
    });
    
    for await (const line of rl) {
        if (line.includes(params.keyword)) {
            results.push(line);
        }
    }
    
    return { success: true, data: results };
}
```

### 2.4 资源限制

防止资源耗尽。

```typescript
export async function execute(params: any) {
    // 限制递归深度
    const maxDepth = Math.min(params.maxDepth || 3, 10);
    
    // 限制结果数量
    const maxResults = 1000;
    const results = await fetchData(params);
    
    if (results.length > maxResults) {
        return {
            success: true,
            data: results.slice(0, maxResults),
            warning: `Results truncated to ${maxResults} items`
        };
    }
    
    return { success: true, data: results };
}
```

## 3. 错误处理

### 3.1 分层错误处理

```typescript
export async function execute(params: any) {
    try {
        // 第 1 层：参数验证错误
        const validation = validateParams(params);
        if (!validation.valid) {
            return {
                success: false,
                error: `Validation error: ${validation.message}`
            };
        }
        
        // 第 2 层：业务逻辑错误
        const item = await findItem(params.id);
        if (!item) {
            return {
                success: false,
                error: `Item not found: ${params.id}`
            };
        }
        
        // 第 3 层：操作执行
        const result = await processItem(item);
        return { success: true, data: result };
        
    } catch (error: any) {
        // 第 4 层：系统级错误
        console.error("[skill] Unexpected error:", error);
        
        // 根据错误类型返回不同信息
        if (error.code === 'ENOENT') {
            return { success: false, error: "File not found" };
        } else if (error.code === 'EACCES') {
            return { success: false, error: "Permission denied" };
        } else {
            return { success: false, error: "Internal error" };
        }
    }
}
```

### 3.2 错误恢复

```typescript
export async function execute(params: any) {
    try {
        // 尝试主要方法
        return await primaryMethod(params);
    } catch (error) {
        console.warn("[skill] Primary method failed, trying fallback");
        
        try {
            // 尝试备用方法
            return await fallbackMethod(params);
        } catch (fallbackError) {
            // 两种方法都失败
            return {
                success: false,
                error: "All methods failed"
            };
        }
    }
}
```

### 3.3 超时处理

```typescript
async function withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number
): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error('Timeout')), timeoutMs)
        )
    ]);
}

export async function execute(params: any) {
    try {
        const result = await withTimeout(
            expensiveOperation(params),
            30000  // 30 秒超时
        );
        return { success: true, data: result };
    } catch (error: any) {
        if (error.message === 'Timeout') {
            return { success: false, error: "Operation timeout" };
        }
        return { success: false, error: error.message };
    }
}
```

## 4. 代码组织

### 4.1 模块化

将复杂逻辑拆分为多个函数。

```typescript
// scripts/process.ts

// 主入口
export async function execute(params: SkillParams) {
    try {
        const validation = validateParams(params);
        if (!validation.valid) {
            return { success: false, error: validation.message };
        }
        
        const context = await prepareContext(params);
        const result = await performAction(context);
        const formatted = formatResult(result);
        
        return { success: true, data: formatted };
    } catch (error: any) {
        return handleError(error);
    }
}

// 验证函数
function validateParams(params: SkillParams): { valid: boolean; message?: string } {
    if (!params.action) {
        return { valid: false, message: "Missing action" };
    }
    return { valid: true };
}

// 准备上下文
async function prepareContext(params: SkillParams) {
    // 准备逻辑
    return { /* context */ };
}

// 执行操作
async function performAction(context: any) {
    // 执行逻辑
    return { /* result */ };
}

// 格式化结果
function formatResult(result: any): string {
    // 格式化逻辑
    return "formatted result";
}

// 错误处理
function handleError(error: Error) {
    console.error("[skill] Error:", error);
    return { success: false, error: "Operation failed" };
}
```

### 4.2 类型定义

使用 TypeScript 接口提高代码质量。

```typescript
// 参数接口
export interface SkillParams {
    action: ActionType;
    id: string;
    options?: SkillOptions;
}

// 枚举类型
export type ActionType = 'create' | 'read' | 'update' | 'delete';

// 配置接口
export interface SkillOptions {
    recursive?: boolean;
    maxDepth?: number;
    filter?: string;
}

// 返回值接口
export interface SkillResult {
    success: boolean;
    data?: ResultData;
    error?: string;
    warning?: string;
}

// 数据接口
export interface ResultData {
    items: Item[];
    total: number;
    page?: number;
}

export interface Item {
    id: string;
    name: string;
    type: string;
}
```

### 4.3 常量管理

集中管理常量和配置。

```typescript
// 常量定义
const CONFIG = {
    MAX_DEPTH: 10,
    MAX_RESULTS: 1000,
    TIMEOUT: 30000,
    CACHE_TTL: 60000,
    IGNORED_DIRS: ['.git', 'node_modules', 'dist', 'build'],
    VALID_ACTIONS: ['create', 'read', 'update', 'delete'] as const
};

// 使用常量
export async function execute(params: any) {
    const maxDepth = Math.min(params.maxDepth || 3, CONFIG.MAX_DEPTH);
    
    if (!CONFIG.VALID_ACTIONS.includes(params.action)) {
        return {
            success: false,
            error: `Invalid action. Valid actions: ${CONFIG.VALID_ACTIONS.join(', ')}`
        };
    }
    
    // ...
}
```

## 5. 测试策略

### 5.1 单元测试

```typescript
// skills/my-skill/test.ts

import { execute } from './scripts/process';
import { describe, it, expect } from 'bun:test';

describe('MySkill', () => {
    it('should handle valid input', async () => {
        const result = await execute({
            action: 'read',
            path: 'test.txt'
        });
        
        expect(result.success).toBe(true);
        expect(result.data).toBeDefined();
    });
    
    it('should reject invalid action', async () => {
        const result = await execute({
            action: 'invalid',
            path: 'test.txt'
        });
        
        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid action');
    });
    
    it('should handle missing parameters', async () => {
        const result = await execute({});
        
        expect(result.success).toBe(false);
        expect(result.error).toContain('Missing');
    });
});
```

### 5.2 集成测试

```bash
#!/bin/bash
# skills/my-skill/integration-test.sh

echo "Testing skill integration..."

# 测试 1：基本功能
response=$(curl -s -X POST http://localhost:3000/agent/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "使用我的技能读取文件"}')

if echo "$response" | grep -q "success"; then
    echo "✅ Test 1 passed"
else
    echo "❌ Test 1 failed"
    exit 1
fi

# 测试 2：错误处理
response=$(curl -s -X POST http://localhost:3000/agent/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "使用我的技能执行无效操作"}')

if echo "$response" | grep -q "error"; then
    echo "✅ Test 2 passed"
else
    echo "❌ Test 2 failed"
    exit 1
fi

echo "All tests passed!"
```

### 5.3 性能测试

```typescript
// skills/my-skill/benchmark.ts

import { execute } from './scripts/process';

async function benchmark() {
    const iterations = 100;
    const start = Date.now();
    
    for (let i = 0; i < iterations; i++) {
        await execute({
            action: 'read',
            path: 'test.txt'
        });
    }
    
    const duration = Date.now() - start;
    const avgTime = duration / iterations;
    
    console.log(`Benchmark results:`);
    console.log(`- Total time: ${duration}ms`);
    console.log(`- Average time: ${avgTime.toFixed(2)}ms`);
    console.log(`- Throughput: ${(1000 / avgTime).toFixed(2)} ops/sec`);
}

benchmark();
```

## 6. 文档编写

### 6.1 SKILL.md 最佳实践

```markdown
---
name: "技能名称"
description: "简短、精确的描述（用于 LLM 匹配）"
version: "1.0.0"
author: "作者名称"
---

## 功能说明

详细介绍技能的功能和用途。使用清晰的语言，避免技术术语。

## 使用场景

列出具体的使用场景，帮助 LLM 理解何时调用此技能：
- "场景 1 的自然语言描述"
- "场景 2 的自然语言描述"
- "场景 3 的自然语言描述"

## 参数说明

详细说明每个参数：
- `param1`: 参数 1 的说明（类型，必需/可选，默认值）
- `param2`: 参数 2 的说明
- `param3`: 参数 3 的说明

## 返回值

说明返回值的格式和内容。

## 示例

### 示例 1：基本用法
输入：
\`\`\`json
{
  "param1": "value1"
}
\`\`\`

输出：
\`\`\`json
{
  "success": true,
  "data": "result"
}
\`\`\`

### 示例 2：高级用法
...

## 注意事项

列出使用时需要注意的事项：
- 注意事项 1
- 注意事项 2

## 最佳实践

提供使用建议：
1. 建议 1
2. 建议 2
```

### 6.2 代码注释

```typescript
/**
 * 文件管理器技能
 * 
 * 提供文件和目录操作功能，包括列表、读取、创建、删除等。
 * 
 * @module file-manager
 */

/**
 * 技能参数接口
 */
export interface FileManagerParams {
    /** 操作类型 */
    action: 'ls' | 'read' | 'create' | 'delete';
    
    /** 目标路径（相对于项目根目录） */
    path: string;
    
    /** 文件内容（仅 create 操作需要） */
    content?: string;
    
    /** 是否递归（用于 ls 操作） */
    recursive?: boolean;
}

/**
 * 执行文件管理操作
 * 
 * @param params - 操作参数
 * @returns 操作结果
 * 
 * @example
 * ```typescript
 * const result = await execute({
 *   action: 'ls',
 *   path: 'src'
 * });
 * ```
 */
export async function execute(params: FileManagerParams) {
    // 实现...
}
```

### 6.3 README.md

```markdown
# 技能名称

简短的技能介绍。

## 安装

如果需要额外的依赖或配置，在这里说明。

## 快速开始

\`\`\`bash
# 示例命令
\`\`\`

## 配置

如果有配置选项，在这里说明。

## 开发

### 本地测试

\`\`\`bash
bun test.ts
\`\`\`

### 调试

调试技巧和方法。

## 贡献

如何贡献代码。

## 许可证

许可证信息。
```

## 7. 版本管理

### 7.1 语义化版本

遵循 [Semantic Versioning](https://semver.org/)：

- **MAJOR**（主版本）：不兼容的 API 变更
- **MINOR**（次版本）：向后兼容的功能新增
- **PATCH**（补丁版本）：向后兼容的问题修复

```yaml
---
name: "文件管理器"
description: "文件和目录操作"
version: "2.1.3"  # MAJOR.MINOR.PATCH
---
```

### 7.2 变更日志

在技能目录中维护 `CHANGELOG.md`：

```markdown
# Changelog

## [2.1.3] - 2026-01-26
### Fixed
- 修复递归列表时的路径问题

## [2.1.0] - 2026-01-20
### Added
- 新增树形展示功能
- 支持详细信息模式

### Changed
- 优化大目录的列表性能

## [2.0.0] - 2026-01-15
### Breaking Changes
- 参数接口重构
- 返回值格式变更

### Added
- 支持多种操作类型
```

### 7.3 向后兼容

```typescript
export async function execute(params: any) {
    // 兼容旧版本参数格式
    if (params.input && typeof params.input === 'object') {
        params = { ...params, ...params.input };
    }
    
    // 兼容旧的参数名
    if (params.file && !params.path) {
        params.path = params.file;
    }
    
    // 继续执行...
}
```

## 8. 监控和调试

### 8.1 日志记录

```typescript
export async function execute(params: any) {
    // 记录开始
    console.log(`[skill-name] Starting execution`, {
        action: params.action,
        timestamp: new Date().toISOString()
    });
    
    try {
        const result = await performOperation(params);
        
        // 记录成功
        console.log(`[skill-name] Execution completed`, {
            action: params.action,
            duration: Date.now() - startTime
        });
        
        return { success: true, data: result };
    } catch (error: any) {
        // 记录错误
        console.error(`[skill-name] Execution failed`, {
            action: params.action,
            error: error.message,
            stack: error.stack
        });
        
        return { success: false, error: "Operation failed" };
    }
}
```

### 8.2 性能监控

```typescript
export async function execute(params: any) {
    const startTime = Date.now();
    const startMemory = process.memoryUsage().heapUsed;
    
    try {
        const result = await performOperation(params);
        
        // 记录性能指标
        const duration = Date.now() - startTime;
        const memoryUsed = process.memoryUsage().heapUsed - startMemory;
        
        console.log(`[skill-name] Performance metrics`, {
            duration: `${duration}ms`,
            memory: `${(memoryUsed / 1024 / 1024).toFixed(2)}MB`
        });
        
        return { success: true, data: result };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
```

### 8.3 调试模式

```typescript
const DEBUG = process.env.SKILL_DEBUG === 'true';

function debug(...args: any[]) {
    if (DEBUG) {
        console.log('[skill-name] DEBUG:', ...args);
    }
}

export async function execute(params: any) {
    debug('Received params:', params);
    
    const validated = validateParams(params);
    debug('Validation result:', validated);
    
    const result = await performOperation(params);
    debug('Operation result:', result);
    
    return { success: true, data: result };
}
```

## 9. 部署和发布

### 9.1 发布前检查清单

- [ ] 所有测试通过
- [ ] 文档完整且最新
- [ ] 版本号已更新
- [ ] CHANGELOG 已更新
- [ ] 代码已审查
- [ ] 性能测试通过
- [ ] 安全审查通过
- [ ] 无硬编码凭证
- [ ] 日志记录适当

### 9.2 发布流程

```bash
# 1. 运行测试
bun test.ts

# 2. 更新版本
# 编辑 SKILL.md 中的 version 字段

# 3. 更新 CHANGELOG
# 编辑 CHANGELOG.md

# 4. 提交代码
git add .
git commit -m "Release v2.1.0"
git tag v2.1.0

# 5. 推送
git push origin main --tags
```

## 10. 相关文档

- [架构设计](./01-architecture.md)
- [开发指南](./02-development-guide.md)
- [安全机制](./03-security.md)
- [内置技能参考](./05-builtin-skills.md)

---

**维护者**: TraeWork Team  
**最后更新**: 2026-01-26
