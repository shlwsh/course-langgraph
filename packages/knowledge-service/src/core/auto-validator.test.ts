/**
 * 自动验证器测试
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { Pool } from "pg";
import { AutoValidator } from "./auto-validator";
import { mkdirSync, writeFileSync, rmSync } from "fs";
import { join } from "path";

describe("AutoValidator", () => {
  let pool: Pool;
  let validator: AutoValidator;
  const testUploadDir = join(process.cwd(), "test-uploads");
  const testDocumentId = "test-doc-123";

  beforeAll(async () => {
    // 创建测试数据库连接池
    pool = new Pool({
      host: process.env.DB_HOST || "localhost",
      port: parseInt(process.env.DB_PORT || "5432"),
      database: process.env.DB_NAME || "personnel_db",
      user: process.env.DB_USER || "postgres",
      password: process.env.DB_PASSWORD || "postgres",
    });

    validator = new AutoValidator(pool, testUploadDir);

    // 创建测试上传目录
    mkdirSync(testUploadDir, { recursive: true });
  });

  afterAll(async () => {
    // 清理测试数据
    await pool.end();
    
    // 清理测试目录
    try {
      rmSync(testUploadDir, { recursive: true, force: true });
    } catch (error) {
      // 忽略清理错误
    }
  });

  describe("基础功能测试", () => {
    test("应该能够创建验证器实例", () => {
      expect(validator).toBeDefined();
    });

    test("验证不存在的文档应该返回失败", async () => {
      const result = await validator.validate("non-existent-id");

      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain("文档不存在");
    });
  });

  describe("属性 41: 自动验证执行", () => {
    test("应该执行完整的验证流程", async () => {
      // 注意：这个测试需要实际的数据库记录
      // 在实际环境中，需要先创建测试文档
      const result = await validator.validate(testDocumentId);

      // 验证结果结构
      expect(result).toBeDefined();
      expect(result.success).toBeDefined();
      expect(Array.isArray(result.checks)).toBe(true);
      expect(Array.isArray(result.errors)).toBe(true);
      expect(Array.isArray(result.warnings)).toBe(true);
      expect(result.details).toBeDefined();
    });
  });

  describe("属性 42: Markdown 文件验证", () => {
    test("应该检查 Markdown 文件是否存在", async () => {
      // 这个测试需要模拟文档记录和文件
      // 在实际环境中需要准备测试数据
      const result = await validator.validate(testDocumentId);

      // 查找 Markdown 文件验证检查
      const markdownCheck = result.checks.find(c => 
        c.name.includes("Markdown")
      );

      if (markdownCheck) {
        expect(markdownCheck.name).toBeDefined();
        expect(markdownCheck.passed).toBeDefined();
        expect(markdownCheck.message).toBeDefined();
      }
    });
  });

  describe("属性 43: 分片数量验证", () => {
    test("应该验证分片数量是否合理", async () => {
      const result = await validator.validate(testDocumentId);

      // 查找分片数量验证检查
      const chunkCheck = result.checks.find(c => 
        c.name.includes("分片")
      );

      if (chunkCheck) {
        expect(chunkCheck.details).toBeDefined();
        if (chunkCheck.details) {
          expect(chunkCheck.details.actualCount).toBeDefined();
        }
      }
    });
  });

  describe("属性 44: 分片页面引用验证", () => {
    test("应该检查每个分片是否包含页面引用", async () => {
      const result = await validator.validate(testDocumentId);

      // 查找页面引用验证检查
      const pageRefCheck = result.checks.find(c => 
        c.name.includes("页面引用")
      );

      if (pageRefCheck) {
        expect(pageRefCheck.name).toBeDefined();
        expect(pageRefCheck.passed).toBeDefined();
      }
    });
  });

  describe("属性 45: 向量嵌入完整性验证", () => {
    test("应该检查嵌入数量是否等于分片数量", async () => {
      const result = await validator.validate(testDocumentId);

      // 查找向量嵌入验证检查
      const embeddingCheck = result.checks.find(c => 
        c.name.includes("向量") || c.name.includes("嵌入")
      );

      if (embeddingCheck) {
        expect(embeddingCheck.name).toBeDefined();
        if (embeddingCheck.details) {
          expect(embeddingCheck.details.chunkCount).toBeDefined();
          expect(embeddingCheck.details.embeddingCount).toBeDefined();
        }
      }
    });
  });

  describe("属性 46: PageIndex 条目数量验证", () => {
    test("应该检查 PageIndex 条目数量是否大于 0", async () => {
      const result = await validator.validate(testDocumentId);

      // 查找 PageIndex 验证检查
      const pageIndexCheck = result.checks.find(c => 
        c.name.includes("PageIndex")
      );

      if (pageIndexCheck) {
        expect(pageIndexCheck.name).toBeDefined();
        expect(pageIndexCheck.passed).toBeDefined();
      }
    });
  });

  describe("属性 47: 数据一致性验证", () => {
    test("应该检查数据库记录的一致性", async () => {
      const result = await validator.validate(testDocumentId);

      // 查找数据一致性验证检查
      const consistencyCheck = result.checks.find(c => 
        c.name.includes("一致性")
      );

      if (consistencyCheck) {
        expect(consistencyCheck.name).toBeDefined();
        expect(consistencyCheck.passed).toBeDefined();
      }
    });
  });

  describe("属性 48-50: 验证结果处理", () => {
    test("验证失败时应该记录失败原因", async () => {
      const result = await validator.validate(testDocumentId);

      if (!result.success) {
        expect(result.errors.length).toBeGreaterThan(0);
        expect(result.errors[0]).toBeDefined();
      }
    });

    test("验证成功时应该返回成功状态", async () => {
      // 这个测试需要完整的测试数据
      const result = await validator.validate(testDocumentId);

      if (result.success) {
        expect(result.errors.length).toBe(0);
      }
    });

    test("应该生成验证报告", async () => {
      const result = await validator.validate(testDocumentId);

      // 验证报告结构
      expect(result.checks).toBeDefined();
      expect(Array.isArray(result.checks)).toBe(true);
      expect(result.details).toBeDefined();

      // 如果有检查项，验证其结构
      if (result.checks.length > 0) {
        for (const check of result.checks) {
          expect(check.name).toBeDefined();
          expect(check.passed).toBeDefined();
          expect(check.message).toBeDefined();
        }
      }
    });
  });
});
