/**
 * 防抖和节流工具函数
 */

/**
 * 防抖函数
 * 在事件被触发n毫秒后再执行回调，如果在这n毫秒内又被触发，则重新计时
 *
 * @param func 要防抖的函数
 * @param wait 等待时间（毫秒）
 * @returns 防抖后的函数
 *
 * @example
 * const debouncedSave = debounce(() => {
 *   console.log('保存数据');
 * }, 500);
 *
 * // 多次调用只会执行最后一次
 * debouncedSave();
 * debouncedSave();
 * debouncedSave(); // 只有这次会在500ms后执行
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (this: any, ...args: Parameters<T>) {
    const context = this;

    // 清除之前的定时器
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }

    // 设置新的定时器
    timeoutId = setTimeout(() => {
      func.apply(context, args);
      timeoutId = null;
    }, wait);
  };
}

/**
 * 节流函数
 * 规定在一个单位时间内，只能触发一次函数。如果这个单位时间内触发多次函数，只有一次生效
 *
 * @param func 要节流的函数
 * @param wait 等待时间（毫秒）
 * @returns 节流后的函数
 *
 * @example
 * const throttledScroll = throttle(() => {
 *   console.log('滚动事件');
 * }, 200);
 *
 * // 200ms内多次调用只会执行一次
 * window.addEventListener('scroll', throttledScroll);
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let lastTime = 0;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (this: any, ...args: Parameters<T>) {
    const context = this;
    const now = Date.now();

    // 如果距离上次执行的时间小于等待时间，则设置定时器
    if (now - lastTime < wait) {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }

      timeoutId = setTimeout(
        () => {
          lastTime = now;
          func.apply(context, args);
          timeoutId = null;
        },
        wait - (now - lastTime),
      );
    } else {
      // 否则立即执行
      lastTime = now;
      func.apply(context, args);
    }
  };
}

/**
 * 防抖函数（立即执行版本）
 * 立即执行函数，然后在n毫秒内不再触发
 *
 * @param func 要防抖的函数
 * @param wait 等待时间（毫秒）
 * @returns 防抖后的函数
 *
 * @example
 * const debouncedClick = debounceImmediate(() => {
 *   console.log('点击事件');
 * }, 1000);
 *
 * // 第一次点击立即执行，之后1秒内的点击都会被忽略
 * debouncedClick(); // 立即执行
 * debouncedClick(); // 被忽略
 * debouncedClick(); // 被忽略
 */
export function debounceImmediate<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (this: any, ...args: Parameters<T>) {
    const context = this;
    const callNow = timeoutId === null;

    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }

    timeoutId = setTimeout(() => {
      timeoutId = null;
    }, wait);

    if (callNow) {
      func.apply(context, args);
    }
  };
}
