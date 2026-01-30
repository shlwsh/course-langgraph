/**
 * 测试设置和工具函数
 */

import { beforeAll, afterAll } from 'bun:test';
import { db } from '../database/connection.js';

// 测试数据库连接
export const testDb = db;

// 清理测试数据
export async function cleanupTestData() {
  try {
    // 按照外键依赖顺序删除
    await testDb.query('DELETE FROM document_embeddings');
    await testDb.query('DELETE FROM page_index_entries');
    await testDb.query('DELETE FROM document_chunks');
    await testDb.query('DELETE FROM knowledge_documents');
    await testDb.query('DELETE FROM knowledge_datasets');
    await testDb.query('DELETE FROM sync_jobs');
    await testDb.query('DELETE FROM hit_test_records');
  } catch (error) {
    console.error('清理测试数据失败:', error);
  }
}

// 生成测试用的 UUID
export function generateTestUUID(): string {
  return '00000000-0000-0000-0000-000000000001';
}

// 创建测试知识库
export async function createTestDataset(name: string = 'Test Dataset', ownerId?: string) {
  const query = `
    INSERT INTO knowledge_datasets (
      name, description, owner_id, access_level, indexing_config, metadata
    ) VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *
  `;
  
  const values = [
    name,
    'Test description',
    ownerId || generateTestUUID(),
    'private',
    JSON.stringify({
      enableVector: true,
      enablePageIndex: true,
      enableKeyword: true,
      vectorModel: 'test-model',
      chunkSize: 1000,
      chunkOverlap: 200,
      searchWeights: {
        vectorWeight: 0.4,
        keywordWeight: 0.3,
        pageIndexWeight: 0.3
      }
    }),
    JSON.stringify({})
  ];

  const result = await testDb.query(query, values);
  return result.rows[0];
}

// 创建测试文档
export async function createTestDocument(datasetId: string, filename: string = 'test.txt') {
  const query = `
    INSERT INTO knowledge_documents (
      dataset_id, filename, original_filename, file_type, file_size,
      content_hash, processing_status, metadata, extracted_metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *
  `;
  
  const values = [
    datasetId,
    filename,
    filename,
    'text/plain',
    1024,
    'test-hash-' + Date.now(),
    'completed',
    JSON.stringify({}),
    JSON.stringify({ title: 'Test Document' })
  ];

  const result = await testDb.query(query, values);
  return result.rows[0];
}

// 创建测试文档块
export async function createTestChunk(documentId: string, datasetId: string, content: string = 'Test content') {
  const query = `
    INSERT INTO document_chunks (
      document_id, dataset_id, chunk_index, content, content_hash,
      start_offset, end_offset, chunk_type, metadata, word_count, enabled
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *
  `;
  
  const values = [
    documentId,
    datasetId,
    0,
    content,
    'chunk-hash-' + Date.now(),
    0,
    content.length,
    'text',
    JSON.stringify({}),
    content.split(/\s+/).length,
    true
  ];

  const result = await testDb.query(query, values);
  return result.rows[0];
}

// 全局测试设置
beforeAll(async () => {
  console.log('🧪 开始测试设置...');
  await cleanupTestData();
});

afterAll(async () => {
  console.log('🧹 清理测试数据...');
  await cleanupTestData();
});
