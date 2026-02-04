/**
 * 元数据服务属性测试
 * 
 * 测试属性：
 * - 属性 13: 元数据查询完整性
 * - 属性 14: 批量元数据查询
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { MetadataService } from '../../src/core/metadata-service.js';
import { pool } from '../../src/config/database.js';

describe('元数据服务属性测试', () => {
  let metadataService: MetadataService;

  beforeAll(async () => {
    metadataService = new MetadataService();

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['metadata-test']);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['metadata-test']);
    } finally {
      client.release();
    }
  });

  test('属性 13: 元数据查询完整性 - 查询返回完整元数据', async () => {
    const metadata = {
      filename: 'test-metadata.txt',
      originalFilename: 'original.txt',
      mimeType: 'text/plain',
      size: 1024,
      contentHash: 'abc123def456',
      storagePath: '/path/to/file',
      userId: 'metadata-test',
      topicId: 'query-test',
      customMetadata: { key: 'value' }
    };

    const id = await metadataService.create(metadata);

    // 查询元数据
    const retrieved = await metadataService.findById(id);

    // 验证所有字段
    expect(retrieved).toBeDefined();
    expect(retrieved!.id).toBe(id);
    expect(retrieved!.filename).toBe(metadata.filename);
    expect(retrieved!.originalFilename).toBe(metadata.originalFilename);
    expect(retrieved!.mimeType).toBe(metadata.mimeType);
    expect(retrieved!.size).toBe(metadata.size);
    expect(retrieved!.contentHash).toBe(metadata.contentHash);
    expect(retrieved!.storagePath).toBe(metadata.storagePath);
    expect(retrieved!.userId).toBe(metadata.userId);
    expect(retrieved!.topicId).toBe(metadata.topicId);
    expect(retrieved!.customMetadata).toEqual(metadata.customMetadata);
    expect(retrieved!.referenceCount).toBe(1);
    expect(retrieved!.isDeleted).toBe(false);
    expect(retrieved!.createdAt).toBeDefined();
    expect(retrieved!.updatedAt).toBeDefined();
  });

  test('属性 14: 批量元数据查询 - 批量查询返回所有匹配项', async () => {
    // 创建多个文件元数据
    const files = [
      {
        filename: 'batch1.txt',
        originalFilename: 'batch1.txt',
        mimeType: 'text/plain',
        size: 100,
        contentHash: 'hash1',
        storagePath: '/path/1',
        userId: 'metadata-test',
        topicId: 'batch-test'
      },
      {
        filename: 'batch2.txt',
        originalFilename: 'batch2.txt',
        mimeType: 'text/plain',
        size: 200,
        contentHash: 'hash2',
        storagePath: '/path/2',
        userId: 'metadata-test',
        topicId: 'batch-test'
      },
      {
        filename: 'batch3.txt',
        originalFilename: 'batch3.txt',
        mimeType: 'text/plain',
        size: 300,
        contentHash: 'hash3',
        storagePath: '/path/3',
        userId: 'metadata-test',
        topicId: 'batch-test'
      }
    ];

    const ids = await Promise.all(files.map(f => metadataService.create(f)));

    // 批量查询
    const results = await metadataService.findByIds(ids);

    // 验证返回所有文件
    expect(results.length).toBe(3);
    
    // 验证每个文件的元数据
    results.forEach((result, index) => {
      expect(result.id).toBe(ids[index]);
      expect(result.filename).toBe(files[index].filename);
      expect(result.size).toBe(files[index].size);
    });
  });

  test('属性 13: 按哈希查询文件', async () => {
    const hash = 'unique-hash-12345';
    const metadata = {
      filename: 'hash-test.txt',
      originalFilename: 'hash-test.txt',
      mimeType: 'text/plain',
      size: 500,
      contentHash: hash,
      storagePath: '/path/hash',
      userId: 'metadata-test',
      topicId: 'hash-test'
    };

    await metadataService.create(metadata);

    // 按哈希查询
    const found = await metadataService.findByHash(hash, 'metadata-test', 'hash-test');

    expect(found).toBeDefined();
    expect(found!.contentHash).toBe(hash);
    expect(found!.userId).toBe('metadata-test');
    expect(found!.topicId).toBe('hash-test');
  });

  test('属性 14: 批量查询不存在的ID返回空数组', async () => {
    const nonExistentIds = [
      '00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000002'
    ];

    const results = await metadataService.findByIds(nonExistentIds);

    expect(results.length).toBe(0);
  });
});
