/**
 * Workflow 验证工具
 */

import type { WorkflowNode, WorkflowEdge, PortDefinition } from '../types/workflow';

/**
 * 验证结果
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

/**
 * 验证错误
 */
export interface ValidationError {
  type: 'connection' | 'node' | 'cycle' | 'port';
  message: string;
  nodeId?: string;
  edgeId?: string;
}

/**
 * 验证连接是否有效
 */
export function validateConnection(
  sourceNode: WorkflowNode,
  targetNode: WorkflowNode,
  sourceHandle?: string,
  targetHandle?: string
): ValidationResult {
  const errors: ValidationError[] = [];

  // 1. 检查输出节点不能有出边
  if (sourceNode.type === 'output') {
    errors.push({
      type: 'connection',
      message: '输出节点不能有出边',
      nodeId: sourceNode.id
    });
  }

  // 2. 检查输入节点不能有入边
  if (targetNode.type === 'input') {
    errors.push({
      type: 'connection',
      message: '输入节点不能有入边',
      nodeId: targetNode.id
    });
  }

  // 3. 检查端口类型匹配
  if (sourceHandle && targetHandle) {
    const sourcePort = sourceNode.data.outputs?.find(p => p.id === sourceHandle);
    const targetPort = targetNode.data.inputs?.find(p => p.id === targetHandle);

    if (sourcePort && targetPort) {
      if (!isPortTypeCompatible(sourcePort.type, targetPort.type)) {
        errors.push({
          type: 'port',
          message: `端口类型不匹配: ${sourcePort.type} -> ${targetPort.type}`,
          nodeId: sourceNode.id
        });
      }
    }
  }

  // 4. 检查条件节点必须有两个输出
  if (sourceNode.type === 'condition' && sourceHandle) {
    const validHandles = ['true', 'false'];
    if (!validHandles.includes(sourceHandle)) {
      errors.push({
        type: 'connection',
        message: '条件节点只能连接到 true 或 false 端口',
        nodeId: sourceNode.id
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * 检查端口类型是否兼容
 */
function isPortTypeCompatible(sourceType: string, targetType: string): boolean {
  // any 类型可以连接到任何类型
  if (sourceType === 'any' || targetType === 'any') {
    return true;
  }

  // 相同类型可以连接
  if (sourceType === targetType) {
    return true;
  }

  // 数字可以转换为字符串
  if (sourceType === 'number' && targetType === 'string') {
    return true;
  }

  // 其他情况不兼容
  return false;
}

/**
 * 验证整个 Workflow
 */
export function validateWorkflow(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): ValidationResult {
  const errors: ValidationError[] = [];

  // 1. 检查必须有输入节点和输出节点
  const hasInput = nodes.some(n => n.type === 'input');
  const hasOutput = nodes.some(n => n.type === 'output');

  if (!hasInput) {
    errors.push({
      type: 'node',
      message: 'Workflow 必须包含至少一个输入节点'
    });
  }

  if (!hasOutput) {
    errors.push({
      type: 'node',
      message: 'Workflow 必须包含至少一个输出节点'
    });
  }

  // 2. 检查孤立节点
  const connectedNodes = new Set<string>();
  edges.forEach(edge => {
    connectedNodes.add(edge.source);
    connectedNodes.add(edge.target);
  });

  nodes.forEach(node => {
    // 输入节点可以没有入边，输出节点可以没有出边
    if (node.type === 'input' || node.type === 'output') {
      return;
    }

    if (!connectedNodes.has(node.id)) {
      errors.push({
        type: 'node',
        message: `节点 "${node.data.label}" 未连接`,
        nodeId: node.id
      });
    }
  });

  // 3. 检查循环依赖
  const cycleError = detectCycle(nodes, edges);
  if (cycleError) {
    errors.push(cycleError);
  }

  // 4. 检查每个节点的必需输入
  nodes.forEach(node => {
    if (node.type === 'input') return;

    const requiredInputs = node.data.inputs?.filter(p => p.required) || [];
    const connectedInputs = edges
      .filter(e => e.target === node.id)
      .map(e => e.targetHandle);

    requiredInputs.forEach(input => {
      if (!connectedInputs.includes(input.id)) {
        errors.push({
          type: 'port',
          message: `节点 "${node.data.label}" 缺少必需输入: ${input.name}`,
          nodeId: node.id
        });
      }
    });
  });

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * 检测循环依赖
 */
function detectCycle(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): ValidationError | null {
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
        // 发现环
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
          message: '检测到循环依赖，Workflow 不能包含环'
        };
      }
    }
  }

  return null;
}

/**
 * 拓扑排序
 */
export function topologicalSort(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): WorkflowNode[] | null {
  // 计算入度
  const inDegree = new Map<string, number>();
  nodes.forEach(node => {
    inDegree.set(node.id, 0);
  });

  edges.forEach(edge => {
    const degree = inDegree.get(edge.target) || 0;
    inDegree.set(edge.target, degree + 1);
  });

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

  // Kahn 算法
  const queue: string[] = [];
  const result: WorkflowNode[] = [];

  // 将所有入度为 0 的节点加入队列
  inDegree.forEach((degree, nodeId) => {
    if (degree === 0) {
      queue.push(nodeId);
    }
  });

  while (queue.length > 0) {
    const nodeId = queue.shift()!;
    const node = nodes.find(n => n.id === nodeId);
    if (node) {
      result.push(node);
    }

    // 遍历邻居节点
    const neighbors = adjacencyList.get(nodeId) || [];
    neighbors.forEach(neighbor => {
      const degree = inDegree.get(neighbor)! - 1;
      inDegree.set(neighbor, degree);

      if (degree === 0) {
        queue.push(neighbor);
      }
    });
  }

  // 如果结果长度不等于节点数量，说明存在环
  if (result.length !== nodes.length) {
    return null;
  }

  return result;
}
