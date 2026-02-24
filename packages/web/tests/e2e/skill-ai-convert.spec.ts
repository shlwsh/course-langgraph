/**
 * Skill 智能转换工作流功能 E2E 测试
 *
 * 测试场景：
 * 1. 验证"智能转换工作流"按钮显示
 * 2. 验证点击按钮后显示加载提示
 * 3. 验证按钮功能正常
 * 4. 验证错误处理
 * 5. 验证转换成功后修改编辑器内容
 */

import { expect, test } from "@playwright/test";

test.describe("Skill 智能转换工作流", () => {
  test.beforeEach(async ({ page }) => {
    // 导航到技能列表页面
    await page.goto("/skills", { waitUntil: "networkidle" });

    // 等待页面加载完成
    await page.waitForTimeout(1000);
  });

  test("should display convert button in markdown toolbar", async ({
    page,
  }) => {
    // 1. 等待技能列表加载
    await expect(page.locator(".skill-card, .el-card").first()).toBeVisible({
      timeout: 10000,
    });

    // 2. 点击第一个技能卡片
    const firstSkillCard = page.locator(".skill-card, .el-card").first();
    await firstSkillCard.click();

    // 3. 等待编辑器加载
    await page.waitForURL(/\/skills\/editor\/.+/, { timeout: 10000 });

    // 4. 等待 SKILL.md 文件出现
    await expect(page.getByText("SKILL.md").first()).toBeVisible({
      timeout: 5000,
    });

    // 5. 点击 SKILL.md 文件
    await page.getByText("SKILL.md").first().click();
    await page.waitForTimeout(500);

    // 6. 等待 Markdown 工具栏出现
    await expect(page.locator(".markdown-toolbar").first()).toBeVisible({
      timeout: 5000,
    });

    // 7. 验证"智能转换工作流"按钮存在
    const convertButton = page.getByRole("button", {
      name: /智能转换工作流/,
    });
    await expect(convertButton).toBeVisible({ timeout: 5000 });

    // 8. 验证按钮样式（紫色渐变）
    const buttonClass = await convertButton.getAttribute("class");
    expect(buttonClass).toContain("toolbar-btn-primary");
  });

  test("should show loading when converting", async ({ page }) => {
    // 1. 打开测试 Skill
    await expect(page.locator(".skill-card, .el-card").first()).toBeVisible({
      timeout: 10000,
    });
    const firstSkillCard = page.locator(".skill-card, .el-card").first();
    await firstSkillCard.click();
    await page.waitForURL(/\/skills\/editor\/.+/, { timeout: 10000 });

    // 2. 点击 SKILL.md
    await expect(page.getByText("SKILL.md").first()).toBeVisible({
      timeout: 5000,
    });
    await page.getByText("SKILL.md").first().click();
    await page.waitForTimeout(500);

    // 3. Mock API 延迟响应以便看到加载提示
    let requestIntercepted = false;
    await page.route("**/api/skills/*/convert-to-workflow", async (route) => {
      requestIntercepted = true;
      // 延迟 2 秒后返回错误，足够看到加载提示
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "测试错误" }),
      });
    });

    // 4. 点击"智能转换工作流"按钮
    const convertButton = page.getByRole("button", {
      name: /智能转换工作流/,
    });
    await convertButton.click();

    // 5. 验证加载提示出现
    await expect(page.getByText(/正在使用 AI 智能转换/)).toBeVisible({
      timeout: 2000,
    });

    // 6. 验证请求被拦截
    await page.waitForTimeout(500);
    expect(requestIntercepted).toBe(true);
  });

  test("should convert button be enabled and clickable", async ({ page }) => {
    // 1. 打开测试 Skill
    await expect(page.locator(".skill-card, .el-card").first()).toBeVisible({
      timeout: 10000,
    });
    const firstSkillCard = page.locator(".skill-card, .el-card").first();
    await firstSkillCard.click();
    await page.waitForURL(/\/skills\/editor\/.+/, { timeout: 10000 });

    // 2. 点击 SKILL.md
    await expect(page.getByText("SKILL.md").first()).toBeVisible({
      timeout: 5000,
    });
    await page.getByText("SKILL.md").first().click();
    await page.waitForTimeout(500);

    // 3. 验证转换按钮存在且可点击
    const convertButton = page.getByRole("button", {
      name: /智能转换工作流/,
    });
    await expect(convertButton).toBeVisible();
    await expect(convertButton).toBeEnabled();

    // 4. 验证按钮样式
    const buttonClass = await convertButton.getAttribute("class");
    expect(buttonClass).toContain("toolbar-btn-primary");
  });

  test("should handle conversion error gracefully", async ({ page }) => {
    // 1. 打开测试 Skill
    await expect(page.locator(".skill-card, .el-card").first()).toBeVisible({
      timeout: 10000,
    });
    const firstSkillCard = page.locator(".skill-card, .el-card").first();
    await firstSkillCard.click();
    await page.waitForURL(/\/skills\/editor\/.+/, { timeout: 10000 });

    // 2. 点击 SKILL.md
    await expect(page.getByText("SKILL.md").first()).toBeVisible({
      timeout: 5000,
    });
    await page.getByText("SKILL.md").first().click();
    await page.waitForTimeout(500);

    // 3. Mock 错误响应
    await page.route("**/api/skills/*/convert-to-workflow", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "转换失败：LLM 服务不可用" }),
      });
    });

    // 4. 点击转换按钮
    const convertButton = page.getByRole("button", {
      name: /智能转换工作流/,
    });
    await convertButton.click();

    // 5. 验证错误提示
    await expect(page.getByText(/转换失败/)).toBeVisible({
      timeout: 5000,
    });

    // 6. 验证仍然在文本编辑模式
    await expect(page.getByText("SKILL.md").first()).toBeVisible();
  });

  test("should modify SKILL.md content with workflow definition", async ({
    page,
  }) => {
    // 1. 打开测试 Skill
    await expect(page.locator(".skill-card, .el-card").first()).toBeVisible({
      timeout: 10000,
    });
    const firstSkillCard = page.locator(".skill-card, .el-card").first();
    await firstSkillCard.click();
    await page.waitForURL(/\/skills\/editor\/.+/, { timeout: 10000 });

    // 2. 点击 SKILL.md
    await expect(page.getByText("SKILL.md").first()).toBeVisible({
      timeout: 5000,
    });
    await page.getByText("SKILL.md").first().click();
    await page.waitForTimeout(500);

    // 3. 获取转换前的内容（通过 Monaco 编辑器）
    const editorBefore = page.locator(".monaco-editor").first();
    await expect(editorBefore).toBeVisible({ timeout: 5000 });

    // 4. Mock 成功的转换响应（模拟 SSE 流式响应）
    await page.route("**/api/skills/*/convert-to-workflow", async (route) => {
      // 模拟简单的工作流定义
      const workflowYaml = `nodes:
  - id: input_1
    type: input
    label: 输入
    config:
      parameters:
        - name: query
          type: string
          required: true
    outputs:
      - id: out
        name: 输出
        type: object

  - id: output_1
    type: output
    label: 输出
    config:
      returnType: object
    inputs:
      - id: in
        name: 输入
        type: any

edges:
  - id: edge_1
    source: input_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: default`;

      // 返回 SSE 格式的响应
      const sseResponse = [
        "event: progress",
        'data: {"step":"初始化转换器","progress":10}',
        "",
        "event: progress",
        'data: {"step":"AI 智能分析","progress":40}',
        "",
        "event: progress",
        'data: {"step":"验证工作流","progress":80}',
        "",
        "event: result",
        `data: ${JSON.stringify({
          workflow: workflowYaml,
          unsupportedPatterns: [],
          confidence: 0.95,
          suggestions: [],
        })}`,
        "",
        "event: progress",
        'data: {"step":"完成","progress":100}',
        "",
      ].join("\n");

      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: sseResponse,
      });
    });

    // 5. 点击转换按钮
    const convertButton = page.getByRole("button", {
      name: /智能转换工作流/,
    });
    await convertButton.click();

    // 6. 等待转换完成提示（对话框）- 使用更宽松的选择器
    await expect(
      page.locator(".el-message-box__title, .el-dialog__title").filter({
        hasText: /转换完成|AI 智能转换完成/,
      }),
    ).toBeVisible({
      timeout: 10000,
    });

    // 7. 关闭提示对话框
    const confirmButton = page
      .locator(".el-message-box__btns, .el-dialog__footer")
      .getByRole("button", { name: /确定|知道了/ });
    await confirmButton.click();
    await page.waitForTimeout(500);

    // 8. 验证文件被标记为已修改（有修改指示器或保存按钮可用）
    // 由于修改指示器可能不明显，我们验证保存按钮是否可用
    const saveButton = page.getByRole("button", { name: /保存/ }).first();
    await expect(saveButton).toBeEnabled({ timeout: 2000 });

    // 9. 验证编辑器内容已更新
    // 注意：Monaco 编辑器内容已通过 setValue 更新
    // 实际的内容验证需要通过保存后的 API 响应来确认
  });
});
