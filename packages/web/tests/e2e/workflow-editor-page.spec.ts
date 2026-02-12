import { expect, test } from "@playwright/test";

/**
 * 工作流编辑器独立页面 E2E 测试
 *
 * 测试工作流编辑器的核心功能
 */

test.describe("工作流编辑器独立页面", () => {
  test.beforeEach(async ({ page }) => {
    // 直接导航到工作流编辑器页面
    await page.goto("/workflow-editor", { waitUntil: "networkidle" });
    await page.waitForLoadState("domcontentloaded");
  });

  test("should display workflow editor page correctly", async ({ page }) => {
    // 步骤 1：验证 URL
    await expect(page).toHaveURL(/\/workflow-editor/);
    console.log("✓ 步骤 1：URL 正确");

    // 步骤 2：等待页面完全加载
    await page.waitForSelector(".workflow-editor-page", { timeout: 10000 });
    console.log("✓ 步骤 2：页面容器已加载");

    // 步骤 3：验证页面标题
    const pageTitle = page.locator(".workflow-title");
    await expect(pageTitle).toBeVisible({ timeout: 10000 });
    await expect(pageTitle).toContainText("工作流编辑器");
    console.log("✓ 步骤 3：页面标题显示正确");

    // 步骤 4：验证工具栏按钮（使用更精确的选择器）
    const toolbar = page.locator(".editor-toolbar");
    await expect(
      toolbar.getByRole("button", { name: "打开", exact: true }),
    ).toBeVisible();
    await expect(
      toolbar.getByRole("button", { name: "新建", exact: true }),
    ).toBeVisible();
    await expect(toolbar.getByText("保存")).toBeVisible();
    await expect(toolbar.getByText("导出")).toBeVisible();
    await expect(
      toolbar.getByRole("button", { name: "关闭", exact: true }),
    ).toBeVisible();
    console.log("✓ 步骤 4：所有工具栏按钮显示正确");
  });

  test("should display empty state when no workflow is loaded", async ({
    page,
  }) => {
    // 步骤 1：验证空状态显示
    const emptyState = page.locator(".empty-state");
    await expect(emptyState).toBeVisible();
    console.log("✓ 步骤 1：空状态显示");

    // 步骤 2：验证空状态文本
    await expect(emptyState).toContainText("欢迎使用工作流编辑器");
    await expect(emptyState).toContainText(
      "请打开现有工作流文件或创建新的工作流",
    );
    console.log("✓ 步骤 2：空状态文本正确");

    // 步骤 3：验证空状态操作按钮
    await expect(
      page.getByRole("button", { name: "创建新工作流" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "打开工作流文件" }),
    ).toBeVisible();
    console.log("✓ 步骤 3：空状态操作按钮显示正确");
  });

  test("should create new workflow successfully", async ({ page }) => {
    // 步骤 1：点击新建按钮
    const toolbar = page.locator(".editor-toolbar");
    await toolbar.getByRole("button", { name: "新建", exact: true }).click();
    console.log("✓ 步骤 1：点击新建按钮");

    // 步骤 2：验证对话框显示
    const dialog = page
      .locator(".el-dialog")
      .filter({ hasText: "创建新工作流" });
    await expect(dialog).toBeVisible();
    console.log("✓ 步骤 2：新建工作流对话框显示");

    // 步骤 3：填写工作流名称
    const nameInput = dialog.locator("input").first();
    await nameInput.fill("E2E测试工作流");
    console.log("✓ 步骤 3：填写工作流名称");

    // 步骤 4：点击创建按钮
    const createButton = dialog.getByRole("button", { name: "创建" });
    await expect(createButton).toBeEnabled();
    await createButton.click();
    console.log("✓ 步骤 4：点击创建按钮");

    // 步骤 5：验证对话框关闭
    await expect(dialog).not.toBeVisible({ timeout: 3000 });
    console.log("✓ 步骤 5：对话框已关闭");

    // 步骤 6：验证成功消息
    const successMessage = page.locator(".el-message--success");
    await expect(successMessage).toBeVisible({ timeout: 5000 });
    console.log("✓ 步骤 6：显示成功消息");

    // 步骤 7：验证页面标题更新
    const pageTitle = page.locator(".workflow-title");
    await expect(pageTitle).toContainText("E2E测试工作流");
    console.log("✓ 步骤 7：页面标题已更新");

    // 步骤 8：验证工作流设计器显示
    const designer = page.locator(".workflow-designer");
    await expect(designer).toBeVisible({ timeout: 10000 });
    console.log("✓ 步骤 8：工作流设计器已显示");
  });

  test("should open file browser dialog", async ({ page }) => {
    // 步骤 1：点击打开按钮
    const toolbar = page.locator(".editor-toolbar");
    await toolbar.getByRole("button", { name: "打开", exact: true }).click();
    console.log("✓ 步骤 1：点击打开按钮");

    // 步骤 2：验证文件浏览对话框显示
    const dialog = page
      .locator(".el-dialog")
      .filter({ hasText: "打开工作流文件" });
    await expect(dialog).toBeVisible();
    console.log("✓ 步骤 2：文件浏览对话框显示");

    // 步骤 3：验证搜索框
    const searchInput = dialog.locator('input[placeholder*="搜索工作流文件"]');
    await expect(searchInput).toBeVisible();
    console.log("✓ 步骤 3：搜索框显示");

    // 步骤 4：验证文件列表区域
    const fileList = dialog.locator(".file-list");
    await expect(fileList).toBeVisible();
    console.log("✓ 步骤 4：文件列表区域显示");
  });

  test("should display workflow designer after creating workflow", async ({
    page,
  }) => {
    // 步骤 1：创建新工作流
    const toolbar = page.locator(".editor-toolbar");
    await toolbar.getByRole("button", { name: "新建", exact: true }).click();
    const dialog = page
      .locator(".el-dialog")
      .filter({ hasText: "创建新工作流" });
    await dialog.locator("input").first().fill("设计器测试");
    await dialog.getByRole("button", { name: "创建" }).click();
    await page.waitForTimeout(2000);
    console.log("✓ 步骤 1：创建新工作流");

    // 步骤 2：验证设计器组件显示
    const designer = page.locator(".workflow-designer");
    await expect(designer).toBeVisible({ timeout: 10000 });
    console.log("✓ 步骤 2：工作流设计器显示");

    // 步骤 3：验证设计器工具栏
    await expect(
      designer.getByRole("button", { name: /添加节点/ }),
    ).toBeVisible();
    await expect(designer.getByRole("button", { name: /删除/ })).toBeVisible();
    console.log("✓ 步骤 3：设计器工具栏显示正确");
  });

  test("should show warning when saving without associated skill", async ({
    page,
  }) => {
    // 准备：创建测试工作流
    const toolbar = page.locator(".editor-toolbar");
    await toolbar.getByRole("button", { name: "新建", exact: true }).click();
    const dialog = page
      .locator(".el-dialog")
      .filter({ hasText: "创建新工作流" });
    await dialog.locator("input").first().fill("保存测试");
    await dialog.getByRole("button", { name: "创建" }).click();

    // 等待工作流设计器完全加载
    await page.waitForTimeout(3000);
    const designer = page.locator(".workflow-designer");
    await expect(designer).toBeVisible({ timeout: 10000 });
    console.log("✓ 准备：创建测试工作流并等待设计器加载");

    // 步骤 1：点击保存按钮
    const saveButton = toolbar.locator('button:has-text("保存")').first();
    await saveButton.click();
    console.log("✓ 步骤 1：点击保存按钮");

    // 步骤 2：验证警告消息（可能是关联技能或工作流验证的警告）
    const warningMessage = page.locator(".el-message--warning").first();
    await expect(warningMessage).toBeVisible({ timeout: 3000 });
    // 验证消息包含关键词（可能是"技能"或"节点"）
    const messageText = await warningMessage.textContent();
    const hasExpectedWarning =
      messageText?.includes("技能") || messageText?.includes("节点");
    expect(hasExpectedWarning).toBeTruthy();
    console.log("✓ 步骤 2：显示警告消息");
  });

  test("should enable export button after creating workflow", async ({
    page,
  }) => {
    // 步骤 1：验证导出按钮初始状态（禁用）
    const toolbar = page.locator(".editor-toolbar");
    const exportButton = toolbar.locator('button:has-text("导出")').first();
    await expect(exportButton).toBeDisabled();
    console.log("✓ 步骤 1：导出按钮初始禁用");

    // 步骤 2：创建新工作流
    await toolbar.getByRole("button", { name: "新建", exact: true }).click();
    const dialog = page
      .locator(".el-dialog")
      .filter({ hasText: "创建新工作流" });
    await dialog.locator("input").first().fill("导出测试");
    await dialog.getByRole("button", { name: "创建" }).click();
    await page.waitForTimeout(1000);
    console.log("✓ 步骤 2：创建新工作流");

    // 步骤 3：验证导出按钮启用
    await expect(exportButton).toBeEnabled();
    console.log("✓ 步骤 3：导出按钮已启用");
  });

  test("should close editor and return to home", async ({ page }) => {
    // 步骤 1：点击关闭按钮
    const toolbar = page.locator(".editor-toolbar");
    const closeButton = toolbar.getByRole("button", {
      name: "关闭",
      exact: true,
    });
    await closeButton.click();
    console.log("✓ 步骤 1：点击关闭按钮");

    // 步骤 2：验证返回首页
    await expect(page).toHaveURL("/");
    console.log("✓ 步骤 2：已返回首页");
  });
});
