/**
 * 深度比较工具函数
 */

/**
 * 深度比较两个值是否相等
 * 支持对象、数组、基本类型的比较，并处理循环引用
 *
 * @param a 第一个值
 * @param b 第二个值
 * @returns 是否相等
 *
 * @example
 * isEqual({ a: 1, b: 2 }, { a: 1, b: 2 }); // true
 * isEqual([1, 2, 3], [1, 2, 3]); // true
 * isEqual({ a: { b: 1 } }, { a: { b: 1 } }); // true
 */
export function isEqual(a: any, b: any): boolean {
  // 使用 WeakMap 来跟踪已访问的对象，避免循环引用
  const visited = new WeakMap<any, any>();

  function deepEqual(x: any, y: any): boolean {
    // 1. 严格相等检查（包括 NaN）
    if (Object.is(x, y)) {
      return true;
    }

    // 2. 类型检查
    if (typeof x !== typeof y) {
      return false;
    }

    // 3. null 检查
    if (x === null || y === null) {
      return x === y;
    }

    // 4. 基本类型检查
    if (typeof x !== "object") {
      return x === y;
    }

    // 5. 循环引用检查
    if (visited.has(x)) {
      return visited.get(x) === y;
    }
    visited.set(x, y);

    // 6. Date 对象检查
    if (x instanceof Date && y instanceof Date) {
      return x.getTime() === y.getTime();
    }

    // 7. RegExp 对象检查
    if (x instanceof RegExp && y instanceof RegExp) {
      return x.toString() === y.toString();
    }

    // 8. 数组检查
    if (Array.isArray(x) && Array.isArray(y)) {
      if (x.length !== y.length) {
        return false;
      }

      for (let i = 0; i < x.length; i++) {
        if (!deepEqual(x[i], y[i])) {
          return false;
        }
      }

      return true;
    }

    // 9. 对象检查
    if (x.constructor !== y.constructor) {
      return false;
    }

    const keysX = Object.keys(x);
    const keysY = Object.keys(y);

    if (keysX.length !== keysY.length) {
      return false;
    }

    for (const key of keysX) {
      if (!keysY.includes(key)) {
        return false;
      }

      if (!deepEqual(x[key], y[key])) {
        return false;
      }
    }

    return true;
  }

  return deepEqual(a, b);
}

/**
 * 深度克隆一个值
 * 支持对象、数组、Date、RegExp 等类型，并处理循环引用
 *
 * @param value 要克隆的值
 * @returns 克隆后的值
 *
 * @example
 * const obj = { a: 1, b: { c: 2 } };
 * const cloned = deepClone(obj);
 * cloned.b.c = 3;
 * console.log(obj.b.c); // 2 (原对象未被修改)
 */
export function deepClone<T>(value: T): T {
  // 使用 WeakMap 来跟踪已克隆的对象，避免循环引用
  const cloned = new WeakMap<any, any>();

  function clone(val: any): any {
    // 1. 基本类型直接返回
    if (val === null || typeof val !== "object") {
      return val;
    }

    // 2. 循环引用检查
    if (cloned.has(val)) {
      return cloned.get(val);
    }

    // 3. Date 对象
    if (val instanceof Date) {
      return new Date(val.getTime());
    }

    // 4. RegExp 对象
    if (val instanceof RegExp) {
      return new RegExp(val.source, val.flags);
    }

    // 5. 数组
    if (Array.isArray(val)) {
      const arr: any[] = [];
      cloned.set(val, arr);

      for (let i = 0; i < val.length; i++) {
        arr[i] = clone(val[i]);
      }

      return arr;
    }

    // 6. 对象
    const obj: any = {};
    cloned.set(val, obj);

    for (const key in val) {
      if (val.hasOwnProperty(key)) {
        obj[key] = clone(val[key]);
      }
    }

    return obj;
  }

  return clone(value);
}

/**
 * 浅比较两个对象是否相等
 * 只比较第一层属性
 *
 * @param a 第一个对象
 * @param b 第二个对象
 * @returns 是否相等
 *
 * @example
 * shallowEqual({ a: 1, b: 2 }, { a: 1, b: 2 }); // true
 * shallowEqual({ a: { b: 1 } }, { a: { b: 1 } }); // false (引用不同)
 */
export function shallowEqual(a: any, b: any): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (
    typeof a !== "object" ||
    a === null ||
    typeof b !== "object" ||
    b === null
  ) {
    return false;
  }

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);

  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    if (!b.hasOwnProperty(key) || !Object.is(a[key], b[key])) {
      return false;
    }
  }

  return true;
}
