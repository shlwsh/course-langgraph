/**
 * 格式校验功能测试
 * 
 * 用于验证实时格式校验功能是否正常工作
 */

import { validateWorkflowFormat } from './workflow-format-validator';

// 测试用例 1: 有效的工作流 YAML
const validYaml = `---
name: "测试技能"
description: "这是一个测试技能"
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
    - id: output_1
      type: output
      label: 输出
      position: { x: 500, y: 100 }
      config:
        returnType: object
        returnDescription: 执行结果
  edges:
    - id: e_input_1_output_1
      source: input_1
      target: output_1
---`;

// 测试用例 2: 缺少 input 节点
const missingInputYaml = `---
name: "测试技能"
description: "这是一个测试技能"
workflow:
  version: "1.0"
  source: "workflow"
  nodes:
    - id: output_1
      type: output
      label: 输出
      position: { x: 500, y: 100 }
      config:
        returnType: object
        returnDescription: 执行结果
  edges: []
---`;

// 测试用例 3: 节点 ID 重复
const duplicateIdYaml = `---
name: "测试技能"
description: "这是一个测试技能"
workflow:
  version: "1.0"
  source: "workflow"
  nodes:
    - id: node_1
      type: input
      label: 输入
      position: { x: 100, y: 100 }
      config:
        parameters: []
    - id: node_1
      type: output
      label: 输出
      position: { x: 500, y: 100 }
      config:
        returnType: object
        returnDescription: 执行结果
  edges: []
---`;

// 执行测试
console.log('=== 测试 1: 有效的工作流 YAML ===');
const result1 = validateWorkflowFormat(validYaml);
console.log('校验结果:', {
  valid: result1.valid,
  errorCount: result1.errors.length,
  warningCount: result1.warnings.length
});
console.log('预期: valid=true, errorCount=0');
console.log('');

console.log('=== 测试 2: 缺少 input 节点 ===');
const result2 = validateWorkflowFormat(missingInputYaml);
console.log('校验结果:', {
  valid: result2.valid,
  errorCount: result2.errors.length,
  warningCount: result2.warnings.length
});
console.log('错误信息:', result2.errors.map(e => e.message));
console.log('可修复项:', result2.fixable.length);
console.log('预期: valid=false, errorCount>0, 包含"缺少 input 节点"错误');
console.log('');

console.log('=== 测试 3: 节点 ID 重复 ===');
const result3 = validateWorkflowFormat(duplicateIdYaml);
console.log('校验结果:', {
  valid: result3.valid,
  errorCount: result3.errors.length,
  warningCount: result3.warnings.length
});
console.log('错误信息:', result3.errors.map(e => e.message));
console.log('可修复项:', result3.fixable.length);
console.log('预期: valid=false, errorCount>0, 包含"节点 ID 重复"错误');
console.log('');

console.log('=== 所有测试完成 ===');
