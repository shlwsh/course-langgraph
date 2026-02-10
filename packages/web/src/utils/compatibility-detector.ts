/**
 * 兼容性检测器
 * 
 * 检测技能是否支持工作流模式，以及如何使其支持。
 * 识别不支持的代码模式，提供转换建议。
 */

import type { CompatibilityResult, CompatibilityStatus } from '../types/workflow-dsl';
import { parseWorkflowDSL } from './workflow-dsl-parser';

/**
 * 检测技能的工作流兼容性
 * 
 * @param metadata - SKILL.md frontmatter 内容
 * @param script - process.ts 内容（可选）
 * @returns 兼容性检测结果
 */
export function detectCompatibility(
  metadata: string,
  script?: string
): CompatibilityResult {
  const reasons: string[] = [];

  try {
    // 1. 尝试解析 workflow 字段
    const parseResult = parseWorkflowDSL(metadata);

    if (parseResult.success && parseResult.data) {
      // 有有效的 workflow 定义
      return {
        status: 'supported',
        reasons: []
      };
    }

    // 2. 没有 workflow 字段，检查是否可以转换
    if (!script || script.trim() === '') {
      // 没有 script，属于旧格式
      return {
        status: 'legacy',
        reasons: ['技能没有定义 workflow 字段，也没有 process.ts 脚本']
      };
    }

    // 3. 检测不支持的代码模式
    const unsupportedPatterns = detectUnsupportedCodePatterns(script);

    if (unsupportedPatterns.length > 0) {
      // 有不支持的代码模式，需要手动适配
      return {
        status: 'manual',
        reasons: unsupportedPatterns
      };
    }

    // 4. 代码结构简单，可以转换
    return {
      status: 'convertible',
      reasons: []
    };
  } catch (error: any) {
    console.error('兼容性检测失败:', error);
    return {
      status: 'manual',
      reasons: [`检测失败: ${error.message}`]
    };
  }
}

/**
 * 检测不支持的代码模式
 * 
 * @param script - TypeScript/JavaScript 代码
 * @returns 不支持的模式列表
 */
function detectUnsupportedCodePatterns(script: string): string[] {
  const patterns: string[] = [];

  // 1. 检测递归函数
  // 匹配函数定义中调用自身的模式
  const functionNameMatch = script.match(/function\s+(\w+)\s*\(/);
  if (functionNameMatch) {
    const functionName = functionNameMatch[1];
    const functionBodyStart = script.indexOf('{', script.indexOf(functionName));
    const functionBodyEnd = findMatchingBrace(script, functionBodyStart);
    
    if (functionBodyEnd > functionBodyStart) {
      const functionBody = script.substring(functionBodyStart, functionBodyEnd);
      const recursiveCallPattern = new RegExp(`\\b${functionName}\\s*\\(`, 'g');
      
      if (recursiveCallPattern.test(functionBody)) {
        patterns.push('包含递归函数调用');
      }
    }
  }

  // 2. 检测类定义
  if (/\bclass\s+\w+/.test(script)) {
    patterns.push('包含类定义');
  }

  // 3. 检测生成器函数
  if (/function\s*\*/.test(script) || /\byield\b/.test(script)) {
    patterns.push('包含生成器函数');
  }

  // 4. 检测 eval 或 Function 构造函数
  if (/\beval\s*\(/.test(script) || /\bnew\s+Function\s*\(/.test(script)) {
    patterns.push('包含动态代码生成（eval/Function）');
  }

  // 5. 检测装饰器
  if (/@\w+/.test(script)) {
    patterns.push('包含装饰器');
  }

  // 6. 检测复杂的异步模式
  // 检测 Promise.race 或复杂的 Promise 组合
  if (/Promise\.race\s*\(/.test(script)) {
    patterns.push('包含复杂的 Promise.race 模式');
  }

  // 7. 检测动态导入
  if (/\bimport\s*\(/.test(script)) {
    patterns.push('包含动态导入');
  }

  // 8. 检测 with 语句
  if (/\bwith\s*\(/.test(script)) {
    patterns.push('包含 with 语句');
  }

  // 9. 检测复杂的嵌套逻辑（超过 5 层）
  const maxNestingLevel = calculateMaxNestingLevel(script);
  if (maxNestingLevel > 5) {
    patterns.push(`代码嵌套层级过深（${maxNestingLevel} 层）`);
  }

  // 10. 检测复杂的正则表达式操作
  if (/\.replace\s*\([^,]+,\s*function/.test(script)) {
    patterns.push('包含复杂的正则表达式替换回调');
  }

  return patterns;
}

/**
 * 查找匹配的右花括号
 * 
 * @param str - 字符串
 * @param startIndex - 左花括号的位置
 * @returns 匹配的右花括号位置，未找到返回 -1
 */
function findMatchingBrace(str: string, startIndex: number): number {
  let count = 1;
  let i = startIndex + 1;

  while (i < str.length && count > 0) {
    if (str[i] === '{') {
      count++;
    } else if (str[i] === '}') {
      count--;
    }
    i++;
  }

  return count === 0 ? i - 1 : -1;
}

/**
 * 计算最大嵌套层级
 * 
 * @param script - 代码字符串
 * @returns 最大嵌套层级
 */
function calculateMaxNestingLevel(script: string): number {
  let maxLevel = 0;
  let currentLevel = 0;
  let inString = false;
  let stringChar = '';
  let inComment = false;
  let inMultiLineComment = false;

  for (let i = 0; i < script.length; i++) {
    const char = script[i];
    const nextChar = i < script.length - 1 ? script[i + 1] : '';

    // 处理注释
    if (!inString) {
      if (char === '/' && nextChar === '/') {
        inComment = true;
        i++;
        continue;
      }
      if (char === '/' && nextChar === '*') {
        inMultiLineComment = true;
        i++;
        continue;
      }
      if (inMultiLineComment && char === '*' && nextChar === '/') {
        inMultiLineComment = false;
        i++;
        continue;
      }
      if (inComment && char === '\n') {
        inComment = false;
        continue;
      }
    }

    if (inComment || inMultiLineComment) {
      continue;
    }

    // 处理字符串
    if ((char === '"' || char === "'" || char === '`') && (i === 0 || script[i - 1] !== '\\')) {
      if (!inString) {
        inString = true;
        stringChar = char;
      } else if (char === stringChar) {
        inString = false;
        stringChar = '';
      }
      continue;
    }

    if (inString) {
      continue;
    }

    // 计算嵌套层级
    if (char === '{') {
      currentLevel++;
      maxLevel = Math.max(maxLevel, currentLevel);
    } else if (char === '}') {
      currentLevel--;
    }
  }

  return maxLevel;
}

/**
 * 获取兼容性状态的显示文本
 * 
 * @param status - 兼容性状态
 * @returns 显示文本
 */
export function getCompatibilityStatusText(status: CompatibilityStatus): string {
  const statusMap: Record<CompatibilityStatus, string> = {
    'supported': '已支持',
    'convertible': '可转换',
    'manual': '需手动适配',
    'legacy': '旧格式'
  };

  return statusMap[status] || '未知';
}

/**
 * 获取兼容性状态的颜色
 * 
 * @param status - 兼容性状态
 * @returns Element Plus 颜色类型
 */
export function getCompatibilityStatusType(
  status: CompatibilityStatus
): 'success' | 'warning' | 'info' | 'danger' {
  const typeMap: Record<CompatibilityStatus, 'success' | 'warning' | 'info' | 'danger'> = {
    'supported': 'success',
    'convertible': 'warning',
    'manual': 'info',
    'legacy': 'info'
  };

  return typeMap[status] || 'info';
}
