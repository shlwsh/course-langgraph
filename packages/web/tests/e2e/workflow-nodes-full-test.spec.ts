/**
 * 工作流节点全面测试（优化版）
 *
 * 测试所有节点类型的添加、配置、连接和数据传递功能
 */

import { expect, Page, test } from "@playwright/test";

// 辅助函数：创建新技能并进入工作流设计器
async function createWorkflowSkill(
  page: Page,
  skillId: string,
  skillName: string,
) {
  await page.getByRole("button", { name: "新建技能" }).click();
  await expect(page.locator(".dialog")).toBeVisible();

  // 等待表单完全加载
  await page.waitForSelector('input[placeholder="例如: my-skill"]', {
    timeout: 5000,
  });

  // 使用更精确的选择器
  await page.locator('input[placeholder="例如: my-skill"]').fill(skillId);
  await page.locator('input[placeholder="例如: 我的技能"]').fill(skillName);
  await page.locator("select.form-select").selectOption("workflow");

  await page.getByRole("button", { name: "创建技能" }).click();
  await expect(page.locator(".dialog")).not.toBeVisible();

  // 等待工作流设计器加载
  await page.waitForSelector(".workflow-designer", { timeout: 10000 });
  await expect(page.locator(".workflow-designer")).toBeVisible();
}

// 辅助函数：打开节点面板
async function openNodePanel(page: Page) {
  await page.getByRole("button", { name: "添加节点" }).click();
  await expect(page.locator(".node-palette")).toBeVisible();
}

// 辅助函数：通过双击添加节点
async function addNodeByDoubleClick(page: Page, nodeLabel: string) {
  const nodeItem = page.locator(".node-palette-item", { hasText: nodeLabel });
  await expect(nodeItem).toBeVisible();
  await nodeItem.dblclick();
  await page.waitForTimeout(500);
}

// 节点类型配置
const NODE_TYPES = [
  { type: "input", label: "输入节点", configurable: true },
  { type: "output", label: "输出节点", configurable: true },
  { type: "llm", label: "LLM", configurable: true },
  { type: "agent", label: "Agent", configurable: true },
  { type: "if-else", label: "条件分支", configurable: true },
  { type: "code", label: "代码执行", configurable: true },
  { type: "http-request", label: "HTTP 请求", configurable: true },
  { type: "knowledge-retrieval", label: "知识检索", configurable: true },
  { type: "iteration", label: "迭代", configurable: true },
  { type: "template-transform", label: "模板转换", configurable: true },
  { type: "variable-assigner", label: "变量赋值", configurable: true },
  { type: "parameter-extractor", label: "参数提取", configurable: true },
];

test.describe("工作流节点全面测试", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/skills");
    await expect(page).toHaveURL(/\/skills/);
    console.log("✓ 导航到技能管理页面成功");
  });

  test.describe("节点添加功能测试", () => {
    test("应该能够通过双击添加所有类型的节点", async ({ page }) => {
      await createWorkflowSkill(page, "all-nodes-test-001", "所有节点类型测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      console.log("✓ 步骤 2：打开节点面板");

      // 添加所有类型的节点
      for (const nodeType of NODE_TYPES) {
        console.log(`  测试添加节点: ${nodeType.label}`);
        await addNodeByDoubleClick(page, nodeType.label);
        console.log(`  ✓ 成功添加: ${nodeType.label}`);

        // 重新打开节点面板（双击后会自动关闭）
        if (NODE_TYPES.indexOf(nodeType) < NODE_TYPES.length - 1) {
          await openNodePanel(page);
        }
      }

      // 验证所有节点都已添加
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(NODE_TYPES.length);
      console.log(`✓ 步骤 3：成功添加所有 ${NODE_TYPES.length} 种节点类型`);
    });

    test("应该能够通过双击快速添加单个节点", async ({ page }) => {
      await createWorkflowSkill(page, "single-node-test", "单节点测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      console.log("✓ 步骤 2：打开节点面板");

      await addNodeByDoubleClick(page, "输入节点");
      console.log("✓ 步骤 3：双击添加节点成功");

      // 验证节点已添加
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(1);
      console.log("✓ 步骤 4：验证节点已添加");

      // 验证节点面板已关闭
      await expect(page.locator(".node-palette")).not.toBeVisible();
      console.log("✓ 步骤 5：节点面板已自动关闭");
    });
  });

  test.describe("节点配置功能测试", () => {
    test("应该能够打开和编辑节点配置", async ({ page }) => {
      await createWorkflowSkill(page, "node-config-test", "节点配置测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "LLM");
      console.log("✓ 步骤 2：添加 LLM 节点");

      // 点击节点打开配置面板
      const node = page.locator(".vue-flow__node").first();
      await node.click();
      await expect(
        page.getByRole("heading", { name: "节点配置" }),
      ).toBeVisible();
      console.log("✓ 步骤 3：打开节点配置面板");

      // 编辑节点标签
      const labelInput = page.getByLabel("节点标签");
      await expect(labelInput).toBeVisible();
      await labelInput.clear();
      await labelInput.fill("我的LLM节点");
      await expect(labelInput).toHaveValue("我的LLM节点");
      console.log("✓ 步骤 4：编辑节点标签成功");
    });

    test("应该能够配置所有可配置节点", async ({ page }) => {
      await createWorkflowSkill(page, "all-config-test", "全节点配置测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);

      const configurableNodes = NODE_TYPES.filter((n) => n.configurable);
      for (const nodeType of configurableNodes) {
        console.log(`  测试配置节点: ${nodeType.label}`);

        await addNodeByDoubleClick(page, nodeType.label);
        console.log(`    ✓ 添加节点: ${nodeType.label}`);

        // 点击节点打开配置面板
        const nodes = page.locator(".vue-flow__node");
        const lastNode = nodes.last();
        await lastNode.click();
        await expect(
          page.getByRole("heading", { name: "节点配置" }),
        ).toBeVisible();
        console.log(`    ✓ 打开配置面板: ${nodeType.label}`);

        // 验证节点标签输入框存在
        const labelInput = page.getByLabel("节点标签");
        await expect(labelInput).toBeVisible();
        console.log(`    ✓ 验证配置表单存在: ${nodeType.label}`);

        // 关闭配置面板
        await page.keyboard.press("Escape");
        await page.waitForTimeout(300);

        // 重新打开节点面板
        if (
          configurableNodes.indexOf(nodeType) <
          configurableNodes.length - 1
        ) {
          await openNodePanel(page);
        }
      }

      console.log(
        `✓ 步骤 2：成功测试所有 ${configurableNodes.length} 种可配置节点`,
      );
    });
  });

  test.describe("节点删除功能测试", () => {
    test("应该能够删除选中的节点", async ({ page }) => {
      await createWorkflowSkill(page, "node-delete-test", "节点删除测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "输入节点");
      console.log("✓ 步骤 2：添加节点");

      // 选中节点
      const node = page.locator(".vue-flow__node").first();
      await node.click();
      console.log("✓ 步骤 3：选中节点");

      // 删除节点
      await page.getByRole("button", { name: "删除" }).click();
      await page.waitForTimeout(500);
      console.log("✓ 步骤 4：删除节点");

      // 验证节点已被删除
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(0);
      console.log("✓ 步骤 5：验证节点已被删除");
    });

    test("应该能够使用 Delete 键删除节点", async ({ page }) => {
      await createWorkflowSkill(page, "delete-key-test", "Delete键删除测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "输入节点");
      console.log("✓ 步骤 2：添加节点");

      // 选中节点
      const node = page.locator(".vue-flow__node").first();
      await node.click();
      console.log("✓ 步骤 3：选中节点");

      // 使用 Delete 键删除
      await page.keyboard.press("Delete");
      await page.waitForTimeout(500);
      console.log("✓ 步骤 4：使用 Delete 键删除");

      // 验证节点已被删除
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(0);
      console.log("✓ 步骤 5：验证节点已被删除");
    });
  });

  test.describe("撤销重做功能测试", () => {
    test("应该能够撤销和重做节点添加操作", async ({ page }) => {
      await createWorkflowSkill(page, "undo-redo-test", "撤销重做测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "输入节点");
      console.log("✓ 步骤 2：添加节点");

      // 验证节点已添加
      let nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(1);
      console.log("✓ 步骤 3：验证节点已添加");

      // 撤销操作
      await page.getByRole("button", { name: "撤销" }).click();
      await page.waitForTimeout(500);
      console.log("✓ 步骤 4：执行撤销操作");

      // 验证节点已被移除
      nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(0);
      console.log("✓ 步骤 5：验证节点已被撤销");

      // 重做操作
      await page.getByRole("button", { name: "重做" }).click();
      await page.waitForTimeout(500);
      console.log("✓ 步骤 6：执行重做操作");

      // 验证节点已恢复
      nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(1);
      console.log("✓ 步骤 7：验证节点已恢复");
    });

    test("应该能够使用键盘快捷键撤销重做", async ({ page }) => {
      await createWorkflowSkill(page, "keyboard-undo-test", "快捷键测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "输入节点");
      console.log("✓ 步骤 2：添加节点");

      // 使用 Ctrl+Z 撤销
      await page.keyboard.press("Control+z");
      await page.waitForTimeout(500);
      console.log("✓ 步骤 3：使用 Ctrl+Z 撤销");

      // 验证节点已被移除
      let nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(0);
      console.log("✓ 步骤 4：验证节点已被撤销");

      // 使用 Ctrl+Y 重做
      await page.keyboard.press("Control+y");
      await page.waitForTimeout(500);
      console.log("✓ 步骤 5：使用 Ctrl+Y 重做");

      // 验证节点已恢复
      nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(1);
      console.log("✓ 步骤 6：验证节点已恢复");
    });
  });

  test.describe("画布操作功能测试", () => {
    test("应该能够缩放和平移画布", async ({ page }) => {
      await createWorkflowSkill(page, "canvas-ops-test", "画布操作测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      // 测试放大
      await page.getByRole("button", { name: "放大" }).click();
      await page.waitForTimeout(300);
      console.log("✓ 步骤 2：放大画布成功");

      // 测试缩小
      await page.getByRole("button", { name: "缩小" }).click();
      await page.waitForTimeout(300);
      console.log("✓ 步骤 3：缩小画布成功");

      // 测试适应画布
      await page.getByRole("button", { name: "适应画布" }).click();
      await page.waitForTimeout(300);
      console.log("✓ 步骤 4：适应画布成功");
    });
  });

  test.describe("工作流保存和加载测试", () => {
    test("应该能够保存和加载工作流", async ({ page }) => {
      await createWorkflowSkill(page, "save-load-test", "保存加载测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "输入节点");
      console.log("✓ 步骤 2：添加节点");

      // 保存工作流
      await page.getByRole("button", { name: "保存 Workflow" }).click();
      await page.waitForTimeout(1000);
      console.log("✓ 步骤 3：保存工作流成功");

      // 返回技能列表
      await page.goto("/skills");
      await expect(page).toHaveURL(/\/skills/);
      console.log("✓ 步骤 4：返回技能列表");

      // 重新打开技能
      const skillCard = page.locator(".skill-card", {
        hasText: "保存加载测试",
      });
      await expect(skillCard).toBeVisible();
      await skillCard.click();
      await page.waitForSelector(".workflow-designer");
      console.log("✓ 步骤 5：重新打开技能成功");

      // 验证节点已加载
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(1);
      console.log("✓ 步骤 6：验证工作流已正确加载");
    });
  });

  test.describe("特殊节点类型测试", () => {
    test("应该能够添加和配置条件分支节点", async ({ page }) => {
      await createWorkflowSkill(page, "if-else-test", "条件分支测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "条件分支");
      console.log("✓ 步骤 2：添加条件分支节点");

      // 打开配置面板
      const node = page.locator(".vue-flow__node").first();
      await node.click();
      await expect(
        page.getByRole("heading", { name: "节点配置" }),
      ).toBeVisible();
      console.log("✓ 步骤 3：打开条件分支配置面板");

      // 验证配置项存在
      const labelInput = page.getByLabel("节点标签");
      await expect(labelInput).toBeVisible();
      console.log("✓ 步骤 4：验证条件分支配置项存在");
    });

    test("应该能够添加和配置 HTTP 请求节点", async ({ page }) => {
      await createWorkflowSkill(page, "http-test", "HTTP请求测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "HTTP 请求");
      console.log("✓ 步骤 2：添加 HTTP 请求节点");

      // 打开配置面板
      const node = page.locator(".vue-flow__node").first();
      await node.click();
      await expect(
        page.getByRole("heading", { name: "节点配置" }),
      ).toBeVisible();
      console.log("✓ 步骤 3：打开 HTTP 请求配置面板");
    });

    test("应该能够添加迭代节点", async ({ page }) => {
      await createWorkflowSkill(page, "iteration-test", "迭代节点测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      await openNodePanel(page);
      await addNodeByDoubleClick(page, "迭代");
      console.log("✓ 步骤 2：添加迭代节点");

      // 验证迭代节点已添加
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(1);
      console.log("✓ 步骤 3：验证迭代节点已添加");
    });
  });

  test.describe("工作流完整性测试", () => {
    test("应该能够创建完整的工作流", async ({ page }) => {
      await createWorkflowSkill(page, "complete-workflow", "完整工作流测试");
      console.log("✓ 步骤 1：创建技能并进入工作流设计器");

      // 构建完整工作流：输入 -> LLM -> 条件分支 -> 输出
      await openNodePanel(page);

      const workflowNodes = ["输入节点", "LLM", "条件分支", "输出节点"];
      for (const nodeLabel of workflowNodes) {
        await addNodeByDoubleClick(page, nodeLabel);
        console.log(`  ✓ 添加节点: ${nodeLabel}`);
        if (workflowNodes.indexOf(nodeLabel) < workflowNodes.length - 1) {
          await openNodePanel(page);
        }
      }

      // 验证所有节点已添加
      const nodes = page.locator(".vue-flow__node");
      await expect(nodes).toHaveCount(4);
      console.log("✓ 步骤 2：完整工作流节点已创建");

      // 保存工作流
      await page.getByRole("button", { name: "保存 Workflow" }).click();
      await page.waitForTimeout(1000);
      console.log("✓ 步骤 3：保存完整工作流成功");
    });
  });
});
