/**
 * 文件下载属性测试
 * 
 * 测试属性：
 * - 属性 6: 下载内容一致性
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { FileManager } from '../../src/core/file-manager.js';
import { LocalStorage } from '../../src/core/local-storage.js';
import { MetadataService } from '../../src/core/metadata-service.js';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { pool } from '../../src/config/database.js';

const TEST_ROOT = './test-downloads';

describe('文件下载属性测试', () => {
  let fileManager: FileManager;

  beforeAll(async () => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });

    const storage = new LocalStorage(TEST_ROOT);
    const metadataService = new MetadataService();
    fileManager = new FileManager(storage, metadataService);

    const client = await pool.connect();
    try {
      await client.query('DELETE FROM files WHERE user_id = $1', ['download-test']);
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
      await client.query('DELETE FROM files WHERE user_id = $1', ['download-test']);
    } finally {
      client.release();
    }
  });

  test('属性 6: 下载内容一致性 - 下载内容与上传内容完全一致', async () => {
    const originalContent = '这是原始文件内容\n包含多行\n和特殊字符: !@#$%^&*()';
    const file = new File([originalContent], 'download-test.txt', { type: 'text/plain' });

    // 上传文件
    const uploadResult = await fileManager.uploadFile({
      file,
      userId: 'download-test',
      topicId: 'consistency-test'
    });

    // 下载文件
    const { stream, metadata } = await fileManager.downloadFile(uploadResult.id);

    // 读取流内容
    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const downloadedContent = Buffer.concat(chunks).toString();

    // 验证内容完全一致
    expect(downloadedContent).toBe(originalContent);
    
    // 验证元数据
    expect(metadata.filename).toBe('download-test.txt');
    expect(metadata.mimeType).toBe('text/plain');
    expect(metadata.size).toBe(Buffer.from(originalContent).length);
  });

  test('属性 6: 多次下载内容一致', async () => {
    const content = '多次下载测试内容';
    const file = new File([content], 'multi-download.txt', { type: 'text/plain' });

    const uploadResult = await fileManager.uploadFile({
      file,
      userId: 'download-test',
      topicId: 'multi-test'
    });

    // 下载三次
    const downloads = await Promise.all([
      fileManager.downloadFile(uploadResult.id),
      fileManager.downloadFile(uploadResult.id),
      fileManager.downloadFile(uploadResult.id)
    ]);

    // 读取所有下载内容
    const contents = await Promise.all(
      downloads.map(async ({ stream }) => {
        const chunks: Uint8Array[] = [];
        for await (const chunk of stream) {
          chunks.push(chunk);
        }
        return Buffer.concat(chunks).toString();
      })
    );

    // 验证所有下载内容一致
    expect(contents[0]).toBe(content);
    expect(contents[1]).toBe(content);
    expect(contents[2]).toBe(content);
  });

  test('属性 6: 二进制文件下载一致性', async () => {
    // 创建二进制内容
    const binaryContent = new Uint8Array([0, 1, 2, 3, 255, 254, 253, 252]);
    const file = new File([binaryContent], 'binary.bin', { type: 'application/octet-stream' });

    const uploadResult = await fileManager.uploadFile({
      file,
      userId: 'download-test',
      topicId: 'binary-test'
    });

    const { stream } = await fileManager.downloadFile(uploadResult.id);

    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const downloaded = Buffer.concat(chunks);

    // 验证二进制内容完全一致
    expect(downloaded).toEqual(Buffer.from(binaryContent));
  });
});
