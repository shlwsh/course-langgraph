/**
 * 安全的 JSON 序列化工具
 * 在序列化前清理所有无效的 Unicode 字符
 */

import { cleanJsonStrings } from "./text-cleaner";

/**
 * 安全地将对象序列化为 JSON 字符串
 * 自动清理所有无效的 Unicode 字符
 * @param obj 要序列化的对象
 * @returns 清理后的 JSON 字符串
 */
export function safeJsonStringify(obj: any): string {
  try {
    // 先清理对象中的所有字符串
    const cleaned = cleanJsonStrings(obj);
    // 然后序列化
    return JSON.stringify(cleaned);
  } catch (error: any) {
    console.error("JSON stringify error:", error.message);
    // 如果还是失败，返回空对象
    return "{}";
  }
}

/**
 * 安全地解析 JSON 字符串
 * @param str JSON 字符串
 * @param defaultValue 解析失败时的默认值
 * @returns 解析后的对象
 */
export function safeJsonParse(str: string, defaultValue: any = {}): any {
  try {
    return JSON.parse(str);
  } catch (error: any) {
    console.error("JSON parse error:", error.message);
    return defaultValue;
  }
}
