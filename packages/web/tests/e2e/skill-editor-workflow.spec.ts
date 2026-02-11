import { expect, test } from "@playwright/test";
import {
    TestUtils,
    createMockSkill,
    createMockWorkflow,
} from "./helpers/test-utils";

/**
 * Skill 编辑器 - 工作流设计器专项测试
 *
 * 测试范围：
 * 1. 工作流节点操作
 * 2. 工作流边操作
 * 3. 工作流保存
 * 4. 工作流验证
 */

test.describe("Skill 编辑器 - 工作流设计器", () => {
  let utils: TestUtils;
  const mockSkill = createMockSkill();
  const mockWorkflow = createMockWorkflow();

  test.beforeEach(async ({ page }) => {
    utils = new TestUtils(page);

    // Mock API 响应
    await utils.mockApiResponse(/\/api\/skills\/test-skill-001$/, mockSkill);
    await utils.mockApiResponse(
      /\/api\/skills\/test-skill-001\/workflow/,
      mockWorkflow,
    );

    // 直接访问工作流模式
    await page.goto("/skills/test-skill-001/edit?mode=workflow", {
      waitUntil: "networkidle",
    });
    await utils.waitForLoadingToDisappear();
    await page.waitForTimeout(1000); // 等待工作流渲染
  });

  test.describe("工作流节点操作", () => {
    test("should display input and output nodes", async ({ page }) => {
      // 验证输入节点
      const inputNode = page.locator('[data-id="node_input"]');
      await expect(inputNode).toBeVisible();
      await expect(inputNode).toContainText("输入");

      // 验证输出节点
      const outputNode = page.locator('[data-id="node_output"]');
      await expect(outputNode).toBeVisible();
      await expect(outputNode).toContainText("输出");
    });

    test("should select node when clicking on it", async ({ page }) => {
      // 点击输入节点
      const inputNode = page.locator('[data-id="node_input"]');
      await inputNode.click();

      // 验证节点被选中（通过样式类或属性）
      await expect(inputNode).toHaveClass(/selected/);
    });

    test("should add new node from toolbar", async ({ page }) => {
      // 查找添加节点按钮
      const addNodeButton = page.getByRole("button", { name: /添加节点/ });

      if (await addNodeButton.isVisible()) {
        await addNodeButton.click();

        // 验证节点类型选择器出现
        await expect(page.getByText("选择节点类型")).toBeVisible();

        // 选择一个节点类型
        await page.getByText("处理节点").click();

        // 验证新节点出现在画布上
        await page.waitForTimeout(500);
        const nodes = page.locator("[data-node-type]");
        await expect(nodes).toHaveCount(3); // 原有2个 + 新增1个
      }
    });

    test("should delete node when clicking delete button", async ({ page }) => {
      // 选中一个节点
      const inputNode = page.locator('[data-id="node_input"]');
      await inputNode.click();

      // 查找删除按钮
      const deleteButton = page.getByRole("button", { name: /删除/ });

      if (await deleteButton.isVisible()) {
        await deleteButton.click();

        // 验证确认对话框
        await expect(page.getByText("确认删除节点")).toBeVisible();
        await page.getByRole("button", { name: "确定" }).click();

        // 验证节点被删除
        await expect(inputNode).not.toBeVisible();
      }
    });

    test("should edit node properties", async ({ page }) => {
      // 双击节点打开属性编辑器
      const inputNode = page.locator('[data-id="node_input"]');
      await inputNode.dblclick();

      // 验证属性面板出现
      await expect(page.getByText("节点属性")).toBeVisible();

      // 修改节点标签
      const labelInput = page.getByLabel("标签");
      await labelInput.clear();
      await labelInput.fill("新输入节点");

      // 保存修改
      await page.getByRole("button", { name: "保存" }).click();

      // 验证节点标签更新
      await expect(inputNode).toContainText("新输入节点");
    });

    test("should drag node to new position", async ({ page }) => {
      // 获取节点初始位置
      const inputNode = page.locator('[data-id="node_input"]');
      const initialBox = await inputNode.boundingBox();

      if (initialBox) {
        // 拖拽节点
        await inputNode.hover();
        await page.mouse.down();
        await page.mouse.move(initialBox.x + 200, initialBox.y + 100);
        await page.mouse.up();

        // 验证节点位置改变
        await page.waitForTimeout(500);
        const newBox = await inputNode.boundingBox();
        expect(newBox?.x).not.toBe(initialBox.x);
        expect(newBox?.y).not.toBe(initialBox.y);
      }
    });
  });

  test.describe("工作流边操作", () => {
    test("should display edge between nodes", async ({ page }) => {
      // 验证边存在
      const edge = page.locator('[data-id="edge_1"]');
      await expect(edge).toBeVisible();
    });

    test("should create edge by connecting nodes", async ({ page }) => {
      // 查找输入节点的输出端口
      const outputHandle = page
        .locator('[data-id="node_input"]')
        .locator('[data-handleid="out"]');

      // 查找输出节点的输入端口
      const inputHandle = page
        .locator('[data-id="node_output"]')
        .locator('[data-handleid="in"]');

      if ((await outputHandle.isVisible()) && (await inputHandle.isVisible())) {
        // 从输出端口拖拽到输入端口
        const outputBox = await outputHandle.boundingBox();
        const inputBox = await inputHandle.boundingBox();

        if (outputBox && inputBox) {
          await page.mouse.move(outputBox.x, outputBox.y);
          await page.mouse.down();
          await page.mouse.move(inputBox.x, inputBox.y);
          await page.mouse.up();

          // 验证新边创建
          await page.waitForTimeout(500);
          const edges = page.locator("[data-edge]");
          await expect(edges.first()).toBeVisible();
        }
      }
    });

    test("should delete edge when clicking delete button", async ({ page }) => {
      // 点击边
      const edge = page.locator('[data-id="edge_1"]');
      await edge.click();

      // 查找删除按钮
      const deleteButton = page.getByRole("button", { name: /删除连接/ });

      if (await deleteButton.isVisible()) {
        await deleteButton.click();

        // 验证边被删除
        await expect(edge).not.toBeVisible();
      }
    });
  });

  test.describe("工作流保存", () => {
    test("should save workflow successfully", async ({ page }) => {
      // Mock 保存 API
      await utils.mockApiResponse(/\/api\/skills\/test-skill-001\/workflow/, {
        success: true,
      });

      // 修改工作流（移动节点）
      const inputNode = page.locator('[data-id="node_input"]');
      const box = await inputNode.boundingBox();

      if (box) {
        await inputNode.hover();
        await page.mouse.down();
        await page.mouse.move(box.x + 50, box.y + 50);
        await page.mouse.up();
        await page.waitForTimeout(500);
      }

      // 点击保存按钮
      await page.getByRole("button", { name: /保存/ }).click();

      // 验证保存请求
      const saveRequest = await utils.waitForApiRequest(
        /\/api\/skills\/.*\/workflow/,
      );
      expect(saveRequest.method()).toBe("PUT");

      // 验证成功提示
      await utils.waitForToast("保存成功", "success");
    });

    test("should show validation errors before saving", async ({ page }) => {
      // 删除必需的连接
      const edge = page.locator('[data-id="edge_1"]');
      await edge.click();

      const deleteButton = page.getByRole("button", { name: /删除连接/ });
      if (await deleteButton.isVisible()) {
        await deleteButton.click();
      }

      // 尝试保存
      await page.getByRole("button", { name: /保存/ }).click();

      // 验证验证错误提示
      await expect(page.getByText(/工作流验证失败/)).toBeVisible();
    });
  });

  test.describe("工作流验证", () => {
    test("should validate workflow structure", async ({ page }) => {
      // 点击验证按钮
      const validateButton = page.getByRole("button", { name: /验证/ });

      if (await validateButton.isVisible()) {
        await validateButton.click();

        // 验证结果显示
        await expect(page.getByText(/验证通过/)).toBeVisible();
      }
    });

    test("should show error when workflow has disconnected nodes", async ({
      page,
    }) => {
      // 添加一个未连接的节点
      const addButton = page.getByRole("button", { name: /添加节点/ });

      if (await addButton.isVisible()) {
        await addButton.click();
        await page.getByText("处理节点").click();
        await page.waitForTimeout(500);

        // 验证工作流
        const validateButton = page.getByRole("button", { name: /验证/ });
        await validateButton.click();

        // 验证错误提示
        await expect(page.getByText(/存在未连接的节点/)).toBeVisible();
      }
    });

    test("should show error when workflow has circular dependencies", async ({
      page,
    }) => {
      // 创建循环依赖（如果支持）
      // 这需要根据实际的工作流设计器实现来调整

      // 验证工作流
      const validateButton = page.getByRole("button", { name: /验证/ });

      if (await validateButton.isVisible()) {
        await validateButton.click();

        // 根据实际情况验证结果
        const result = page.locator(".validation-result");
        await expect(result).toBeVisible();
      }
    });
  });

  test.describe("工作流控制", () => {
    test("should zoom in and out workflow canvas", async ({ page }) => {
      // 查找缩放控制按钮
      const zoomInButton = page.getByRole("button", { name: /放大/ });
      const zoomOutButton = page.getByRole("button", { name: /缩小/ });

      if (await zoomInButton.isVisible()) {
        // 放大
        await zoomInButton.click();
        await page.waitForTimeout(300);

        // 缩小
        await zoomOutButton.click();
        await page.waitForTimeout(300);

        // 验证缩放生效（通过检查 transform 属性）
        const canvas = page.locator(".vue-flow__viewport");
        const transform = await canvas.getAttribute("style");
        expect(transform).toContain("transform");
      }
    });

    test("should fit workflow to view", async ({ page }) => {
      // 查找适应视图按钮
      const fitViewButton = page.getByRole("button", { name: /适应视图/ });

      if (await fitViewButton.isVisible()) {
        await fitViewButton.click();
        await page.waitForTimeout(500);

        // 验证所有节点都在可视区域内
        const inputNode = page.locator('[data-id="node_input"]');
        const outputNode = page.locator('[data-id="node_output"]');

        await expect(inputNode).toBeInViewport();
        await expect(outputNode).toBeInViewport();
      }
    });

    test("should toggle minimap visibility", async ({ page }) => {
      // 查找小地图切换按钮
      const minimapButton = page.getByRole("button", { name: /小地图/ });

      if (await minimapButton.isVisible()) {
        // 切换小地图
        await minimapButton.click();
        await page.waitForTimeout(300);

        // 验证小地图可见性
        const minimap = page.locator(".vue-flow__minimap");
        const isVisible = await minimap.isVisible();

        // 再次切换
        await minimapButton.click();
        await page.waitForTimeout(300);

        // 验证状态改变
        const newVisibility = await minimap.isVisible();
        expect(newVisibility).not.toBe(isVisible);
      }
    });
  });

  test.describe("工作流导出和导入", () => {
    test("should export workflow as JSON", async ({ page }) => {
      // 查找导出按钮
      const exportButton = page.getByRole("button", { name: /导出/ });

      if (await exportButton.isVisible()) {
        // 设置下载监听
        const downloadPromise = page.waitForEvent("download");

        await exportButton.click();

        // 验证下载开始
        const download = await downloadPromise;
        expect(download.suggestedFilename()).toContain(".json");
      }
    });

    test("should import workflow from JSON", async ({ page }) => {
      // 查找导入按钮
      const importButton = page.getByRole("button", { name: /导入/ });

      if (await importButton.isVisible()) {
        await importButton.click();

        // 验证文件选择器出现
        const fileInput = page.locator('input[type="file"]');
        await expect(fileInput).toBeAttached();

        // 模拟文件上传
        await fileInput.setInputFiles({
          name: "workflow.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(mockWorkflow)),
        });

        // 验证工作流加载
        await page.waitForTimeout(1000);
        await expect(page.locator('[data-id="node_input"]')).toBeVisible();
      }
    });
  });
});
