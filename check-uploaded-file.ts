#!/usr/bin/env bun

/**
 * 检查上传后的文件
 */

import { writeFileSync } from 'fs';
import { createHash } from 'crypto';

const KNOWLEDGE_API = 'http://localhost:8912/api';
const DOCUMENT_ID = '6898745b-8e7d-4802-92de-d69b3a07221f';
const ORIGINAL_FILE = '/Users/shihonglei/Downloads/集人字（2026）第02号关于成立AI医疗事业部及人事任命的公告.pdf';

async function checkFile() {
  console.log('=== 检查上传后的文件 ===\n');

  // 1. 下载上传后的文件
  console.log('1. 下载上传后的文件...');
  const downloadResponse = await fetch(`${KNOWLEDGE_API}/documents/${DOCUMENT_ID}/download`);
  
  if (!downloadResponse.ok) {
    console.error('❌ 下载失败:', downloadResponse.status);
    return;
  }
  
  const uploadedBuffer = await downloadResponse.arrayBuffer();
  const uploadedFile = './uploaded-file.pdf';
  writeFileSync(uploadedFile, Buffer.from(uploadedBuffer));
  
  console.log('   ✅ 下载成功');
  console.log('   - 文件大小:', uploadedBuffer.byteLength, 'bytes');
  
  const uploadedHash = createHash('sha256').update(Buffer.from(uploadedBuffer)).digest('hex');
  console.log('   - SHA-256:', uploadedHash);
  console.log('');
  
  // 2. 计算原始文件的哈希
  console.log('2. 计算原始文件哈希...');
  const { readFileSync } = await import('fs');
  const originalBuffer = readFileSync(ORIGINAL_FILE);
  const originalHash = createHash('sha256').update(originalBuffer).digest('hex');
  
  console.log('   - 原始文件大小:', originalBuffer.length, 'bytes');
  console.log('   - SHA-256:', originalHash);
  console.log('');
  
  // 3. 对比
  console.log('3. 对比结果:');
  console.log('   - 大小匹配:', uploadedBuffer.byteLength === originalBuffer.length ? '✅' : '❌');
  console.log('   - 哈希匹配:', uploadedHash === originalHash ? '✅' : '❌');
  console.log('');
  
  // 4. 测试上传后的文件 OCR
  console.log('4. 测试上传后的文件 OCR...');
  const { execSync } = await import('child_process');
  
  try {
    const result = execSync(`bun run test-pdf-ocr.ts "${uploadedFile}"`, { 
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024
    });
    console.log(result);
  } catch (error: any) {
    console.error('   ❌ OCR 测试失败:', error.message);
  }
}

checkFile().catch(console.error);
