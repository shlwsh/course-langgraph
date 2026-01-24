# Skills 技能系统指南

## 概述

Skills 是一套可扩展的技能模块系统，允许在不修改核心代码的情况下为 Agent 添加新能力。

---

## 技能目录结构

```
skills/
├── example-skill/          # 示例技能
│   ├── SKILL.md           # 技能定义（必需）
│   ├── scripts/
│   │   └── process.ts     # 执行脚本
│   └── examples/
│       └── usage.md       # 使用示例
└── log-viewer/            # 日志查看技能
    ├── SKILL.md
    └── scripts/
        └── process.ts
└── db-departments/        # 部门管理技能
    ├── SKILL.md
    └── scripts/
        └── process.ts
```

---

## 创建新技能

### 步骤 1：创建目录
```bash
mkdir -p skills/my-skill/scripts
```

### 步骤 2：编写 SKILL.md
```yaml
---
name: "我的技能"
description: "技能功能描述"
version: "1.0.0"
---

## 功能说明
详细介绍技能的用途和使用方法。

## 参数说明
- `input`: 输入参数说明
```

### 步骤 3：实现脚本
```typescript
// scripts/process.ts
export interface SkillParams {
  input: string;
}

export async function execute(params: SkillParams) {
  // 实现逻辑
  return { success: true, result: "处理结果" };
}
```

### 步骤 4：重启服务
技能将自动加载。

---

## 内置技能

### 1. example-skill（示例技能）
演示技能系统的基本用法。

### 2. log-viewer（日志查看器）
读取项目日志文件的最后 N 条记录。

**触发方式**：
- "查看最近的日志"
- "显示最后 10 条日志"

### 3. db-departments（部门管理）
通过调用 Rust 编写的本地数据库工具管理组织架构信息。详细实现请参考 [Tools 外部工具库指南](./tools-guide.md)。

**核心功能**：
- 部门列表查询、详情获取
- 新增、修改和删除部门
- 数据库初始化

**触发方式**：
- "列出所有部门"
- "创建一个财务部"
- "修改部门 [ID] 的描述"

---

## 技能系统 API

### 加载器 (`loader.ts`)
```typescript
loadSkills(): Promise<Skill[]>
```

### 解析器 (`parser.ts`)
```typescript
parseSkillDefinition(path: string): ParsedSkill
```

### 执行器 (`executor.ts`)
```typescript
executeSkill(skill: Skill, params: any): Promise<ExecutionResult>
```

---

## 配置

在 `.env` 中配置：
```env
SKILLS_ENABLED=true
SKILLS_DIR=../../skills
```
