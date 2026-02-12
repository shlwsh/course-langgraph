/**
 * Workflow 转换工具
 * 实现 Workflow 和代码之间的双向转换
 */

import * as ts from "typescript";
import type {
    ConversionIssue,
    WorkflowConversionResult,
    WorkflowEdge,
    WorkflowNode,
} from "../types/workflow";
import type { WorkflowDSL } from "../types/workflow-dsl";
import { topologicalSort } from "./workflow-validator";

/**
 * Workflow 转换为代码
 */
export function workflowToCode(
  workflow: WorkflowDSL,
): WorkflowConversionResult {
  const issues: ConversionIssue[] = [];

  try {
    // 将 DSL 节点转换为 WorkflowNode 格式用于处理
    const nodes: WorkflowNode[] = workflow.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: {
        label: node.label,
        config: node.config,
        inputs: [],
        outputs: [],
      },
    }));

    // 将 DSL 边转换为 WorkflowEdge 格式
    const edges: WorkflowEdge[] = workflow.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      type: edge.type,
    }));

    // 1. 拓扑排序节点
    const sortedNodes = topologicalSort(nodes, edges);

    if (!sortedNodes) {
      issues.push({
        type: "error",
        message: "检测到循环依赖，无法转换",
      });
      return { metadata: "", script: "", issues };
    }

    // 2. 生成元数据
    const metadata = generateMetadata(workflow, sortedNodes);

    // 3. 生成脚本
    const script = generateScript(workflow, sortedNodes);

    return { metadata, script, issues };
  } catch (error: any) {
    issues.push({
      type: "error",
      message: `转换失败: ${error.message}`,
    });
    return { metadata: "", script: "", issues };
  }
}

/**
 * 生成 SKILL.md 元数据
 */
function generateMetadata(
  workflow: WorkflowDSL,
  sortedNodes: WorkflowNode[],
): string {
  // 查找输入节点
  const inputNode = sortedNodes.find((n) => n.type === "input");
  const outputNode = sortedNodes.find((n) => n.type === "output");

  // 生成参数定义
  const parameters = inputNode?.data.config?.parameters || [];
  const paramYaml = parameters
    .map((param: any) => {
      const lines = [
        `  - name: ${param.name}`,
        `    type: ${param.type}`,
        `    description: ${param.description || ""}`,
        `    required: ${param.required || false}`,
      ];
      if (param.default !== undefined) {
        lines.push(`    default: ${JSON.stringify(param.default)}`);
      }
      return lines.join("\n");
    })
    .join("\n");

  // 生成返回类型
  const returnType = outputNode?.data.config?.returnType || "object";
  const returnDescription = outputNode?.data.config?.returnDescription || "";

  return `---
name: workflow-skill
description: ${workflow.metadata?.description || "通过 Workflow 设计器生成的 Skill"}
version: ${workflow.metadata?.version || "1.0.0"}
author: Workflow Designer
parameters:
${paramYaml || "  []"}
returns:
  type: ${returnType}
  description: ${returnDescription}
tags:
  - workflow
  - auto-generated
---

# Workflow Skill

此 Skill 由 Workflow 设计器自动生成。

## 参数说明

${parameters.map((p: any) => `- **${p.name}** (${p.type}): ${p.description}`).join("\n")}

## 返回值

${returnDescription}
`;
}

/**
 * 生成 TypeScript 脚本
 */
function generateScript(
  workflow: WorkflowDSL,
  sortedNodes: WorkflowNode[],
): string {
  // 查找输入和输出节点
  const inputNode = sortedNodes.find((n) => n.type === "input");
  const outputNode = sortedNodes.find((n) => n.type === "output");

  // 将 DSL 边转换为 WorkflowEdge 格式
  const edges: WorkflowEdge[] = workflow.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: edge.type,
  }));

  // 生成接口定义
  const interfaces = generateInterfaces(inputNode, outputNode);

  // 生成执行函数
  const executeFunction = generateExecuteFunction(sortedNodes, edges);

  return `${interfaces}

${executeFunction}`;
}

/**
 * 生成接口定义
 */
function generateInterfaces(
  inputNode?: WorkflowNode,
  outputNode?: WorkflowNode,
): string {
  const parameters = inputNode?.data.config?.parameters || [];

  // 生成参数接口
  const paramProperties = parameters
    .map((param: any) => {
      const optional = param.required ? "" : "?";
      const comment = param.description
        ? `  /** ${param.description} */\n`
        : "";
      return `${comment}  ${param.name}${optional}: ${mapTypeToTS(param.type)};`;
    })
    .join("\n");

  return `/**
 * 参数接口定义
 */
export interface Params {
${paramProperties || "  [key: string]: any;"}
}

/**
 * 返回结果接口定义
 */
export interface Result {
  success: boolean;
  data?: any;
  error?: string;
}`;
}

/**
 * 映射类型到 TypeScript
 */
function mapTypeToTS(type: string): string {
  const typeMap: Record<string, string> = {
    string: "string",
    number: "number",
    boolean: "boolean",
    object: "Record<string, any>",
    array: "any[]",
  };
  return typeMap[type] || "any";
}

/**
 * 生成执行函数
 */
function generateExecuteFunction(
  sortedNodes: WorkflowNode[],
  edges: WorkflowEdge[],
): string {
  const nodeExecutions = generateNodeExecutions(sortedNodes, edges);

  return `/**
 * 执行函数
 * @param params 输入参数
 * @returns 执行结果
 */
export async function execute(params: Params): Promise<Result> {
  try {
${nodeExecutions}
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}`;
}

/**
 * 生成节点执行代码
 */
function generateNodeExecutions(
  sortedNodes: WorkflowNode[],
  edges: WorkflowEdge[],
): string {
  const lines: string[] = [];
  const variableMap: Record<string, string> = {};
  let indentLevel = 2;

  const indent = (level: number) => "  ".repeat(level);

  for (const node of sortedNodes) {
    switch (node.type) {
      case "input":
        // 输入节点：验证参数
        lines.push(indent(indentLevel) + "// 验证输入参数");
        lines.push(indent(indentLevel) + "const input = params;");
        variableMap[node.id] = "input";
        break;

      case "transform":
        // 转换节点
        const transformInput = getInputVariable(node, edges, variableMap);
        const transformOutput = `transform_${node.id.replace(/[^a-zA-Z0-9]/g, "_")}`;
        const operation = node.data.config?.operation || "map";
        const expression = node.data.config?.expression || "item => item";

        lines.push(indent(indentLevel) + `// 转换: ${node.data.label}`);

        if (operation === "map") {
          lines.push(
            indent(indentLevel) +
              `const ${transformOutput} = ${transformInput}.map(${expression});`,
          );
        } else if (operation === "filter") {
          lines.push(
            indent(indentLevel) +
              `const ${transformOutput} = ${transformInput}.filter(${expression});`,
          );
        } else if (operation === "reduce") {
          lines.push(
            indent(indentLevel) +
              `const ${transformOutput} = ${transformInput}.reduce(${expression});`,
          );
        } else {
          lines.push(
            indent(indentLevel) +
              `const ${transformOutput} = ${transformInput};`,
          );
        }

        variableMap[node.id] = transformOutput;
        break;

      case "condition":
        // 条件节点
        const conditionInput = getInputVariable(node, edges, variableMap);
        const condition = node.data.config?.condition || "true";

        lines.push(indent(indentLevel) + `// 条件判断: ${node.data.label}`);
        lines.push(indent(indentLevel) + `if (${condition}) {`);

        // 处理 true 分支
        const trueBranch = getOutgoingNodes(node, edges, sortedNodes, "true");
        if (trueBranch.length > 0) {
          const trueCode = generateNodeExecutions(trueBranch, edges);
          lines.push(trueCode);
        }

        lines.push(indent(indentLevel) + "} else {");

        // 处理 false 分支
        const falseBranch = getOutgoingNodes(node, edges, sortedNodes, "false");
        if (falseBranch.length > 0) {
          const falseCode = generateNodeExecutions(falseBranch, edges);
          lines.push(falseCode);
        }

        lines.push(indent(indentLevel) + "}");
        break;

      case "api":
        // API 调用节点
        const apiInput = getInputVariable(node, edges, variableMap);
        const apiOutput = `api_${node.id.replace(/[^a-zA-Z0-9]/g, "_")}`;
        const url = node.data.config?.url || "";
        const method = node.data.config?.method || "GET";
        const headers = node.data.config?.headers || "{}";
        const body = node.data.config?.body || "";

        lines.push(indent(indentLevel) + `// API 调用: ${node.data.label}`);
        lines.push(
          indent(indentLevel) + `const ${apiOutput} = await fetch('${url}', {`,
        );
        lines.push(indent(indentLevel + 1) + `method: '${method}',`);
        lines.push(indent(indentLevel + 1) + `headers: ${headers},`);
        if (body) {
          lines.push(
            indent(indentLevel + 1) + `body: JSON.stringify(${body}),`,
          );
        }
        lines.push(indent(indentLevel) + "}).then(res => res.json());");

        variableMap[node.id] = apiOutput;
        break;

      case "loop":
        // 循环节点
        const loopInput = getInputVariable(node, edges, variableMap);
        const loopOutput = `loop_${node.id.replace(/[^a-zA-Z0-9]/g, "_")}`;
        const iterator = node.data.config?.iterator || "item";

        lines.push(indent(indentLevel) + `// 循环: ${node.data.label}`);
        lines.push(indent(indentLevel) + `const ${loopOutput} = [];`);
        lines.push(
          indent(indentLevel) + `for (const ${iterator} of ${loopInput}) {`,
        );

        // 处理循环体
        const loopBody = getOutgoingNodes(node, edges, sortedNodes);
        if (loopBody.length > 0) {
          const loopCode = generateNodeExecutions(loopBody, edges);
          lines.push(loopCode);
        }

        lines.push(indent(indentLevel + 1) + `${loopOutput}.push(result);`);
        lines.push(indent(indentLevel) + "}");

        variableMap[node.id] = loopOutput;
        break;

      case "parallel":
        // 并行节点
        const parallelInput = getInputVariable(node, edges, variableMap);
        const parallelOutput = `parallel_${node.id.replace(/[^a-zA-Z0-9]/g, "_")}`;

        lines.push(indent(indentLevel) + `// 并行执行: ${node.data.label}`);
        lines.push(
          indent(indentLevel) +
            `const ${parallelOutput} = await Promise.all(${parallelInput}.map(async (item) => {`,
        );

        // 处理并行任务
        const parallelBody = getOutgoingNodes(node, edges, sortedNodes);
        if (parallelBody.length > 0) {
          const parallelCode = generateNodeExecutions(parallelBody, edges);
          lines.push(parallelCode);
        }

        lines.push(indent(indentLevel + 1) + "return result;");
        lines.push(indent(indentLevel) + "}));");

        variableMap[node.id] = parallelOutput;
        break;

      case "output":
        // 输出节点
        const outputInput = getInputVariable(node, edges, variableMap);
        lines.push(indent(indentLevel) + "// 返回结果");
        lines.push(indent(indentLevel) + "return {");
        lines.push(indent(indentLevel + 1) + "success: true,");
        lines.push(indent(indentLevel + 1) + `data: ${outputInput}`);
        lines.push(indent(indentLevel) + "};");
        break;
    }
  }

  return lines.join("\n");
}

/**
 * 获取输入变量
 */
function getInputVariable(
  node: WorkflowNode,
  edges: WorkflowEdge[],
  variableMap: Record<string, string>,
): string {
  const incomingEdge = edges.find((e) => e.target === node.id);
  if (!incomingEdge) {
    return "input";
  }
  return variableMap[incomingEdge.source] || "input";
}

/**
 * 获取出边连接的节点
 */
function getOutgoingNodes(
  node: WorkflowNode,
  edges: WorkflowEdge[],
  allNodes: WorkflowNode[],
  handle?: string,
): WorkflowNode[] {
  const outgoingEdges = edges.filter((e) => {
    if (e.source !== node.id) return false;
    if (handle && e.sourceHandle !== handle) return false;
    return true;
  });

  return outgoingEdges
    .map((e) => allNodes.find((n) => n.id === e.target))
    .filter((n): n is WorkflowNode => n !== undefined);
}

/**
 * 代码转换为 Workflow
 */
export function codeToWorkflow(
  metadata: string,
  script: string,
): WorkflowConversionResult {
  const issues: ConversionIssue[] = [];

  try {
    // 1. 检测不支持的代码模式
    const unsupportedPatterns = detectUnsupportedPatterns(script);
    if (unsupportedPatterns.length > 0) {
      unsupportedPatterns.forEach((pattern) => {
        issues.push({
          type: "warning",
          message: `检测到不支持的代码模式: ${pattern.description}`,
        });
      });

      // 如果有严重的不支持模式，直接返回错误
      const hasBlockingPattern = unsupportedPatterns.some((p) => p.blocking);
      if (hasBlockingPattern) {
        issues.push({
          type: "error",
          message:
            "此 Skill 包含无法转换为 Workflow 的代码模式，请使用文本模式编辑",
        });
        return { metadata: "", script: "", issues };
      }
    }

    // 2. 解析 YAML frontmatter
    const yamlData = parseYamlFrontmatter(metadata);

    // 3. 解析 TypeScript AST
    const sourceFile = ts.createSourceFile(
      "temp.ts",
      script,
      ts.ScriptTarget.Latest,
      true,
    );

    // 4. 检查语法错误
    const syntaxErrors = getSyntaxErrors(sourceFile);
    if (syntaxErrors.length > 0) {
      syntaxErrors.forEach((error) => {
        issues.push({
          type: "error",
          message: `语法错误: ${error}`,
        });
      });
      return { metadata: "", script: "", issues };
    }

    // 5. 提取接口定义
    const paramsInterface = extractInterface(sourceFile, "Params");
    const resultInterface = extractInterface(sourceFile, "Result");

    if (!paramsInterface) {
      issues.push({
        type: "warning",
        message: "未找到 Params 接口定义，将使用默认参数",
      });
    }

    // 6. 提取执行函数
    const executeFunction = extractExecuteFunction(sourceFile);

    if (!executeFunction) {
      issues.push({
        type: "error",
        message: "未找到 execute 函数",
      });
      return { metadata: "", script: "", issues };
    }

    // 7. 分析函数体，构建节点和边
    const { nodes, edges, warnings } = analyzeFunctionBody(
      executeFunction,
      paramsInterface,
      yamlData,
    );

    // 添加分析过程中的警告
    warnings.forEach((warning) => {
      issues.push({
        type: "warning",
        message: warning,
      });
    });

    // 8. 验证生成的 Workflow
    const validationResult = validateWorkflowStructure(nodes, edges);
    if (!validationResult.valid) {
      validationResult.errors.forEach((error) => {
        issues.push({
          type: "error",
          message: error,
        });
      });
      return { metadata: "", script: "", issues };
    }

    // 9. 布局节点位置
    layoutNodes(nodes, edges);

    // 10. 生成 Workflow DSL 数据
    const workflow: WorkflowDSL = {
      version: "1.0",
      source: "workflow",
      variables: {},
      nodes: nodes.map((node) => ({
        id: node.id,
        type: node.type,
        label: node.data.label,
        position: node.position,
        config: node.data.config,
      })),
      edges: edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
        type: edge.type || "data",
        label: edge.label,
      })),
    };

    // 11. 转换回代码以验证
    const converted = workflowToCode(workflow);

    // 12. 添加成功提示
    if (issues.length === 0) {
      issues.push({
        type: "warning",
        message: "转换成功，但建议检查生成的 Workflow 是否符合预期",
      });
    }

    return {
      metadata: converted.metadata,
      script: converted.script,
      issues,
    };
  } catch (error: any) {
    issues.push({
      type: "error",
      message: `转换失败: ${error.message}`,
    });

    // 提供降级方案
    issues.push({
      type: "warning",
      message:
        "此 Skill 由文本模式创建，无法转换为 Workflow。建议继续使用文本模式编辑。",
    });

    return { metadata: "", script: "", issues };
  }
}

/**
 * 不支持的代码模式
 */
interface UnsupportedPattern {
  name: string;
  description: string;
  blocking: boolean; // 是否阻止转换
}

/**
 * 检测不支持的代码模式
 */
function detectUnsupportedPatterns(script: string): UnsupportedPattern[] {
  const patterns: UnsupportedPattern[] = [];

  // 检测递归函数
  if (/function\s+\w+\s*\([^)]*\)\s*{[^}]*\1\s*\(/.test(script)) {
    patterns.push({
      name: "recursion",
      description: "递归函数调用",
      blocking: true,
    });
  }

  // 检测 Promise.all（并发）
  if (script.includes("Promise.all") || script.includes("Promise.race")) {
    patterns.push({
      name: "promise-concurrent",
      description: "复杂的并发 Promise 操作",
      blocking: false,
    });
  }

  // 检测动态代码生成
  if (script.includes("eval(") || script.includes("Function(")) {
    patterns.push({
      name: "dynamic-code",
      description: "动态代码生成（eval/Function）",
      blocking: true,
    });
  }

  // 检测复杂的嵌套逻辑（超过3层）
  const nestedLevel = (script.match(/\{/g) || []).length;
  if (nestedLevel > 10) {
    patterns.push({
      name: "deep-nesting",
      description: "代码嵌套层级过深",
      blocking: false,
    });
  }

  // 检测类定义
  if (/class\s+\w+/.test(script)) {
    patterns.push({
      name: "class-definition",
      description: "类定义",
      blocking: true,
    });
  }

  // 检测生成器函数
  if (/function\s*\*/.test(script) || /yield/.test(script)) {
    patterns.push({
      name: "generator",
      description: "生成器函数",
      blocking: true,
    });
  }

  // 检测装饰器
  if (/@\w+/.test(script)) {
    patterns.push({
      name: "decorator",
      description: "装饰器",
      blocking: true,
    });
  }

  return patterns;
}

/**
 * 获取语法错误
 */
function getSyntaxErrors(sourceFile: ts.SourceFile): string[] {
  const errors: string[] = [];

  function visit(node: ts.Node) {
    // 检查节点是否有语法错误标记
    if (node.kind === ts.SyntaxKind.Unknown) {
      errors.push(`未知语法结构: ${node.getText()}`);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return errors;
}

/**
 * 验证 Workflow 结构
 */
function validateWorkflowStructure(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // 检查是否有输入和输出节点
  const hasInput = nodes.some((n) => n.type === "input");
  const hasOutput = nodes.some((n) => n.type === "output");

  if (!hasInput) {
    errors.push("缺少输入节点");
  }

  if (!hasOutput) {
    errors.push("缺少输出节点");
  }

  // 检查节点数量
  if (nodes.length < 2) {
    errors.push("Workflow 至少需要包含输入和输出节点");
  }

  // 检查是否有孤立节点
  const connectedNodes = new Set<string>();
  edges.forEach((edge) => {
    connectedNodes.add(edge.source);
    connectedNodes.add(edge.target);
  });

  const isolatedNodes = nodes.filter(
    (n) =>
      n.type !== "input" && n.type !== "output" && !connectedNodes.has(n.id),
  );

  if (isolatedNodes.length > 0) {
    errors.push(`发现 ${isolatedNodes.length} 个孤立节点`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 解析 YAML frontmatter
 */
function parseYamlFrontmatter(metadata: string): any {
  try {
    // 简单的 YAML 解析（实际项目中应使用 yaml 库）
    const lines = metadata.split("\n");
    const yamlContent = lines.slice(1, -1).join("\n"); // 去掉 --- 标记

    const result: any = {};
    let currentKey = "";
    let currentArray: any[] = [];
    let inArray = false;

    for (const line of yamlContent.split("\n")) {
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("#")) continue;

      // 处理键值对
      if (trimmed.includes(":") && !trimmed.startsWith("-")) {
        if (inArray && currentKey) {
          result[currentKey] = currentArray;
          currentArray = [];
          inArray = false;
        }

        const [key, ...valueParts] = trimmed.split(":");
        const value = valueParts.join(":").trim();
        currentKey = key.trim();

        if (value) {
          result[currentKey] = value;
        } else {
          inArray = true;
        }
      } else if (trimmed.startsWith("-") && inArray) {
        // 处理数组项
        const item = trimmed.substring(1).trim();
        currentArray.push(item);
      }
    }

    if (inArray && currentKey) {
      result[currentKey] = currentArray;
    }

    return result;
  } catch (error) {
    return {};
  }
}

/**
 * 提取接口定义
 */
function extractInterface(
  sourceFile: ts.SourceFile,
  interfaceName: string,
): ts.InterfaceDeclaration | null {
  let result: ts.InterfaceDeclaration | null = null;

  function visit(node: ts.Node) {
    if (ts.isInterfaceDeclaration(node) && node.name.text === interfaceName) {
      result = node;
      return;
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return result;
}

/**
 * 提取执行函数
 */
function extractExecuteFunction(
  sourceFile: ts.SourceFile,
): ts.FunctionDeclaration | null {
  let result: ts.FunctionDeclaration | null = null;

  function visit(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "execute") {
      result = node;
      return;
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return result;
}

/**
 * 分析函数体
 */
function analyzeFunctionBody(
  functionNode: ts.FunctionDeclaration,
  paramsInterface: ts.InterfaceDeclaration | null,
  yamlData: any,
): { nodes: WorkflowNode[]; edges: WorkflowEdge[]; warnings: string[] } {
  const nodes: WorkflowNode[] = [];
  const edges: WorkflowEdge[] = [];
  const warnings: string[] = [];
  let nodeIdCounter = 0;

  // 创建输入节点
  const inputNode: WorkflowNode = {
    id: `node_${nodeIdCounter++}`,
    type: "input",
    position: { x: 0, y: 0 },
    data: {
      label: "输入",
      config: {
        parameters: extractParameters(paramsInterface, yamlData),
      },
      outputs: [{ id: "output", name: "输出", type: "object", required: true }],
    },
  };
  nodes.push(inputNode);

  let currentNode = inputNode;

  // 遍历函数体的语句
  if (functionNode.body) {
    const statements = functionNode.body.statements;

    if (statements.length === 0) {
      warnings.push("执行函数体为空");
    }

    for (const statement of statements) {
      const { newNodes, newEdges, lastNode, warning } = analyzeStatement(
        statement,
        currentNode,
        nodeIdCounter,
      );

      if (warning) {
        warnings.push(warning);
      }

      nodes.push(...newNodes);
      edges.push(...newEdges);

      if (lastNode) {
        currentNode = lastNode;
        nodeIdCounter += newNodes.length;
      }
    }
  } else {
    warnings.push("执行函数没有函数体");
  }

  // 创建输出节点
  const outputNode: WorkflowNode = {
    id: `node_${nodeIdCounter++}`,
    type: "output",
    position: { x: 0, y: 0 },
    data: {
      label: "输出",
      config: {
        returnType: "object",
        returnDescription: yamlData.returns?.description || "",
      },
      inputs: [{ id: "input", name: "输入", type: "any", required: true }],
    },
  };
  nodes.push(outputNode);

  // 连接最后一个节点到输出节点
  edges.push({
    id: `edge_${edges.length}`,
    source: currentNode.id,
    target: outputNode.id,
    type: "data",
  });

  return { nodes, edges, warnings };
}

/**
 * 提取参数定义
 */
function extractParameters(
  paramsInterface: ts.InterfaceDeclaration | null,
  yamlData: any,
): any[] {
  if (!paramsInterface) return [];

  const parameters: any[] = [];

  for (const member of paramsInterface.members) {
    if (ts.isPropertySignature(member) && member.name) {
      const name = member.name.getText();
      const optional = member.questionToken !== undefined;
      const type = member.type ? getTypeString(member.type) : "any";

      // 从 YAML 中获取描述
      const yamlParam = yamlData.parameters?.find(
        (p: any) => p.name === name || p.includes(`name: ${name}`),
      );

      parameters.push({
        name,
        type,
        required: !optional,
        description: yamlParam?.description || "",
      });
    }
  }

  return parameters;
}

/**
 * 获取类型字符串
 */
function getTypeString(typeNode: ts.TypeNode): string {
  if (ts.isTypeReferenceNode(typeNode)) {
    return typeNode.typeName.getText();
  }

  switch (typeNode.kind) {
    case ts.SyntaxKind.StringKeyword:
      return "string";
    case ts.SyntaxKind.NumberKeyword:
      return "number";
    case ts.SyntaxKind.BooleanKeyword:
      return "boolean";
    case ts.SyntaxKind.AnyKeyword:
      return "any";
    case ts.SyntaxKind.ArrayType:
      return "array";
    case ts.SyntaxKind.TypeLiteral:
      return "object";
    default:
      return "any";
  }
}

/**
 * 分析语句
 */
function analyzeStatement(
  statement: ts.Statement,
  previousNode: WorkflowNode,
  nodeIdCounter: number,
): {
  newNodes: WorkflowNode[];
  newEdges: WorkflowEdge[];
  lastNode: WorkflowNode | null;
  warning?: string;
} {
  const newNodes: WorkflowNode[] = [];
  const newEdges: WorkflowEdge[] = [];
  let warning: string | undefined;

  // 跳过 try-catch 块，直接分析内部语句
  if (ts.isTryStatement(statement)) {
    let lastNode: WorkflowNode | null = previousNode;

    for (const innerStatement of statement.tryBlock.statements) {
      const result = analyzeStatement(
        innerStatement,
        lastNode,
        nodeIdCounter + newNodes.length,
      );
      newNodes.push(...result.newNodes);
      newEdges.push(...result.newEdges);
      if (result.lastNode) {
        lastNode = result.lastNode;
      }
      if (result.warning) {
        warning = result.warning;
      }
    }

    return { newNodes, newEdges, lastNode, warning };
  }

  // 分析变量声明
  if (ts.isVariableStatement(statement)) {
    for (const declaration of statement.declarationList.declarations) {
      if (declaration.initializer) {
        const node = analyzeExpression(
          declaration,
          previousNode,
          nodeIdCounter + newNodes.length,
        );
        if (node) {
          newNodes.push(node);
          newEdges.push({
            id: `edge_${newEdges.length}`,
            source: previousNode.id,
            target: node.id,
            type: "data",
          });
          return { newNodes, newEdges, lastNode: node, warning };
        }
      } else {
        warning = "发现未初始化的变量声明";
      }
    }
  }

  // 分析 if 语句
  if (ts.isIfStatement(statement)) {
    const conditionNode: WorkflowNode = {
      id: `node_${nodeIdCounter + newNodes.length}`,
      type: "condition",
      position: { x: 0, y: 0 },
      data: {
        label: "条件判断",
        config: {
          condition: statement.expression.getText(),
        },
        inputs: [{ id: "input", name: "输入", type: "any", required: true }],
        outputs: [
          { id: "true", name: "True", type: "any", required: false },
          { id: "false", name: "False", type: "any", required: false },
        ],
      },
    };
    newNodes.push(conditionNode);

    newEdges.push({
      id: `edge_${newEdges.length}`,
      source: previousNode.id,
      target: conditionNode.id,
      type: "data",
    });

    return { newNodes, newEdges, lastNode: conditionNode, warning };
  }

  // 分析 for 循环
  if (ts.isForOfStatement(statement)) {
    const loopNode: WorkflowNode = {
      id: `node_${nodeIdCounter + newNodes.length}`,
      type: "loop",
      position: { x: 0, y: 0 },
      data: {
        label: "循环",
        config: {
          iterator: statement.initializer.getText(),
        },
        inputs: [{ id: "input", name: "输入", type: "array", required: true }],
        outputs: [
          { id: "output", name: "输出", type: "array", required: true },
        ],
      },
    };
    newNodes.push(loopNode);

    newEdges.push({
      id: `edge_${newEdges.length}`,
      source: previousNode.id,
      target: loopNode.id,
      type: "data",
    });

    return { newNodes, newEdges, lastNode: loopNode, warning };
  }

  // 分析 while 循环
  if (ts.isWhileStatement(statement)) {
    warning = "检测到 while 循环，可能无法完全转换";
    return { newNodes, newEdges, lastNode: null, warning };
  }

  // 分析 switch 语句
  if (ts.isSwitchStatement(statement)) {
    warning = "检测到 switch 语句，可能无法完全转换";
    return { newNodes, newEdges, lastNode: null, warning };
  }

  // 分析 return 语句
  if (ts.isReturnStatement(statement)) {
    // return 语句不创建新节点，由输出节点处理
    return { newNodes, newEdges, lastNode: previousNode, warning };
  }

  // 未识别的语句类型
  if (newNodes.length === 0) {
    warning = `未识别的语句类型: ${ts.SyntaxKind[statement.kind]}`;
  }

  return { newNodes, newEdges, lastNode: null, warning };
}

/**
 * 分析表达式
 */
function analyzeExpression(
  declaration: ts.VariableDeclaration,
  previousNode: WorkflowNode,
  nodeId: number,
): WorkflowNode | null {
  const initializer = declaration.initializer;
  if (!initializer) return null;

  // 检测 fetch 调用（API 节点）
  if (ts.isCallExpression(initializer)) {
    const expression = initializer.expression.getText();

    if (expression === "fetch" || expression.includes("fetch")) {
      const url =
        initializer.arguments[0]?.getText().replace(/['"]/g, "") || "";
      const options = initializer.arguments[1];

      let method = "GET";
      let headers = "{}";
      let body = "";

      if (options && ts.isObjectLiteralExpression(options)) {
        for (const prop of options.properties) {
          if (ts.isPropertyAssignment(prop)) {
            const propName = prop.name.getText();
            const propValue = prop.initializer.getText();

            if (propName === "method") {
              method = propValue.replace(/['"]/g, "");
            } else if (propName === "headers") {
              headers = propValue;
            } else if (propName === "body") {
              body = propValue;
            }
          }
        }
      }

      return {
        id: `node_${nodeId}`,
        type: "api",
        position: { x: 0, y: 0 },
        data: {
          label: "API 调用",
          config: {
            url,
            method,
            headers,
            body,
          },
          inputs: [{ id: "input", name: "输入", type: "any", required: false }],
          outputs: [
            { id: "output", name: "输出", type: "object", required: true },
          ],
        },
      };
    }

    // 检测数组方法（转换节点）
    if (ts.isPropertyAccessExpression(initializer.expression)) {
      const methodName = initializer.expression.name.getText();
      const operations = ["map", "filter", "reduce", "sort", "find"];

      if (operations.includes(methodName)) {
        const expression = initializer.arguments[0]?.getText() || "";

        return {
          id: `node_${nodeId}`,
          type: "transform",
          position: { x: 0, y: 0 },
          data: {
            label: "数据转换",
            config: {
              operation: methodName,
              expression,
            },
            inputs: [
              { id: "input", name: "输入", type: "array", required: true },
            ],
            outputs: [
              { id: "output", name: "输出", type: "array", required: true },
            ],
          },
        };
      }
    }
  }

  // 默认创建转换节点
  return {
    id: `node_${nodeId}`,
    type: "transform",
    position: { x: 0, y: 0 },
    data: {
      label: "数据转换",
      config: {
        operation: "custom",
        expression: initializer.getText(),
      },
      inputs: [{ id: "input", name: "输入", type: "any", required: true }],
      outputs: [{ id: "output", name: "输出", type: "any", required: true }],
    },
  };
}

/**
 * 布局节点位置
 */
function layoutNodes(nodes: WorkflowNode[], edges: WorkflowEdge[]): void {
  const NODE_WIDTH = 200;
  const NODE_HEIGHT = 80;
  const HORIZONTAL_SPACING = 100;
  const VERTICAL_SPACING = 100;

  // 使用简单的分层布局
  const layers = assignLayers(nodes, edges);

  layers.forEach((layer, layerIndex) => {
    const y = layerIndex * (NODE_HEIGHT + VERTICAL_SPACING);

    layer.forEach((node, nodeIndex) => {
      const x = nodeIndex * (NODE_WIDTH + HORIZONTAL_SPACING);
      node.position = { x, y };
    });
  });
}

/**
 * 分配层级
 */
function assignLayers(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
): WorkflowNode[][] {
  const layers: WorkflowNode[][] = [];
  const visited = new Set<string>();

  // 找到输入节点（入度为 0）
  const inputNodes = nodes.filter((n) => !edges.some((e) => e.target === n.id));

  let currentLayer = inputNodes;
  layers.push(currentLayer);

  for (const node of currentLayer) {
    visited.add(node.id);
  }

  // BFS 遍历
  while (currentLayer.length > 0) {
    const nextLayer: WorkflowNode[] = [];

    for (const node of currentLayer) {
      // 找到所有子节点
      const children = edges
        .filter((e) => e.source === node.id)
        .map((e) => nodes.find((n) => n.id === e.target))
        .filter(
          (n): n is WorkflowNode => n !== undefined && !visited.has(n.id),
        );

      for (const child of children) {
        if (!nextLayer.includes(child)) {
          nextLayer.push(child);
          visited.add(child.id);
        }
      }
    }

    if (nextLayer.length > 0) {
      layers.push(nextLayer);
    }

    currentLayer = nextLayer;
  }

  return layers;
}
