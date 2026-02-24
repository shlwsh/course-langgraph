/**
 * Proxy 转换工具函数
 *
 * 用于处理 Vue 3 响应式系统创建的 Proxy 对象，
 * 将其转换为普通 JavaScript 对象，以便与 Immer 等库兼容。
 */

import { isProxy, toRaw as vueToRaw } from "vue";

/**
 * 检测对象是否为 Vue Proxy
 *
 * @param obj - 要检测的对象
 * @returns 如果是 Vue Proxy 返回 true，否则返回 false
 *
 * @example
 * ```typescript
 * const proxy = reactive({ name: 'test' });
 * console.log(isVueProxy(proxy)); // true
 *
 * const plain = { name: 'test' };
 * console.log(isVueProxy(plain)); // false
 * ```
 */
export function isVueProxy(obj: any): boolean {
  if (obj === null || typeof obj !== "object") {
    return false;
  }

  // 使用 Vue 的 isProxy 函数检测
  return isProxy(obj);
}

/**
 * 将 Vue Proxy 转换为普通对象（单层转换）
 *
 * 此函数只转换顶层的 Proxy 对象，不会递归处理嵌套对象。
 * 如果需要递归转换，请使用 deepToRaw 函数。
 *
 * @param obj - 要转换的对象
 * @returns 转换后的普通对象
 *
 * @example
 * ```typescript
 * const proxy = reactive({ name: 'test', value: 123 });
 * const raw = toRaw(proxy);
 * console.log(isVueProxy(raw)); // false
 * ```
 */
export function toRaw<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  // 如果是 Vue Proxy，使用 Vue 的 toRaw 转换
  if (isVueProxy(obj)) {
    const raw = vueToRaw(obj);
    console.log("[Proxy转换] 单层 Proxy 已转换为普通对象");
    return raw;
  }

  // 如果是数组，转换每个元素
  if (Array.isArray(obj)) {
    return obj.map((item) => toRaw(item)) as any;
  }

  // 如果是普通对象，直接返回
  return obj;
}

/**
 * 深度转换对象，递归移除所有 Proxy
 *
 * 此函数会递归遍历对象的所有层级，将所有 Vue Proxy 对象转换为普通对象。
 * 可以安全处理循环引用。
 *
 * @param obj - 要转换的对象
 * @param visited - 已访问的对象集合（用于处理循环引用）
 * @returns 完全转换后的普通对象
 *
 * @example
 * ```typescript
 * const nested = reactive({
 *   level1: reactive({
 *     level2: reactive({
 *       value: 'deep'
 *     })
 *   })
 * });
 *
 * const raw = deepToRaw(nested);
 * console.log(isVueProxy(raw)); // false
 * console.log(isVueProxy(raw.level1)); // false
 * console.log(isVueProxy(raw.level1.level2)); // false
 * ```
 */
export function deepToRaw<T>(obj: T, visited = new WeakSet()): T {
  // 处理基本类型
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  // 处理循环引用
  if (visited.has(obj as any)) {
    console.warn("[Proxy转换] 检测到循环引用，跳过重复转换");
    return obj;
  }

  // 标记为已访问
  visited.add(obj as any);

  // 先转换当前层级的 Proxy
  let current = obj;
  if (isVueProxy(obj)) {
    current = vueToRaw(obj);
    console.log("[Proxy转换] 深度转换 - 当前层级 Proxy 已转换");
  }

  // 处理数组
  if (Array.isArray(current)) {
    const result = current.map((item) => deepToRaw(item, visited)) as any;
    console.log("[Proxy转换] 数组已完成深度转换", { length: result.length });
    return result;
  }

  // 处理普通对象
  if (typeof current === "object") {
    const result: any = {};
    let convertedCount = 0;

    for (const key in current) {
      if (Object.prototype.hasOwnProperty.call(current, key)) {
        const value = (current as any)[key];
        result[key] = deepToRaw(value, visited);

        if (isVueProxy(value)) {
          convertedCount++;
        }
      }
    }

    if (convertedCount > 0) {
      console.log("[Proxy转换] 对象已完成深度转换", {
        keys: Object.keys(result).length,
        convertedProperties: convertedCount,
      });
    }

    return result;
  }

  return current;
}

/**
 * 批量转换对象数组
 *
 * @param objects - 要转换的对象数组
 * @returns 转换后的对象数组
 *
 * @example
 * ```typescript
 * const proxies = [
 *   reactive({ id: 1 }),
 *   reactive({ id: 2 })
 * ];
 *
 * const raws = batchToRaw(proxies);
 * console.log(raws.every(obj => !isVueProxy(obj))); // true
 * ```
 */
export function batchToRaw<T>(objects: T[]): T[] {
  if (!Array.isArray(objects)) {
    console.warn("[Proxy转换] batchToRaw 接收到非数组参数，返回空数组");
    return [];
  }

  console.log("[Proxy转换] 开始批量转换", { count: objects.length });
  const results = objects.map((obj) => deepToRaw(obj));
  console.log("[Proxy转换] 批量转换完成");

  return results;
}

/**
 * 安全地转换对象，如果转换失败则使用 JSON 序列化作为后备方案
 *
 * @param obj - 要转换的对象
 * @returns 转换后的对象
 *
 * @example
 * ```typescript
 * const proxy = reactive({ name: 'test' });
 * const raw = safeToRaw(proxy);
 * ```
 */
export function safeToRaw<T>(obj: T): T {
  try {
    return deepToRaw(obj);
  } catch (error: any) {
    console.error("[Proxy转换] 深度转换失败，使用 JSON 序列化降级方案", error);

    try {
      // 降级方案：使用 JSON 序列化
      const serialized = JSON.parse(JSON.stringify(obj));
      console.log("[Proxy转换] JSON 序列化降级方案成功");
      return serialized;
    } catch (fallbackError: any) {
      console.error("[Proxy转换] JSON 序列化降级方案也失败", fallbackError);
      throw new Error(`Proxy 转换失败: ${error.message}`);
    }
  }
}
