---
inclusion: always
---

# 项目开发规则

## 关键提示

### 提示内容

- 可以自动完成的，不要让用户手工来进行处理；
- 可以一次性完成的任务列表，不要自行分拆成多次让用户来选择的操作；
- 非必要不要总让用户来手工参与选择，尤其无效的选择；
- 评估真正有意义的人工介入，非无必要一定要自动化全部完成；
- 所有代码完成，一定要自动完善相应的日志记录功能，日志要尽可能详细，方便链路追溯；

## 语言规范

### 交互语言

- **必须使用中文**进行所有上下文交互
- 代码注释使用中文
- 提交信息使用中文
- 文档内容使用中文，正常的新生成的设计及说明文档要放到项目的docs目录下，以当前日期作为子文件夹来存储；

### 代码规范

- 变量名、函数名、类名使用英文（遵循编程规范）
- 注释和文档字符串使用中文
- 日志输出使用中文

## 文档生成规则

### 何时生成文档

**仅在以下情况生成文档**：

1. 用户明确要求生成文档
2. 实现了重要的新功能或架构变更
3. 修复了重大 bug 需要记录
4. API 接口发生变更需要更新文档
5. 数据库结构发生变化时一定要同步完善项目的数据库设计文档；

### 何时不生成文档

**以下情况不要生成文档**：

1. 简单的代码修改或 bug 修复
2. 配置文件的小调整
3. 代码重构但功能不变
4. 样式调整或 UI 微调
5. 依赖包更新
6. 临时性的调试或测试

### 文档类型限制

- **避免生成**：CHANGELOG、SUMMARY、COMPLETION_REPORT 等总结性文档
- **优先生成**：README、API 文档、使用指南等实用性文档
- **文档语言**：所有文档必须使用中文编写

## 工作流程

### 任务完成后

1. 确认代码修改正确
2. 运行必要的测试
3. **不要**自动生成总结文档
4. 简短口头总结完成的工作即可

### 代码提交

1. 使用中文编写提交信息
2. 提交信息格式：`类型: 简短描述`
   - 例如：`修复: 文档上传超时问题`
   - 例如：`新增: 批量处理进度显示`
   - 例如：`优化: 向量嵌入重试机制`

## 技术栈

### 运行时和包管理

- 使用 Bun 替代 Node.js
- 使用 `bun install` 替代 `npm install`
- 使用 `bun run` 替代 `npm run`

### 数据库

- PostgreSQL - 主数据库，相关数据连接信息包括用户及密码均可以直接从项目的配置文件中读取；
- LanceDB - 向量数据库
- 使用 `pg` 库连接 PostgreSQL,记着调用psql时一定要传递用户及密码；
- 新增数据库表名前缀默认为bun;
- 数据结构变更时，一定同步更新项目的数据库设计文档，并生成相应升级脚本，在系统服务启动时，可以自动同步，同步时要注意冥等性；

### AI 模型

- Ollama - 本地模型服务
- 嵌入模型：`qllama/bge-m3:f16`
- Reranker 模型：`qllama/bge-reranker-v2-m3:latest`
- 大语言生成模型，可按照配置文件来连接

### 前端

- Vue 3 + TypeScript
- Element Plus UI 组件库
- Vite 构建工具

## 代码风格

### TypeScript

- 使用严格模式
- 优先使用接口（interface）而非类型别名（type）
- 导出类型定义
- 使用 async/await 而非 Promise.then()

### 错误处理

- 使用 try-catch 捕获异常
- 记录详细的错误日志
- 向用户显示友好的错误信息
- 错误信息使用中文

### 日志规范

- 使用统一的日志服务
- 日志级别：debug、info、warn、error
- 日志内容使用中文
- 包含必要的上下文信息

## 性能优化

### 批量处理

- 大量数据处理时使用批量操作
- 合理设置批次大小（默认 10）
- 批次失败不影响其他批次

### 超时控制

- 所有异步操作设置超时
- 默认超时：60 秒
- Ollama 调用超时：90 秒
- 超时后自动重试

### 重试机制

- 失败操作自动重试
- 默认重试次数：3 次
- 使用指数退避延迟

## 测试规范

### 何时编写测试

- 用户明确要求时
- 核心业务逻辑
- 复杂的算法实现
- API 接口

### 何时不编写测试

- 简单的 CRUD 操作
- UI 组件（除非用户要求）
- 配置文件
- 临时性代码

## 注意事项

1. **保持简洁**：代码和文档都要简洁明了
2. **避免过度设计**：实现需求即可，不要过度抽象
3. **用户优先**：以用户需求为导向，不要自作主张
4. **中文优先**：所有面向用户的内容使用中文
5. **文档克制**：不要过度生成文档，保持项目整洁

## 示例

### 好的做法 ✅

```typescript
/**
 * 生成向量嵌入
 * @param texts 文本数组
 * @param options 配置选项
 * @returns 嵌入结果数组
 */
async embedBatch(texts: string[], options: EmbeddingOptions = {}): Promise<EmbeddingResult[]> {
    const logger = getKnowledgeLogger();
    logger.info('开始批量生成嵌入', { count: texts.length });

    try {
        // 实现逻辑...
    } catch (error: any) {
        logger.error('嵌入生成失败', { error: error.message });
        throw new Error(`嵌入生成失败: ${error.message}`);
    }
}
```

### 不好的做法 ❌

```typescript
// Generate embeddings
async embedBatch(texts: string[], options: EmbeddingOptions = {}): Promise<EmbeddingResult[]> {
    console.log('Generating embeddings...');

    try {
        // Implementation...
    } catch (error: any) {
        console.error('Failed to generate embeddings:', error);
        throw error;
    }
}
```

## 总结

遵循这些规则可以保持项目的一致性和整洁性，提高开发效率，减少不必要的文档维护负担。
