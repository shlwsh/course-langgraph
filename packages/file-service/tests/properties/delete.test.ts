/**
 * 文件删除属性测试
 * 
 * 测试属性：
 * - 属性 16: 引用计数生命周期
 * - 属性 17: 软删除标记
 * - 属性 18: 硬删除完整性
 * - 属性 19: 批量删除
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { FileManager } from '../../src/core/file-manager.js';
import { LocalStorage } from '../../src/core/local-storage.js';
import { MetadataService } from '../../src/core/metadata-service.js';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { pool } from '../../src/config/database.js';

const TEST_ROOT = './test-delete';

describe('文件删除属性测试', () => {
  let fileManager: FileManager;
  let metadataService: MetadataService;

  beforeAll(async () => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });

    const storage = new LocalStorage(TEST_ROOT);
    metadataService = new MetadataService();
    fileManager = new FileManager(storage, metadataService);

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['delete-test']);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['delete-test']);
    } finally {
      client.release();
    }
  });

  test('属性 16: 引用计数生命周期 - 引用计数为0时才物理删除', async () => {
    const content = '引用计数测试';
    const file = new File([content], 'refcount.txt', { type: 'text/plain' });

    // 上传同一文件两次（创建两个引用）
    const result1 = await fileManager.uploadFile({
      file,
      userId: 'delete-test',
      topicId: 'refcount-test'
    });

    const result2 = await fileManager.uploadFile({
      file,
      userId: 'delete-test',
      topicId: 'refcount-test'
    });

    // 验证引用计数
    let metadata = await metadataService.findById(result1.id);
    expect(metadata?.referenceCount).toBe(2);

    // 第一次删除（引用计数减1）
    await fileManager.softDelete(result1.id);
    
    metadata = await metadataService.findById(result1.id);
    expect(metadata?.referenceCount).toBe(1);
    expect(metadata?.isDeleted).toBe(false);

    // 第二次删除（引用计数为0，标记删除）
    await fileManager.softDelete(result1.id);
    
    metadata = await metadataService.findById(result1.id);
    expect(metadata?.referenceCount).toBe(0);
    expect(metadata?.isDeleted).toBe(true);
  });

  test('属性 17: 软删除标记 - 软删除后文件不可访问但数据保留', async () => {
    const content = '软删除测试';
    const file = new File([content], 'soft-delete.txt', { type: 'text/plain' });

    const result = await fileManager.uploadFile({
      file,
      userId: 'delete-test',
      topicId: 'soft-test'
    });

    // 软删除
    await fileManager.softDelete(result.id);

    // 验证元数据标记为已删除
    const metadata = await metadataService.findById(result.id);
    expect(metadata?.isDeleted).toBe(true);
    expect(metadata?.deletedAt).toBeDefined();

    // 验证文件不可下载
    try {
      await fileManager.downloadFile(result.id);
      expect(true).toBe(false); // 不应该执行到这里
    } catch (error: any) {
      expect(error.message).toContain('已被删除');
    }

    // 验证物理文件仍然存在
    expect(existsSync(metadata!.storagePath)).toBe(true);
  });

  test('属性 18: 硬删除完整性 - 硬删除同时删除元数据和物理文件', async () => {
    const content = '硬删除测试';
    const file = new File([content], 'hard-delete.txt', { type: 'text/plain' });

    const result = await fileManager.uploadFile({
      file,
      userId: 'delete-test',
      topicId: 'hard-test'
    });

    const metadata = await metadataService.findById(result.id);
    const storagePath = metadata!.storagePath;

    // 验证文件存在
    expect(existsSync(storagePath)).toBe(true);

    // 硬删除
    await fileManager.hardDelete(result.id);

    // 验证元数据已删除
    const deletedMetadata = await metadataService.findById(result.id);
    expect(deletedMetadata).toBeNull();

    // 验证物理文件已删除
    expect(existsSync(storagePath)).toBe(false);
  });

  test('属性 19: 批量删除 - 批量删除多个文件', async () => {
    const files = [
      new File(['内容1'], 'batch-del-1.txt', { type: 'text/plain' }),
      new File(['内容2'], 'batch-del-2.txt', { type: 'text/plain' }),
      new File(['内容3'], 'batch-del-3.txt', { type: 'text/plain' })
    ];

    const results = await fileManager.uploadFiles(
      files.map(file => ({
        file,
        userId: 'delete-test',
        topicId: 'batch-delete-test'
      }))
    );

    const ids = results.map(r => r.id);

    // 批量软删除
    await Promise.all(ids.map(id => fileManager.softDelete(id)));

    // 验证所有文件都被标记为删除
    for (const id of ids) {
      const metadata = await metadataService.findById(id);
      expect(metadata?.isDeleted).toBe(true);
    }

    // 批量硬删除
    await Promise.all(ids.map(id => fileManager.hardDelete(id)));

    // 验证所有文件都被物理删除
    for (const id of ids) {
      const metadata = await metadataService.findById(id);
      expect(metadata).toBeNull();
    }
  });
});
