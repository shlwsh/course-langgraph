import { test } from "@playwright/test";

test.describe("工作流调试", () => {
  test("should debug workflow editor page", async ({ page }) => {
    // 监听控制台消息
    page.on("console", (msg) => {
      console.log(`[浏览器控制台 ${msg.type()}]:`, msg.text());
    });

    // 监听页面错误
    page.on("pageerror", (error) => {
      console.error("[页面错误]:", error.message);
    });

    // 1. 导航到工作流编辑器
    await page.goto("/workflow-editor", { waitUntil: "networkidle" });
    console.log("✓ 导航到工作流编辑器页面");

    // 截图查看初始状态
    await page.screenshot({ path: "debug-1-initial.png", fullPage: true });
    console.log("✓ 截图：初始状态");

    // 2. 创建新工作流
    await page
      .locator(".editor-toolbar")
      .getByRole("button", { name: "新建" })
      .click();
    await page.getByLabel("工作流名称").fill("调试工作流");
    await page.getByLabel("描述").fill("调试测试");

    // 截图查看对话框
    await page.screenshot({ path: "debug-2-dialog.png", fullPage: true });
    console.log("✓ 截图：新建对话框");

    await page
      .getByRole("dialog")
      .getByRole("button", { name: "创建", exact: true })
      .click();

    // 等待对话框关闭
    await page.waitForTimeout(2000);
    console.log("✓ 对话框已关闭");

    // 截图查看创建后状态
    await page.screenshot({ path: "debug-3-after-create.png", fullPage: true });
    console.log("✓ 截图：创建后状态");

    // 检查页面内容
    const bodyHTML = await page.content();
    console.log("\n=== 页面 HTML 片段 ===");
    console.log(bodyHTML.substring(0, 2000));

    // 检查是否有 WorkflowDesigner
    const hasDesigner = await page.locator(".workflow-designer").count();
    console.log(`\n工作流设计器元素数量: ${hasDesigner}`);

    // 检查是否有工具栏
    const hasToolbar = await page.locator(".designer-toolbar").count();
    console.log(`设计器工具栏元素数量: ${hasToolbar}`);

    // 检查是否有空状态
    const hasEmptyState = await page.locator(".empty-state").count();
    console.log(`空状态元素数量: ${hasEmptyState}`);

    // 检查是否有初始化状态
    const hasInitializing = await page
      .locator(".workflow-initializing")
      .count();
    console.log(`初始化状态元素数量: ${hasInitializing}`);

    // 检查是否有错误状态
    const hasError = await page.locator(".workflow-error").count();
    console.log(`错误状态元素数量: ${hasError}`);

    // 等待更长时间看看是否会加载
    console.log("\n等待 5 秒看看是否会加载...");
    await page.waitForTimeout(5000);

    // 再次截图
    await page.screenshot({ path: "debug-4-after-wait.png", fullPage: true });
    console.log("✓ 截图：等待后状态");

    // 再次检查
    const hasDesigner2 = await page.locator(".workflow-designer").count();
    console.log(`\n工作流设计器元素数量（等待后）: ${hasDesigner2}`);

    const hasToolbar2 = await page.locator(".designer-toolbar").count();
    console.log(`设计器工具栏元素数量（等待后）: ${hasToolbar2}`);
  });
});
