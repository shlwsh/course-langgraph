/**
 * 工作流错误处理函数
 *
 * 提供统一的错误处理和降级方案，确保工作流设计器的稳定性。
 */

import { ElMessage } from "element-plus";
import type { WorkflowEdge } from "../types/workflow";
import { validateEdge, type EdgeValidationError } from "./edge-utils";
import { deepToRaw } from "./proxy-utils";

/**
 * 处理缺少 type 的边对象
 *
 * @param edge - 边对象
 * @returns 修复后的边对象
 */
export function handleMissingEdgeType(edge: any): WorkflowEdge {
  console.warn('[错误处理] 边对象缺少 type 属性，已自动设置为 "default"', {
    edgeId: edge.id,
    source: edge.source,
    target: edge.target,
  });

  return {
    ...edge,
    type: "default",
  };
}

/**
 * 安全的 Immer 更新函数（带降级方案）
 *
 * 如果 Immer 更新失败（例如遇到 Vue Proxy 对象），
 * 则使用 JSON 序列化作为降级方案。
 *
 * @param state - 当前状态
 * @param updater - 更新函数
 * @returns 更新后的状态
 */
export function safeImmerUpdate<T>(state: T, updater: (draft: T) => void): T {
  try {
    // 尝试转换 Proxy
    const rawState = deepToRaw(state);

    // 使用简单的深拷贝替代 Immer（避免依赖问题）
    const cloned = JSON.parse(JSON.stringify(rawState));
    updater(cloned);

    console.log("[错误处理] 状态更新成功");
    return cloned;
  } catch (error: any) {
    console.error("[错误处理] Immer 更新失败，使用降级方案", error);

    // 降级方案：JSON 序列化
    try {
      const serialized = JSON.parse(JSON.stringify(state));
      updater(serialized);

      console.log("[错误处理] 降级方案成功");
      return serialized;
    } catch (fallbackError: any) {
      console.error("[错误处理] 降级方案也失败", fallbackError);
      throw new Error(`状态更新失败: ${error.message}`);
    }
  }
}

/**
 * 处理无效的边对象
 *
 * 尝试自动修复边对象，如果无法修复则显示错误提示。
 *
 * @param edge - 边对象
 * @param errors - 验证错误列表
 * @returns 修复后的边对象，如果无法修复则返回 null
 */
export function handleInvalidEdge(
  edge: any,
  errors: EdgeValidationError[],
): WorkflowEdge | null {
  // 尝试自动修复
  if (errors.every((e) => e.field === "id")) {
    // 只缺少 id，可以自动生成
    const fixed = {
      ...edge,
      id: `edge-${edge.source}-${edge.target}-${Date.now()}`,
    };

    console.warn("[错误处理] 边对象缺少 id，已自动生成", {
      originalId: edge.id,
      fixedId: fixed.id,
    });

    return fixed;
  }

  if (errors.every((e) => e.field === "type")) {
    // 只缺少 type，可以自动添加
    const fixed = {
      ...edge,
      type: "default",
    };

    console.warn("[错误处理] 边对象缺少 type，已自动设置为 default", {
      edgeId: edge.id,
    });

    return fixed;
  }

  // 缺少关键字段，无法修复
  console.error("[错误处理] 边对象验证失败，无法自动修复", {
    edge,
    errors: errors.map((e) => e.message),
  });

  // 显示用户错误提示
  ElMessage.error({
    message: `无法添加连接: ${errors.map((e) => e.message).join(", ")}`,
    duration: 5000,
  });

  return null;
}

/**
 * 重试执行函数
 *
 * 对于临时性错误，自动重试指定次数。
 *
 * @param operation - 要执行的操作
 * @param maxRetries - 最大重试次数
 * @param delay - 重试延迟（毫秒）
 * @returns 操作结果
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000,
): Promise<T> {
  let lastError: Error;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;
      console.warn(`[错误处理] 操作失败，重试 ${i + 1}/${maxRetries}`, error);

      if (i < maxRetries - 1) {
        // 指数退避延迟
        await new Promise((resolve) => setTimeout(resolve, delay * (i + 1)));
      }
    }
  }

  throw lastError!;
}

/**
 * 状态回滚函数
 *
 * 如果状态更新失败，回滚到之前的状态。
 *
 * @param currentState - 当前状态
 * @param updater - 更新函数
 * @returns 更新后的状态
 */
export function updateWithRollback<T>(
  currentState: T,
  updater: (draft: T) => void,
): T {
  // 备份当前状态
  const backup = JSON.parse(JSON.stringify(currentState));

  try {
    return safeImmerUpdate(currentState, updater);
  } catch (error) {
    console.error("[错误处理] 状态更新失败，回滚到之前的状态", error);
    return backup;
  }
}

/**
 * 边对象添加的降级方案
 *
 * 如果主要方案失败，使用直接赋值作为降级方案。
 *
 * @param edges - 当前边数组
 * @param edge - 要添加的边
 * @returns 更新后的边数组
 */
export function addEdgeWithFallback(
  edges: WorkflowEdge[],
  edge: WorkflowEdge,
): WorkflowEdge[] {
  try {
    // 主要方案：验证并添加
    const validation = validateEdge(edge);
    const finalEdge = validation.fixed || edge;

    return [...edges, finalEdge];
  } catch (error) {
    console.warn("[错误处理] 主要方案失败，使用降级方案", error);

    // 降级方案：直接添加（失去验证保证）
    return [...edges, edge];
  }
}

/**
 * 处理循环引用错误
 *
 * @param obj - 可能包含循环引用的对象
 * @returns 移除循环引用后的对象
 */
export function handleCircularReference(obj: any): any {
  const seen = new WeakSet();

  function removeCircular(value: any): any {
    if (value === null || typeof value !== "object") {
      return value;
    }

    if (seen.has(value)) {
      console.warn("[错误处理] 检测到循环引用，已移除");
      return "[Circular Reference]";
    }

    seen.add(value);

    if (Array.isArray(value)) {
      return value.map(removeCircular);
    }

    const result: any = {};
    for (const key in value) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        result[key] = removeCircular(value[key]);
      }
    }

    return result;
  }

  return removeCircular(obj);
}

/**
 * 安全的 JSON 序列化
 *
 * 处理循环引用和特殊对象。
 *
 * @param obj - 要序列化的对象
 * @returns JSON 字符串
 */
export function safeJSONStringify(obj: any): string {
  try {
    return JSON.stringify(obj);
  } catch (error) {
    console.warn("[错误处理] JSON 序列化失败，移除循环引用后重试", error);

    try {
      const cleaned = handleCircularReference(obj);
      return JSON.stringify(cleaned);
    } catch (fallbackError) {
      console.error("[错误处理] JSON 序列化完全失败", fallbackError);
      return "{}";
    }
  }
}
