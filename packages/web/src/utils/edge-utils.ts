/**
 * 边对象工具函数
 *
 * 用于创建、验证和规范化 Vue Flow 的边对象，
 * 确保所有边对象都包含必需的 type 属性。
 */

import type { WorkflowEdge } from "../types/workflow";

/**
 * 边对象验证错误类型
 */
export enum EdgeValidationErrorType {
  MISSING_ID = "MISSING_ID",
  MISSING_SOURCE = "MISSING_SOURCE",
  MISSING_TARGET = "MISSING_TARGET",
  MISSING_TYPE = "MISSING_TYPE",
  INVALID_TYPE = "INVALID_TYPE",
}

/**
 * 边对象验证错误
 */
export interface EdgeValidationError {
  type: EdgeValidationErrorType;
  field: string;
  message: string;
  value?: any;
}

/**
 * 边对象验证结果
 */
export interface EdgeValidationResult {
  valid: boolean;
  errors: EdgeValidationError[];
  fixed?: WorkflowEdge;
}

/**
 * 创建边对象的工厂函数
 */
export function createEdge(
  source: string,
  target: string,
  options?: Partial<WorkflowEdge>,
): WorkflowEdge {
  const edge: WorkflowEdge = {
    id: options?.id || `edge-${source}-${target}-${Date.now()}`,
    source,
    target,
    type: options?.type || "default",
    ...options,
  };

  console.log("[边对象创建] 新边对象已创建", {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: edge.type,
  });

  return edge;
}

/**
 * 验证边对象的完整性
 */
export function validateEdge(edge: any): EdgeValidationResult {
  const errors: EdgeValidationError[] = [];
  let needsFix = false;

  if (!edge.id) {
    errors.push({
      type: EdgeValidationErrorType.MISSING_ID,
      field: "id",
      message: "边对象缺少 id 字段",
      value: edge.id,
    });
  }

  if (!edge.source) {
    errors.push({
      type: EdgeValidationErrorType.MISSING_SOURCE,
      field: "source",
      message: "边对象缺少 source 字段",
      value: edge.source,
    });
  }

  if (!edge.target) {
    errors.push({
      type: EdgeValidationErrorType.MISSING_TARGET,
      field: "target",
      message: "边对象缺少 target 字段",
      value: edge.target,
    });
  }

  if (!edge.type) {
    errors.push({
      type: EdgeValidationErrorType.MISSING_TYPE,
      field: "type",
      message: "边对象缺少 type 字段",
      value: edge.type,
    });
    needsFix = true;
  } else if (typeof edge.type !== "string" || edge.type.length === 0) {
    errors.push({
      type: EdgeValidationErrorType.INVALID_TYPE,
      field: "type",
      message: "type 字段必须是非空字符串",
      value: edge.type,
    });
    needsFix = true;
  }

  let fixed: WorkflowEdge | undefined = undefined;
  if (needsFix && edge.source && edge.target) {
    fixed = {
      ...edge,
      id: edge.id || `edge-${edge.source}-${edge.target}-${Date.now()}`,
      type: edge.type || "default",
    };

    console.warn("[边对象验证] 边对象验证失败，已自动修复", {
      originalType: edge.type,
      fixedType: fixed?.type,
      errors: errors.map((e) => e.message),
    });
  }

  const valid = errors.length === 0;

  if (!valid && !fixed) {
    console.error("[边对象验证] 边对象验证失败，无法自动修复", {
      edge,
      errors: errors.map((e) => e.message),
    });
  }

  return {
    valid,
    errors,
    fixed,
  };
}

/**
 * 规范化边对象数组
 *
 * 批量验证和修复边对象数组，确保所有边都包含必需字段。
 * 同时将不支持的边类型映射为 Vue Flow 支持的类型。
 */
export function normalizeEdges(edges: any[]): WorkflowEdge[] {
  if (!Array.isArray(edges)) {
    console.warn("[边对象规范化] 接收到非数组参数，返回空数组");
    return [];
  }

  console.log("[边对象规范化] 开始规范化边对象数组", { count: edges.length });

  // Vue Flow 支持的边类型
  const validEdgeTypes = ["default", "straight", "step", "smoothstep"];

  // 类型映射：将不支持的类型映射为支持的类型
  const typeMapping: Record<string, string> = {
    data: "default",
    control: "default",
    flow: "default",
  };

  const normalized: WorkflowEdge[] = [];
  let fixedCount = 0;
  let invalidCount = 0;
  let typeMappedCount = 0;

  for (const edge of edges) {
    const validation = validateEdge(edge);

    let edgeToAdd: any = null;

    if (validation.valid) {
      edgeToAdd = edge;
    } else if (validation.fixed) {
      edgeToAdd = validation.fixed;
      fixedCount++;
    } else {
      console.error("[边对象规范化] 跳过无效的边对象", {
        edge,
        errors: validation.errors.map((e) => e.message),
      });
      invalidCount++;
      continue;
    }

    // 检查并映射边类型
    if (edgeToAdd && edgeToAdd.type) {
      const originalType = edgeToAdd.type;

      // 如果类型不在支持列表中，尝试映射
      if (!validEdgeTypes.includes(originalType)) {
        const mappedType = typeMapping[originalType] || "default";

        if (mappedType !== originalType) {
          console.warn("[边对象规范化] 边类型不支持，已映射", {
            edgeId: edgeToAdd.id,
            originalType,
            mappedType,
          });

          edgeToAdd = {
            ...edgeToAdd,
            type: mappedType,
          };
          typeMappedCount++;
        }
      }
    }

    if (edgeToAdd) {
      normalized.push(edgeToAdd as WorkflowEdge);
    }
  }

  console.log("[边对象规范化] 规范化完成", {
    total: edges.length,
    normalized: normalized.length,
    fixed: fixedCount,
    typeMapped: typeMappedCount,
    invalid: invalidCount,
  });

  return normalized;
}

/**
 * 检查边对象是否有效
 */
export function isValidEdge(edge: any): edge is WorkflowEdge {
  return (
    edge &&
    typeof edge === "object" &&
    typeof edge.id === "string" &&
    edge.id.length > 0 &&
    typeof edge.source === "string" &&
    edge.source.length > 0 &&
    typeof edge.target === "string" &&
    edge.target.length > 0 &&
    typeof edge.type === "string" &&
    edge.type.length > 0
  );
}

/**
 * 批量创建边对象
 */
export function batchCreateEdges(
  connections: Array<{
    source: string;
    target: string;
    options?: Partial<WorkflowEdge>;
  }>,
): WorkflowEdge[] {
  console.log("[边对象批量创建] 开始批量创建边对象", {
    count: connections.length,
  });

  const edges = connections.map(({ source, target, options }) =>
    createEdge(source, target, options),
  );

  console.log("[边对象批量创建] 批量创建完成");

  return edges;
}
