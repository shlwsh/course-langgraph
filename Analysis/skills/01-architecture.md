# Skills 系统架构设计

## 1. 系统概述

### 1.1 设计目标

Skills 系统是基于 LangGraph.js 的模块化能力扩展机制，旨在实现：

- **模块化扩展**：无需修改核心代码即可添加新功能
- **动态加载**：支持运行时发现和加载技能
- **上下文优化**：元数据优先加载，减少 LLM 上下文消耗
- **安全隔离**：技能在受控环境中执行
- **开发友好**：简单的文件结构和清晰的接口定义

### 1.2 技术栈

- **运行时**：Bun（高性能 JavaScript/TypeScript 运行时）
- **框架**：LangGraph.js（状态图式 Agent 工作流）
- **API 框架**：Hono（轻量级 Web 框架）
- **语言**：TypeScript
- **工具集成**：LangChain Tools API

## 2. 整体架构

### 2.1 架构层次

```
┌─────────────────────────────────────────────────────────────┐
│                      用户/开发者                              │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
            ┌────────────────┐
            │   Hono API     │  HTTP 接口层
            │   /agent/chat  │  - 接收用户请求
            └────────┬───────┘  - 返回响应
                     │
                     ▼
            ┌────────────────┐
            │  LangGraph     │  工作流编排层
            │  State Graph   │  - Supervisor 节点
            └────────┬───────┘  - Tool Executor 节点
                     │
                     ▼
            ┌────────────────┐
            │  Skills Layer  │  技能管理层
            │  ├─ Loader     │  - 扫描和加载
            │  ├─ Parser     │  - 解析定义
            │  └─ Executor   │  - 执行脚本
            └────────┬───────┘
                     │
                     ▼
            ┌────────────────┐
            │  File System   │  存储层
            │  skills/       │  - 技能目录
            └────────────────┘  - SKILL.md + scripts/
```

### 2.2 核心组件

#### 2.2.1 Loader（加载器）
**职责**：扫描技能目录，加载技能元数据和完整定义

**关键功能**：
- 目录扫描：递归查找所有技能目录
- 元数据加载：轻量级加载（仅读取 frontmatter）
- 完整加载：按需加载完整技能定义
- 路径解析：支持多种路径配置方式

**实现文件**：`packages/agent-service/src/skills/loader.ts`

#### 2.2.2 Parser（解析器）
**职责**：解析 SKILL.md 文件的 YAML frontmatter 和内容

**关键功能**：
- YAML 解析：提取元数据（name, description, version, author）
- 内容分离：分离 frontmatter 和 Markdown 正文
- 脚本检测：检查是否存在可执行脚本
- 验证：确保必需字段存在

**实现文件**：`packages/agent-service/src/skills/parser.ts`

#### 2.2.3 Executor（执行器）
**职责**：动态导入并执行技能脚本

**关键功能**：
- 动态导入：使用 ES Module 动态 import
- 参数传递：将用户参数传递给技能脚本
- 结果处理：统一的成功/失败响应格式
- 错误捕获：安全的异常处理机制

**实现文件**：`packages/agent-service/src/skills/executor.ts`

## 3. 数据流

### 3.1 技能加载流程

```
启动时
  │
  ▼
┌─────────────────────┐
│ 扫描 skills/ 目录    │
│ - 查找所有子目录     │
│ - 过滤无效目录       │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 解析 SKILL.md       │
│ - 读取 frontmatter  │
│ - 提取元数据         │
│ - 验证必需字段       │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 检查脚本文件         │
│ - scripts/process.ts│
│ - 记录脚本路径       │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 构建技能对象         │
│ - id: 目录名         │
│ - metadata: 元数据   │
│ - scriptPath: 路径   │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 注册到工具系统       │
│ - 转换为 LangChain  │
│   Tool 格式          │
└─────────────────────┘
```

### 3.2 技能执行流程

```
用户请求
  │
  ▼
┌─────────────────────┐
│ Supervisor 节点     │
│ - 分析用户意图       │
│ - 决定路由方向       │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ Tool Executor 节点  │
│ - 匹配技能描述       │
│ - 选择合适工具       │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ LLM 工具调用        │
│ - 生成 tool_calls   │
│ - 指定参数           │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ Tools 节点          │
│ - 调用 executeSkill │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 动态导入脚本         │
│ - import(scriptPath)│
│ - 获取 execute 函数  │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 执行技能逻辑         │
│ - 传递参数           │
│ - 处理业务逻辑       │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 返回结果            │
│ - success: boolean  │
│ - output: any       │
│ - error?: string    │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│ 格式化响应          │
│ - 检测格式类型       │
│ - 包装或直接返回     │
└──────────┬──────────┘
           │
           ▼
      返回给用户
```

## 4. 技能结构规范

### 4.1 目录结构

```
skills/
└── <skill-id>/              # 技能唯一标识（目录名）
    ├── SKILL.md             # 技能定义文件（必需）
    ├── README.md            # 详细说明文档（可选）
    ├── scripts/             # 脚本目录
    │   └── process.ts       # 执行脚本（必需）
    ├── examples/            # 示例目录（可选）
    │   └── usage.md         # 使用示例
    ├── resources/           # 资源目录（可选）
    │   └── data.json        # 数据文件
    └── test.ts              # 测试文件（可选）
```

### 4.2 SKILL.md 格式

```markdown
---
name: "技能名称"
description: "简短描述（用于 LLM 匹配）"
version: "1.0.0"
author: "作者名称"
---

## 功能说明
详细的功能介绍

## 使用场景
- 场景 1
- 场景 2

## 参数说明
- `param1`: 参数 1 说明
- `param2`: 参数 2 说明

## 返回值
返回值格式说明

## 示例
使用示例代码
```

### 4.3 脚本接口规范

```typescript
// scripts/process.ts

// 参数接口（根据技能定义）
export interface SkillParams {
    // 技能特定参数
    [key: string]: any;
}

// 返回值接口（统一格式）
export interface SkillResult {
    success: boolean;
    data?: any;
    error?: string;
}

// 执行函数（必需导出）
export async function execute(
    params: SkillParams,
    config?: RunnableConfig  // LangChain 配置（可选）
): Promise<SkillResult> {
    try {
        // 技能逻辑实现
        const result = await processLogic(params);
        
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

## 5. 集成机制

### 5.1 与 LangGraph 集成

技能通过 `tools.ts` 转换为 LangChain Tool 格式：

```typescript
// packages/agent-service/src/agents/tools.ts

export async function loadSkillTools() {
    const skills = await loadSkills();
    
    return skills.map((skill) => {
        return tool(
            async (params: any, config: any) => {
                const result = await executeSkill(skill, params, config);
                return formatResult(result);
            },
            {
                name: skill.id.replace(/-/g, "_"),
                description: skill.metadata.description,
                schema: defineSchema(skill.id)  // 根据技能定义 schema
            }
        );
    });
}
```

### 5.2 工具注册流程

```
系统启动
  │
  ▼
initializeTools()
  │
  ├─→ 加载内置工具（readLogsTool）
  │
  ├─→ loadSkillTools()
  │    │
  │    ├─→ loadSkills()
  │    │    └─→ 扫描 + 解析所有技能
  │    │
  │    └─→ 转换为 LangChain Tool
  │
  └─→ 合并工具列表
       │
       └─→ 注册到 LangGraph Graph
```

## 6. 性能优化

### 6.1 渐进式加载

**策略**：元数据优先，按需加载完整定义

```typescript
// 启动时：仅加载元数据（轻量）
const briefs = await loadSkillsMetadata();
// 读取 frontmatter，不读取完整内容

// 执行时：加载完整技能（按需）
const fullSkill = await loadFullSkill(skillId);
// 读取完整 SKILL.md 和脚本路径
```

**优势**：
- 减少启动时间
- 降低内存占用
- 减少 LLM 上下文消耗

### 6.2 缓存机制

```typescript
// 工具初始化时缓存
let tools: any[] = [readLogsTool];
let toolsInitialized = false;

async function initializeTools() {
    if (toolsInitialized) return;  // 避免重复初始化
    
    const skillTools = await loadSkillTools();
    tools = [readLogsTool, ...skillTools];
    toolsInitialized = true;
}
```

### 6.3 路径解析优化

```typescript
function getSkillsDirectory(): string {
    // 1. 环境变量（最高优先级）
    if (process.env.SKILLS_DIR && path.isAbsolute(process.env.SKILLS_DIR)) {
        return process.env.SKILLS_DIR;
    }
    
    // 2. 多路径尝试（兼容不同运行位置）
    const possiblePaths = [
        path.join(cwd, "../../skills"),  // 从 packages/agent-service
        path.join(cwd, "skills"),         // 从项目根目录
    ];
    
    for (const p of possiblePaths) {
        if (fs.existsSync(p)) return path.resolve(p);
    }
    
    // 3. 默认路径
    return path.resolve(cwd, "../../skills");
}
```

## 7. 扩展性设计

### 7.1 支持的扩展点

1. **新技能添加**：创建新目录即可，无需修改代码
2. **自定义 Schema**：在 `tools.ts` 中为特定技能定义参数 schema
3. **结果格式化**：在 `tools.ts` 中自定义结果处理逻辑
4. **执行钩子**：通过 `RunnableConfig` 传递回调和追踪

### 7.2 未来扩展方向

- **远程技能**：支持从 Git 仓库导入技能
- **技能市场**：技能分发和版本管理
- **权限系统**：细粒度的技能权限控制
- **热重载**：监控文件变化，动态重新加载
- **依赖管理**：技能间依赖关系处理
- **向量匹配**：使用嵌入向量提升技能匹配准确度

## 8. 配置说明

### 8.1 环境变量

```bash
# .env 文件

# 是否启用技能系统
SKILLS_ENABLED=true

# 技能目录路径（可选，支持绝对路径）
SKILLS_DIR=/absolute/path/to/skills
```

### 8.2 运行时配置

```typescript
// 在 loader.ts 中
const enabled = process.env.SKILLS_ENABLED !== "false";

if (!enabled) {
    logger.info("技能系统已禁用");
    return [];
}
```

## 9. 监控与日志

### 9.1 日志级别

- **DEBUG**：详细的执行流程（技能加载、参数传递）
- **INFO**：关键操作（技能初始化完成、执行开始/结束）
- **WARN**：异常但可处理（技能目录不存在、无效技能）
- **ERROR**：执行失败（解析错误、脚本执行失败）

### 9.2 关键日志点

```typescript
// 加载阶段
logger.info("开始加载技能", { skillsDir });
logger.debug("技能加载成功", { id, name, scriptPath });
logger.info("技能加载完成", { count });

// 执行阶段
logger.info("开始执行技能", { name, params });
logger.info("技能执行完成", { name, success });
logger.error("技能执行失败", { name, error, stack });
```

## 10. 相关文档

- [技能开发指南](./02-development-guide.md)
- [安全机制设计](./03-security.md)
- [最佳实践](./04-best-practices.md)
- [内置技能参考](./05-builtin-skills.md)

---

**维护者**: TraeWork Team  
**最后更新**: 2026-01-26
