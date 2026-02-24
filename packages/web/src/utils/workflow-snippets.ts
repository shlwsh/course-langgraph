/**
 * Workflow YAML 代码片段
 *
 * 为 Monaco Editor 提供常用的工作流代码片段，
 * 加速工作流定义的编写。
 */

import * as monaco from "monaco-editor";

/**
 * 工作流代码片段定义
 */
export const WORKFLOW_SNIPPETS: monaco.languages.CompletionItem[] = [
  // 完整工作流骨架
  {
    label: "wf-full",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "完整工作流骨架",
    documentation: "创建包含 input → output 的完整工作流结构",
    insertText: `workflow:
  version: "1.0"
  source: workflow
  nodes:
    - id: \${1:input_1}
      type: input
      label: \${2:输入}
      position: { x: 100, y: 100 }
      config:
        parameters: []
    - id: \${3:output_1}
      type: output
      label: \${4:输出}
      position: { x: 500, y: 100 }
      config:
        returnType: \${5:object}
        returnDescription: \${6:执行结果}
  edges:
    - id: \${7:e_input_output}
      source: \${1:input_1}
      target: \${3:output_1}
      type: default`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // Input 节点
  {
    label: "wf-node-input",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "输入节点",
    documentation: "创建输入节点，定义技能的输入参数",
    insertText: `- id: \${1:input_1}
  type: input
  label: \${2:输入}
  position: { x: \${3:100}, y: \${4:100} }
  config:
    parameters:
      - name: \${5:param1}
        type: \${6:string}
        description: \${7:参数描述}
        required: \${8:true}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // Output 节点
  {
    label: "wf-node-output",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "输出节点",
    documentation: "创建输出节点，定义技能的返回结果",
    insertText: `- id: \${1:output_1}
  type: output
  label: \${2:输出}
  position: { x: \${3:500}, y: \${4:100} }
  config:
    returnType: \${5:object}
    returnDescription: \${6:执行结果}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // API 节点
  {
    label: "wf-node-api",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "API 调用节点",
    documentation: "创建 API 调用节点，调用外部接口",
    insertText: `- id: \${1:api_1}
  type: api
  label: \${2:API 调用}
  position: { x: \${3:300}, y: \${4:100} }
  config:
    url: \${5:"https://api.example.com/endpoint"}
    method: \${6:GET}
    headers:
      Content-Type: application/json
    timeout: \${7:30000}
    retry: \${8:3}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // Condition 节点
  {
    label: "wf-node-condition",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "条件判断节点",
    documentation: "创建条件判断节点，根据表达式进行分支",
    insertText: `- id: \${1:condition_1}
  type: condition
  label: \${2:条件判断}
  position: { x: \${3:300}, y: \${4:100} }
  config:
    expression: \${5:"data.length > 0"}
    description: \${6:检查数据是否为空}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // Transform 节点
  {
    label: "wf-node-transform",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "数据转换节点",
    documentation: "创建数据转换节点，对数据进行 map/filter/reduce 操作",
    insertText: `- id: \${1:transform_1}
  type: transform
  label: \${2:数据转换}
  position: { x: \${3:300}, y: \${4:100} }
  config:
    operation: \${5:map}
    expression: \${6:"item => ({ ...item, processed: true })"}
    description: \${7:转换数据格式}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // Loop 节点
  {
    label: "wf-node-loop",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "循环节点",
    documentation: "创建循环节点，遍历数组或集合",
    insertText: `- id: \${1:loop_1}
  type: loop
  label: \${2:循环}
  position: { x: \${3:300}, y: \${4:100} }
  config:
    iterator: \${5:item}
    source: \${6:"data.items"}
    maxIterations: \${7:1000}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // Parallel 节点
  {
    label: "wf-node-parallel",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "并行执行节点",
    documentation: "创建并行执行节点，同时执行多个任务",
    insertText: `- id: \${1:parallel_1}
  type: parallel
  label: \${2:并行执行}
  position: { x: \${3:300}, y: \${4:100} }
  config:
    concurrency: \${5:5}
    errorStrategy: \${6:all}
    timeout: \${7:60000}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },

  // Edge 连接
  {
    label: "wf-edge",
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "节点连接",
    documentation: "创建节点之间的连接",
    insertText: `- id: \${1:e_source_target}
  source: \${2:source_node_id}
  target: \${3:target_node_id}
  type: \${4:default}`,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range: {} as any,
  },
];

/**
 * 注册工作流代码片段
 */
export function registerWorkflowSnippets() {
  // 为 YAML 和 Markdown 语言注册代码片段
  const disposables: monaco.IDisposable[] = [];

  ["yaml", "markdown"].forEach((language) => {
    const provider: monaco.languages.CompletionItemProvider = {
      provideCompletionItems: (model, position) => {
        // 检查是否在 workflow 区域内
        const text = model.getValue();
        const lines = text.split("\n");
        let inWorkflow = false;

        for (let i = 0; i < position.lineNumber; i++) {
          const line = lines[i];
          if (line && line.trim().startsWith("workflow:")) {
            inWorkflow = true;
            break;
          }
        }

        if (!inWorkflow) {
          return { suggestions: [] };
        }

        // 返回所有代码片段，并设置正确的 range
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endLineNumber: position.lineNumber,
          endColumn: word.endColumn,
        };

        const suggestions = WORKFLOW_SNIPPETS.map((snippet) => ({
          ...snippet,
          range,
        }));

        return { suggestions };
      },
    };

    const disposable = monaco.languages.registerCompletionItemProvider(
      language,
      provider,
    );
    disposables.push(disposable);
  });

  console.log("Workflow 代码片段已注册");

  // 返回清理函数
  return () => {
    disposables.forEach((d) => d.dispose());
  };
}
