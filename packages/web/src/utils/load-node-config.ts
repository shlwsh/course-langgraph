/**
 * 节点配置组件懒加载工具
 *
 * 为节点配置组件实现动态导入，提高性能
 */

import type { Component } from "vue";
import type { BlockEnum } from "../types/workflow-dsl-enhanced";

/**
 * 节点配置组件映射
 */
const nodeConfigComponents: Record<string, () => Promise<Component>> = {
  // LLM 节点
  llm: () => import("../components/workflow-nodes/LLMNodeConfig.vue"),

  // 条件节点
  "if-else": () => import("../components/workflow-nodes/IfElseNodeConfig.vue"),

  // 迭代节点
  iteration: () =>
    import("../components/workflow-nodes/IterationNodeConfig.vue"),

  // 循环节点
  loop: () => import("../components/workflow-nodes/LoopNodeConfig.vue"),

  // 代码节点
  code: () => import("../components/workflow-nodes/CodeNodeConfig.vue"),

  // HTTP 请求节点
  "http-request": () =>
    import("../components/workflow-nodes/HttpRequestNodeConfig.vue"),

  // 模板转换节点
  "template-transform": () =>
    import("../components/workflow-nodes/TemplateTransformNodeConfig.vue"),

  // 问答节点
  "question-classifier": () =>
    import("../components/workflow-nodes/QuestionClassifierNodeConfig.vue"),

  // 知识检索节点
  "knowledge-retrieval": () =>
    import("../components/workflow-nodes/KnowledgeRetrievalNodeConfig.vue"),

  // 工具节点
  tool: () => import("../components/workflow-nodes/ToolNodeConfig.vue"),

  // 变量聚合节点
  "variable-aggregator": () =>
    import("../components/workflow-nodes/VariableAggregatorNodeConfig.vue"),

  // 变量赋值节点
  "variable-assigner": () =>
    import("../components/workflow-nodes/VariableAssignerNodeConfig.vue"),

  // 参数提取节点
  "parameter-extractor": () =>
    import("../components/workflow-nodes/ParameterExtractorNodeConfig.vue"),

  // 并行节点
  parallel: () => import("../components/workflow-nodes/ParallelNodeConfig.vue"),
};

/**
 * 加载节点配置组件
 * @param nodeType 节点类型
 * @returns 组件加载 Promise
 */
export async function loadNodeConfig(
  nodeType: BlockEnum | string,
): Promise<Component | null> {
  console.log("[loadNodeConfig] 开始加载节点配置组件", { nodeType });

  const loader = nodeConfigComponents[nodeType];

  if (!loader) {
    console.warn("[loadNodeConfig] 未找到节点配置组件", { nodeType });
    return null;
  }

  try {
    const component = await loader();
    console.log("[loadNodeConfig] 节点配置组件加载成功", { nodeType });
    return component;
  } catch (error: any) {
    console.error("[loadNodeConfig] 节点配置组件加载失败", {
      nodeType,
      error: error.message,
    });
    return null;
  }
}

/**
 * 预加载节点配置组件
 * @param nodeTypes 要预加载的节点类型列表
 */
export async function preloadNodeConfigs(
  nodeTypes: (BlockEnum | string)[],
): Promise<void> {
  console.log("[preloadNodeConfigs] 开始预加载节点配置组件", {
    count: nodeTypes.length,
  });

  const promises = nodeTypes.map((nodeType) => loadNodeConfig(nodeType));

  try {
    await Promise.all(promises);
    console.log("[preloadNodeConfigs] 节点配置组件预加载完成");
  } catch (error: any) {
    console.error("[preloadNodeConfigs] 节点配置组件预加载失败", {
      error: error.message,
    });
  }
}

/**
 * 检查节点配置组件是否存在
 * @param nodeType 节点类型
 * @returns 是否存在
 */
export function hasNodeConfig(nodeType: BlockEnum | string): boolean {
  return nodeType in nodeConfigComponents;
}

/**
 * 获取所有支持配置的节点类型
 * @returns 节点类型列表
 */
export function getSupportedNodeTypes(): string[] {
  return Object.keys(nodeConfigComponents);
}
