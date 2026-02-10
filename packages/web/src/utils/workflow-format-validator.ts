/**
 * Workflow 格式校验器
 * 
 * 提供实时格式校验和自动修复建议功能，
 * 包括 YAML 语法校验、结构校验、连接有效性校验等。
 */

import * as yaml from 'js-yaml';
import type {
  FormatValidationResult,
  FormatError,
  FormatWarning,
  FixSuggestion,
  WorkflowDSL
} from '../types/workflow-dsl';
import { parseWorkflowDSL } from './workflow-dsl-parser';

/**
 * 校验工作流格式
 * 
 * @param yamlContent - YAML 文本内容
 * @returns 校验结果，包含错误、警告和可修复项
 */
export function validateWorkflowFormat(yamlContent: string): FormatValidationResult {
  const errors: FormatError[] = [];
  const warnings: FormatWarning[] = [];
  const fixable: FixSuggestion[] = [];

  try {
    // 1. YAML 语法校验
    let parsed: any;
    try {
      let content = yamlContent.trim();
      if (content.startsWith('---')) {
        content = content.substring(3);
      }
      if (content.endsWith('---')) {
        content = content.substring(0, content.length - 3);
      }
      
      parsed = yaml.load(content);
    } catch (yamlError: any) {
      errors.push({
        type: 'syntax',
        message: `YAML 语法错误: ${yamlError.message}`,
        line: yamlError.mark?.line,
        column: yamlError.mark?.column
      });
      
      // YAML 语法错误无法继续校验
      return { valid: false, errors, warnings, fixable };
    }

    if (!parsed || typeof parsed !== 'object') {
      errors.push({
        type: 'structure',
        message: 'YAML 内容不是有效的对象'
      });
      return { valid: false, errors, warnings, fixable };
    }

    // 2. 必填字段校验
    if (!parsed.name) {
      errors.push({
        type: 'structure',
        message: '缺少必填字段: name'
      });
      
      // 可修复：添加默认 name
      fixable.push({
        errorIndex: errors.length - 1,
        description: '添加默认技能名称',
        patch: {
          line: 1,
          oldText: '',
          newText: 'name: "未命名技能"'
        }
      });
    }

    if (!parsed.description) {
      errors.push({
        type: 'structure',
        message: '缺少必填字段: description'
      });
      
      // 可修复：添加默认 description
      fixable.push({
        errorIndex: errors.length - 1,
        description: '添加默认描述',
        patch: {
          line: 2,
          oldText: '',
          newText: 'description: "通过工作流设计器创建的技能"'
        }
      });
    }

    // 3. 如果没有 workflow 字段，不算错误
    if (!parsed.workflow) {
      return { valid: true, errors: [], warnings, fixable: [] };
    }

    const workflowData = parsed.workflow;

    // 4. workflow 结构校验
    if (typeof workflowData !== 'object') {
      errors.push({
        type: 'structure',
        message: 'workflow 字段必须是对象'
      });
      return { valid: false, errors, warnings, fixable };
    }

    // 5. 节点 ID 唯一性校验
    if (Array.isArray(workflowData.nodes)) {
      const nodeIds = new Set<string>();
      const duplicateIds: string[] = [];

      workflowData.nodes.forEach((node: any, index: number) => {
        if (node.id) {
          if (nodeIds.has(node.id)) {
            duplicateIds.push(node.id);
            errors.push({
              type: 'structure',
              message: `节点 ID 重复: ${node.id}`,
              nodeId: node.id
            });
            
            // 可修复：重命名重复的节点 ID
            fixable.push({
              errorIndex: errors.length - 1,
              description: `将重复的节点 ID "${node.id}" 重命名为 "${node.id}_${index}"`,
              patch: {
                line: 0, // 实际行号需要在应用时计算
                oldText: `id: ${node.id}`,
                newText: `id: ${node.id}_${index}`
              }
            });
          }
          nodeIds.add(node.id);
        }
      });
    }

    // 6. edge 引用有效性校验
    if (Array.isArray(workflowData.nodes) && Array.isArray(workflowData.edges)) {
      const nodeIds = new Set(workflowData.nodes.map((n: any) => n.id));

      workflowData.edges.forEach((edge: any, index: number) => {
        if (edge.source && !nodeIds.has(edge.source)) {
          errors.push({
            type: 'reference',
            message: `连接 [${index}] 的 source "${edge.source}" 引用的节点不存在`
          });
        }

        if (edge.target && !nodeIds.has(edge.target)) {
          errors.push({
            type: 'reference',
            message: `连接 [${index}] 的 target "${edge.target}" 引用的节点不存在`
          });
        }

        // 检查 edge 是否有 id
        if (!edge.id) {
          errors.push({
            type: 'structure',
            message: `连接 [${index}] 缺少 id 字段`
          });
          
          // 可修复：自动生成 edge id
          if (edge.source && edge.target) {
            fixable.push({
              errorIndex: errors.length - 1,
              description: `为连接自动生成 ID: e_${edge.source}_${edge.target}`,
              patch: {
                line: 0,
                oldText: '',
                newText: `id: e_${edge.source}_${edge.target}`
              }
            });
          }
        }
      });
    }

    // 7. 检查必须有一个 input 节点和一个 output 节点
    if (Array.isArray(workflowData.nodes)) {
      const inputNodes = workflowData.nodes.filter((n: any) => n.type === 'input');
      const outputNodes = workflowData.nodes.filter((n: any) => n.type === 'output');

      if (inputNodes.length === 0) {
        errors.push({
          type: 'structure',
          message: '缺少 input 节点，工作流必须包含恰好一个输入节点'
        });
        
        // 可修复：添加默认 input 节点
        fixable.push({
          errorIndex: errors.length - 1,
          description: '添加默认输入节点',
          patch: {
            line: 0,
            oldText: '',
            newText: `  - id: input_1
    type: input
    label: 输入
    position: { x: 100, y: 100 }
    config:
      parameters: []`
          }
        });
      } else if (inputNodes.length > 1) {
        errors.push({
          type: 'structure',
          message: `input 节点数量过多（${inputNodes.length}），只能有一个输入节点`
        });
      }

      if (outputNodes.length === 0) {
        errors.push({
          type: 'structure',
          message: '缺少 output 节点，工作流必须包含恰好一个输出节点'
        });
        
        // 可修复：添加默认 output 节点
        fixable.push({
          errorIndex: errors.length - 1,
          description: '添加默认输出节点',
          patch: {
            line: 0,
            oldText: '',
            newText: `  - id: output_1
    type: output
    label: 输出
    position: { x: 500, y: 100 }
    config:
      returnType: object
      returnDescription: 执行结果`
          }
        });
      } else if (outputNodes.length > 1) {
        errors.push({
          type: 'structure',
          message: `output 节点数量过多（${outputNodes.length}），只能有一个输出节点`
        });
      }
    }

    // 8. 连接有效性校验
    if (Array.isArray(workflowData.nodes) && Array.isArray(workflowData.edges)) {
      // 检查循环依赖
      const cycleError = detectCycleInDSL(workflowData.nodes, workflowData.edges);
      if (cycleError) {
        errors.push(cycleError);
      }

      // 检查 output 节点无出边
      const outputNodes = workflowData.nodes.filter((n: any) => n.type === 'output');
      outputNodes.forEach((node: any) => {
        const hasOutgoingEdge = workflowData.edges.some((e: any) => e.source === node.id);
        if (hasOutgoingEdge) {
          errors.push({
            type: 'structure',
            message: 'output 节点不能有出边',
            nodeId: node.id
          });
        }
      });

      // 检查 input 节点无入边
      const inputNodes = workflowData.nodes.filter((n: any) => n.type === 'input');
      inputNodes.forEach((node: any) => {
        const hasIncomingEdge = workflowData.edges.some((e: any) => e.target === node.id);
        if (hasIncomingEdge) {
          errors.push({
            type: 'structure',
            message: 'input 节点不能有入边',
            nodeId: node.id
          });
        }
      });
    }

    // 9. 节点配置必填字段校验
    if (Array.isArray(workflowData.nodes)) {
      workflowData.nodes.forEach((node: any) => {
        if (!node.config || typeof node.config !== 'object') {
          errors.push({
            type: 'config',
            message: `节点 ${node.id} 缺少 config 字段`,
            nodeId: node.id
          });
          return;
        }

        // 根据节点类型校验必填字段
        const configErrors = validateNodeConfigFields(node.type, node.config, node.id);
        errors.push(...configErrors);
      });
    }

    // 10. 性能警告
    if (Array.isArray(workflowData.nodes) && workflowData.nodes.length > 50) {
      warnings.push({
        type: 'performance',
        message: `节点数量较多（${workflowData.nodes.length}），可能影响性能`
      });
    }

    // 11. 未使用的变量警告
    if (workflowData.variables && typeof workflowData.variables === 'object') {
      const variableNames = Object.keys(workflowData.variables);
      const yamlStr = yaml.dump(workflowData);

      variableNames.forEach(varName => {
        const pattern = new RegExp(`\\$\\{${varName}\\}`, 'g');
        if (!pattern.test(yamlStr)) {
          warnings.push({
            type: 'unused',
            message: `变量 "${varName}" 已定义但未使用`
          });
        }
      });
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      fixable
    };
  } catch (error: any) {
    console.error('格式校验失败:', error);
    errors.push({
      type: 'syntax',
      message: `校验失败: ${error.message}`
    });
    
    return { valid: false, errors, warnings, fixable };
  }
}

/**
 * 检测循环依赖
 */
function detectCycleInDSL(nodes: any[], edges: any[]): FormatError | null {
  // 构建邻接表
  const adjacencyList = new Map<string, string[]>();
  nodes.forEach(node => {
    adjacencyList.set(node.id, []);
  });

  edges.forEach(edge => {
    const neighbors = adjacencyList.get(edge.source) || [];
    neighbors.push(edge.target);
    adjacencyList.set(edge.source, neighbors);
  });

  // DFS 检测环
  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  function dfs(nodeId: string): boolean {
    visited.add(nodeId);
    recursionStack.add(nodeId);

    const neighbors = adjacencyList.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (dfs(neighbor)) {
          return true;
        }
      } else if (recursionStack.has(neighbor)) {
        return true;
      }
    }

    recursionStack.delete(nodeId);
    return false;
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      if (dfs(node.id)) {
        return {
          type: 'cycle',
          message: '检测到循环依赖，工作流不能包含环'
        };
      }
    }
  }

  return null;
}

/**
 * 验证节点配置必填字段
 */
function validateNodeConfigFields(type: string, config: any, nodeId: string): FormatError[] {
  const errors: FormatError[] = [];

  switch (type) {
    case 'input':
      if (!Array.isArray(config.parameters)) {
        errors.push({
          type: 'config',
          message: `input 节点的 config.parameters 必须是数组`,
          nodeId
        });
      }
      break;

    case 'output':
      if (!config.returnType) {
        errors.push({
          type: 'config',
          message: `output 节点缺少必填字段 config.returnType`,
          nodeId
        });
      }
      if (!config.returnDescription) {
        errors.push({
          type: 'config',
          message: `output 节点缺少必填字段 config.returnDescription`,
          nodeId
        });
      }
      break;

    case 'condition':
      if (!config.expression) {
        errors.push({
          type: 'config',
          message: `condition 节点缺少必填字段 config.expression`,
          nodeId
        });
      }
      break;

    case 'transform':
      if (!config.operation) {
        errors.push({
          type: 'config',
          message: `transform 节点缺少必填字段 config.operation`,
          nodeId
        });
      }
      if (!config.expression) {
        errors.push({
          type: 'config',
          message: `transform 节点缺少必填字段 config.expression`,
          nodeId
        });
      }
      break;

    case 'api':
      if (!config.url) {
        errors.push({
          type: 'config',
          message: `api 节点缺少必填字段 config.url`,
          nodeId
        });
      }
      if (!config.method) {
        errors.push({
          type: 'config',
          message: `api 节点缺少必填字段 config.method`,
          nodeId
        });
      }
      break;

    case 'loop':
      if (!config.iterator) {
        errors.push({
          type: 'config',
          message: `loop 节点缺少必填字段 config.iterator`,
          nodeId
        });
      }
      if (!config.source) {
        errors.push({
          type: 'config',
          message: `loop 节点缺少必填字段 config.source`,
          nodeId
        });
      }
      break;

    case 'parallel':
      if (!config.errorStrategy) {
        errors.push({
          type: 'config',
          message: `parallel 节点缺少必填字段 config.errorStrategy`,
          nodeId
        });
      }
      break;
  }

  return errors;
}

/**
 * 应用修复
 * 
 * @param yamlContent - 原始 YAML 内容
 * @param fixIndex - 要应用的修复项索引（-1 表示全部修复）
 * @returns 修复后的 YAML 内容
 */
export function applyFix(yamlContent: string, fixIndex: number): string {
  const validationResult = validateWorkflowFormat(yamlContent);
  
  if (validationResult.fixable.length === 0) {
    return yamlContent;
  }

  let content = yamlContent;
  const fixes = fixIndex === -1 
    ? validationResult.fixable 
    : [validationResult.fixable[fixIndex]];

  // 解析 YAML
  let parsed: any;
  try {
    let yamlStr = content.trim();
    if (yamlStr.startsWith('---')) {
      yamlStr = yamlStr.substring(3);
    }
    if (yamlStr.endsWith('---')) {
      yamlStr = yamlStr.substring(0, yamlStr.length - 3);
    }
    
    parsed = yaml.load(yamlStr) || {};
  } catch (error) {
    console.error('解析 YAML 失败，无法应用修复:', error);
    return yamlContent;
  }

  // 应用修复
  fixes.forEach(fix => {
    const error = validationResult.errors[fix.errorIndex];
    
    if (error.message.includes('缺少必填字段: name')) {
      parsed.name = '未命名技能';
    } else if (error.message.includes('缺少必填字段: description')) {
      parsed.description = '通过工作流设计器创建的技能';
    } else if (error.message.includes('缺少 input 节点')) {
      if (!parsed.workflow) {
        parsed.workflow = { version: '1.0', source: 'workflow', nodes: [], edges: [] };
      }
      if (!Array.isArray(parsed.workflow.nodes)) {
        parsed.workflow.nodes = [];
      }
      parsed.workflow.nodes.push({
        id: 'input_1',
        type: 'input',
        label: '输入',
        position: { x: 100, y: 100 },
        config: { parameters: [] }
      });
    } else if (error.message.includes('缺少 output 节点')) {
      if (!parsed.workflow) {
        parsed.workflow = { version: '1.0', source: 'workflow', nodes: [], edges: [] };
      }
      if (!Array.isArray(parsed.workflow.nodes)) {
        parsed.workflow.nodes = [];
      }
      parsed.workflow.nodes.push({
        id: 'output_1',
        type: 'output',
        label: '输出',
        position: { x: 500, y: 100 },
        config: {
          returnType: 'object',
          returnDescription: '执行结果'
        }
      });
    } else if (error.message.includes('节点 ID 重复')) {
      // 重命名重复的节点 ID
      if (parsed.workflow && Array.isArray(parsed.workflow.nodes)) {
        const nodeIds = new Set<string>();
        parsed.workflow.nodes.forEach((node: any, index: number) => {
          if (nodeIds.has(node.id)) {
            const newId = `${node.id}_${index}`;
            
            // 更新节点 ID
            node.id = newId;
            
            // 更新所有引用此节点的 edge
            if (Array.isArray(parsed.workflow.edges)) {
              parsed.workflow.edges.forEach((edge: any) => {
                if (edge.source === error.nodeId) {
                  edge.source = newId;
                }
                if (edge.target === error.nodeId) {
                  edge.target = newId;
                }
              });
            }
          }
          nodeIds.add(node.id);
        });
      }
    } else if (error.message.includes('缺少 id 字段')) {
      // 为 edge 生成 ID
      if (parsed.workflow && Array.isArray(parsed.workflow.edges)) {
        parsed.workflow.edges.forEach((edge: any, index: number) => {
          if (!edge.id && edge.source && edge.target) {
            edge.id = `e_${edge.source}_${edge.target}`;
          }
        });
      }
    }
  });

  // 序列化回 YAML
  const fixedYaml = yaml.dump(parsed, {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
    sortKeys: false
  });

  return `---\n${fixedYaml}---\n`;
}
