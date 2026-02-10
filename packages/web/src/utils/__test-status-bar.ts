/**
 * 格式校验状态栏测试
 * 
 * 用于验证状态栏组件的功能
 */

import { detectCompatibility, getCompatibilityStatusText } from './compatibility-detector';
import { validateWorkflowFormat } from './workflow-format-validator';

/**
 * 测试兼容性检测
 */
function testCompatibilityDetection() {
  console.log('=== 测试兼容性检测 ===\n');

  // 测试 1: 已支持（包含有效 workflow）
  const supportedMetadata = `---
name: "测试技能"
description: "测试描述"
workflow:
  version: "1.0"
  source: "workflow"
  nodes:
    - id: input_1
      type: input
      label: "输入"
      position: { x: 100, y: 100 }
      config:
        parameters: []
    - id: output_1
      type: output
      label: "输出"
      position: { x: 300, y: 100 }
      config:
        returnType: "object"
        returnDescription: "结果"
  edges:
    - id: e1
      source: input_1
      target: output_1
---`;

  const result1 = detectCompatibility(supportedMetadata);
  console.log('测试 1 - 已支持:', {
    status: result1.status,
    text: getCompatibilityStatusText(result1.status),
    reasons: result1.reasons
  });

  // 测试 2: 可转换（简单代码）
  const convertibleMetadata = `---
name: "简单技能"
description: "简单的 API 调用"
---`;
  const convertibleScript = `
export async function process(input: any) {
  const response = await fetch('https://api.example.com/data');
  const data = await response.json();
  return data;
}
`;

  const result2 = detectCompatibility(convertibleMetadata, convertibleScript);
  console.log('\n测试 2 - 可转换:', {
    status: result2.status,
    text: getCompatibilityStatusText(result2.status),
    reasons: result2.reasons
  });

  // 测试 3: 需手动适配（包含类定义）
  const manualMetadata = `---
name: "复杂技能"
description: "包含类定义"
---`;
  const manualScript = `
class DataProcessor {
  process(data: any) {
    return data;
  }
}

export async function process(input: any) {
  const processor = new DataProcessor();
  return processor.process(input);
}
`;

  const result3 = detectCompatibility(manualMetadata, manualScript);
  console.log('\n测试 3 - 需手动适配:', {
    status: result3.status,
    text: getCompatibilityStatusText(result3.status),
    reasons: result3.reasons
  });

  // 测试 4: 旧格式（无 workflow 无 script）
  const legacyMetadata = `---
name: "旧技能"
description: "旧格式技能"
---`;

  const result4 = detectCompatibility(legacyMetadata);
  console.log('\n测试 4 - 旧格式:', {
    status: result4.status,
    text: getCompatibilityStatusText(result4.status),
    reasons: result4.reasons
  });
}

/**
 * 测试格式校验
 */
function testFormatValidation() {
  console.log('\n\n=== 测试格式校验 ===\n');

  // 测试 1: 有效的 workflow
  const validMetadata = `---
name: "测试技能"
description: "测试描述"
workflow:
  version: "1.0"
  source: "workflow"
  nodes:
    - id: input_1
      type: input
      label: "输入"
      position: { x: 100, y: 100 }
      config:
        parameters: []
    - id: output_1
      type: output
      label: "输出"
      position: { x: 300, y: 100 }
      config:
        returnType: "object"
        returnDescription: "结果"
  edges:
    - id: e1
      source: input_1
      target: output_1
---`;

  const result1 = validateWorkflowFormat(validMetadata);
  console.log('测试 1 - 有效 workflow:', {
    valid: result1.valid,
    errorCount: result1.errors.length,
    warningCount: result1.warnings.length,
    fixableCount: result1.fixable.length
  });

  // 测试 2: 缺少 input 节点
  const missingInputMetadata = `---
name: "测试技能"
description: "测试描述"
workflow:
  version: "1.0"
  source: "workflow"
  nodes:
    - id: output_1
      type: output
      label: "输出"
      position: { x: 300, y: 100 }
      config:
        returnType: "object"
        returnDescription: "结果"
  edges: []
---`;

  const result2 = validateWorkflowFormat(missingInputMetadata);
  console.log('\n测试 2 - 缺少 input 节点:', {
    valid: result2.valid,
    errorCount: result2.errors.length,
    errors: result2.errors.map(e => e.message),
    fixableCount: result2.fixable.length
  });

  // 测试 3: 无 workflow 字段
  const noWorkflowMetadata = `---
name: "测试技能"
description: "测试描述"
---`;

  const result3 = validateWorkflowFormat(noWorkflowMetadata);
  console.log('\n测试 3 - 无 workflow 字段:', {
    valid: result3.valid,
    errorCount: result3.errors.length,
    warningCount: result3.warnings.length
  });
}

/**
 * 运行所有测试
 */
export function runStatusBarTests() {
  console.log('开始测试格式校验状态栏功能...\n');
  
  try {
    testCompatibilityDetection();
    testFormatValidation();
    
    console.log('\n\n✓ 所有测试完成');
  } catch (error: any) {
    console.error('\n\n✗ 测试失败:', error.message);
    console.error(error.stack);
  }
}

// 如果直接运行此文件，执行测试
if (import.meta.url === `file://${process.argv[1]}`) {
  runStatusBarTests();
}
