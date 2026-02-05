/**
 * 检查文件的真实哈希值
 */

import { createHash } from 'crypto';
import { readFileSync } from 'fs';

const filePath = '/Users/shihonglei/Documents/徐永霞案一审判决.pdf';

console.log('📋 检查文件哈希\n');
console.log(`文件: ${filePath}\n`);

try {
  const buffer = readFileSync(filePath);
  const hash = createHash('sha256').update(buffer).digest('hex');
  
  console.log(`文件大小: ${buffer.length} bytes`);
  console.log(`SHA-256: ${hash}`);
  console.log(`前16位: ${hash.substring(0, 16)}`);
  
  console.log('\n对比:');
  console.log(`客户端: edd4b50e921f4424`);
  console.log(`服务端: 02fbd75024c3e169`);
  console.log(`实际值: ${hash.substring(0, 16)}`);
  
  if (hash.startsWith('edd4b50e921f4424')) {
    console.log('\n✅ 客户端计算正确');
  } else if (hash.startsWith('02fbd75024c3e169')) {
    console.log('\n✅ 服务端计算正确');
  } else {
    console.log('\n❌ 两者都不正确！');
  }
  
} catch (error: any) {
  console.error('❌ 错误:', error.message);
}
