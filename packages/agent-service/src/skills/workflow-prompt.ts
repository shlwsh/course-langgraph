/**
 * 工作流 DSL 转换的 LLM Prompt 模板
 * 
 * 本模块提供将自由格式的 Skill 代码转换为标准工作流 DSL 的 Prompt 模板
 */

import type { SkillMetadata } from './parser';

/**
 * DSL 规范摘要（用于 Prompt）
 */
const DSL_SPEC_SUMMARY = `
# 工作流 DSL 规范

工作流 DSL 是嵌入在 SKILL.md 的 YAML frontmatter 中的结构化工作流定义。

## 基本结构

\`\`\`yaml
workflow:
  version: "1.0"
  source: "text"  # text | workflow | imported
  variables:      # 可选：全局变量
    apiKey: "\${env.API_KEY}"
  nodes:
    - id: "input"
      type: "input"
      label: "输入参数"
      position: { x: 100, y: 100 }
      config:
        parameters:
          - name: "query"
            type: "string"
            required: true
    - id: "api_call"
      type: "api"
      label: "API 调用"
      position: { x: 300, y: 100 }
      config:
        url: "https://api.example.com/search"
        method: "GET"
        params: { q: "\${input.query}" }
    - id: "output"
      type: "output"
      label: "输出结果"
      position: { x: 500, y: 100 }
      config:
        result: "\${api_call.data}"
  edges:
    - id: "e1"
      source: "input"
      target: "api_call"
    - id: "e2"
      source: "api_call"
      target: "output"
\`\`\`

## 节点类型

1. **input**: 输入节点（必须有且仅有一个）
   - config.parameters: 参数定义数组

2. **output**: 输出节点（必须有且仅有一个）
   - config.result: 输出表达式

3. **api**: API 调用节点
   - config.url: API 地址
   - config.method: HTTP 方法（GET/POST/PUT/DELETE）
   - config.headers: 请求头（可选）
   - config.params: 查询参数（可选）
   - config.body: 请求体（可选）

4. **condition**: 条件判断节点
   - config.expression: 条件表达式
   - 输出两条边：一条 label="true"，一条 label="false"

5. **transform**: 数据转换节点
   - config.operation: 操作类型（map/filter/reduce/custom）
   - config.expression: 转换表达式

6. **loop**: 循环节点
   - config.items: 循环数组表达式
   - config.itemVar: 循环变量名

7. **parallel**: 并行执行节点
   - config.branches: 并行分支数组

## 变量引用

- 全局变量: \${variableName}
- 输入参数: \${input.paramName}
- 节点输出: \${nodeId.field}
- 环境变量: \${env.VAR_NAME}
`;

/**
 * 节点映射规则
 */
const NODE_MAPPING_RULES = `
# 代码到节点的映射规则

## 识别模式

1. **fetch/axios 调用** → api 节点
   - 提取 URL、method、headers、body
   - 识别查询参数

2. **if/else 语句** → condition 节点
   - 提取条件表达式
   - 创建 true/false 两条分支边

3. **数组方法** → transform 节点
   - .map() → operation: "map"
   - .filter() → operation: "filter"
   - .reduce() → operation: "reduce"

4. **for/while 循环** → loop 节点
   - 提取循环数组和循环变量

5. **Promise.all** → parallel 节点
   - 识别并行执行的任务

6. **函数参数** → input 节点
   - 从 execute 函数签名提取参数

7. **return 语句** → output 节点
   - 提取返回值表达式

## 不支持的模式

- 递归函数
- 类定义
- 生成器函数
- eval/Function 动态代码
- 复杂的异步控制流
`;

/**
 * Few-shot 示例
 */
const FEW_SHOT_EXAMPLES = `
# 转换示例

## 示例 1: 简单 API 调用

### 输入代码
\`\`\`typescript
export async function execute(params: { query: string }) {
  const response = await fetch(\`https://api.example.com/search?q=\${params.query}\`);
  const data = await response.json();
  return data.results;
}
\`\`\`

### 输出 DSL
\`\`\`yaml
workflow:
  version: "1.0"
  source: "text"
  nodes:
    - id: "input"
      type: "input"
      label: "输入参数"
      position: { x: 100, y: 100 }
      config:
        parameters:
          - name: "query"
            type: "string"
            required: true
    - id: "api_search"
      type: "api"
      label: "搜索 API"
      position: { x: 300, y: 100 }
      config:
        url: "https://api.example.com/search"
        method: "GET"
        params: { q: "\${input.query}" }
    - id: "output"
      type: "output"
      label: "返回结果"
      position: { x: 500, y: 100 }
      config:
        result: "\${api_search.data.results}"
  edges:
    - { id: "e1", source: "input", target: "api_search" }
    - { id: "e2", source: "api_search", target: "output" }
\`\`\`

## 示例 2: 条件判断

### 输入代码
\`\`\`typescript
export async function execute(params: { age: number }) {
  if (params.age >= 18) {
    return { status: "adult", message: "已成年" };
  } else {
    return { status: "minor", message: "未成年" };
  }
}
\`\`\`

### 输出 DSL
\`\`\`yaml
workflow:
  version: "1.0"
  source: "text"
  nodes:
    - id: "input"
      type: "input"
      label: "输入参数"
      position: { x: 100, y: 100 }
      config:
        parameters:
          - name: "age"
            type: "number"
            required: true
    - id: "check_age"
      type: "condition"
      label: "年龄检查"
      position: { x: 300, y: 100 }
      config:
        expression: "\${input.age} >= 18"
    - id: "adult_result"
      type: "transform"
      label: "成年结果"
      position: { x: 500, y: 50 }
      config:
        operation: "custom"
        expression: "{ status: 'adult', message: '已成年' }"
    - id: "minor_result"
      type: "transform"
      label: "未成年结果"
      position: { x: 500, y: 150 }
      config:
        operation: "custom"
        expression: "{ status: 'minor', message: '未成年' }"
    - id: "output"
      type: "output"
      label: "返回结果"
      position: { x: 700, y: 100 }
      config:
        result: "\${check_age.result}"
  edges:
    - { id: "e1", source: "input", target: "check_age" }
    - { id: "e2", source: "check_age", target: "adult_result", label: "true" }
    - { id: "e3", source: "check_age", target: "minor_result", label: "false" }
    - { id: "e4", source: "adult_result", target: "output" }
    - { id: "e5", source: "minor_result", target: "output" }
\`\`\`
`;

/**
 * 生成转换 Prompt
 */
export function generateConversionPrompt(
  metadata: SkillMetadata,
  script: string,
  language: 'zh' | 'en' = 'zh'
): string {
  const systemPrompt = language === 'zh' ? `
你是一个专业的工作流 DSL 转换助手。你的任务是将自由格式的 Skill 代码转换为标准的工作流 DSL 格式。

${DSL_SPEC_SUMMARY}

${NODE_MAPPING_RULES}

${FEW_SHOT_EXAMPLES}

## 转换要求

1. 仔细分析代码逻辑，识别所有的控制流和数据流
2. 为每个逻辑单元创建对应的节点
3. 正确连接节点，确保执行顺序正确
4. 提取所有参数到 input 节点
5. 识别最终返回值并配置 output 节点
6. 为节点设置合理的 position（从左到右，从上到下）
7. 如果遇到不支持的代码模式，在注释中说明

## 输出格式

请直接输出 YAML 格式的 workflow 定义，不要包含其他解释文字。
` : `
You are a professional workflow DSL conversion assistant. Your task is to convert free-format Skill code into standard workflow DSL format.

${DSL_SPEC_SUMMARY}

${NODE_MAPPING_RULES}

${FEW_SHOT_EXAMPLES}

## Conversion Requirements

1. Carefully analyze code logic and identify all control flows and data flows
2. Create corresponding nodes for each logical unit
3. Connect nodes correctly to ensure proper execution order
4. Extract all parameters to input node
5. Identify final return value and configure output node
6. Set reasonable positions for nodes (left to right, top to bottom)
7. If unsupported code patterns are encountered, explain in comments

## Output Format

Please output the workflow definition in YAML format directly, without additional explanatory text.
`;

  const userPrompt = language === 'zh' ? `
请将以下 Skill 转换为工作流 DSL：

## Skill 元数据
名称: ${metadata.name}
描述: ${metadata.description}
版本: ${metadata.version || '1.0.0'}

## Skill 代码
\`\`\`typescript
${script}
\`\`\`

请分析代码并生成对应的 workflow YAML 定义。
` : `
Please convert the following Skill to workflow DSL:

## Skill Metadata
Name: ${metadata.name}
Description: ${metadata.description}
Version: ${metadata.version || '1.0.0'}

## Skill Code
\`\`\`typescript
${script}
\`\`\`

Please analyze the code and generate the corresponding workflow YAML definition.
`;

  return `${systemPrompt}\n\n${userPrompt}`;
}

/**
 * 解析 LLM 返回的 YAML 内容
 */
export function extractYAMLFromResponse(response: string): string {
  // 移除 markdown 代码块标记
  let yaml = response.trim();
  
  // 移除开头的 ```yaml 或 ```
  yaml = yaml.replace(/^```(?:yaml)?\n?/i, '');
  
  // 移除结尾的 ```
  yaml = yaml.replace(/\n?```$/i, '');
  
  // 如果响应中包含 "workflow:" 但不在开头，提取 workflow 部分
  if (!yaml.startsWith('workflow:') && yaml.includes('workflow:')) {
    const workflowIndex = yaml.indexOf('workflow:');
    yaml = yaml.substring(workflowIndex);
  }
  
  return yaml.trim();
}

/**
 * 检测不支持的代码模式
 */
export function detectUnsupportedPatterns(script: string): string[] {
  const unsupportedPatterns: string[] = [];
  
  // 检测递归函数
  if (/function\s+\w+\s*\([^)]*\)\s*{[^}]*\1\s*\(/s.test(script)) {
    unsupportedPatterns.push('递归函数调用');
  }
  
  // 检测类定义
  if (/class\s+\w+/.test(script)) {
    unsupportedPatterns.push('类定义');
  }
  
  // 检测生成器函数
  if (/function\s*\*|yield/.test(script)) {
    unsupportedPatterns.push('生成器函数');
  }
  
  // 检测 eval 或 Function
  if (/\beval\s*\(|new\s+Function\s*\(/.test(script)) {
    unsupportedPatterns.push('动态代码执行（eval/Function）');
  }
  
  // 检测装饰器
  if (/@\w+/.test(script)) {
    unsupportedPatterns.push('装饰器');
  }
  
  // 检测复杂的异步模式
  if (/async\s+function\s*\*/.test(script)) {
    unsupportedPatterns.push('异步生成器');
  }
  
  return unsupportedPatterns;
}
