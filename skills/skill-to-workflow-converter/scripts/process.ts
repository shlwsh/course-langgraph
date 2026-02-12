/**
 * Skill 到工作流转换器
 *
 * 将普通 Skill 转换为支持工作流引擎的 Skill
 */

interface ConvertInput {
  skillId: string;
  skillMetadata: string;
  skillScript: string;
  language?: "zh" | "en";
}

interface ConvertOutput {
  workflow: string;
  unsupportedPatterns: string[];
  confidence: number;
  suggestions: string[];
}

/**
 * 检测不支持的代码模式
 */
function detectUnsupportedPatterns(script: string): string[] {
  const patterns: string[] = [];

  // 检测文件系统操作
  if (/fs\.|readFile|writeFile|mkdir|rmdir/.test(script)) {
    patterns.push("文件系统操作（fs 模块）");
  }

  // 检测网络请求（除了标准的 fetch/axios）
  if (/require\(['"]http['"]\)|require\(['"]https['"]\)/.test(script)) {
    patterns.push("底层网络模块（http/https）");
  }

  // 检测进程操作
  if (/child_process|exec|spawn|fork/.test(script)) {
    patterns.push("子进程操作");
  }

  // 检测复杂的异步模式
  if (/Promise\.race|Promise\.allSettled/.test(script)) {
    patterns.push("复杂的 Promise 组合模式");
  }

  // 检测定时器
  if (/setInterval|setTimeout/.test(script)) {
    patterns.push("定时器操作");
  }

  // 检测全局状态
  if (/global\.|process\.env/.test(script)) {
    patterns.push("全局状态访问");
  }

  return patterns;
}

/**
 * 生成规范化提示词（第一步：规范化 Skill）
 */
function generateNormalizationPrompt(
  metadata: string,
  script: string,
  language: "zh" | "en",
): string {
  const promptTemplate =
    language === "zh"
      ? `
你是一个专业的 Skill 规范化专家。请将以下 Skill 内容整理为符合标准规范的格式。

## 当前 Skill Metadata
\`\`\`yaml
${metadata}
\`\`\`

## 当前 Skill Script
\`\`\`typescript
${script}
\`\`\`

## 规范化要求

请按照以下标准格式整理 Skill：

### 1. Metadata 规范

\`\`\`yaml
name: skill-name
version: "1.0.0"
description: 简短描述（一句话说明功能）
author: 作者名称
tags:
  - 标签1
  - 标签2
parameters:
  - name: 参数名
    type: string | number | boolean | object | array
    description: 参数描述
    required: true | false
    default: 默认值（可选）
returnType: string | number | boolean | object | array
returnDescription: 返回值描述
\`\`\`

### 2. Script 规范

\`\`\`typescript
/**
 * Skill 主处理函数
 * @param input 输入参数对象
 * @returns 处理结果
 */
export async function process(input: InputType): Promise<OutputType> {
  // 1. 参数验证
  // 2. 核心处理逻辑
  // 3. 返回结果
}

// 类型定义
interface InputType {
  // 输入参数类型定义
}

interface OutputType {
  // 输出结果类型定义
}
\`\`\`

## 规范化原则

1. **保持功能不变**：不改变 Skill 的核心功能和逻辑
2. **统一格式**：使用标准的 metadata 字段和 script 结构
3. **清晰命名**：使用有意义的变量名和函数名
4. **完整类型**：为所有参数和返回值定义类型
5. **添加注释**：为关键逻辑添加中文注释
6. **简化代码**：移除冗余代码，保持简洁

## 输出格式

请分别输出规范化后的 Metadata 和 Script，使用以下格式：

### Normalized Metadata
\`\`\`yaml
[规范化后的 metadata]
\`\`\`

### Normalized Script
\`\`\`typescript
[规范化后的 script]
\`\`\`

开始规范化：
`
      : `
You are a professional Skill normalization expert. Please organize the following Skill content into a standard format.

## Current Skill Metadata
\`\`\`yaml
${metadata}
\`\`\`

## Current Skill Script
\`\`\`typescript
${script}
\`\`\`

## Normalization Requirements

Please organize the Skill according to the following standard format:

### 1. Metadata Standard

\`\`\`yaml
name: skill-name
version: "1.0.0"
description: Brief description (one sentence explaining functionality)
author: Author name
tags:
  - tag1
  - tag2
parameters:
  - name: paramName
    type: string | number | boolean | object | array
    description: Parameter description
    required: true | false
    default: Default value (optional)
returnType: string | number | boolean | object | array
returnDescription: Return value description
\`\`\`

### 2. Script Standard

\`\`\`typescript
/**
 * Skill main processing function
 * @param input Input parameter object
 * @returns Processing result
 */
export async function process(input: InputType): Promise<OutputType> {
  // 1. Parameter validation
  // 2. Core processing logic
  // 3. Return result
}

// Type definitions
interface InputType {
  // Input parameter type definition
}

interface OutputType {
  // Output result type definition
}
\`\`\`

## Normalization Principles

1. **Keep functionality unchanged**: Do not change the core functionality and logic of the Skill
2. **Unified format**: Use standard metadata fields and script structure
3. **Clear naming**: Use meaningful variable and function names
4. **Complete types**: Define types for all parameters and return values
5. **Add comments**: Add comments for key logic
6. **Simplify code**: Remove redundant code, keep it concise

## Output Format

Please output the normalized Metadata and Script separately using the following format:

### Normalized Metadata
\`\`\`yaml
[normalized metadata]
\`\`\`

### Normalized Script
\`\`\`typescript
[normalized script]
\`\`\`

Start normalization:
`;

  return promptTemplate;
}

/**
 * 从 LLM 响应中提取规范化的 Metadata 和 Script
 */
function extractNormalizedContent(response: string): {
  metadata: string;
  script: string;
} {
  // 提取 Normalized Metadata
  const metadataMatch = response.match(
    /### Normalized Metadata\s*\n```yaml\n([\s\S]*?)\n```/,
  );
  let metadata = "";
  if (metadataMatch) {
    metadata = metadataMatch[1].trim();
  } else {
    // 尝试其他格式
    const altMatch = response.match(/```yaml\n([\s\S]*?)\n```/);
    if (altMatch) {
      metadata = altMatch[1].trim();
    }
  }

  // 提取 Normalized Script
  const scriptMatch = response.match(
    /### Normalized Script\s*\n```typescript\n([\s\S]*?)\n```/,
  );
  let script = "";
  if (scriptMatch) {
    script = scriptMatch[1].trim();
  } else {
    // 尝试其他格式
    const altMatch = response.match(/```typescript\n([\s\S]*?)\n```/);
    if (altMatch) {
      script = altMatch[1].trim();
    }
  }

  return { metadata, script };
}

/**
 * 生成转换提示词
 */
function generateConversionPrompt(
  metadata: string,
  script: string,
  language: "zh" | "en",
): string {
  const promptTemplate =
    language === "zh"
      ? `
你是一个专业的工作流设计专家。请将以下 Skill 转换为工作流 DSL 格式。

## Skill Metadata
\`\`\`yaml
${metadata}
\`\`\`

## Skill Script
\`\`\`typescript
${script}
\`\`\`

## 转换要求

1. **分析输入输出**：从 metadata 中提取参数定义，从 script 中分析返回值
2. **识别处理步骤**：将脚本逻辑分解为独立的处理节点
3. **生成工作流定义**：使用以下 DSL 格式

### 工作流 DSL 格式

\`\`\`yaml
nodes:
  - id: input_1
    type: input
    label: 输入
    config:
      parameters:
        - name: 参数名
          type: 类型
          description: 描述
          required: true
    outputs:
      - id: out
        name: 输出
        type: object

  - id: process_1
    type: api
    label: API 调用
    config:
      url: "{{input_1.out.url}}"
      method: GET
      headers: {}
    inputs:
      - id: in
        name: 输入
        type: object
    outputs:
      - id: out
        name: 输出
        type: object

  - id: output_1
    type: output
    label: 输出
    config:
      returnType: object
      returnDescription: 执行结果
    inputs:
      - id: in
        name: 输入
        type: any

edges:
  - id: edge_1
    source: input_1
    target: process_1
    sourceHandle: out
    targetHandle: in
    type: data

  - id: edge_2
    source: process_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: data
\`\`\`

### 节点类型说明

- **input**: 输入节点，定义工作流的输入参数
- **output**: 输出节点，定义工作流的返回结果
- **api**: API 调用节点，发起 HTTP 请求
- **transform**: 数据转换节点，使用表达式处理数据
- **condition**: 条件判断节点，根据条件分支
- **loop**: 循环节点，遍历数组
- **parallel**: 并行执行节点，同时执行多个任务

## 输出要求

只输出工作流 YAML 定义，不要包含其他说明文字。确保：

1. 每个节点都有唯一的 id
2. 所有的连接都是有效的（source 和 target 存在）
3. 输入节点的参数与原 Skill 的参数一致
4. 输出节点的返回类型与原 Skill 的返回类型一致
5. 保持原有的处理逻辑顺序

开始转换：
`
      : `
You are a professional workflow design expert. Please convert the following Skill to workflow DSL format.

## Skill Metadata
\`\`\`yaml
${metadata}
\`\`\`

## Skill Script
\`\`\`typescript
${script}
\`\`\`

## Conversion Requirements

1. **Analyze I/O**: Extract parameter definitions from metadata, analyze return values from script
2. **Identify Steps**: Break down script logic into independent processing nodes
3. **Generate Workflow**: Use the following DSL format

### Workflow DSL Format

\`\`\`yaml
version: "1.0"
source: workflow
variables: {}
nodes:
  - id: input_1
    type: input
    label: Input
    position:
      x: 100
      y: 100
    config:
      parameters:
        - name: paramName
          type: type
          description: description
          required: true
    outputs:
      - id: out
        name: Output
        type: object

  - id: process_1
    type: api
    label: API Call
    position:
      x: 100
      y: 250
    config:
      url: "{{input_1.out.url}}"
      method: GET
      headers: {}
    inputs:
      - id: in
        name: Input
        type: object
    outputs:
      - id: out
        name: Output
        type: object

  - id: output_1
    type: output
    label: Output
    position:
      x: 100
      y: 400
    config:
      returnType: object
      returnDescription: Result
    inputs:
      - id: in
        name: Input
        type: any

edges:
  - id: edge_1
    source: input_1
    target: process_1
    sourceHandle: out
    targetHandle: in
    type: data

  - id: edge_2
    source: process_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: data
\`\`\`

### Node Types

- **input**: Input node, defines workflow input parameters
- **output**: Output node, defines workflow return result
- **api**: API call node, makes HTTP requests
- **transform**: Data transformation node, processes data with expressions
- **condition**: Condition node, branches based on conditions
- **loop**: Loop node, iterates over arrays
- **parallel**: Parallel execution node, executes multiple tasks simultaneously

## Output Requirements

Output only the workflow YAML definition, no other explanatory text. Ensure:

1. Include version: "1.0" field
2. Include source: workflow field
3. Include variables: {} field (can be empty)
4. Each node must have position field with x and y coordinates
5. Each node has a unique id
6. All connections are valid (source and target exist)
7. Input node parameters match original Skill parameters
8. Output node return type matches original Skill return type
9. Maintain original processing logic order

Start conversion:
`;

  return promptTemplate;
}

/**
 * 从 LLM 响应中提取 YAML
 */
function extractYAMLFromResponse(response: string): string {
  // 尝试提取 ```yaml 代码块
  const yamlMatch = response.match(/```yaml\n([\s\S]*?)\n```/);
  if (yamlMatch) {
    return yamlMatch[1].trim();
  }

  // 尝试提取 ``` 代码块
  const codeMatch = response.match(/```\n([\s\S]*?)\n```/);
  if (codeMatch) {
    return codeMatch[1].trim();
  }

  // 如果没有代码块，尝试查找 nodes: 开头的内容
  const nodesMatch = response.match(/nodes:\s*\n([\s\S]*)/);
  if (nodesMatch) {
    return "nodes:\n" + nodesMatch[1].trim();
  }

  // 返回原始响应
  return response.trim();
}

/**
 * 验证工作流 YAML 是否有效
 */
function validateWorkflow(workflow: string): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  // 检查是否包含 version 字段
  if (!workflow.includes("version:")) {
    errors.push("缺少 version 字段");
  }

  // 检查是否包含 source 字段
  if (!workflow.includes("source:")) {
    errors.push("缺少 source 字段");
  }

  // 检查是否包含 nodes 字段
  if (!workflow.includes("nodes:")) {
    errors.push("缺少 nodes 字段");
  }

  // 检查是否包含 edges 字段
  if (!workflow.includes("edges:")) {
    errors.push("缺少 edges 字段");
  }

  // 检查节点数量
  const nodeCount = (workflow.match(/- id:/g) || []).length;
  if (nodeCount < 2) {
    errors.push("节点数量不足（至少需要输入和输出节点）");
  }

  // 检查是否有输入节点
  if (!workflow.includes("type: input")) {
    errors.push("缺少输入节点");
  }

  // 检查是否有输出节点
  if (!workflow.includes("type: output")) {
    errors.push("缺少输出节点");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 生成重新梳理的提示词（容错机制）
 */
function generateRestructurePrompt(
  metadata: string,
  script: string,
  language: "zh" | "en",
  previousError: string,
): string {
  const promptTemplate =
    language === "zh"
      ? `
你是一个专业的工作流设计专家。之前的转换尝试失败了，现在需要你重新梳理这个 Skill 的内容。

## 之前的错误
${previousError}

## Skill Metadata
\`\`\`yaml
${metadata}
\`\`\`

## Skill Script
\`\`\`typescript
${script}
\`\`\`

## 重新梳理要求

请忽略原有的代码结构，从 Skill 的**核心功能和目的**出发，重新设计一个符合工作流规范的实现方案。

### 分析步骤

1. **理解 Skill 的核心目的**：这个 Skill 要解决什么问题？
2. **识别输入和输出**：需要什么输入？产生什么输出？
3. **简化处理流程**：将复杂逻辑简化为基本的处理步骤
4. **映射到工作流节点**：使用标准的工作流节点类型实现

### 工作流节点类型

- **input**: 输入节点（必需）
- **output**: 输出节点（必需）
- **api**: API 调用（用于 HTTP 请求）
- **transform**: 数据转换（用于数据处理、格式化）
- **condition**: 条件判断（用于分支逻辑）
- **loop**: 循环处理（用于数组遍历）

### 输出格式

必须严格按照以下格式输出，不要添加任何额外的说明文字：

\`\`\`yaml
nodes:
  - id: input_1
    type: input
    label: 输入
    config:
      parameters:
        - name: 参数名
          type: string
          description: 参数描述
          required: true
    outputs:
      - id: out
        name: 输出
        type: object

  - id: transform_1
    type: transform
    label: 数据处理
    config:
      expression: "{{input_1.out}}"
    inputs:
      - id: in
        name: 输入
        type: object
    outputs:
      - id: out
        name: 输出
        type: object

  - id: output_1
    type: output
    label: 输出
    config:
      returnType: object
      returnDescription: 处理结果
    inputs:
      - id: in
        name: 输入
        type: any

edges:
  - id: edge_1
    source: input_1
    target: transform_1
    sourceHandle: out
    targetHandle: in
    type: data

  - id: edge_2
    source: transform_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: data
\`\`\`

## 关键要求

1. 保持 Skill 的原始功能和含义不变
2. 使用最简单的节点组合实现功能
3. 确保每个节点都有唯一的 id
4. 确保所有连接都是有效的
5. 只输出 YAML，不要包含其他文字

开始重新梳理：
`
      : `
You are a professional workflow design expert. The previous conversion attempt failed, now you need to restructure this Skill's content.

## Previous Error
${previousError}

## Skill Metadata
\`\`\`yaml
${metadata}
\`\`\`

## Skill Script
\`\`\`typescript
${script}
\`\`\`

## Restructure Requirements

Please ignore the original code structure and redesign an implementation that conforms to workflow specifications based on the **core functionality and purpose** of the Skill.

### Analysis Steps

1. **Understand Core Purpose**: What problem does this Skill solve?
2. **Identify I/O**: What inputs are needed? What outputs are produced?
3. **Simplify Process**: Break down complex logic into basic processing steps
4. **Map to Workflow Nodes**: Implement using standard workflow node types

### Workflow Node Types

- **input**: Input node (required)
- **output**: Output node (required)
- **api**: API call (for HTTP requests)
- **transform**: Data transformation (for data processing, formatting)
- **condition**: Conditional branching (for branch logic)
- **loop**: Loop processing (for array iteration)

### Output Format

Must strictly follow this format, do not add any additional explanatory text:

\`\`\`yaml
nodes:
  - id: input_1
    type: input
    label: Input
    config:
      parameters:
        - name: paramName
          type: string
          description: parameter description
          required: true
    outputs:
      - id: out
        name: Output
        type: object

  - id: transform_1
    type: transform
    label: Data Processing
    config:
      expression: "{{input_1.out}}"
    inputs:
      - id: in
        name: Input
        type: object
    outputs:
      - id: out
        name: Output
        type: object

  - id: output_1
    type: output
    label: Output
    config:
      returnType: object
      returnDescription: Processing result
    inputs:
      - id: in
        name: Input
        type: any

edges:
  - id: edge_1
    source: input_1
    target: transform_1
    sourceHandle: out
    targetHandle: in
    type: data

  - id: edge_2
    source: transform_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: data
\`\`\`

## Key Requirements

1. Keep the original functionality and meaning of the Skill unchanged
2. Use the simplest node combination to implement functionality
3. Ensure each node has a unique id
4. Ensure all connections are valid
5. Output only YAML, no other text

Start restructuring:
`;

  return promptTemplate;
}

/**
 * 调用 LLM 进行转换
 */
async function callLLM(prompt: string): Promise<string> {
  const env = globalThis.process?.env || {};
  const dashscopeApiKey = env.DASHSCOPE_API_KEY;
  const dashscopeBaseUrl =
    env.DASHSCOPE_BASE_URL ||
    "https://dashscope.aliyuncs.com/compatible-mode/v1";
  const dashscopeModel = env.DASHSCOPE_MODEL || "deepseek-v3";

  if (!dashscopeApiKey) {
    throw new Error("DASHSCOPE_API_KEY 未配置");
  }

  const response = await fetch(`${dashscopeBaseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${dashscopeApiKey}`,
    },
    body: JSON.stringify({
      model: dashscopeModel,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 4000,
    }),
    signal: AbortSignal.timeout(30000), // 30秒超时
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LLM 调用失败: ${response.statusText} - ${errorText}`);
  }

  const result = await response.json();
  return result.choices[0].message.content;
}

/**
 * 计算转换置信度
 */
function calculateConfidence(
  workflow: string,
  unsupportedPatterns: string[],
): number {
  let confidence = 1.0;

  // 每个不支持的模式降低 0.1
  confidence -= unsupportedPatterns.length * 0.1;

  // 工作流节点数量影响
  const nodeCount = (workflow.match(/- id:/g) || []).length;
  if (nodeCount < 2) {
    confidence -= 0.2; // 节点太少
  } else if (nodeCount > 20) {
    confidence -= 0.1; // 节点太多，可能过于复杂
  }

  // 确保在 0-1 范围内
  return Math.max(0, Math.min(1, confidence));
}

/**
 * 生成优化建议
 */
function generateSuggestions(
  unsupportedPatterns: string[],
  workflow: string,
): string[] {
  const suggestions: string[] = [];

  if (unsupportedPatterns.length > 0) {
    suggestions.push(
      `检测到 ${unsupportedPatterns.length} 个不支持的模式，建议手动审查和调整`,
    );
  }

  const nodeCount = (workflow.match(/- id:/g) || []).length;
  if (nodeCount > 15) {
    suggestions.push("工作流节点较多，建议考虑拆分为多个子工作流");
  }

  if (!/type: condition/.test(workflow)) {
    suggestions.push("未检测到条件判断节点，如有分支逻辑请手动添加");
  }

  if (!/type: loop/.test(workflow)) {
    suggestions.push("未检测到循环节点，如有遍历逻辑请手动添加");
  }

  suggestions.push("建议在工作流模式下测试验证转换结果");
  suggestions.push("可以根据实际需求调整节点配置和连接关系");

  return suggestions;
}

/**
 * 主处理函数
 */
export async function process(input: ConvertInput): Promise<ConvertOutput> {
  console.log("[Skill转换器] 开始转换", {
    skillId: input.skillId,
    language: input.language || "zh",
  });

  try {
    // ========== 第一步：规范化 Skill ==========
    console.log("[Skill转换器] 步骤 1/3: 规范化 Skill 内容");

    const normalizationPrompt = generateNormalizationPrompt(
      input.skillMetadata,
      input.skillScript,
      input.language || "zh",
    );

    let normalizationResponse = await callLLM(normalizationPrompt);
    let normalizedContent = extractNormalizedContent(normalizationResponse);

    // 验证规范化结果
    if (!normalizedContent.metadata || !normalizedContent.script) {
      console.warn("[Skill转换器] 规范化结果不完整，使用原始内容");
      normalizedContent = {
        metadata: input.skillMetadata,
        script: input.skillScript,
      };
    } else {
      console.log("[Skill转换器] Skill 规范化完成", {
        metadataLength: normalizedContent.metadata.length,
        scriptLength: normalizedContent.script.length,
      });
    }

    // ========== 第二步：检测不支持的模式 ==========
    console.log("[Skill转换器] 步骤 2/3: 检测不支持的模式");

    const unsupportedPatterns = detectUnsupportedPatterns(
      normalizedContent.script,
    );
    console.log("[Skill转换器] 检测到不支持的模式", {
      count: unsupportedPatterns.length,
      patterns: unsupportedPatterns,
    });

    // ========== 第三步：转换为工作流 ==========
    console.log("[Skill转换器] 步骤 3/3: 转换为工作流");

    // 生成转换提示词（使用规范化后的内容）
    const prompt = generateConversionPrompt(
      normalizedContent.metadata,
      normalizedContent.script,
      input.language || "zh",
    );

    // 调用 LLM 进行转换
    console.log("[Skill转换器] 调用 LLM 进行工作流转换");
    let llmResponse = await callLLM(prompt);

    // 提取工作流 YAML
    let workflow = extractYAMLFromResponse(llmResponse);

    // 验证工作流
    let validation = validateWorkflow(workflow);

    // 容错机制：如果验证失败，尝试重新梳理
    if (!validation.valid) {
      console.log("[Skill转换器] 工作流验证失败，启动容错机制", {
        errors: validation.errors,
      });

      const errorMessage = validation.errors.join("; ");

      // 生成重新梳理的提示词（使用规范化后的内容）
      const restructurePrompt = generateRestructurePrompt(
        normalizedContent.metadata,
        normalizedContent.script,
        input.language || "zh",
        errorMessage,
      );

      console.log("[Skill转换器] 尝试重新梳理 Skill 内容");

      // 重新调用 LLM
      llmResponse = await callLLM(restructurePrompt);
      workflow = extractYAMLFromResponse(llmResponse);

      // 再次验证
      validation = validateWorkflow(workflow);

      if (!validation.valid) {
        console.warn("[Skill转换器] 重新梳理后仍然验证失败", {
          errors: validation.errors,
        });

        // 生成一个最基本的工作流模板（使用规范化后的 metadata）
        console.log("[Skill转换器] 使用基本模板作为后备方案");
        workflow = generateBasicWorkflowTemplate(normalizedContent.metadata);
      } else {
        console.log("[Skill转换器] 重新梳理成功");
      }
    }

    console.log("[Skill转换器] 工作流生成完成", {
      workflowLength: workflow.length,
      nodeCount: (workflow.match(/- id:/g) || []).length,
      validationPassed: validation.valid,
    });

    // 计算置信度
    const confidence = calculateConfidence(workflow, unsupportedPatterns);

    // 生成建议
    const suggestions = generateSuggestions(unsupportedPatterns, workflow);

    // 如果使用了容错机制，添加额外建议
    if (!validation.valid) {
      suggestions.unshift(
        "使用了容错机制重新梳理内容，建议仔细检查生成的工作流是否符合预期",
      );
    }

    // 添加规范化说明
    if (
      normalizedContent.metadata !== input.skillMetadata ||
      normalizedContent.script !== input.skillScript
    ) {
      suggestions.unshift("已对 Skill 内容进行规范化处理，确保符合标准格式");
    }

    console.log("[Skill转换器] 转换完成", {
      confidence,
      suggestionsCount: suggestions.length,
    });

    return {
      workflow,
      unsupportedPatterns,
      confidence,
      suggestions,
    };
  } catch (error: any) {
    console.error("[Skill转换器] 转换失败", {
      error: error.message,
      stack: error.stack,
    });

    // 最后的容错：返回基本模板
    console.log("[Skill转换器] 使用基本模板作为最终后备方案");
    const workflow = generateBasicWorkflowTemplate(input.skillMetadata);

    return {
      workflow,
      unsupportedPatterns: ["转换过程出现异常"],
      confidence: 0.3,
      suggestions: [
        "转换过程出现异常，已生成基本工作流模板",
        "请根据原 Skill 的功能手动调整工作流定义",
        `错误信息: ${error.message}`,
      ],
    };
  }
}

/**
 * 生成基本工作流模板（后备方案）
 */
function generateBasicWorkflowTemplate(metadata: string): string {
  // 尝试从 metadata 中提取参数信息
  const paramMatch = metadata.match(/parameters:\s*\n([\s\S]*?)(?:\n\w+:|$)/);
  let parametersYaml = `        - name: input
          type: string
          description: 输入参数
          required: true`;

  if (paramMatch) {
    // 保留原有的参数定义
    parametersYaml = paramMatch[1]
      .split("\n")
      .map((line) => "      " + line)
      .join("\n");
  }

  return `version: "1.0"
source: workflow
variables: {}
nodes:
  - id: input_1
    type: input
    label: 输入
    position:
      x: 100
      y: 100
    config:
      parameters:
${parametersYaml}
    outputs:
      - id: out
        name: 输出
        type: object

  - id: transform_1
    type: transform
    label: 数据处理
    position:
      x: 100
      y: 250
    config:
      operation: custom
      expression: "{{input_1.out}}"
      description: 请根据实际需求配置数据处理逻辑
    inputs:
      - id: in
        name: 输入
        type: object
    outputs:
      - id: out
        name: 输出
        type: object

  - id: output_1
    type: output
    label: 输出
    position:
      x: 100
      y: 400
    config:
      returnType: object
      returnDescription: 处理结果
    inputs:
      - id: in
        name: 输入
        type: any

edges:
  - id: edge_1
    source: input_1
    target: transform_1
    sourceHandle: out
    targetHandle: in
    type: data

  - id: edge_2
    source: transform_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: data`;
}

/**
 * 执行函数（兼容 Skill 执行器）
 */
export async function execute(input: ConvertInput): Promise<ConvertOutput> {
  return process(input);
}
