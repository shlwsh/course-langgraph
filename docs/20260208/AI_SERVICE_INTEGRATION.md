# AI 服务集成文档

> 创建日期：2026-02-08  
> 版本：1.0  
> 状态：✅ 已完成

## 概述

本文档详细说明 Skill 可视化管理系统中 AI 服务的集成方案,包括架构设计、API 接口、使用方法和故障排查。

## 架构设计

### 双提供商支持

系统支持两种 AI 服务提供商,可根据环境变量自动选择：

1. **DashScope**（阿里云）
   - 优势：云端服务,无需本地部署,模型性能强
   - 适用场景：生产环境,需要高质量生成
   - 要求：需要 API Key

2. **Ollama**（本地部署）
   - 优势：本地运行,数据隐私,无网络依赖
   - 适用场景：开发环境,离线使用
   - 要求：需要本地安装 Ollama 和模型

### 服务架构

```
┌─────────────────┐
│   前端组件      │
│ - AIGenerateDialog │
│ - AIImprovePanel   │
└────────┬────────┘
         │ HTTP
         ▼
┌─────────────────┐
│   AI 路由       │
│ /api/ai/*       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   AI 服务层     │
│ AIService       │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
    ▼         ▼
┌────────┐ ┌────────┐
│DashScope│ │Ollama  │
└────────┘ └────────┘
```

## 配置说明

### 环境变量

```bash
# DashScope 配置（优先）
DASHSCOPE_API_KEY=your_api_key_here
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
DASHSCOPE_MODEL=deepseek-v3

# Ollama 配置（备选）
OLLAMA_BASE_URL=http://localhost:11434

# LLM 通用配置
LLM_TEMPERATURE=0.7
```

### 提供商选择逻辑

```typescript
// 自动选择提供商
const provider = process.env.DASHSCOPE_API_KEY ? 'dashscope' : 'ollama';
```

**规则**：
- 如果设置了 `DASHSCOPE_API_KEY`,使用 DashScope
- 否则使用 Ollama（默认）

### 推荐配置

**开发环境**：
```bash
# 使用 Ollama 本地模型
OLLAMA_BASE_URL=http://localhost:11434
# 不设置 DASHSCOPE_API_KEY
```

**生产环境**：
```bash
# 使用 DashScope 云服务
DASHSCOPE_API_KEY=sk-xxx
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
DASHSCOPE_MODEL=deepseek-v3
```

## API 接口

### 1. AI 生成 Skill

**端点**：`POST /api/ai/generate`

**请求体**：
```json
{
  "description": "创建一个计算两个数字之和的 Skill",
  "language": "zh",
  "examples": [
    {
      "input": { "a": 1, "b": 2 },
      "output": { "sum": 3 },
      "description": "计算 1 + 2"
    }
  ],
  "preferences": {
    "codeStyle": "functional",
    "errorHandling": "return-error",
    "includeLogging": true
  }
}
```

**响应**：
```json
{
  "status": "success",
  "data": {
    "metadata": {
      "name": "add-numbers",
      "description": "计算两个数字的和",
      "version": "1.0.0",
      "author": "AI Generator",
      "parameters": [
        {
          "name": "a",
          "type": "number",
          "description": "第一个数字",
          "required": true
        },
        {
          "name": "b",
          "type": "number",
          "description": "第二个数字",
          "required": true
        }
      ],
      "returns": "number"
    },
    "script": "export interface Params {\n  a: number;\n  b: number;\n}\n\nexport interface Result {\n  success: boolean;\n  data?: number;\n  error?: string;\n}\n\nexport async function execute(params: Params): Promise<Result> {\n  try {\n    // 参数验证\n    if (typeof params.a !== 'number' || typeof params.b !== 'number') {\n      return {\n        success: false,\n        error: '参数类型错误'\n      };\n    }\n    \n    // 计算和\n    const sum = params.a + params.b;\n    \n    return {\n      success: true,\n      data: sum\n    };\n  } catch (error: any) {\n    return {\n      success: false,\n      error: error.message\n    };\n  }\n}",
    "log": [
      {
        "step": "analyze_requirements",
        "timestamp": "2026-02-08T10:00:00.000Z",
        "details": "需求分析完成"
      },
      {
        "step": "generate_metadata",
        "timestamp": "2026-02-08T10:00:01.000Z",
        "details": "元数据生成完成"
      },
      {
        "step": "generate_script",
        "timestamp": "2026-02-08T10:00:02.000Z",
        "details": "脚本生成完成"
      }
    ],
    "confidence": 0.95,
    "duration": 2500
  }
}
```

### 2. AI 改进 Skill

**端点**：`POST /api/ai/improve`

**请求体**：
```json
{
  "skillId": "add-numbers",
  "currentCode": {
    "metadata": "---\nname: add-numbers\n...",
    "script": "export interface Params {...}"
  },
  "aspects": ["quality", "error-handling", "documentation"],
  "context": {
    "recentErrors": ["TypeError: Cannot read property 'a' of undefined"],
    "usageStats": {
      "executionCount": 100,
      "averageDuration": 50,
      "errorRate": 0.05
    }
  }
}
```

**响应**：
```json
{
  "status": "success",
  "data": {
    "suggestions": [
      {
        "id": "suggestion-1707379200000-0",
        "type": "error-handling",
        "priority": "high",
        "title": "增强参数验证",
        "description": "当前代码缺少对 params 对象本身的验证,可能导致 TypeError。建议添加参数存在性检查。",
        "changes": [
          {
            "file": "script",
            "oldCode": "if (typeof params.a !== 'number' || typeof params.b !== 'number') {",
            "newCode": "if (!params || typeof params.a !== 'number' || typeof params.b !== 'number') {",
            "lineRange": [12, 12]
          }
        ],
        "benefits": [
          "避免 TypeError 异常",
          "提高代码健壮性",
          "降低错误率"
        ],
        "risks": []
      },
      {
        "id": "suggestion-1707379200000-1",
        "type": "documentation",
        "priority": "medium",
        "title": "添加更详细的注释",
        "description": "建议为关键函数和复杂逻辑添加更详细的中文注释,提高代码可读性。",
        "changes": [],
        "benefits": [
          "提高代码可读性",
          "便于团队协作",
          "降低维护成本"
        ],
        "risks": []
      }
    ],
    "overallScore": {
      "quality": 85,
      "maintainability": 80,
      "performance": 90,
      "security": 95
    },
    "duration": 1800
  }
}
```

### 3. 检查 AI 服务状态

**端点**：`GET /api/ai/status`

**响应**：
```json
{
  "status": "success",
  "data": {
    "available": true,
    "config": {
      "provider": "dashscope",
      "baseUrl": "https://dashscope.aliyuncs.com/compatible-mode/v1",
      "model": "deepseek-v3",
      "temperature": 0.7
    }
  }
}
```

## 前端集成

### AI 生成对话框

**组件**：`AIGenerateDialog.vue`

**使用方法**：
```vue
<template>
  <AIGenerateDialog
    v-model="showDialog"
    @generated="handleGenerated"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue';
import AIGenerateDialog from '@/components/AIGenerateDialog.vue';

const showDialog = ref(false);

const handleGenerated = (result: any) => {
  console.log('生成结果:', result);
  // 处理生成的 Skill
};
</script>
```

**功能特性**：
- 描述输入（支持中英文）
- 示例输入（可选）
- 偏好设置（代码风格、错误处理、日志）
- 生成进度显示
- 结果预览
- 应用和重新生成按钮

### AI 完善面板

**组件**：`AIImprovePanel.vue`

**使用方法**：
```vue
<template>
  <AIImprovePanel
    :skill-id="currentSkillId"
    :current-code="currentCode"
    @suggestion-applied="handleSuggestionApplied"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue';
import AIImprovePanel from '@/components/AIImprovePanel.vue';

const currentSkillId = ref('add-numbers');
const currentCode = ref({
  metadata: '...',
  script: '...'
});

const handleSuggestionApplied = (suggestion: any) => {
  console.log('应用建议:', suggestion);
  // 更新代码
};
</script>
```

**功能特性**：
- 检查方面选择（质量、错误处理、性能、安全性、文档）
- 分析进度显示
- 整体评分展示
- 建议列表（按优先级分组）
- 代码变更对比
- 逐条应用建议

## 后端实现

### AI 服务类

**文件**：`packages/agent-service/src/services/ai-service.ts`

**核心方法**：

```typescript
export class AIService {
  /**
   * 生成 Skill
   */
  async generateSkill(request: GenerateSkillRequest): Promise<GenerateSkillResponse> {
    // 1. 需求分析
    const requirements = await this.analyzeRequirements(request);
    
    // 2. 生成元数据
    const metadata = await this.generateMetadata(requirements, request);
    
    // 3. 生成脚本
    const script = await this.generateScript(metadata, requirements, request);
    
    // 4. 计算置信度
    const confidence = this.calculateConfidence(metadata, script, duration);
    
    return { metadata, script, log, confidence };
  }

  /**
   * 改进 Skill
   */
  async improveSkill(request: ImproveSkillRequest): Promise<ImproveSkillResponse> {
    // 1. 分析代码质量
    const suggestions = await this.analyzeCode(request);
    
    // 2. 计算整体评分
    const overallScore = this.calculateOverallScore(suggestions);
    
    return { suggestions, overallScore };
  }

  /**
   * 调用 LLM API（统一接口）
   */
  private async callLLM(prompt: string): Promise<string> {
    if (this.config.provider === 'dashscope') {
      return await this.callDashScope(prompt);
    } else {
      return await this.callOllama(prompt);
    }
  }

  /**
   * 调用 DashScope API
   */
  private async callDashScope(prompt: string): Promise<string> {
    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [{ role: 'user', content: prompt }],
        temperature: this.config.temperature
      })
    });
    
    const data = await response.json();
    return data.choices[0].message.content;
  }

  /**
   * 调用 Ollama API
   */
  private async callOllama(prompt: string): Promise<string> {
    const response = await fetch(`${this.config.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.config.model,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        options: { temperature: this.config.temperature }
      })
    });
    
    const data = await response.json();
    return data.message.content;
  }

  /**
   * 检查服务可用性
   */
  async checkAvailability(): Promise<boolean> {
    try {
      if (this.config.provider === 'dashscope') {
        const response = await fetch(`${this.config.baseUrl}/models`, {
          headers: { 'Authorization': `Bearer ${this.config.apiKey}` }
        });
        return response.ok;
      } else {
        const response = await fetch(`${this.config.baseUrl}/api/tags`);
        return response.ok;
      }
    } catch (error) {
      return false;
    }
  }
}
```

### 错误处理和重试

**超时控制**：
- 默认超时：90 秒
- 超时后自动重试

**重试机制**：
- 最大重试次数：3 次
- 重试延迟：指数退避（2 秒、4 秒、8 秒）

**降级策略**：
- `cache`：返回缓存的结果
- `simple`：返回简单的默认结果
- `none`：抛出错误

```typescript
async function callAIServiceWithRetry<T>(
  serviceFn: () => Promise<T>,
  config: AIServiceConfig = DEFAULT_AI_CONFIG
): Promise<T> {
  let lastError: Error;
  
  for (let attempt = 0; attempt < config.maxRetries; attempt++) {
    try {
      const result = await Promise.race([
        serviceFn(),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('AI 服务超时')), config.timeout)
        )
      ]);
      return result;
    } catch (error: any) {
      lastError = error;
      if (attempt < config.maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, config.retryDelay * Math.pow(2, attempt)));
      }
    }
  }
  
  return handleAIServiceFallback<T>(config.fallbackStrategy, lastError!);
}
```

## 使用示例

### 示例 1：生成简单的 Skill

```bash
curl -X POST http://localhost:8910/api/ai/generate \
  -H "Content-Type: application/json" \
  -d '{
    "description": "创建一个将字符串转换为大写的 Skill",
    "language": "zh"
  }'
```

### 示例 2：生成带示例的 Skill

```bash
curl -X POST http://localhost:8910/api/ai/generate \
  -H "Content-Type: application/json" \
  -d '{
    "description": "创建一个计算数组平均值的 Skill",
    "language": "zh",
    "examples": [
      {
        "input": { "numbers": [1, 2, 3, 4, 5] },
        "output": { "average": 3 },
        "description": "计算 [1,2,3,4,5] 的平均值"
      }
    ],
    "preferences": {
      "codeStyle": "functional",
      "errorHandling": "return-error",
      "includeLogging": true
    }
  }'
```

### 示例 3：分析和改进 Skill

```bash
curl -X POST http://localhost:8910/api/ai/improve \
  -H "Content-Type: application/json" \
  -d '{
    "skillId": "calculate-average",
    "currentCode": {
      "metadata": "---\nname: calculate-average\n...",
      "script": "export interface Params {...}"
    },
    "aspects": ["quality", "error-handling", "performance"]
  }'
```

## 故障排查

### 问题 1：AI 服务不可用

**症状**：
- API 返回 503 错误
- 错误信息："AI 服务不可用"

**排查步骤**：

1. **检查 AI 服务状态**
```bash
curl http://localhost:8910/api/ai/status
```

2. **检查 DashScope 配置**（如果使用 DashScope）
```bash
# 检查环境变量
echo $DASHSCOPE_API_KEY
echo $DASHSCOPE_BASE_URL

# 测试 API 连接
curl -X GET https://dashscope.aliyuncs.com/compatible-mode/v1/models \
  -H "Authorization: Bearer $DASHSCOPE_API_KEY"
```

3. **检查 Ollama 服务**（如果使用 Ollama）
```bash
# 检查 Ollama 是否运行
curl http://localhost:11434/api/tags

# 检查模型是否已下载
ollama list

# 如果模型未下载,拉取模型
ollama pull qwen2.5-coder:7b
```

**解决方案**：
- DashScope：确保 API Key 正确且有效
- Ollama：确保服务运行且模型已下载

### 问题 2：生成超时

**症状**：
- API 返回 504 错误
- 错误信息："AI 服务响应超时"

**排查步骤**：

1. **检查网络连接**（DashScope）
```bash
ping dashscope.aliyuncs.com
```

2. **检查 Ollama 性能**（Ollama）
```bash
# 测试模型推理速度
ollama run qwen2.5-coder:7b "Hello"
```

**解决方案**：
- 增加超时时间（修改 `AI_SERVICE_TIMEOUT` 环境变量）
- 使用更快的模型
- 优化 Prompt 长度

### 问题 3：生成质量差

**症状**：
- 生成的代码语法错误
- 生成的代码不符合需求
- 置信度评分低

**排查步骤**：

1. **检查输入描述**
   - 描述是否清晰明确
   - 是否提供了足够的示例

2. **检查模型配置**
   - Temperature 是否合适（推荐 0.7）
   - 模型是否适合代码生成

**解决方案**：
- 提供更详细的描述和示例
- 调整 Temperature 参数
- 使用更强大的模型（如 deepseek-v3）

### 问题 4：API Key 无效

**症状**：
- API 返回 401 错误
- 错误信息："Unauthorized"

**排查步骤**：

1. **检查 API Key**
```bash
echo $DASHSCOPE_API_KEY
```

2. **验证 API Key**
```bash
curl -X GET https://dashscope.aliyuncs.com/compatible-mode/v1/models \
  -H "Authorization: Bearer $DASHSCOPE_API_KEY"
```

**解决方案**：
- 确保 API Key 正确
- 检查 API Key 是否过期
- 重新生成 API Key

## 性能优化

### 1. 缓存策略

**缓存生成结果**：
```typescript
// 缓存 AI 生成的结果
const cacheKey = `ai:generate:${hash(description)}`;
const cached = await cache.get(cacheKey);
if (cached) {
  return cached;
}

const result = await aiService.generateSkill(request);
await cache.set(cacheKey, result, 3600); // 缓存 1 小时
return result;
```

### 2. 批量处理

**批量分析多个 Skill**：
```typescript
// 并行分析多个 Skill
const results = await Promise.all(
  skillIds.map(id => aiService.improveSkill({ skillId: id, ... }))
);
```

### 3. 流式响应

**实时返回生成进度**（计划中）：
```typescript
// 使用 Server-Sent Events 流式返回
app.post('/api/ai/generate/stream', async (c) => {
  const stream = new ReadableStream({
    async start(controller) {
      // 发送进度更新
      controller.enqueue('data: {"step": "analyze_requirements"}\n\n');
      // ...
    }
  });
  
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream' }
  });
});
```

## 安全考虑

### 1. API Key 保护

- ✅ API Key 存储在环境变量中
- ✅ 不在日志中记录 API Key
- ✅ 不在前端暴露 API Key

### 2. 输入验证

- ✅ 验证描述长度（< 10000 字符）
- ✅ 验证示例数量（< 10 个）
- ✅ 验证 Skill ID 格式

### 3. 输出过滤

- ✅ 过滤生成代码中的敏感信息
- ✅ 验证生成代码的语法
- ✅ 限制生成代码的长度

### 4. 速率限制

**建议配置**：
```typescript
// 限制每个用户的请求频率
const rateLimiter = {
  windowMs: 60000, // 1 分钟
  max: 10 // 最多 10 次请求
};
```

## 监控和日志

### 1. 性能监控

**关键指标**：
- AI 服务响应时间
- 生成成功率
- 错误率
- 超时率

**监控代码**：
```typescript
// 记录 AI 服务调用
logger.info('[AI服务] 开始生成 Skill', {
  description: request.description.substring(0, 100),
  provider: this.config.provider
});

const startTime = Date.now();
const result = await this.generateSkill(request);
const duration = Date.now() - startTime;

logger.info('[AI服务] Skill 生成成功', {
  duration,
  confidence: result.confidence,
  provider: this.config.provider
});
```

### 2. 错误日志

**错误记录**：
```typescript
logger.error('[AI服务] Skill 生成失败', {
  error: error.message,
  stack: error.stack,
  provider: this.config.provider,
  request: {
    description: request.description.substring(0, 100)
  }
});
```

### 3. 审计日志

**记录 AI 使用**：
```typescript
// 记录 AI 功能使用
await db.insert('ai_usage_log', {
  user_id: userId,
  action: 'generate_skill',
  provider: this.config.provider,
  duration,
  success: true,
  timestamp: new Date()
});
```

## 最佳实践

### 1. 描述编写

**好的描述**：
```
创建一个 Skill,用于计算两个数字的和。
输入参数：
- a: 第一个数字（number）
- b: 第二个数字（number）
输出：两个数字的和（number）
```

**不好的描述**：
```
加法
```

### 2. 示例提供

**好的示例**：
```json
{
  "input": { "a": 1, "b": 2 },
  "output": { "sum": 3 },
  "description": "计算 1 + 2 = 3"
}
```

**不好的示例**：
```json
{
  "input": {},
  "output": {}
}
```

### 3. 偏好设置

**推荐配置**：
```json
{
  "codeStyle": "functional",
  "errorHandling": "return-error",
  "includeLogging": true
}
```

### 4. 结果验证

**生成后检查**：
1. 检查语法错误
2. 检查类型定义
3. 检查错误处理
4. 运行测试

## 相关文档

- [Skill 可视化管理系统 P1 完成报告](./SKILL_VISUAL_MANAGEMENT_P1_COMPLETE.md)
- [Workflow 设计器使用指南](./WORKFLOW_DESIGNER_GUIDE.md)
- [设计文档](./.kiro/specs/skill-visual-management/design.md)

## 总结

AI 服务集成为 Skill 可视化管理系统提供了强大的智能辅助功能,支持双提供商（DashScope 和 Ollama）,具有完善的错误处理和重试机制。通过合理配置和使用,可以大大提升 Skill 的开发效率和代码质量。

**关键特性**：
- ✅ 双提供商支持（DashScope + Ollama）
- ✅ 自动提供商选择
- ✅ 完善的错误处理和重试
- ✅ 超时控制和降级策略
- ✅ 详细的日志和监控

**使用建议**：
- 开发环境使用 Ollama（本地,免费）
- 生产环境使用 DashScope（云端,高质量）
- 提供详细的描述和示例
- 验证生成的代码质量

---

**文档维护者**：系统架构团队  
**最后更新**：2026-02-08  
**版本**：1.0
