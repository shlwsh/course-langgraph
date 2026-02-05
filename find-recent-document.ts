#!/usr/bin/env bun

/**
 * 查找最近上传的文档
 */

const KNOWLEDGE_API = 'http://localhost:8912/api';

async function findRecentDocument() {
  console.log('=== 查找最近上传的文档 ===\n');

  // 1. 获取所有知识库
  console.log('1. 获取所有知识库...');
  const datasetsResponse = await fetch(`${KNOWLEDGE_API}/datasets`);
  const datasetsData = await datasetsResponse.json();
  
  if (!datasetsData.success) {
    console.error('❌ 获取知识库列表失败');
    return;
  }
  
  const datasets = datasetsData.data.datasets;
  console.log(`   找到 ${datasets.length} 个知识库\n`);
  
  // 2. 遍历所有知识库，查找最近的文档
  let allDocuments: any[] = [];
  
  for (const dataset of datasets) {
    const docsResponse = await fetch(`${KNOWLEDGE_API}/datasets/${dataset.id}/documents`);
    const docsData = await docsResponse.json();
    
    if (docsData.success) {
      const docs = docsData.data.documents.map((doc: any) => ({
        ...doc,
        datasetName: dataset.name,
        datasetId: dataset.id
      }));
      allDocuments = allDocuments.concat(docs);
    }
  }
  
  // 3. 按创建时间排序
  allDocuments.sort((a, b) => {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  
  // 4. 显示最近 5 个文档
  console.log('2. 最近上传的 5 个文档:\n');
  
  allDocuments.slice(0, 5).forEach((doc, i) => {
    console.log(`${i + 1}. ${doc.originalFilename}`);
    console.log(`   知识库: ${doc.datasetName}`);
    console.log(`   ID: ${doc.id}`);
    console.log(`   状态: ${doc.processingStatus}`);
    console.log(`   文件大小: ${doc.fileSize} bytes`);
    console.log(`   字数: ${doc.extractedMetadata?.wordCount || 0}`);
    console.log(`   页数: ${doc.extractedMetadata?.pageCount || 0}`);
    console.log(`   创建时间: ${doc.createdAt}`);
    console.log('');
  });
}

findRecentDocument().catch(console.error);
