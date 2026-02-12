---
name: skill-to-workflow-converter
description: 将普通 Skill 转换为支持工作流引擎的 Skill，先规范化内容再生成工作流定义
version: 2.0.0
author: AI System
tags:
  - converter
  - workflow
  - ai
  - normalization
parameters:
  - name: skillId
    type: string
    description: 要转换的 Skill ID
    required: true
  - name: skillMetadata
    type: string
    description: Skill 的 metadata 内容（YAML frontmatter）
    required: true
  - name: skillScript
    type: string
    description: Skill 的脚本内容（process.ts）
    required: true
  - name: language
    type: string
    description: 输出语言（zh/en）
    required: false
    default: zh
returns: object
---

# Skill 到工作流转换器

这个 Skill 使用 AI 将普通的 Skill 转换为支持工作流引擎定义规范的 Skill。

## 功能特性

1. **内容规范化**：先将 Skill 内容整理为标准格式
2. **智能分析**：分析规范化后的 Skill 逻辑结构
3. **工作流生成**：生成符合工作流 DSL 规范的 YAML 定义
4. **模式检测**：检测不支持的代码模式并给出警告
5. **多层容错**：三层容错机制确保始终能生成可用的工作流

## 转换流程（三步走）

### 第一步：规范化 Skill 内容

- 统一 metadata 格式（name、version、description、parameters 等）
- 规范 script 结构（process 函数、类型定义、注释）
- 简化冗余代码，保持核心功能不变
- 确保所有转换后的 Skill 格式统一

### 第二步：检测不支持的模式

- 文件系统操作
- 底层网络模块
- 子进程操作
- 复杂的异步模式
- 定时器操作
- 全局状态访问

### 第三步：转换为工作流

- 分析输入输出参数
- 识别处理步骤
- 生成工作流节点定义
- 构建节点间的连接关系
- 验证工作流的完整性

## 容错机制

### 三层容错保障

1. **正常转换**：使用规范化后的内容生成工作流
2. **重新梳理**：如果验证失败，从核心功能出发重新设计
3. **基本模板**：如果仍然失败，使用基本工作流模板

### 异常处理

- 捕获所有异常，不会导致转换失败
- 返回基本模板作为最终后备方案
- 提供详细的错误信息和建议

## 输出格式

返回包含以下字段的对象：

- `workflow`: 工作流 YAML 定义字符串
- `unsupportedPatterns`: 检测到的不支持模式列表
- `confidence`: 转换置信度（0-1）
- `suggestions`: 优化建议列表

## 使用示例

```typescript
const result = await executeSkill("skill-to-workflow-converter", {
  skillId: "my-skill",
  skillMetadata: "...",
  skillScript: "...",
  language: "zh",
});

console.log(result.workflow);
console.log(result.unsupportedPatterns);
console.log(result.suggestions);
```

## 技术亮点

1. **统一格式**：所有转换后的 Skill 都符合统一的工作流规范
2. **保持语义**：规范化过程保持原有功能和含义不变
3. **智能容错**：多层容错机制确保转换成功率
4. **详细日志**：完整的日志链路，方便问题追溯
5. **用户友好**：提供清晰的建议和错误信息

## 注意事项

- 转换过程需要调用 LLM 两次（规范化 + 转换），可能需要 10-30 秒
- 复杂的异步逻辑可能需要手动调整
- 建议在转换后进行测试验证
- 规范化过程会简化代码结构，但保持核心功能不变

## 版本历史

### v2.0.0

- 新增：Skill 内容规范化预处理步骤
- 改进：确保所有转换后的内容格式统一
- 优化：三层容错机制更加完善

### v1.0.0

- 初始版本：基本的 Skill 到工作流转换功能
