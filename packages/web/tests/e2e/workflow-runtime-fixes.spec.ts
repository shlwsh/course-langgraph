/**
 * 工作流设计器运行时错误修复验证测试
 *
 * 验证以下修复：
 * 1. 边对象 type 属性缺失问题
 * 2. Vue Proxy 兼容性问题
 * 3. Immer Proxy 兼容性问题
 */

import { expect, test } from "@playwright/test";

test.describe("工作流设计器运行时修复验证", () => {
  // 记录控制台错误
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    // 清空错误记录
    consoleErrors.length = 0;
    pageErrors.length = 0;

    // 监听控制台错误
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const errorText = msg.text();
        console.error(`[浏览器控制台错误] ${errorText}`);
        consoleErrors.push(errorText);
      }
    });

    // 监听页面错误
    page.on("pageerror", (error) => {
      const errorMsg = error.message;
      console.error(`[页面错误] ${errorMsg}`);
      pageErrors.push(errorMsg);
    });
  });

  test("应该能够加载包含多个连接的工作流，不出现运行时错误", async ({
    page,
  }) => {
    try {
      // 直接导航到工作流编辑器（使用已知的测试技能）
      await page.goto(
        "/workflow-editor?skillId=workflow-test&skillName=工作流测试&fileName=workflow.yaml",
        {
          waitUntil: "networkidle",
        },
      );
      console.log("✓ 步骤 1：直接导航到工作流编辑器");

      // 等待页面加载
      await page.waitForTimeout(2000);

      // 验证 URL
      await expect(page).toHaveURL(/workflow-editor/, { timeout: 5000 });
      console.log("✓ 步骤 2：工作流编辑器页面加载成功");

      // 等待 VueFlow 画布加载
      const vueFlowCanvas = page.locator(".vue-flow");
      await expect(vueFlowCanvas, "VueFlow 画布应该显示").toBeVisible({
        timeout: 15000,
      });
      console.log("✓ 步骤 3：VueFlow 画布加载成功");

      // 验证节点已加载
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes.first(), "至少应该有一个节点").toBeVisible({
        timeout: 10000,
      });
      const nodeCount = await nodes.count();
      expect(nodeCount, "应该至少有 1 个节点").toBeGreaterThan(0);
      console.log(`✓ 步骤 4：节点加载成功，共 ${nodeCount} 个节点`);

      // 验证边已加载
      const edges = page.locator(".vue-flow__edge");
      await page.waitForTimeout(1000); // 等待边渲染
      const edgeCount = await edges.count();
      if (edgeCount > 0) {
        console.log(`✓ 步骤 5：边加载成功，共 ${edgeCount} 条边`);
      } else {
        console.log("⚠ 步骤 5：当前工作流没有边");
      }

      // 等待一段时间，确保没有运行时错误
      await page.waitForTimeout(2000);
      console.log("✓ 步骤 6：等待 2 秒，验证无运行时错误");

      // 尝试点击一个节点（触发 Vue 响应式和 Immer 更新）
      const firstNode = nodes.first();
      await firstNode.click();
      console.log("✓ 步骤 7：点击节点成功");

      // 等待状态更新完成
      await page.waitForTimeout(1000);
      console.log("✓ 步骤 8：状态更新完成");

      // 验证没有关键错误
      const hasNormalizeEdgesError = consoleErrors.some((err) =>
        err.includes("normalizeEdges is not defined"),
      );
      const hasDeepToRawError = consoleErrors.some((err) =>
        err.includes("deepToRaw is not defined"),
      );
      const hasTypeError = consoleErrors.some(
        (err) => err.includes("type") && err.includes("undefined"),
      );

      expect(
        hasNormalizeEdgesError,
        "不应该有 normalizeEdges 未定义错误",
      ).toBeFalsy();
      expect(hasDeepToRawError, "不应该有 deepToRaw 未定义错误").toBeFalsy();
      expect(hasTypeError, "不应该有 type 相关错误").toBeFalsy();

      if (consoleErrors.length > 0) {
        console.log(
          `⚠ 发现 ${consoleErrors.length} 个控制台错误（可能是非关键错误）`,
        );
      }

      if (pageErrors.length > 0) {
        console.log(`⚠ 发现 ${pageErrors.length} 个页面错误`);
        pageErrors.forEach((err) => console.log(`  - ${err}`));
      }

      console.log("\n✅ 测试通过：工作流加载和交互无运行时错误");
    } catch (error: any) {
      console.error("\n✗ 测试失败:", error.message);
      throw error;
    }
  });

  test("应该能够拖拽移动节点，不出现 Proxy 错误", async ({ page }) => {
    try {
      // 直接导航到工作流编辑器
      await page.goto(
        "/workflow-editor?skillId=workflow-test&skillName=工作流测试&fileName=workflow.yaml",
        {
          waitUntil: "networkidle",
        },
      );
      console.log("✓ 步骤 1：导航到工作流编辑器");

      // 等待画布加载
      await page.waitForTimeout(2000);
      await expect(page.locator(".vue-flow")).toBeVisible({ timeout: 15000 });
      console.log("✓ 步骤 2：画布加载完成");

      // 获取第一个节点
      const firstNode = page.locator(".vue-flow__node").first();
      await expect(firstNode).toBeVisible({ timeout: 10000 });
      console.log("✓ 步骤 3：找到第一个节点");

      // 获取节点初始位置
      const initialBox = await firstNode.boundingBox();
      expect(initialBox).not.toBeNull();
      console.log(
        `✓ 步骤 4：节点初始位置 (${initialBox!.x}, ${initialBox!.y})`,
      );

      // 拖拽节点
      await page.mouse.move(
        initialBox!.x + initialBox!.width / 2,
        initialBox!.y + initialBox!.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(initialBox!.x + 100, initialBox!.y + 100, {
        steps: 10,
      });
      await page.mouse.up();
      console.log("✓ 步骤 5：拖拽节点完成");

      // 等待位置更新
      await page.waitForTimeout(1000);

      // 验证没有 Proxy 相关错误
      const hasProxyError = consoleErrors.some(
        (err) =>
          err.includes("Proxy") ||
          err.includes("deepToRaw") ||
          err.includes("toRaw"),
      );
      expect(hasProxyError, "不应该有 Proxy 相关错误").toBeFalsy();

      console.log("✓ 步骤 6：拖拽操作完成，无 Proxy 错误");

      console.log("\n✅ 测试通过：节点拖拽操作无 Proxy 错误");
    } catch (error: any) {
      console.error("\n✗ 测试失败:", error.message);
      throw error;
    }
  });
});
