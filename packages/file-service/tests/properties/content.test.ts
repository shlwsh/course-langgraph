/**
 * 内容读取属性测试
 * 
 * 测试属性：
 * - 属性 11: 文本内容读取
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { ContentReader } from '../../src/core/content-reader.js';
import { LocalStorage } from '../../src/core/local-storage.js';
import { MetadataService } from '../../src/core/metadata-service.js';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { pool } from '../../src/config/database.js';

const TEST_ROOT = './test-content';

describe('内容读取属性测试', () => {
  let contentReader: ContentReader;
  let storage: LocalStorage;
  let metadataService: MetadataService;

  beforeAll(async () => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });

    storage = new LocalStorage(TEST_ROOT);
    metadataService = new MetadataService();
    contentReader = new ContentReader(storage, metadataService);

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['content-test']);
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
      await client.query('DELETE FROM files WHERE user_id = $1', ['content-test']);
    } finally {
      client.release();
    }
  });

  test('属性 11: 文本内容读取 - 读取完整文本内容', async () => {
    const content = '这是测试文本内容\n包含多行\n和中文字符';
    const filename = 'text-content.txt';

    // 存储文件
    const path = await storage.store(Buffer.from(content), filename, 'content-test', 'read-test');

    // 创建元数据
    const id = await metadataService.create({
      filename,
      originalFilename: filename,
      mimeType: 'text/plain',
      size: Buffer.from(content).length,
      contentHash: 'hash-text',
      storagePath: path,
      userId: 'content-test',
      topicId: 'read-test'
    });

    // 读取内容
    const readContent = await contentReader.readText(id);

    expect(readContent).toBe(content);
  });

  test('属性 11: 文本内容读取 - UTF-8编码支持', async () => {
    const content = '测试UTF-8编码\n包含中文、English、数字123、特殊字符!@#$%';
    const filename = 'utf8-test.txt';

    const path = await storage.store(Buffer.from(content, 'utf-8'), filename, 'content-test', 'utf8-test');

    const id = await metadataService.create({
      filename,
      originalFilename: filename,
      mimeType: 'text/plain',
      size: Buffer.from(content, 'utf-8').length,
      contentHash: 'hash-utf8',
      storagePath: path,
      userId: 'content-test',
      topicId: 'utf8-test'
    });

    const readContent = await contentReader.readText(id);

    expect(readContent).toBe(content);
  });

  test('属性 11: 文本内容读取 - 大文件分块读取', async () => {
    // 创建一个较大的文本文件（1MB）
    const line = '这是一行测试内容，包含一些中文字符和数字1234567890\n';
    const content = line.repeat(10000); // 约1MB
    const filename = 'large-file.txt';

    const path = await storage.store(Buffer.from(content), filename, 'content-test', 'large-test');

    const id = await metadataService.create({
      filename,
      originalFilename: filename,
      mimeType: 'text/plain',
      size: Buffer.from(content).length,
      contentHash: 'hash-large',
      storagePath: path,
      userId: 'content-test',
      topicId: 'large-test'
    });

    // 读取内容
    const readContent = await contentReader.readText(id);

    expect(readContent).toBe(content);
    expect(readContent.length).toBeGreaterThan(1000000);
  });

  test('属性 11: 文本内容读取 - 空文件', async () => {
    const content = '';
    const filename = 'empty.txt';

    const path = await storage.store(Buffer.from(content), filename, 'content-test', 'empty-test');

    const id = await metadataService.create({
      filename,
      originalFilename: filename,
      mimeType: 'text/plain',
      size: 0,
      contentHash: 'hash-empty',
      storagePath: path,
      userId: 'content-test',
      topicId: 'empty-test'
    });

    const readContent = await contentReader.readText(id);

    expect(readContent).toBe('');
  });

  test('属性 11: 文本内容读取 - 不存在的文件抛出错误', async () => {
    const nonExistentId = '00000000-0000-0000-0000-000000000001';

    try {
      await contentReader.readText(nonExistentId);
      expect(true).toBe(false); // 不应该执行到这里
    } catch (error: any) {
      expect(error.message).toContain('不存在');
    }
  });
});
