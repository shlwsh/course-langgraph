/**
 * E2E 测试：工作流文件创建功能
 *
 * 测试场景：
 * 1. 创建新 Skill
 * 2. 添加工作流文件
 * 3. 编辑工作流文件内容
 * 4. 保存并验证
 * 5. 切换源码/可视化模式
 */

import { expect, test } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const TEST_SKILL_ID = "e2e-workflow-test";
const SKILLS_DIR = path.resolve(process.cwd(), "../../skills");
const TEST_SKILL_PATH = path.join(SKILLS_DIR, TEST_SKILL_ID);

test.describe("工作流文件创建功能", () => {
  // 每个测试前清理
  test.beforeEach(async () => {
    // 清理测试 Skill
    if (fs.existsSync(TEST_SKILL_PATH)) {
      fs.rmSync(TEST_SKILL_PATH, { recursive: true, force: true });
    }
  });

  // 每个测试后清理
  test.afterEach(async () => {
    // 清理测试 Skill
    if (fs.existsSync(TEST_SKILL_PATH)) {
      fs.rmSync(TEST_SKILL_PATH, { recursive: true, force: true });
    }
  });

  test("should create workflow file successfully", async ({ page }) => {
    // 1. 导航到技能管理页面
    await page.goto("http://localhost:8911/skills");
    await page.waitForLoadState("networkidle");

    // 2. 点击"新建技能"按钮
    await page.getByRole("button", { name: "新建技能" }).click();

    // 3. 等待对话框出现
    await page.waitForSelector(".dialog", { state: "visible" });

    // 4. 填写技能信息
    await page
      .locator('input[placeholder="例如: my-skill"]')
      .fill(TEST_SKILL_ID);
    await page
      .locator('input[placeholder="例如: 我的技能"]')
      .fill("E2E 工作流测试");
    await page
      .locator('textarea[placeholder*="简要描述"]')
      .fill("用于测试工作流文件创建的 E2E 测试");

    // 5. 点击"创建技能"按钮
    await page.getByRole("button", { name: "创建技能" }).click();

    // 6. 等待创建成功并跳转到编辑器
    await expect(page).toHaveURL(
      new RegExp(`/skills/editor/${TEST_SKILL_ID}`),
      {
        timeout: 10000,
      },
    );
    await page.waitForLoadState("networkidle");

    // 7. 验证文件列表中有 SKILL.md 和 process.ts
    await expect(page.getByText("SKILL.md")).toBeVisible();
    await expect(page.getByText("process.ts")).toBeVisible();

    // 8. 点击"添加文件"按钮
    await page.getByRole("button", { name: "添加文件" }).click();

    // 9. 选择"工作流文件"类型
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await page.getByLabel("文件类型").click();
    await page.getByRole("option", { name: "工作流文件" }).click();

    // 10. 输入文件名
    await page.getByLabel("文件名").fill("workflow.yaml");

    // 11. 点击"确定"按钮
    await page.getByRole("button", { name: "确定" }).click();

    // 12. 等待对话框关闭
    await expect(dialog).not.toBeVisible();

    // 13. 验证文件列表中出现 workflow.yaml
    await expect(page.getByText("workflow.yaml")).toBeVisible();

    // 14. 验证文件被自动打开
    await expect(
      page.locator(".file-tab").filter({ hasText: "workflow.yaml" }),
    ).toBeVisible();

    // 15. 验证编辑器中有默认内容
    const editor = page.locator(".monaco-editor");
    await expect(editor).toBeVisible();

    // 16. 编辑工作流内容
    const workflowContent = `version: "1.0"
source: workflow
variables: {}
nodes:
  - id: input_1
    type: input
    label: 输入节点
    position: { x: 100, y: 100 }
    config:
      parameters:
        - name: text
          type: string
          required: true
  - id: output_1
    type: output
    label: 输出节点
    position: { x: 400, y: 100 }
    config:
      outputKey: result
edges:
  - id: edge_1
    source: input_1
    target: output_1
    type: default
`;

    // 清空编辑器并输入新内容
    await page.keyboard.press("Control+A");
    await page.keyboard.type(workflowContent);

    // 17. 等待一下让自动保存触发
    await page.waitForTimeout(3500);

    // 18. 点击"保存"按钮
    await page.getByRole("button", { name: "保存" }).click();

    // 19. 等待保存成功提示
    await expect(page.getByText("技能保存成功")).toBeVisible({ timeout: 5000 });

    // 20. 验证文件系统中的工作流文件
    const workflowFilePath = path.join(TEST_SKILL_PATH, "workflow.yaml");
    expect(fs.existsSync(workflowFilePath)).toBe(true);

    // 21. 验证文件内容
    const savedContent = fs.readFileSync(workflowFilePath, "utf-8");
    expect(savedContent).toContain("version:");
    expect(savedContent).toContain("input_1");
    expect(savedContent).toContain("output_1");

    // 22. 验证 SKILL.md 中的引用
    const skillMdPath = path.join(TEST_SKILL_PATH, "SKILL.md");
    const skillMdContent = fs.readFileSync(skillMdPath, "utf-8");
    expect(skillMdContent).toContain("workflowFile:");
  });

  test("should switch between source and visual mode", async ({ page }) => {
    // 1. 先通过 API 创建一个带工作流文件的 Skill
    const createResponse = await fetch("http://localhost:8910/api/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: TEST_SKILL_ID,
        name: "E2E 工作流测试",
        description: "用于测试模式切换的 E2E 测试",
      }),
    });
    expect(createResponse.ok).toBe(true);

    const workflowContent = `version: "1.0"
source: workflow
variables: {}
nodes:
  - id: input_1
    type: input
    label: 输入节点
    position: { x: 100, y: 100 }
    config:
      parameters:
        - name: text
          type: string
          required: true
  - id: output_1
    type: output
    label: 输出节点
    position: { x: 400, y: 100 }
    config:
      outputKey: result
edges:
  - id: edge_1
    source: input_1
    target: output_1
    type: default
`;

    const updateResponse = await fetch(
      `http://localhost:8910/api/skills/${TEST_SKILL_ID}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metadata:
            "name: E2E 工作流测试\ndescription: 用于测试模式切换的 E2E 测试\nversion: 1.0.0",
          content: "# E2E 工作流测试\n\n这是一个测试技能。",
          workflowFile: {
            action: "create",
            content: workflowContent,
            filename: "workflow.yaml",
          },
        }),
      },
    );
    expect(updateResponse.ok).toBe(true);

    // 2. 导航到技能编辑器
    await page.goto(`http://localhost:8911/skills/editor/${TEST_SKILL_ID}`);
    await page.waitForLoadState("networkidle");

    // 3. 验证文件列表中有 workflow.yaml
    await expect(page.getByText("workflow.yaml")).toBeVisible();

    // 4. 点击 workflow.yaml 文件
    await page.getByText("workflow.yaml").click();

    // 5. 验证文件标签栏显示
    const fileTab = page
      .locator(".file-tab")
      .filter({ hasText: "workflow.yaml" });
    await expect(fileTab).toBeVisible();

    // 6. 验证默认是源码模式
    await expect(page.locator(".monaco-editor")).toBeVisible();

    // 7. 验证标签栏有"源码/可视化"切换按钮
    const switchButton = fileTab
      .locator("button")
      .filter({ hasText: /源码|可视化/ });
    await expect(switchButton).toBeVisible();

    // 8. 点击切换到可视化模式
    await switchButton.click();

    // 9. 验证切换成功（Monaco 编辑器隐藏，工作流设计器显示）
    await expect(page.locator(".monaco-editor")).not.toBeVisible();
    // 注意：这里假设工作流设计器有特定的类名或标识
    // 如果没有，可以跳过这个验证

    // 10. 再次点击切换回源码模式
    await switchButton.click();

    // 11. 验证切换回源码模式
    await expect(page.locator(".monaco-editor")).toBeVisible();
  });

  test("should update workflow file content", async ({ page }) => {
    // 1. 先通过 API 创建一个带工作流文件的 Skill
    const createResponse = await fetch("http://localhost:8910/api/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: TEST_SKILL_ID,
        name: "E2E 工作流测试",
        description: "用于测试内容更新的 E2E 测试",
      }),
    });
    expect(createResponse.ok).toBe(true);

    const initialContent = `version: "1.0"
source: workflow
variables: {}
nodes:
  - id: input_1
    type: input
    label: 输入节点
    position: { x: 100, y: 100 }
    config:
      parameters:
        - name: text
          type: string
          required: true
edges: []
`;

    const updateResponse = await fetch(
      `http://localhost:8910/api/skills/${TEST_SKILL_ID}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metadata:
            "name: E2E 工作流测试\ndescription: 用于测试内容更新的 E2E 测试\nversion: 1.0.0",
          content: "# E2E 工作流测试\n\n这是一个测试技能。",
          workflowFile: {
            action: "create",
            content: initialContent,
            filename: "workflow.yaml",
          },
        }),
      },
    );
    expect(updateResponse.ok).toBe(true);

    // 2. 导航到技能编辑器
    await page.goto(`http://localhost:8911/skills/editor/${TEST_SKILL_ID}`);
    await page.waitForLoadState("networkidle");

    // 3. 点击 workflow.yaml 文件
    await page.getByText("workflow.yaml").click();

    // 4. 等待编辑器加载
    await expect(page.locator(".monaco-editor")).toBeVisible();

    // 5. 修改内容（添加一个输出节点）
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type(`  - id: output_1
    type: output
    label: 输出节点
    position: { x: 400, y: 100 }
    config:
      outputKey: result`);

    // 6. 等待自动保存
    await page.waitForTimeout(3500);

    // 7. 点击"保存"按钮
    await page.getByRole("button", { name: "保存" }).click();

    // 8. 等待保存成功提示
    await expect(page.getByText("技能保存成功")).toBeVisible({ timeout: 5000 });

    // 9. 验证文件系统中的内容已更新
    const workflowFilePath = path.join(TEST_SKILL_PATH, "workflow.yaml");
    const savedContent = fs.readFileSync(workflowFilePath, "utf-8");
    expect(savedContent).toContain("output_1");
    expect(savedContent).toContain("输出节点");
  });

  test("should validate workflow file name", async ({ page }) => {
    // 1. 导航到技能管理页面
    await page.goto("http://localhost:8911/skills");
    await page.waitForLoadState("networkidle");

    // 2. 点击"新建技能"按钮
    await page.getByRole("button", { name: "新建技能" }).click();

    // 3. 等待对话框出现
    await page.waitForSelector(".dialog", { state: "visible" });

    // 4. 填写技能信息
    await page
      .locator('input[placeholder="例如: my-skill"]')
      .fill(TEST_SKILL_ID);
    await page
      .locator('input[placeholder="例如: 我的技能"]')
      .fill("E2E 工作流测试");
    await page
      .locator('textarea[placeholder*="简要描述"]')
      .fill("用于测试文件名验证的 E2E 测试");

    // 5. 点击"创建技能"按钮
    await page.getByRole("button", { name: "创建技能" }).click();

    // 6. 等待跳转到编辑器
    await expect(page).toHaveURL(
      new RegExp(`/skills/editor/${TEST_SKILL_ID}`),
      {
        timeout: 10000,
      },
    );
    await page.waitForLoadState("networkidle");

    // 7. 点击"添加文件"按钮
    await page.getByRole("button", { name: "添加文件" }).click();

    // 8. 选择"工作流文件"类型
    const dialog = page.getByRole("dialog");
    await page.getByLabel("文件类型").click();
    await page.getByRole("option", { name: "工作流文件" }).click();

    // 9. 输入无效的文件名（不以 .yaml 结尾）
    await page.getByLabel("文件名").fill("workflow.txt");

    // 10. 点击"确定"按钮
    await page.getByRole("button", { name: "确定" }).click();

    // 11. 验证显示错误提示
    await expect(page.getByText(/必须以.*\.yaml.*结尾/)).toBeVisible();

    // 12. 修改为正确的文件名
    await page.getByLabel("文件名").fill("workflow.yaml");

    // 13. 再次点击"确定"按钮
    await page.getByRole("button", { name: "确定" }).click();

    // 14. 验证对话框关闭且文件创建成功
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText("workflow.yaml")).toBeVisible();
  });
});
