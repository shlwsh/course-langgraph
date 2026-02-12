import { expect, test } from "@playwright/test";

test.describe("技能编辑器 - 退出功能", () => {
  test.beforeEach(async ({ page }) => {
    // Mock 技能详情 API
    await page.route("/api/skills/test-skill-001", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "test-skill-001",
          metadata: {
            name: "测试技能",
            description: "用于测试退出功能",
            version: "1.0.0",
            author: "测试",
          },
          content: "# 测试技能\n\n这是一个测试技能。",
          script: "export function process() { return 'test'; }",
          scriptFiles: [
            {
              name: "process.ts",
              path: "scripts/process.ts",
              content: "export function process() { return 'test'; }",
            },
          ],
          exampleFiles: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
      });
    });

    // 直接导航到编辑器页面
    await page.goto("/skills/test-skill-001", { waitUntil: "networkidle" });

    // 等待编辑器加载
    await page.waitForSelector(".skill-editor-view", { timeout: 10000 });
  });

  test("应该显示退出按钮", async ({ page }) => {
    // 验证退出按钮存在
    const exitButton = page.getByRole("button", { name: /退出/ });
    await expect(exitButton).toBeVisible();

    // 验证按钮包含文本
    await expect(exitButton).toContainText("退出");
  });

  test("点击退出按钮应该返回技能列表（无修改）", async ({ page }) => {
    // 点击退出按钮
    await page.getByRole("button", { name: /退出/ }).click();

    // 验证返回到技能列表页
    await expect(page).toHaveURL("/skills");
  });

  test("退出按钮应该在工具栏右侧正确位置", async ({ page }) => {
    // 获取工具栏右侧容器
    const toolbarRight = page.locator(".toolbar-right");
    await expect(toolbarRight).toBeVisible();

    // 验证按钮顺序：测试、保存、退出
    const buttons = toolbarRight.getByRole("button");
    await expect(buttons).toHaveCount(3);

    // 验证第一个是测试按钮
    await expect(buttons.nth(0)).toContainText("测试");

    // 验证第二个是保存按钮
    await expect(buttons.nth(1)).toContainText("保存");

    // 验证第三个是退出按钮
    await expect(buttons.nth(2)).toContainText("退出");
  });
});
