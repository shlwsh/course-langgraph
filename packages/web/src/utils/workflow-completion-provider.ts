/**
 * Workflow YAML 自动补全 Provider
 * 
 * 为 Monaco Editor 提供智能的 YAML 自动补全功能，
 * 包括节点类型、配置字段、节点 ID 和变量引用的补全。
 */

import * as monaco from 'monaco-editor';

/**
 * 节点类型定义
 */
const NODE_TYPES = [
  {
    label: 'input',
    kind: monaco.languages.CompletionItemKind.Class,
    detail: '输入节点',
    documentation: '定义技能的输入参数',
    insertText: 'input'
  },
  {
    label: 'output',
    kind: monaco.languages.CompletionItemKind.Class,
    detail: '输出节点',
    documentation: '定义技能的返回结果',
    insertText: 'output'
  },
  {
    label: 'api',
    kind: monaco.languages.CompletionItemKind.Class,
    detail: 'API 调用节点',
    documentation: '调用外部 API 接口',
    insertText: 'api'
  },
  {
    label: 'condition',
    kind: monaco.languages.CompletionItemKind.Class,
    detail: '条件判断节点',
    documentation: '根据条件表达式进行分支判断',
    insertText: 'condition'
  },
  {
    label: 'transform',
    kind: monaco.languages.CompletionItemKind.Class,
    detail: '数据转换节点',
    documentation: '对数据进行 map/filter/reduce 等转换操作',
    insertText: 'transform'
  },
  {
    label: 'loop',
    kind: monaco.languages.CompletionItemKind.Class,
    detail: '循环节点',
    documentation: '遍历数组或集合',
    insertText: 'loop'
  },
  {
    label: 'parallel',
    kind: monaco.languages.CompletionItemKind.Class,
    detail: '并行执行节点',
    documentation: '并行执行多个任务',
    insertText: 'parallel'
  }
];

/**
 * 节点配置字段定义
 */
const NODE_CONFIG_FIELDS: Record<string, any[]> = {
  input: [
    {
      label: 'parameters',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '参数列表',
      documentation: '定义输入参数数组',
      insertText: 'parameters: []'
    }
  ],
  output: [
    {
      label: 'returnType',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '返回类型',
      documentation: '定义返回值的类型',
      insertText: 'returnType: object'
    },
    {
      label: 'returnDescription',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '返回描述',
      documentation: '描述返回值的含义',
      insertText: 'returnDescription: ""'
    }
  ],
  api: [
    {
      label: 'url',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: 'API URL',
      documentation: 'API 接口地址，支持变量引用',
      insertText: 'url: ""'
    },
    {
      label: 'method',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: 'HTTP 方法',
      documentation: 'HTTP 请求方法',
      insertText: 'method: GET'
    },
    {
      label: 'headers',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '请求头',
      documentation: 'HTTP 请求头',
      insertText: 'headers: {}'
    },
    {
      label: 'body',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '请求体',
      documentation: 'HTTP 请求体（JSON 字符串）',
      insertText: 'body: ""'
    },
    {
      label: 'timeout',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '超时时间',
      documentation: '请求超时时间（毫秒）',
      insertText: 'timeout: 30000'
    },
    {
      label: 'retry',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '重试次数',
      documentation: '失败后的重试次数',
      insertText: 'retry: 3'
    }
  ],
  condition: [
    {
      label: 'expression',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '条件表达式',
      documentation: '布尔表达式，支持变量引用',
      insertText: 'expression: ""'
    },
    {
      label: 'description',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '条件描述',
      documentation: '描述条件的含义',
      insertText: 'description: ""'
    }
  ],
  transform: [
    {
      label: 'operation',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '转换操作',
      documentation: '转换操作类型：map/filter/reduce/custom',
      insertText: 'operation: map'
    },
    {
      label: 'expression',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '转换表达式',
      documentation: '转换逻辑的表达式',
      insertText: 'expression: ""'
    }
  ],
  loop: [
    {
      label: 'iterator',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '迭代器变量',
      documentation: '循环中的迭代器变量名',
      insertText: 'iterator: item'
    },
    {
      label: 'source',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '数据源',
      documentation: '要遍历的数组或集合',
      insertText: 'source: ""'
    },
    {
      label: 'maxIterations',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '最大迭代次数',
      documentation: '限制最大循环次数',
      insertText: 'maxIterations: 1000'
    }
  ],
  parallel: [
    {
      label: 'concurrency',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '并发数',
      documentation: '同时执行的任务数量',
      insertText: 'concurrency: 5'
    },
    {
      label: 'errorStrategy',
      kind: monaco.languages.CompletionItemKind.Property,
      detail: '错误处理策略',
      documentation: '错误处理策略：all/allSettled/race',
      insertText: 'errorStrategy: all'
    }
  ]
};

/**
 * 从文档中提取已定义的节点 ID
 */
function extractNodeIds(model: monaco.editor.ITextModel): string[] {
  const nodeIds: string[] = [];
  const text = model.getValue();
  const lines = text.split('\n');

  let inWorkflow = false;
  let inNodes = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('workflow:')) {
      inWorkflow = true;
      continue;
    }

    if (inWorkflow && trimmed.startsWith('nodes:')) {
      inNodes = true;
      continue;
    }

    if (inNodes && trimmed.startsWith('- id:')) {
      const match = trimmed.match(/- id:\s*(\w+)/);
      if (match) {
        nodeIds.push(match[1]);
      }
    }

    // 检测是否离开 nodes 区域
    if (inNodes && trimmed && !trimmed.startsWith('-') && !trimmed.startsWith('id:') && !trimmed.startsWith('type:') && !trimmed.startsWith('label:') && !trimmed.startsWith('position:') && !trimmed.startsWith('config:')) {
      if (trimmed.startsWith('edges:') || trimmed.startsWith('variables:')) {
        inNodes = false;
      }
    }
  }

  return nodeIds;
}

/**
 * 从文档中提取已定义的变量
 */
function extractVariables(model: monaco.editor.ITextModel): string[] {
  const variables: string[] = [];
  const text = model.getValue();
  const lines = text.split('\n');

  let inWorkflow = false;
  let inVariables = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('workflow:')) {
      inWorkflow = true;
      continue;
    }

    if (inWorkflow && trimmed.startsWith('variables:')) {
      inVariables = true;
      continue;
    }

    if (inVariables && trimmed.includes(':')) {
      const match = trimmed.match(/^(\w+):/);
      if (match) {
        variables.push(match[1]);
      }
    }

    // 检测是否离开 variables 区域
    if (inVariables && trimmed && !trimmed.includes(':')) {
      if (trimmed.startsWith('nodes:') || trimmed.startsWith('edges:')) {
        inVariables = false;
      }
    }
  }

  return variables;
}

/**
 * 获取当前行的上下文信息
 */
function getLineContext(model: monaco.editor.ITextModel, position: monaco.Position): {
  inWorkflow: boolean;
  inNodes: boolean;
  inConfig: boolean;
  currentNodeType: string | null;
  lineText: string;
  wordBeforeCursor: string;
} {
  const lineNumber = position.lineNumber;
  const lineText = model.getLineContent(lineNumber);
  const textBeforeCursor = lineText.substring(0, position.column - 1);
  
  // 获取光标前的单词
  const wordMatch = textBeforeCursor.match(/(\w+)$/);
  const wordBeforeCursor = wordMatch ? wordMatch[1] : '';

  let inWorkflow = false;
  let inNodes = false;
  let inConfig = false;
  let currentNodeType: string | null = null;

  // 向上查找上下文
  for (let i = lineNumber; i >= 1; i--) {
    const line = model.getLineContent(i);
    const trimmed = line.trim();

    if (trimmed.startsWith('workflow:')) {
      inWorkflow = true;
    }

    if (inWorkflow && trimmed.startsWith('nodes:')) {
      inNodes = true;
    }

    if (inNodes && trimmed.startsWith('config:')) {
      inConfig = true;
    }

    if (inNodes && trimmed.startsWith('type:')) {
      const match = trimmed.match(/type:\s*(\w+)/);
      if (match) {
        currentNodeType = match[1];
      }
    }

    // 如果遇到新的节点定义，停止查找
    if (i < lineNumber && trimmed.startsWith('- id:')) {
      break;
    }
  }

  return {
    inWorkflow,
    inNodes,
    inConfig,
    currentNodeType,
    lineText,
    wordBeforeCursor
  };
}

/**
 * 创建 Workflow 自动补全 Provider
 */
export function createWorkflowCompletionProvider(): monaco.languages.CompletionItemProvider {
  return {
    provideCompletionItems: (model, position) => {
      const context = getLineContext(model, position);

      // 只在 workflow 区域内提供补全
      if (!context.inWorkflow) {
        return { suggestions: [] };
      }

      const suggestions: monaco.languages.CompletionItem[] = [];

      // 1. 节点类型补全（在 type: 后）
      if (context.lineText.includes('type:') && !context.lineText.includes('type: ')) {
        suggestions.push(...NODE_TYPES.map(type => ({
          ...type,
          range: {
            startLineNumber: position.lineNumber,
            startColumn: position.column - context.wordBeforeCursor.length,
            endLineNumber: position.lineNumber,
            endColumn: position.column
          }
        })));
      }

      // 2. 配置字段补全（在 config: 区域内）
      if (context.inConfig && context.currentNodeType) {
        const configFields = NODE_CONFIG_FIELDS[context.currentNodeType] || [];
        suggestions.push(...configFields.map(field => ({
          ...field,
          range: {
            startLineNumber: position.lineNumber,
            startColumn: position.column - context.wordBeforeCursor.length,
            endLineNumber: position.lineNumber,
            endColumn: position.column
          }
        })));
      }

      // 3. 节点 ID 补全（在 source: 或 target: 后）
      if (context.lineText.includes('source:') || context.lineText.includes('target:')) {
        const nodeIds = extractNodeIds(model);
        suggestions.push(...nodeIds.map(id => ({
          label: id,
          kind: monaco.languages.CompletionItemKind.Reference,
          detail: '节点 ID',
          documentation: `引用节点: ${id}`,
          insertText: id,
          range: {
            startLineNumber: position.lineNumber,
            startColumn: position.column - context.wordBeforeCursor.length,
            endLineNumber: position.lineNumber,
            endColumn: position.column
          }
        })));
      }

      // 4. 变量补全（在 ${ 后）
      if (context.lineText.includes('${')) {
        const variables = extractVariables(model);
        const nodeIds = extractNodeIds(model);

        // 全局变量
        suggestions.push(...variables.map(varName => ({
          label: varName,
          kind: monaco.languages.CompletionItemKind.Variable,
          detail: '全局变量',
          documentation: `引用变量: ${varName}`,
          insertText: varName,
          range: {
            startLineNumber: position.lineNumber,
            startColumn: position.column - context.wordBeforeCursor.length,
            endLineNumber: position.lineNumber,
            endColumn: position.column
          }
        })));

        // 节点输出引用
        suggestions.push(...nodeIds.map(id => ({
          label: `${id}.output`,
          kind: monaco.languages.CompletionItemKind.Reference,
          detail: '节点输出',
          documentation: `引用节点 ${id} 的输出`,
          insertText: `${id}.output`,
          range: {
            startLineNumber: position.lineNumber,
            startColumn: position.column - context.wordBeforeCursor.length,
            endLineNumber: position.lineNumber,
            endColumn: position.column
          }
        })));

        // input 节点的参数引用
        suggestions.push({
          label: 'input.params',
          kind: monaco.languages.CompletionItemKind.Reference,
          detail: '输入参数',
          documentation: '引用输入节点的参数',
          insertText: 'input.params',
          range: {
            startLineNumber: position.lineNumber,
            startColumn: position.column - context.wordBeforeCursor.length,
            endLineNumber: position.lineNumber,
            endColumn: position.column
          }
        });
      }

      return { suggestions };
    }
  };
}

/**
 * 注册 Workflow 自动补全 Provider
 */
export function registerWorkflowCompletionProvider() {
  // 为 YAML 和 Markdown 语言注册补全
  monaco.languages.registerCompletionItemProvider('yaml', createWorkflowCompletionProvider());
  monaco.languages.registerCompletionItemProvider('markdown', createWorkflowCompletionProvider());
  
  console.log('Workflow 自动补全 Provider 已注册');
}
