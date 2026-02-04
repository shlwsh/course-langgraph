/**
 * 存储后端属性测试
 * 
 * 测试属性：
 * - 属性 3: 存储路径组织规则
 * - 属性 7: 目录自动创建
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { LocalStorage } from '../../src/core/local-storage.js';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { join } from 'path';

const TEST_ROOT = './test-storage';

describe('存储后端属性测试', () => {
  let storage: LocalStorage;

  beforeAll(() => {
    // 创建测试目录
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });
    storage = new LocalStorage(TEST_ROOT);
  });

  afterAll(() => {
    // 清理测试目录
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true });
    }
  });

  test('属性 3: 存储路径组织规则 - 按用户/主题/日期组织', async () => {
    const userId = 'user123';
    const topicId = 'topic456';
    const filename = 'test.txt';
    const content = Buffer.from('测试内容');

    const path = await storage.store(content, filename, userId, topicId);

    // 验证路径格式: {root}/{userId}/{topicId}/{YYYYMMDD}/{filename}
    expect(path).toContain(userId);
    expect(path).toContain(topicId);
    expect(path).toContain(filename);

    // 验证日期格式 YYYYMMDD
    const datePattern = /\d{8}/;
    expect(path).toMatch(datePattern);

    // 验证文件存在
    expect(existsSync(path)).toBe(true);
  });

  test('属性 7: 目录自动创建 - 不存在的目录自动创建', async () => {
    const userId = 'newuser';
    const topicId = 'newtopic';
    const filename = 'auto-create.txt';
    const content = Buffer.from('自动创建目录测试');

    // 确保目录不存在
    const expectedDir = join(TEST_ROOT, userId, topicId);
    expect(existsSync(expectedDir)).toBe(false);

    // 存储文件
    const path = await storage.store(content, filename, userId, topicId);

    // 验证目录已创建
    expect(existsSync(expectedDir)).toBe(true);
    expect(existsSync(path)).toBe(true);
  });

  test('属性 3: 无用户ID时使用默认路径', async () => {
    const filename = 'no-user.txt';
    const content = Buffer.from('无用户ID测试');

    const path = await storage.store(content, filename);

    // 验证使用默认路径
    expect(path).toContain('default');
    expect(existsSync(path)).toBe(true);
  });

  test('属性 3: 无主题ID时使用默认路径', async () => {
    const userId = 'user789';
    const filename = 'no-topic.txt';
    const content = Buffer.from('无主题ID测试');

    const path = await storage.store(content, filename, userId);

    // 验证使用默认主题
    expect(path).toContain(userId);
    expect(path).toContain('general');
    expect(existsSync(path)).toBe(true);
  });
});
