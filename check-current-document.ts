#!/usr/bin/env bun

/**
 * 检查当前显示的文档状态
 */

const KNOWLEDGE_API = 'http://localhost:8912/api';
const DOCUMENT_ID_FROM_URL = '8affd9f6-9010-4d1e-91c1-1621ab7a2817'; // 从 URL 中提取

async function checkDocument() {
  console.log('=== 检查当前文档状态 ===\n');

  // 1. 获取文档信息
  console.log('1. 获取文档信息...');
  console.log('   文档 ID:', DOCUMENT_ID_FROM_URL);
  
  try {
    const docResponse = await fetch(`${KNOWLEDGE_API}/documents/${DOCUMENT_ID_FROM_URL}`);
    const docData = await docResponse.json();
    
    if (!docData.success) {
      console.error('   ❌ 获取文档失败:', docData.error);
      return;
    }
    
    const doc = docData.data;
    console.log('   ✅ 文档信息:');
    console.log('   - ID:', doc.id);
    console.log('   - 原始文件名:', doc.originalFilename);
    console.log('   - 文件大小:', doc.fileSize, 'bytes');
    console.log('   - 处理状态:', doc.processingStatus);
    console.log('   - 字数:', doc.extractedMetadata?.wordCount || 0);
    console.log('   - 页数:', doc.extractedMetadata?.pageCount || 0);
    console.log('   - 块数:', doc.chunkCount || 0);
    console.log('   - 创建时间:', doc.createdAt);
    console.log('');
    
    // 2. 获取 PageIndex
    console.log('2. 获取 PageIndex...');
    const pageIndexResponse = await fetch(`${KNOWLEDGE_API}/documents/${DOCUMENT_ID_FROM_URL}/pageindex`);
    const pageIndexData = await pageIndexResponse.json();
    
    if (pageIndexData.success && pageIndexData.data.markdown) {
      console.log('   ✅ PageIndex 存在');
      console.log('   - Markdown 长度:', pageIndexData.data.markdown.length, '字符');
      console.log('   - 前 500 字符:');
      console.log('   ' + '='.repeat(60));
      console.log(pageIndexData.data.markdown.substring(0, 500));
      console.log('   ' + '='.repeat(60));
    } else {
      console.log('   ⚠️  PageIndex 不存在或为空');
    }
    console.log('');
    
    // 3. 列出知识库中的所有文档
    console.log('3. 列出知识库中的所有文档...');
    const DATASET_ID = 'abdbe907-5fe4-431d-83ed-eaaeab34a410';
    const docsResponse = await fetch(`${KNOWLEDGE_API}/datasets/${DATASET_ID}/documents`);
    const docsData = await docsResponse.json();
    
    if (docsData.success) {
      const docs = docsData.data.documents;
      console.log('   ✅ 找到', docs.length, '个文档:');
      docs.forEach((d: any, i: number) => {
        console.log(`   ${i + 1}. ${d.originalFilename}`);
        console.log(`      - ID: ${d.id}`);
        console.log(`      - 状态: ${d.processingStatus}`);
        console.log(`      - 字数: ${d.extractedMetadata?.wordCount || 0}`);
        console.log(`      - 创建时间: ${d.createdAt}`);
      });
    }
  } catch (error: any) {
    console.error('   ❌ 出错:', error.message);
  }
}

checkDocument().catch(console.error);
