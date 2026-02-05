#!/usr/bin/env bun

/**
 * 列出知识库中的所有文档
 */

const KNOWLEDGE_API = 'http://localhost:8912/api';
const DATASET_ID = 'abdbe907-5fe4-431d-83ed-eaaeab34a410';

async function listDocuments() {
  console.log('=== 列出知识库中的所有文档 ===\n');
  console.log('知识库 ID:', DATASET_ID);
  console.log('');

  try {
    const docsResponse = await fetch(`${KNOWLEDGE_API}/datasets/${DATASET_ID}/documents`);
    const docsData = await docsResponse.json();
    
    if (!docsData.success) {
      console.error('❌ 获取文档列表失败:', docsData.error);
      return;
    }
    
    const docs = docsData.data.documents;
    console.log(`找到 ${docs.length} 个文档:\n`);
    
    docs.forEach((doc: any, i: number) => {
      console.log(`${i + 1}. ${doc.originalFilename}`);
      console.log(`   ID: ${doc.id}`);
      console.log(`   状态: ${doc.processingStatus}`);
      console.log(`   文件大小: ${doc.fileSize} bytes`);
      console.log(`   字数: ${doc.extractedMetadata?.wordCount || 0}`);
      console.log(`   页数: ${doc.extractedMetadata?.pageCount || 0}`);
      console.log(`   块数: ${doc.chunkCount || 0}`);
      console.log(`   创建时间: ${doc.createdAt}`);
      console.log(`   预览链接: http://localhost:5173/documents/${doc.id}/preview?datasetId=${DATASET_ID}`);
      console.log('');
    });
  } catch (error: any) {
    console.error('❌ 出错:', error.message);
  }
}

listDocuments().catch(console.error);
