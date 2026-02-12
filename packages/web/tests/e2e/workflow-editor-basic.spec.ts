import { expect, test } from "@playwright/test";

test.describe("工作流编辑器基础功能", () => {
  test.beforeEach(async ({ page }) => {
    // 导航到工作流编辑器页面
    await page.goto("/workflow-editor", { waitUntil: "networkidle" });
    console.log("✓ 步骤 1：导航到工作流编辑器页面");
  });

  test("should display workflow editor page correctly", async ({ page }) => {
    try {
      // 验证页面标题（使用 exact 匹配 h1 标题）
      await expect(
        page
          .getByRole("heading", { name: "工作流编辑器", exact: true })
          .first(),
      ).toBeVisible();
      console.log("✓ 步骤 2：页面标题显示正确");

      // 验证工具栏按钮存在（使用 toolbar 容器避免重复）
      const toolbar = page.locator(".editor-toolbar");
      await expect(toolbar.getByRole("button", { name: "打开" })).toBeVisible();
      await expect(toolbar.getByRole("button", { name: "新建" })).toBeVisible();
      await expect(
        toolbar.getByRole("button", { name: /^保存/ }),
      ).toBeVisible();
      await expect(toolbar.getByRole("button", { name: "导出" })).toBeVisible();
      await expect(toolbar.getByRole("button", { name: "关闭" })).toBeVisible();
      console.log("✓ 步骤 3：工具栏按钮显示正确");

      // 验证空状态显示
      await expect(page.getByText("欢迎使用工作流编辑器")).toBeVisible();
      await expect(
        page.getByText("请打开现有工作流文件或创建新的工作流"),
      ).toBeVisible();
      console.log("✓ 步骤 4：空状态显示正确");

      // 验证空状态操作按钮
      const emptyState = page.locator(".empty-state");
      await expect(
        emptyState.getByRole("button", { name: "创建新工作流" }),
      ).toBeVisible();
      await expect(
        emptyState.getByRole("button", { name: "打开工作流文件" }),
      ).toBeVisible();
      console.log("✓ 步骤 5：空状态操作按钮显示正确");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should open new workflow dialog when clicking create button", async ({
    page,
  }) => {
    try {
      // 点击工具栏的新建按钮
      await page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "新建" })
        .click();
      console.log("✓ 步骤 2：点击新建按钮");

      // 验证对话框显示
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "创建新工作流" }),
      ).toBeVisible();
      console.log("✓ 步骤 3：新建对话框显示");

      // 验证表单字段
      await expect(page.getByLabel("工作流名称")).toBeVisible();
      await expect(page.getByLabel("描述")).toBeVisible();
      await expect(page.getByLabel("关联技能")).toBeVisible();
      console.log("✓ 步骤 4：表单字段显示正确");

      // 验证按钮（在对话框内查找）
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: "取消" })).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "创建", exact: true }),
      ).toBeVisible();
      console.log("✓ 步骤 5：对话框按钮显示正确");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should create new workflow successfully", async ({ page }) => {
    try {
      // 点击工具栏的新建按钮
      await page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "新建" })
        .click();
      console.log("✓ 步骤 2：点击新建按钮");

      // 填写工作流名称
      await page.getByLabel("工作流名称").fill("测试工作流");
      console.log("✓ 步骤 3：填写工作流名称");

      // 填写描述
      await page.getByLabel("描述").fill("这是一个测试工作流");
      console.log("✓ 步骤 4：填写描述");

      // 点击创建按钮（在对话框内）
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "创建", exact: true })
        .click();
      console.log("✓ 步骤 5：点击创建按钮");

      // 验证对话框关闭
      await expect(page.getByRole("dialog")).not.toBeVisible();
      console.log("✓ 步骤 6：对话框已关闭");

      // 验证成功消息
      await expect(page.getByText("新工作流已创建")).toBeVisible();
      console.log("✓ 步骤 7：显示成功消息");

      // 验证工作流标题更新
      await expect(
        page.getByRole("heading", { name: "测试工作流" }),
      ).toBeVisible();
      console.log("✓ 步骤 8：工作流标题已更新");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should open file browser dialog when clicking open button", async ({
    page,
  }) => {
    try {
      // 点击工具栏的打开按钮
      await page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "打开" })
        .click();
      console.log("✓ 步骤 2：点击打开按钮");

      // 验证对话框显示
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByText("打开工作流文件")).toBeVisible();
      console.log("✓ 步骤 3：文件浏览对话框显示");

      // 验证搜索框
      await expect(page.getByPlaceholder("搜索工作流文件...")).toBeVisible();
      console.log("✓ 步骤 4：搜索框显示正确");

      // 验证按钮（在对话框内）
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: "取消" })).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "打开", exact: true }),
      ).toBeVisible();
      console.log("✓ 步骤 5：对话框按钮显示正确");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should disable save and export buttons when no workflow loaded", async ({
    page,
  }) => {
    try {
      const toolbar = page.locator(".editor-toolbar");

      // 验证保存按钮禁用
      const saveButton = toolbar.getByRole("button", { name: /^保存/ });
      await expect(saveButton).toBeDisabled();
      console.log("✓ 步骤 2：保存按钮已禁用");

      // 验证导出按钮禁用
      const exportButton = toolbar.getByRole("button", { name: "导出" });
      await expect(exportButton).toBeDisabled();
      console.log("✓ 步骤 3：导出按钮已禁用");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should navigate back when clicking close button", async ({ page }) => {
    try {
      // 点击关闭按钮
      await page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "关闭" })
        .click();
      console.log("✓ 步骤 2：点击关闭按钮");

      // 验证导航到首页
      await expect(page).toHaveURL("/");
      console.log("✓ 步骤 3：已导航到首页");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should show workflow designer after creating new workflow", async ({
    page,
  }) => {
    try {
      // 创建新工作流
      await page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "新建" })
        .click();
      await page.getByLabel("工作流名称").fill("设计器测试");
      await page.getByRole("button", { name: "创建" }).click();
      console.log("✓ 步骤 2：创建新工作流");

      // 等待工作流设计器加载
      await page.waitForTimeout(500);
      console.log("✓ 步骤 3：等待设计器加载");

      // 验证工作流设计器显示（通过检查工具栏按钮）
      await expect(
        page.getByRole("button", { name: "添加节点" }),
      ).toBeVisible();
      console.log("✓ 步骤 4：工作流设计器工具栏显示");

      // 验证保存按钮启用
      const saveButton = page
        .locator(".editor-toolbar")
        .getByRole("button", { name: /^保存/ });
      await expect(saveButton).toBeEnabled();
      console.log("✓ 步骤 5：保存按钮已启用");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should add start node automatically when creating new workflow", async ({
    page,
  }) => {
    try {
      // 创建新工作流
      await page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "新建" })
        .click();
      await page.getByLabel("工作流名称").fill("自动节点测试");
      await page.getByRole("button", { name: "创建" }).click();
      console.log("✓ 步骤 2：创建新工作流");

      // 等待工作流设计器和自动节点添加
      await page.waitForTimeout(1000);
      console.log("✓ 步骤 3：等待自动添加开始节点");

      // 验证成功消息（自动添加开始节点）
      await expect(page.getByText("已自动添加开始节点")).toBeVisible({
        timeout: 5000,
      });
      console.log("✓ 步骤 4：显示自动添加节点成功消息");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });
});
