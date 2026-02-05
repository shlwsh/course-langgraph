#!/usr/bin/env bun

/**
 * 删除损坏的文档并重新上传正确的文件
 */

import { createHash } from 'crypto';
import { readFileSync, statSync } from 'fs';
import { basename } from 'path';

const KNOWLEDGE_API = 'http://localhost:8912/api';
const DOCUMENT_ID = 'b8d6f133-c0a1-4332-ad27-d109ca191f57';
const DATASET_ID = 'abdbe907-5fe4-431d-83ed-eaaeab34a410';
const SOURCE_FILE = '/Users/shihonglei/Downloads/HIS厂商AI转型策略报告.pdf';

async function deleteAndReupload() {
  console.log('=== 删除损坏文档并重新上传 ===\n');

  // 1. 删除损坏的文档
  console.log('1. 删除损坏的文档...');
  console.log('   文档 ID:', DOCUMENT_ID);
  
  try {
    const deleteResponse = await fetch(`${KNOWLEDGE_API}/documents/${DOCUMENT_ID}`, {
      method: 'DELETE'
    });
    
    const deleteData = await deleteResponse.json();
    
    if (deleteData.success) {
      console.log('   ✅ 文档已删除');
    } else {
      console.error('   ❌ 删除失败:', deleteData.error);
      return;
    }
  } catch (error: any) {
    console.error('   ❌ 删除出错:', error.message);
    return;
  }
  
  console.log('');

  // 2. 计算源文件的校验和
  console.log('2. 准备上传文件...');
  console.log('   源文件:', SOURCE_FILE);
  
  const fileBuffer = readFileSync(SOURCE_FILE);
  const fileStats = statSync(SOURCE_FILE);
  const checksum = createHash('sha256').update(fileBuffer).digest('hex');
  
  console.log('   文件大小:', fileStats.size, 'bytes');
  console.log('   SHA-256:', checksum);
  console.log('');

  // 3. 上传文件（带校验和）
  console.log('3. 上传文件到知识库...');
  console.log('   知识库 ID:', DATASET_ID);
  
  const formData = new FormData();
  const blob = new Blob([fileBuffer], { type: 'application/pdf' });
  formData.append('files', blob, basename(SOURCE_FILE));
  formData.append('checksums', JSON.stringify({
    [basename(SOURCE_FILE)]: checksum
  }));
  
  try {
    const uploadResponse = await fetch(`${KNOWLEDGE_API}/datasets/${DATASET_ID}/documents`, {
      method: 'POST',
      body: formData
    });
    
    const uploadData = await uploadResponse.json();
    
    if (uploadData.success) {
      console.log('   ✅ 上传成功');
      console.log('');
      
      const newDoc = uploadData.data.documents[0];
      console.log('4. 新文档信息:');
      console.log('   - ID:', newDoc.id);
      console.log('   - 文件名:', newDoc.originalFilename);
      console.log('   - 文件大小:', newDoc.fileSize, 'bytes');
      console.log('   - 处理状态:', newDoc.processingStatus);
      console.log('');
      
      // 5. 监控处理进度
      console.log('5. 监控处理进度...');
      console.log('   (按 Ctrl+C 停止监控)\n');
      
      await monitorProgress(newDoc.id);
    } else {
      console.error('   ❌ 上传失败:', uploadData.error);
      if (uploadData.data?.failed?.length > 0) {
        console.error('   失败详情:', uploadData.data.failed[0]);
      }
    }
  } catch (error: any) {
    console.error('   ❌ 上传出错:', error.message);
  }
}

async function monitorProgress(documentId: string) {
  const startTime = Date.now();
  let lastStatus = '';
  
  while (true) {
    try {
      const response = await fetch(`${KNOWLEDGE_API}/documents/${documentId}`);
      const data = await response.json();
      
      if (!data.success) {
        console.error('   ❌ 获取状态失败:', data.error);
        break;
      }
      
      const doc = data.data;
      const status = doc.processingStatus;
      
      if (status !== lastStatus) {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`   [${elapsed}s] 状态: ${status}`);
        
        if (status === 'completed') {
          console.log('');
          console.log('✅ 处理完成！');
          console.log('   - 字数:', doc.extractedMetadata?.wordCount || 0);
          console.log('   - 页数:', doc.extractedMetadata?.pageCount || 0);
          console.log('   - 块数:', doc.chunkCount || 0);
          console.log('');
          console.log('📄 查看文档:');
          console.log(`   http://localhost:5173/documents/${documentId}/preview?datasetId=${DATASET_ID}`);
          break;
        } else if (status === 'failed') {
          console.log('');
          console.error('❌ 处理失败');
          break;
        }
        
        lastStatus = status;
      }
      
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (error: any) {
      console.error('   ❌ 监控出错:', error.message);
      break;
    }
  }
}

deleteAndReupload().catch(console.error);
