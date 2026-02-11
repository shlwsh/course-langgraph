/**
 * 兼容性检测器测试脚本
 * 
 * 用于验证兼容性检测功能是否正常工作
 */

import { detectCompatibility, getCompatibilityStatusText, getCompatibilityStatusType } from './compatibility-detector';

// 测试用例 1: 已支持（包含有效的 workflow 字段）
const testCase1 = `---
name: 测试技能
description: 测试描述
workflow:
  version: "1.0"
  source: "workflow"
  nodes:
    - id: input_1
      type: input
      label: 输入
      position: { x: 100, y: 100 }
      config:
        parameters: []
  edges: []
---`;

// 测试用例 2: 可转换（简单代码）
const testCase2 = `---
name: 测试技能
description: 测试描述
---`;

const simpleScript = `
export async function process(input: any) {
  const response = await fetch('https://api.example.com');
  const data = await response.json();
  return data;
}
`;

// 测试用例 3: 需手动适配（包含递归函数）
const complexScript = `
export function factorial(n: number): number {
  if (n <= 1) return 1;
  return n * factorial(n - 1);
}

export async function process(input: any) {
  return factorial(input.value);
}
`;

// 测试用例 4: 需手动适配（包含类定义）
const classScript = `
class Calculator {
  add(a: number, b: number): number {
    return a + b;
  }
}

export async function process(input: any) {
  const calc = new Calculator();
  return calc.add(input.a, input.b);
}
`;

console.log('=== 兼容性检测器测试 ===\n');

// 测试 1: 已支持
console.log('测试 1: 已支持（包含有效 workflow）');
const result1 = detectCompatibility(testCase1);
console.log('状态:', getCompatibilityStatusText(result1.status));
console.log('类型:', getCompatibilityStatusType(result1.status));
console.log('原因:', result1.reasons || '无');
console.log('');

// 测试 2: 可转换
console.log('测试 2: 可转换（简单代码）');
const result2 = detectCompatibility(testCase2, simpleScript);
console.log('状态:', getCompatibilityStatusText(result2.status));
console.log('类型:', getCompatibilityStatusType(result2.status));
console.log('原因:', result2.reasons || '无');
console.log('');

// 测试 3: 需手动适配（递归）
console.log('测试 3: 需手动适配（递归函数）');
const result3 = detectCompatibility(testCase2, complexScript);
console.log('状态:', getCompatibilityStatusText(result3.status));
console.log('类型:', getCompatibilityStatusType(result3.status));
console.log('原因:', result3.reasons);
console.log('');

// 测试 4: 需手动适配（类定义）
console.log('测试 4: 需手动适配（类定义）');
const result4 = detectCompatibility(testCase2, classScript);
console.log('状态:', getCompatibilityStatusText(result4.status));
console.log('类型:', getCompatibilityStatusType(result4.status));
console.log('原因:', result4.reasons);
console.log('');

// 测试 5: 旧格式
console.log('测试 5: 旧格式（无 workflow 无 script）');
const result5 = detectCompatibility(testCase2);
console.log('状态:', getCompatibilityStatusText(result5.status));
console.log('类型:', getCompatibilityStatusType(result5.status));
console.log('原因:', result5.reasons);
console.log('');

console.log('=== 测试完成 ===');
