/**
 * 配置验证测试脚本
 */

import { config } from '../config/index';
import { validateAndPrint } from '../config/validator';

console.log('========================================');
console.log('配置验证测试');
console.log('========================================');
console.log('');

// 执行验证
const isValid = validateAndPrint();

console.log('');
console.log('========================================');
console.log('详细配置信息');
console.log('========================================');
console.log('');

// 打印所有配置（隐藏敏感信息）
const configKeys = Object.keys(config).sort();
configKeys.forEach((key) => {
  let value = (config as any)[key];
  
  // 隐藏敏感信息
  if (key.includes('KEY') || key.includes('PASSWORD') || key.includes('SECRET')) {
    value = '****';
  } else if (key === 'DATABASE_URL' && typeof value === 'string') {
    value = value.replace(/:[^:@]+@/, ':****@');
  }
  
  console.log(`${key}: ${value}`);
});

console.log('');
console.log('========================================');
console.log(`验证结果: ${isValid ? '✅ 通过' : '❌ 失败'}`);
console.log('========================================');

process.exit(isValid ? 0 : 1);
