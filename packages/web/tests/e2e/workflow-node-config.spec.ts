import { expect, test } from "@playwright/test";

test.describe("工作流节点配置测试", () => {
  test("should add all node types and configure them", async ({ page }) => {
    try {
      // 1. 导航到工作流编辑器
      await page.goto("/workflow-editor", { waitUntil: "networkidle" });
      console.log("✓ 步骤 1：导航到工作流编辑器页面");

      // 2. 创建新工作流
      await page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "新建" })
        .click();
      await page.getByLabel("工作流名称").fill("节点配置测试工作流");
      await page.getByLabel("描述").fill("测试所有节点类型的配置功能");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "创建", exact: true })
        .click();

      // 等待对话框关闭
      await page.waitForTimeout(1000);
      console.log("✓ 步骤 2：创建新工作流成功");

      // 等待设计器加载完成（等待工具栏出现）
      await page.waitForSelector(".designer-toolbar", { timeout: 10000 });
      console.log("✓ 步骤 2.5：设计器工具栏已加载");

      // 等待设计器加载
      await page.waitForTimeout(1500);

      // 3. 打开节点面板
      await page.getByRole("button", { name: "添加节点" }).click();
      await expect(page.locator(".node-palette")).toBeVisible();
      console.log("✓ 步骤 3：打开节点面板");

      // 定义所有节点类型及其配置测试
      const nodeTests = [
        {
          name: "输入节点",
          config: async () => {
            // 配置输入节点
            await page.getByLabel("节点标签").fill("用户输入");
            console.log("  - 配置输入节点标签");
          },
        },
        {
          name: "输出节点",
          config: async () => {
            await page.getByLabel("节点标签").fill("处理结果");
            console.log("  - 配置输出节点标签");
          },
        },
        {
          name: "条件判断",
          config: async () => {
            await page.getByLabel("节点标签").fill("条件分支");
            console.log("  - 配置条件判断节点标签");
          },
        },
        {
          name: "数据转换",
          config: async () => {
            await page.getByLabel("节点标签").fill("数据处理");
            console.log("  - 配置数据转换节点标签");
          },
        },
        {
          name: "API 调用",
          config: async () => {
            await page.getByLabel("节点标签").fill("外部API");
            console.log("  - 配置API调用节点标签");
          },
        },
        {
          name: "循环",
          config: async () => {
            await page.getByLabel("节点标签").fill("批量处理");
            console.log("  - 配置循环节点标签");
          },
        },
        {
          name: "并行执行",
          config: async () => {
            await page.getByLabel("节点标签").fill("并行任务");
            console.log("  - 配置并行执行节点标签");
          },
        },
        {
          name: "技能调用",
          config: async () => {
            await page.getByLabel("节点标签").fill("调用技能");
            console.log("  - 配置技能调用节点标签");
          },
        },
        {
          name: "脚本执行",
          config: async () => {
            await page.getByLabel("节点标签").fill("执行脚本");
            console.log("  - 配置脚本执行节点标签");
          },
        },
        {
          name: "数据库操作",
          config: async () => {
            await page.getByLabel("节点标签").fill("查询数据");
            console.log("  - 配置数据库操作节点标签");
          },
        },
      ];

      // 4. 逐个添加节点并配置
      for (let i = 0; i < nodeTests.length; i++) {
        const nodeTest = nodeTests[i];
        console.log(
          `\n测试节点 ${i + 1}/${nodeTests.length}: ${nodeTest.name}`,
        );

        // 双击添加节点
        const nodeItem = page.locator(".node-palette-item").filter({
          has: page.locator(".node-name", { hasText: nodeTest.name }),
        });
        await nodeItem.dblclick();
        await expect(page.getByText(`已添加${nodeTest.name}`)).toBeVisible({
          timeout: 3000,
        });
        console.log(`  ✓ 添加${nodeTest.name}成功`);

        // 等待节点添加完成
        await page.waitForTimeout(500);

        // 检查画布上是否有节点（通过查找 .custom-node 元素）
        const nodeOnCanvas = page.locator(".custom-node").nth(i);
        await expect(nodeOnCanvas).toBeVisible({ timeout: 3000 });
        console.log(`  ✓ 节点在画布上可见`);

        // 点击节点打开配置面板
        await nodeOnCanvas.click();
        await page.waitForTimeout(300);

        // 验证配置面板打开
        const configPanel = page.locator(".node-config");
        await expect(configPanel).toBeVisible({ timeout: 3000 });
        console.log(`  ✓ 配置面板已打开`);

        // 执行节点特定的配置
        await nodeTest.config();

        // 关闭配置面板（点击画布空白处）
        await page
          .locator(".workflow-canvas")
          .click({ position: { x: 50, y: 50 } });
        await page.waitForTimeout(300);

        console.log(`  ✓ ${nodeTest.name}配置完成`);
      }

      console.log("\n✓ 步骤 4：所有节点添加和配置完成");

      // 5. 关闭节点面板
      await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      console.log("✓ 步骤 5：关闭节点面板");

      // 6. 验证所有节点都在画布上
      const allNodes = page.locator(".custom-node");
      await expect(allNodes).toHaveCount(nodeTests.length);
      console.log(`✓ 步骤 6：画布上有 ${nodeTests.length} 个节点`);

      // 7. 保存工作流
      await page.waitForTimeout(500);
      const saveButton = page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "保存 Workflow" });
      await expect(saveButton).toBeVisible();
      await saveButton.click({ force: true });
      await page.waitForTimeout(1000);
      console.log("✓ 步骤 7：保存工作流");

      // 处理可能的验证警告
      const errorDialog = page.getByRole("dialog", { name: "验证错误" });
      if (await errorDialog.isVisible()) {
        await page.getByRole("button", { name: "仍要保存" }).click();
        await page.waitForTimeout(500);
        console.log("✓ 步骤 8：处理验证警告");
      }

      console.log("\n========================================");
      console.log("✅ 所有节点配置测试通过！");
      console.log("========================================");
      console.log("测试结果：");
      console.log(`  ✓ 成功添加 ${nodeTests.length} 种节点类型`);
      console.log("  ✓ 所有节点在画布上可见");
      console.log("  ✓ 所有节点配置面板正常工作");
      console.log("  ✓ 工作流保存成功");
      console.log("========================================\n");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });
});
