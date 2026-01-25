# Skill 系统：元数据优先加载设计方案

本文档描述了本项目中 Skill 系统的核心设计：**元数据优先加载 (Metadata-First Loading)**。

## 1. 背景与痛点
原本的 Skill 加载方式是在服务启动时一次性读取所有技能的 `SKILL.md` 全文，并将其直接注入到 Agent 的上下文。随着 Skill 数量增加，这种做法会导致：
- **Token 浪费**：模型需要处理大量可能并不相关的详细手册。
- **上下文污染**：过多无关细节会干扰模型对主要意图的判断。
- **性能瓶颈**：启动时的 I/O 和内存开销大。

## 2. 设计方案：元数据优先加载
借鉴 Claude Code 的设计理念，我们将加载过程分为三层：

### 第三层：目录扫描与元数据提取 (Startup)
- **动作**：仅读取 `SKILL.md` 的前置 YAML (frontmatter)。
- **产物**：包含 `id`, `name`, `description` 的简要列表。
- **优势**：单条技能开销从数千 token 降至百 token 以内。

### 第二层：语义匹配与路由 (Supervisor Decision)
- **动作**：将简要列表注入 `Supervisor` 提示词。
- **逻辑**：模型根据用户请求，通过文本语义匹配决定使用哪个技能。

### 第一层：按需全文加载 (Dynamic Disclosure)
- **动作**：若模型需要了解细节，调用 `get_skill_manual(skill_id)`。
- **产物**：注入该技能的完整正文内容。
- **优势**：仅为当前任务加载必需的深度指示。

## 3. 实现细节
- **Parser**：`parseSkillMetadata` 使用流式读取仅获取文件头部。
- **Loader**：提供 `loadSkillsMetadata()` 和 `loadFullSkill(id)` 接口。
- **Tool**：内置 `get_skill_manual` 系统助手工具。

## 4. 最佳实践
- **Description 是命门**：作者必须在 YAML 中提供高度精准、包含关键字的触发说明。
- **Use when 模式**：描述应包含典型的使用场景示例（例如：Use when working with PDF files...）。
