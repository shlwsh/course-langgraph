import { expect, test } from "@playwright/test";
import {
    TestUtils,
    createMockSkill,
    createMockWorkflow,
} from "./helpers/test-utils";

/**
 * Skill 编辑器集成测试
 *
 * 测试范围：
 * 1. 页面加载和初始化
 * 2. 文本编辑模式
 * 3. 工作流模式
 * 4. 模式切换
 * 5. 文件操作
 * 6. 保存功能
 * 7. 测试功能
 */

test.describe("Skill 编辑器", () => {
  let utils: TestUtils;
  const mockSkill = createMockSkill();
  const mockWorkflow = createMockWorkflow();

  test.beforeEach(async ({ page }) => {
    utils = new TestUtils(page);

    // Mock API 响应
    await utils.mockApiResponse(/\/api\/skills\/test-skill-001$/, mockSkill);
    await utils.mockApiResponse(
      /\/api\/skills\/test-skill-001\/files/,
      mockSkill.files,
    );

    // 访问编辑器页面
    await page.goto("/skills/test-skill-001/edit", {
      waitUntil: "networkidle",
    });
    await utils.waitForLoadingToDisappear();
  });

  test.describe("页面加载和初始化", () => {
    test("should load skill editor page successfully", async ({ page }) => {
      // 验证 URL
      await expect(page).toHaveURL(/\/skills\/test-skill-001\/edit/);

      // 验证页面标题
      await expect(
        page.getByRole("heading", { name: "测试技能" }),
      ).toBeVisible();

      // 验证 Skill ID 显示
      await expect(page.getByText("test-skill-001")).toBeVisible();

      // 验证工具栏按钮
      await expect(
        page.getByRole("button", { name: /文本编辑/ }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: /工作流/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /测试/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /保存/ })).toBeVisible();
    });

    test("should display file list in sidebar", async ({ page }) => {
      // 验证文件列表标题
      await expect(page.getByRole("heading", { name: "文件" })).toBeVisible();

      // 验证 SKILL.md 文件
      await expect(page.getByText("SKILL.md")).toBeVisible();
      await expect(page.getByText("文档")).toBeVisible();

      // 验证脚本文件
      await expect(page.getByText("process.ts")).toBeVisible();
    });

    test("should load SKILL.md content by default", async ({ page }) => {
      // 验证 SKILL.md 文件被选中
      const skillMdItem = page.locator(".file-item", { hasText: "SKILL.md" });
      await expect(skillMdItem).toHaveClass(/active/);

      // 验证编辑器内容加载
      await page.waitForTimeout(1000); // 等待 Monaco 编辑器加载
      const editor = page.locator(".monaco-editor");
      await expect(editor).toBeVisible();
    });
  });

  test.describe("文本编辑模式", () => {
    test("should switch between files when clicking file items", async ({
      page,
    }) => {
      // 点击 process.ts 文件
      await page.getByText("process.ts").click();
      await page.waitForTimeout(500);

      // 验证文件被选中
      const processItem = page.locator(".file-item", { hasText: "process.ts" });
      await expect(processItem).toHaveClass(/active/);

      // 切换回 SKILL.md
      await page.getByText("SKILL.md").click();
      await page.waitForTimeout(500);

      const skillMdItem = page.locator(".file-item", { hasText: "SKILL.md" });
      await expect(skillMdItem).toHaveClass(/active/);
    });

    test("should show modified indicator when file content changes", async ({
      page,
    }) => {
      // 等待编辑器加载
      await page.waitForTimeout(1000);

      // 模拟编辑器内容变化（通过 Monaco API）
      await page.evaluate(() => {
        const editor = (window as any).monacoEditor;
        if (editor) {
          editor.setValue("# 修改后的内容\n\n这是新内容。");
        }
      });

      await page.waitForTimeout(500);

      // 验证修改指示器出现
      const modifiedIndicator = page.locator(".file-modified-indicator");
      await expect(modifiedIndicator).toBeVisible();
    });

    test("should add new file when clicking add button", async ({ page }) => {
      // 点击添加文件按钮
      const addButton = page.locator(".sidebar-header .btn-icon-small");
      await addButton.click();

      // 验证添加文件对话框出现
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByText("添加文件")).toBeVisible();

      // 输入文件路径
      await page
        .getByPlaceholder("例如: examples/demo.ts")
        .fill("examples/test.ts");

      // 点击确认
      await page.getByRole("button", { name: "确定" }).click();

      // 验证新文件出现在列表中
      await expect(page.getByText("test.ts")).toBeVisible();
    });

    test("should delete file when clicking delete button", async ({ page }) => {
      // 先添加一个测试文件
      await page.locator(".sidebar-header .btn-icon-small").click();
      await page
        .getByPlaceholder("例如: examples/demo.ts")
        .fill("examples/temp.ts");
      await page.getByRole("button", { name: "确定" }).click();
      await page.waitForTimeout(500);

      // 点击删除按钮
      const deleteButton = page
        .locator(".file-item", { hasText: "temp.ts" })
        .locator(".btn-delete");
      await deleteButton.click();

      // 验证确认对话框
      await expect(page.getByText("确认删除")).toBeVisible();
      await page.getByRole("button", { name: "确定" }).click();

      // 验证文件被删除
      await expect(page.getByText("temp.ts")).not.toBeVisible();
    });
  });

  test.describe("工作流模式", () => {
    test.beforeEach(async ({ page }) => {
      // Mock 工作流转换 API
      await utils.mockApiResponse(
        /\/api\/skills\/.*\/convert-to-workflow/,
        mockWorkflow,
      );
    });

    test("should switch to workflow mode when clicking workflow button", async ({
      page,
    }) => {
      // 点击工作流按钮
      await page.getByRole("button", { name: /工作流/ }).click();
      await utils.waitForLoadingToDisappear();

      // 验证 URL 更新
      await expect(page).toHaveURL(/mode=workflow/);

      // 验证工作流按钮激活状态
      const workflowButton = page.getByRole("button", { name: /工作流/ });
      await expect(workflowButton).toHaveClass(/active/);

      // 验证工作流设计器加载
      await expect(page.locator(".workflow-container")).toBeVisible();
    });

    test("should display workflow nodes and edges", async ({ page }) => {
      // 切换到工作流模式
      await page.getByRole("button", { name: /工作流/ }).click();
      await utils.waitForLoadingToDisappear();
      await page.waitForTimeout(1000);

      // 验证节点存在
      await expect(page.locator('[data-id="node_input"]')).toBeVisible();
      await expect(page.locator('[data-id="node_output"]')).toBeVisible();

      // 验证边存在
      await expect(page.locator('[data-id="edge_1"]')).toBeVisible();
    });

    test("should show confirmation dialog when switching mode with unsaved changes", async ({
      page,
    }) => {
      // 在文本模式下修改内容
      await page.evaluate(() => {
        const editor = (window as any).monacoEditor;
        if (editor) {
          editor.setValue("# 修改内容");
        }
      });
      await page.waitForTimeout(500);

      // 尝试切换到工作流模式
      await page.getByRole("button", { name: /工作流/ }).click();

      // 验证确认对话框出现
      await expect(page.getByText("有未保存的更改")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "保存并切换" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "放弃更改" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "取消" })).toBeVisible();
    });
  });

  test.describe("模式切换", () => {
    test("should switch from workflow to text mode", async ({ page }) => {
      // 先切换到工作流模式
      await page.getByRole("button", { name: /工作流/ }).click();
      await utils.waitForLoadingToDisappear();
      await page.waitForTimeout(1000);

      // 切换回文本模式
      await page.getByRole("button", { name: /文本编辑/ }).click();
      await utils.waitForLoadingToDisappear();

      // 验证 URL 更新
      await expect(page).toHaveURL(/mode=text-editor/);

      // 验证文本编辑按钮激活
      const textButton = page.getByRole("button", { name: /文本编辑/ });
      await expect(textButton).toHaveClass(/active/);

      // 验证编辑器可见
      await expect(page.locator(".text-editor-container")).toBeVisible();
    });

    test("should preserve URL query parameters when switching modes", async ({
      page,
    }) => {
      // 切换到工作流模式
      await page.getByRole("button", { name: /工作流/ }).click();
      await utils.waitForLoadingToDisappear();

      // 验证 URL 包含 mode 参数
      const url = page.url();
      expect(url).toContain("mode=workflow");

      // 切换回文本模式
      await page.getByRole("button", { name: /文本编辑/ }).click();
      await utils.waitForLoadingToDisappear();

      // 验证 URL 更新
      const newUrl = page.url();
      expect(newUrl).toContain("mode=text-editor");
    });
  });

  test.describe("保存功能", () => {
    test("should save skill successfully when clicking save button", async ({
      page,
    }) => {
      // Mock 保存 API
      await utils.mockApiResponse(/\/api\/skills\/test-skill-001/, {
        success: true,
      });

      // 修改内容
      await page.evaluate(() => {
        const editor = (window as any).monacoEditor;
        if (editor) {
          editor.setValue("# 新内容");
        }
      });
      await page.waitForTimeout(500);

      // 点击保存按钮
      await page.getByRole("button", { name: /保存/ }).click();

      // 验证保存请求发出
      const saveRequest = await utils.waitForApiRequest(
        /\/api\/skills\/test-skill-001/,
      );
      expect(saveRequest.method()).toBe("PUT");

      // 验证成功提示
      await utils.waitForToast("保存成功", "success");

      // 验证修改指示器消失
      await expect(page.locator(".file-modified-indicator")).not.toBeVisible();
    });

    test("should show error message when save fails", async ({ page }) => {
      // Mock 保存失败
      await utils.mockApiResponse(
        /\/api\/skills\/test-skill-001/,
        { error: "保存失败" },
        500,
      );

      // 修改内容
      await page.evaluate(() => {
        const editor = (window as any).monacoEditor;
        if (editor) {
          editor.setValue("# 新内容");
        }
      });
      await page.waitForTimeout(500);

      // 点击保存按钮
      await page.getByRole("button", { name: /保存/ }).click();

      // 验证错误提示
      await utils.waitForToast("保存失败", "error");
    });

    test("should disable save button while saving", async ({ page }) => {
      // Mock 慢速保存
      await page.route(/\/api\/skills\/test-skill-001/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ success: true }),
        });
      });

      // 修改内容并保存
      await page.evaluate(() => {
        const editor = (window as any).monacoEditor;
        if (editor) {
          editor.setValue("# 新内容");
        }
      });
      await page.waitForTimeout(500);

      const saveButton = page.getByRole("button", { name: /保存/ });
      await saveButton.click();

      // 验证按钮禁用状态
      await expect(saveButton).toBeDisabled();
      await expect(saveButton).toContainText("保存中");

      // 等待保存完成
      await page.waitForTimeout(2500);
      await expect(saveButton).toBeEnabled();
    });
  });

  test.describe("测试功能", () => {
    test("should open test panel when clicking test button", async ({
      page,
    }) => {
      // 点击测试按钮
      await page.getByRole("button", { name: /测试/ }).click();

      // 验证测试面板出现
      await expect(page.locator(".test-panel")).toBeVisible();
      await expect(page.getByText("技能测试")).toBeVisible();
    });

    test("should execute skill test with input parameters", async ({
      page,
    }) => {
      // Mock 测试执行 API
      await utils.mockApiResponse(/\/api\/skills\/.*\/test/, {
        success: true,
        result: { output: "test result" },
      });

      // 打开测试面板
      await page.getByRole("button", { name: /测试/ }).click();

      // 输入测试参数
      await page.getByPlaceholder("输入测试参数").fill('{"input": "test"}');

      // 点击执行按钮
      await page.getByRole("button", { name: "执行" }).click();

      // 验证测试请求发出
      await utils.waitForApiRequest(/\/api\/skills\/.*\/test/);

      // 验证结果显示
      await expect(page.getByText("test result")).toBeVisible();
    });
  });

  test.describe("兼容性检查", () => {
    test("should display compatibility status bar in text mode", async ({
      page,
    }) => {
      // 验证兼容性状态栏存在
      const statusBar = page.locator(".compatibility-status-bar");
      await expect(statusBar).toBeVisible();

      // 验证状态标签
      await expect(page.locator(".el-tag")).toBeVisible();
    });

    test("should show convert button when skill is convertible", async ({
      page,
    }) => {
      // Mock 可转换状态
      await page.evaluate(() => {
        (window as any).__compatibilityStatus = "convertible";
      });

      await page.reload({ waitUntil: "networkidle" });

      // 验证转换按钮出现
      await expect(
        page.getByRole("button", { name: /一键转换为工作流格式/ }),
      ).toBeVisible();
    });
  });

  test.describe("返回导航", () => {
    test("should navigate back to skill list when clicking back button", async ({
      page,
    }) => {
      // 点击返回按钮
      await page.locator(".btn-icon").first().click();

      // 验证导航到技能列表页
      await expect(page).toHaveURL(/\/skills$/);
    });

    test("should show confirmation when navigating back with unsaved changes", async ({
      page,
    }) => {
      // 修改内容
      await page.evaluate(() => {
        const editor = (window as any).monacoEditor;
        if (editor) {
          editor.setValue("# 修改内容");
        }
      });
      await page.waitForTimeout(500);

      // 点击返回按钮
      await page.locator(".btn-icon").first().click();

      // 验证确认对话框
      await expect(page.getByText("有未保存的更改")).toBeVisible();
    });
  });
});
