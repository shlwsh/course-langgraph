/**
 * 工作流测试 API 路由
 */

import { Hono } from "hono";
import { logger } from "../config/index";

const app = new Hono();

/**
 * 存储正在执行的测试任务
 */
const runningTests = new Map<string, { aborted: boolean }>();

/**
 * 测试工作流执行
 * POST /api/workflows/test
 */
app.post("/test", async (c) => {
  const testId = `test_${Date.now()}_${Math.random().toString(36).substring(7)}`;

  try {
    const { workflow, inputs, options = {} } = await c.req.json();

    logger.info("开始测试工作流", {
      testId,
      nodeCount: workflow?.nodes?.length || 0,
      edgeCount: workflow?.edges?.length || 0,
      inputCount: Object.keys(inputs || {}).length,
    });

    // 验证输入
    if (!workflow || !workflow.nodes || !workflow.edges) {
      return c.json(
        {
          success: false,
          error: "无效的工作流定义",
        },
        400,
      );
    }

    // 注册测试任务
    runningTests.set(testId, { aborted: false });

    // 执行工作流
    const startTime = Date.now();
    const result = await executeWorkflowTest(workflow, inputs, options, testId);
    const duration = Date.now() - startTime;

    // 清理测试任务
    runningTests.delete(testId);

    logger.info("工作流测试完成", {
      testId,
      success: result.success,
      duration,
      nodeCount: Object.keys(result.nodeOutputs).length,
    });

    return c.json({
      ...result,
      duration,
      testId,
    });
  } catch (error: any) {
    // 清理测试任务
    runningTests.delete(testId);

    logger.error("工作流测试失败", {
      testId,
      error: error.message,
      stack: error.stack,
    });
    return c.json(
      {
        success: false,
        error: error.message || "工作流测试失败",
        duration: 0,
        result: null,
        nodeOutputs: {},
        logs: [],
        testId,
      },
      500,
    );
  }
});

/**
 * 取消工作流测试
 * POST /api/workflows/test/:testId/cancel
 */
app.post("/:testId/cancel", async (c) => {
  const testId = c.req.param("testId");

  logger.info("收到取消测试请求", { testId });

  const test = runningTests.get(testId);
  if (!test) {
    return c.json(
      {
        success: false,
        error: "测试任务不存在或已完成",
      },
      404,
    );
  }

  // 标记为已取消
  test.aborted = true;

  logger.info("测试已标记为取消", { testId });

  return c.json({
    success: true,
    message: "测试已取消",
  });
});

/**
 * 执行工作流测试
 */
async function executeWorkflowTest(
  workflow: any,
  inputs: Record<string, any>,
  options: any,
  testId: string,
): Promise<any> {
  const nodeOutputs: Record<string, any> = {};
  const logs: any[] = [];
  const timeout = options.timeout || 60000;

  // 添加开始日志
  logs.push({
    timestamp: new Date().toISOString(),
    level: "info",
    message: "开始执行工作流测试",
  });

  try {
    // 创建节点映射
    const nodeMap = new Map();
    workflow.nodes.forEach((node: any) => {
      nodeMap.set(node.id, node);
    });

    // 创建边映射（用于查找节点的输入和输出）
    const edgeMap = new Map<string, string[]>();
    workflow.edges.forEach((edge: any) => {
      if (!edgeMap.has(edge.source)) {
        edgeMap.set(edge.source, []);
      }
      edgeMap.get(edge.source)!.push(edge.target);
    });

    // 按拓扑顺序执行节点
    const executionOrder = getTopologicalOrder(workflow.nodes, workflow.edges);

    let finalResult: any = null;

    for (const nodeId of executionOrder) {
      // 检查是否已取消
      const test = runningTests.get(testId);
      if (test?.aborted) {
        logs.push({
          timestamp: new Date().toISOString(),
          level: "warn",
          message: "工作流执行已被用户取消",
        });

        return {
          success: false,
          result: null,
          nodeOutputs,
          logs,
          error: "执行已取消",
          cancelled: true,
        };
      }

      const node = nodeMap.get(nodeId);
      if (!node) continue;

      const nodeStartTime = Date.now();

      try {
        logs.push({
          timestamp: new Date().toISOString(),
          level: "info",
          message: `开始执行节点: ${node.label || nodeId}`,
          nodeId: node.id,
          nodeLabel: node.label,
        });

        // 执行节点
        const output = await executeNode(node, inputs, nodeOutputs, logs);
        const nodeDuration = Date.now() - nodeStartTime;

        // 记录节点输出
        nodeOutputs[nodeId] = {
          nodeId: node.id,
          nodeLabel: node.label || node.id,
          nodeType: node.type,
          status: "success",
          output,
          duration: nodeDuration,
          timestamp: new Date().toISOString(),
        };

        // 如果是 output 节点，保存最终结果
        if (node.type === "output") {
          finalResult = output;
        }

        logs.push({
          timestamp: new Date().toISOString(),
          level: "info",
          message: `节点执行成功: ${node.label || nodeId}`,
          nodeId: node.id,
          nodeLabel: node.label,
        });
      } catch (error: any) {
        const nodeDuration = Date.now() - nodeStartTime;

        nodeOutputs[nodeId] = {
          nodeId: node.id,
          nodeLabel: node.label || node.id,
          nodeType: node.type,
          status: "failed",
          output: null,
          error: error.message,
          duration: nodeDuration,
          timestamp: new Date().toISOString(),
        };

        logs.push({
          timestamp: new Date().toISOString(),
          level: "error",
          message: `节点执行失败: ${node.label || nodeId} - ${error.message}`,
          nodeId: node.id,
          nodeLabel: node.label,
        });

        // 如果节点失败，抛出错误终止执行
        throw new Error(
          `节点 ${node.label || nodeId} 执行失败: ${error.message}`,
        );
      }
    }

    logs.push({
      timestamp: new Date().toISOString(),
      level: "info",
      message: "工作流执行完成",
    });

    return {
      success: true,
      result: finalResult,
      nodeOutputs,
      logs,
    };
  } catch (error: any) {
    logs.push({
      timestamp: new Date().toISOString(),
      level: "error",
      message: `工作流执行失败: ${error.message}`,
    });

    return {
      success: false,
      result: null,
      nodeOutputs,
      logs,
      error: error.message,
    };
  }
}

/**
 * 执行单个节点
 */
async function executeNode(
  node: any,
  inputs: Record<string, any>,
  nodeOutputs: Record<string, any>,
  logs: any[],
): Promise<any> {
  switch (node.type) {
    case "input":
      // 输入节点：返回用户提供的输入数据
      return inputs[node.id] || {};

    case "output":
      // 输出节点：返回前一个节点的输出
      const prevNodeId = findPreviousNode(node.id, nodeOutputs);
      return prevNodeId ? nodeOutputs[prevNodeId]?.output : null;

    case "transform":
      // 转换节点：简单的数据转换
      const transformInput = getNodeInput(node.id, nodeOutputs);
      return {
        ...transformInput,
        transformed: true,
        transformedAt: new Date().toISOString(),
      };

    case "condition":
      // 条件节点：评估条件
      const conditionInput = getNodeInput(node.id, nodeOutputs);
      return {
        condition: true,
        input: conditionInput,
      };

    case "api":
      // API 节点：模拟 API 调用
      return {
        status: "success",
        data: { message: "API 调用成功（模拟）" },
      };

    default:
      // 其他节点类型：返回基本信息
      return {
        nodeType: node.type,
        nodeId: node.id,
        executedAt: new Date().toISOString(),
      };
  }
}

/**
 * 获取节点的输入数据（从前一个节点的输出）
 */
function getNodeInput(nodeId: string, nodeOutputs: Record<string, any>): any {
  const prevNodeId = findPreviousNode(nodeId, nodeOutputs);
  return prevNodeId ? nodeOutputs[prevNodeId]?.output : {};
}

/**
 * 查找前一个节点
 */
function findPreviousNode(
  nodeId: string,
  nodeOutputs: Record<string, any>,
): string | null {
  const outputKeys = Object.keys(nodeOutputs);
  return outputKeys.length > 0 ? outputKeys[outputKeys.length - 1] : null;
}

/**
 * 获取拓扑排序（简化版本）
 */
function getTopologicalOrder(nodes: any[], edges: any[]): string[] {
  // 简单实现：按节点顺序执行
  // TODO: 实现真正的拓扑排序算法
  return nodes.map((node) => node.id);
}

export default app;
