/**
 * 文件上传属性测试
 * 
 * 测试属性：
 * - 属性 1: 文件上传完整性
 * - 属性 2: 批量上传一致性
 * - 属性 4: 文件去重
 * - 属性 5: 上传错误清理
 * - 属性 15: SHA-256哈希计算
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { FileManager } from '../../src/core/file-manager.js';
import { LocalStorage } from '../../src/core/local-storage.js';
import { MetadataService } from '../../src/core/metadata-service.js';
import { hashBuffer } from '../../src/utils/hash.js';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { pool } from '../../src/config/database.js';

const TEST_ROOT = './test-uploads';

describe('文件上传属性测试', () => {
  let fileManager: FileManager;
  let storage: LocalStorage;
  let metadataService: MetadataService;

  beforeAll(async () => {
    // 创建测试目录
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });

    storage = new LocalStorage(TEST_ROOT);
    metadataService = new MetadataService();
    fileManager = new FileManager(storage, metadataService);

    // 清理测试数据
    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['test-user']);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    // 清理测试目录和数据
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['test-user']);
    } finally {
      client.release();
    }
  });

  test('属性 1: 文件上传完整性 - 上传后可完整下载', async () => {
    const content = '这是测试文件内容';
    const file = new File([content], 'test.txt', { type: 'text/plain' });

    const result = await fileManager.uploadFile({
      file,
      userId: 'test-user',
      topicId: 'test-topic'
    });

    // 验证上传结果
    expect(result.id).toBeDefined();
    expect(result.metadata.filename).toBe('test.txt');
    expect(result.metadata.size).toBe(Buffer.from(content).length);

    // 下载并验证内容
    const { stream, metadata } = await fileManager.downloadFile(result.id);
    const chunks: Uint8Array[] = [];
    
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    
    const downloaded = Buffer.concat(chunks).toString();
    expect(downloaded).toBe(content);
  });

  test('属性 15: SHA-256哈希计算 - 相同内容产生相同哈希', () => {
    const content1 = Buffer.from('测试内容');
    const content2 = Buffer.from('测试内容');
    const content3 = Buffer.from('不同内容');

    const hash1 = hashBuffer(content1);
    const hash2 = hashBuffer(content2);
    const hash3 = hashBuffer(content3);

    // 相同内容产生相同哈希
    expect(hash1).toBe(hash2);
    
    // 不同内容产生不同哈希
    expect(hash1).not.toBe(hash3);
    
    // 哈希长度为64（SHA-256）
    expect(hash1.length).toBe(64);
  });

  test('属性 4: 文件去重 - 相同内容不重复存储', async () => {
    const content = '重复内容测试';
    const file1 = new File([content], 'file1.txt', { type: 'text/plain' });
    const file2 = new File([content], 'file2.txt', { type: 'text/plain' });

    const result1 = await fileManager.uploadFile({
      file: file1,
      userId: 'test-user',
      topicId: 'dedup-test'
    });

    const result2 = await fileManager.uploadFile({
      file: file2,
      userId: 'test-user',
      topicId: 'dedup-test'
    });

    // 第二次上传应该标记为重复
    expect(result2.isDuplicate).toBe(true);
    
    // 两次上传应该指向同一个文件
    expect(result1.metadata.contentHash).toBe(result2.metadata.contentHash);
    
    // 引用计数应该增加
    const metadata = await metadataService.findById(result1.id);
    expect(metadata?.referenceCount).toBeGreaterThan(1);
  });

  test('属性 2: 批量上传一致性 - 批量上传全部成功或全部失败', async () => {
    const files = [
      new File(['内容1'], 'batch1.txt', { type: 'text/plain' }),
      new File(['内容2'], 'batch2.txt', { type: 'text/plain' }),
      new File(['内容3'], 'batch3.txt', { type: 'text/plain' })
    ];

    const results = await fileManager.uploadFiles(
      files.map(file => ({
        file,
        userId: 'test-user',
        topicId: 'batch-test'
      }))
    );

    // 所有文件都应该上传成功
    expect(results.length).toBe(3);
    results.forEach(result => {
      expect(result.id).toBeDefined();
      expect(result.metadata).toBeDefined();
    });

    // 验证所有文件都可以下载
    for (const result of results) {
      const { metadata } = await fileManager.downloadFile(result.id);
      expect(metadata).toBeDefined();
    }
  });

  test('属性 5: 上传错误清理 - 上传失败时清理已创建的资源', async () => {
    // 创建一个会导致错误的场景（文件名包含非法字符）
    const invalidFile = new File(['内容'], '../../../etc/passwd', { type: 'text/plain' });

    try {
      await fileManager.uploadFile({
        file: invalidFile,
        userId: 'test-user',
        topicId: 'error-test'
      });
      
      // 不应该执行到这里
      expect(true).toBe(false);
    } catch (error) {
      // 应该抛出错误
      expect(error).toBeDefined();
      
      // 验证没有创建元数据记录
      const client = await pool.connect();
      try {
        const result = await client.query(
          'SELECT * FROM files WHERE user_id = $1 AND topic_id = $2',
          ['test-user', 'error-test']
        );
        expect(result.rows.length).toBe(0);
      } finally {
        client.release();
      }
    }
  });
});
