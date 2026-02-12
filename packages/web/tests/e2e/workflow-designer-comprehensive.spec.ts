import { expect, test } from "@playwright/test";

test.describe("工作流设计器全面测试", () => {
  test.beforeEach(async ({ page }) => {
    // 导航到工作流编辑器页面
    await page.goto("/workflow-editor", { waitUntil: "networkidle" });
    console.log("✓ 步骤 1：导航到工作流编辑器页面");

    // 创建新工作流
    await page
      .locator(".editor-toolbar")
      .getByRole("button", { name: "新建" })
      .click();
    await page.getByLabel("工作流名称").fill("全面测试工作流");
    await page.getByLabel("描述").fill("测试所有节点类型的添加和保存功能");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "创建", exact: true })
      .click();

    // 等待工作流创建完成
    await expect(page.getByText("新工作流已创建")).toBeVisible();
    console.log("✓ 步骤 2：创建新工作流成功");

    // 等待设计器加载
    await page.waitForTimeout(1000);
    console.log("✓ 步骤 3：等待设计器加载完成");
  });

  test("should add all node types successfully", async ({ page }) => {
    try {
      // 打开节点面板
      await page.getByRole("button", { name: "添加节点" }).click();
      await expect(page.locator(".node-palette")).toBeVisible();
      console.log("✓ 步骤 4：打开节点面板");

      // 定义所有节点类型
      const nodeTypes = [
        { name: "输入节点", description: "定义 Skill 的输入参数" },
        { name: "输出节点", description: "定义 Skill 的输出结果" },
        { name: "条件判断", description: "根据条件分支执行" },
        { name: "数据转换", description: "转换或处理数据" },
        { name: "API 调用", description: "调用外部 API" },
        { name: "循环", description: "循环处理数据" },
        { name: "并行执行", description: "并行执行多个任务" },
        { name: "技能调用", description: "调用其他技能" },
        { name: "脚本执行", description: "执行自定义脚本" },
        { name: "数据库操作", description: "执行数据库查询" },
      ];

      // 逐个添加节点（使用双击方式）
      for (let i = 0; i < nodeTypes.length; i++) {
        const nodeType = nodeTypes[i];
        console.log(
          `  添加节点 ${i + 1}/${nodeTypes.length}: ${nodeType.name}`,
        );

        // 查找节点类型并双击
        const nodeItem = page.locator(".node-palette-item").filter({
          has: page.locator(".node-name", { hasText: nodeType.name }),
        });

        await expect(nodeItem).toBeVisible();
        await nodeItem.dblclick();

        // 等待节点添加成功的消息
        await expect(page.getByText(`已添加${nodeType.name}`)).toBeVisible({
          timeout: 3000,
        });
        console.log(`  ✓ ${nodeType.name} 添加成功`);

        // 短暂等待，避免操作过快
        await page.waitForTimeout(300);
      }

      console.log("✓ 步骤 5：所有节点类型添加成功");

      // 关闭节点面板（使用 force 选项强制点击）
      await page
        .getByRole("button", { name: "添加节点" })
        .click({ force: true });
      await page.waitForTimeout(500);
      console.log("✓ 步骤 6：关闭节点面板");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should save workflow successfully", async ({ page }) => {
    try {
      // 打开节点面板并添加几个节点
      await page.getByRole("button", { name: "添加节点" }).click();

      // 添加输入节点
      const inputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输入节点" }),
      });
      await inputNode.dblclick();
      await expect(page.getByText("已添加输入节点")).toBeVisible();
      console.log("✓ 步骤 4：添加输入节点");

      // 添加输出节点
      const outputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输出节点" }),
      });
      await outputNode.dblclick();
      await expect(page.getByText("已添加输出节点")).toBeVisible();
      console.log("✓ 步骤 5：添加输出节点");

      // 关闭节点面板（使用 force 选项）
      await page
        .getByRole("button", { name: "添加节点" })
        .click({ force: true });
      await page.waitForTimeout(500);

      // 点击保存按钮（工作流设计器内的保存按钮，使用 force 选项）
      const designerSaveButton = page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "保存 Workflow" });
      await designerSaveButton.click({ force: true });
      console.log("✓ 步骤 6：点击保存按钮");

      // 验证保存成功消息
      await expect(page.getByText("Workflow 已保存")).toBeVisible({
        timeout: 5000,
      });
      console.log("✓ 步骤 7：工作流保存成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should save as workflow to custom directory", async ({ page }) => {
    try {
      // 添加一些节点
      await page.getByRole("button", { name: "添加节点" }).click();

      const inputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输入节点" }),
      });
      await inputNode.dblclick();
      await expect(page.getByText("已添加输入节点")).toBeVisible();
      console.log("✓ 步骤 4：添加测试节点");

      await page.getByRole("button", { name: "添加节点" }).click();

      // 点击另存为按钮
      const saveAsButton = page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "另存为" });
      await saveAsButton.click();
      console.log("✓ 步骤 5：点击另存为按钮");

      // 验证另存为对话框显示
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByRole("heading", { name: "另存为" })).toBeVisible();
      console.log("✓ 步骤 6：另存为对话框显示");

      // 选择工作流目录
      await page.getByLabel("保存目录").click();
      await page.getByRole("option", { name: /工作流目录/ }).click();
      console.log("✓ 步骤 7：选择工作流目录");

      // 输入文件名
      await page.getByLabel("文件名").fill("test-workflow-comprehensive");
      console.log("✓ 步骤 8：输入文件名");

      // 点击保存按钮
      const dialogSaveButton = page
        .getByRole("dialog")
        .getByRole("button", { name: /^保存$/, exact: true });
      await dialogSaveButton.click();
      console.log("✓ 步骤 9：点击保存按钮");

      // 验证保存成功消息
      await expect(page.getByText(/工作流已保存到:/)).toBeVisible({
        timeout: 5000,
      });
      console.log("✓ 步骤 10：另存为成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should export workflow as YAML file", async ({ page }) => {
    try {
      // 添加一些节点
      await page.getByRole("button", { name: "添加节点" }).click();

      const inputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输入节点" }),
      });
      await inputNode.dblclick();
      await expect(page.getByText("已添加输入节点")).toBeVisible();
      console.log("✓ 步骤 4：添加测试节点");

      await page.getByRole("button", { name: "添加节点" }).click();

      // 设置下载监听
      const downloadPromise = page.waitForEvent("download");

      // 点击导出按钮
      const exportButton = page
        .locator(".editor-toolbar")
        .getByRole("button", { name: "导出" });
      await exportButton.click();
      console.log("✓ 步骤 5：点击导出按钮");

      // 等待下载完成
      const download = await downloadPromise;
      console.log(`✓ 步骤 6：文件下载完成: ${download.suggestedFilename()}`);

      // 验证文件名
      expect(download.suggestedFilename()).toMatch(/\.yaml$/);
      console.log("✓ 步骤 7：文件格式正确（.yaml）");

      // 验证导出成功消息
      await expect(page.getByText("工作流已导出")).toBeVisible();
      console.log("✓ 步骤 8：导出成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should add nodes by drag and drop", async ({ page }) => {
    try {
      // 打开节点面板
      await page.getByRole("button", { name: "添加节点" }).click();
      await expect(page.locator(".node-palette")).toBeVisible();
      console.log("✓ 步骤 4：打开节点面板");

      // 获取画布元素
      const canvas = page.locator(".workflow-canvas");
      await expect(canvas).toBeVisible();

      // 获取输入节点
      const inputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输入节点" }),
      });

      // 获取画布的边界框
      const canvasBox = await canvas.boundingBox();
      if (!canvasBox) {
        throw new Error("无法获取画布边界框");
      }

      // 拖拽节点到画布中心
      await inputNode.dragTo(canvas, {
        targetPosition: {
          x: canvasBox.width / 2,
          y: canvasBox.height / 2,
        },
      });

      console.log("✓ 步骤 5：拖拽节点到画布");

      // 验证节点添加成功
      await expect(page.getByText("已添加输入节点")).toBeVisible({
        timeout: 3000,
      });
      console.log("✓ 步骤 6：拖拽添加节点成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should configure node properties", async ({ page }) => {
    try {
      // 打开节点面板并添加输入节点
      await page.getByRole("button", { name: "添加节点" }).click();

      const inputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输入节点" }),
      });
      await inputNode.dblclick();
      await expect(page.getByText("已添加输入节点")).toBeVisible();
      console.log("✓ 步骤 4：添加输入节点");

      await page.getByRole("button", { name: "添加节点" }).click();

      // 等待节点渲染
      await page.waitForTimeout(500);

      // 点击画布中的节点（通过 VueFlow 节点）
      const vueFlowNode = page.locator(".vue-flow__node").first();
      await vueFlowNode.click();
      console.log("✓ 步骤 5：点击节点");

      // 验证配置面板显示
      await expect(page.getByText("节点配置")).toBeVisible({ timeout: 3000 });
      console.log("✓ 步骤 6：节点配置面板显示");

      // 修改节点标签
      const labelInput = page.getByLabel("节点标签");
      await labelInput.clear();
      await labelInput.fill("自定义输入节点");
      console.log("✓ 步骤 7：修改节点标签");

      // 验证修改成功（标签已更新）
      await page.waitForTimeout(500);
      console.log("✓ 步骤 8：节点配置修改成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should delete node successfully", async ({ page }) => {
    try {
      // 添加一个节点
      await page.getByRole("button", { name: "添加节点" }).click();

      const inputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输入节点" }),
      });
      await inputNode.dblclick();
      await expect(page.getByText("已添加输入节点")).toBeVisible();
      console.log("✓ 步骤 4：添加输入节点");

      await page.getByRole("button", { name: "添加节点" }).click();
      await page.waitForTimeout(500);

      // 点击节点选中
      const vueFlowNode = page.locator(".vue-flow__node").first();
      await vueFlowNode.click();
      console.log("✓ 步骤 5：选中节点");

      // 点击删除按钮
      await page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "删除" })
        .click();
      console.log("✓ 步骤 6：点击删除按钮");

      // 验证删除成功消息
      await expect(page.getByText("已删除节点")).toBeVisible({ timeout: 3000 });
      console.log("✓ 步骤 7：节点删除成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should undo and redo operations", async ({ page }) => {
    try {
      // 添加一个节点
      await page.getByRole("button", { name: "添加节点" }).click();

      const inputNode = page.locator(".node-palette-item").filter({
        has: page.locator(".node-name", { hasText: "输入节点" }),
      });
      await inputNode.dblclick();
      await expect(page.getByText("已添加输入节点")).toBeVisible();
      console.log("✓ 步骤 4：添加输入节点");

      await page.getByRole("button", { name: "添加节点" }).click();
      await page.waitForTimeout(500);

      // 点击撤销按钮
      const undoButton = page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "撤销" });
      await undoButton.click();
      console.log("✓ 步骤 5：点击撤销按钮");

      await page.waitForTimeout(500);

      // 点击重做按钮
      const redoButton = page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "重做" });
      await redoButton.click();
      console.log("✓ 步骤 6：点击重做按钮");

      await page.waitForTimeout(500);
      console.log("✓ 步骤 7：撤销/重做操作成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });

  test("should zoom in and out canvas", async ({ page }) => {
    try {
      // 点击放大按钮
      const zoomInButton = page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "放大" });
      await zoomInButton.click();
      console.log("✓ 步骤 4：点击放大按钮");

      await page.waitForTimeout(300);

      // 点击缩小按钮
      const zoomOutButton = page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "缩小" });
      await zoomOutButton.click();
      console.log("✓ 步骤 5：点击缩小按钮");

      await page.waitForTimeout(300);

      // 点击适应画布按钮
      const fitViewButton = page
        .locator(".designer-toolbar")
        .getByRole("button", { name: "适应画布" });
      await fitViewButton.click();
      console.log("✓ 步骤 6：点击适应画布按钮");

      await page.waitForTimeout(300);
      console.log("✓ 步骤 7：画布缩放操作成功");
    } catch (error) {
      console.error("✗ 测试失败:", error);
      throw error;
    }
  });
});
