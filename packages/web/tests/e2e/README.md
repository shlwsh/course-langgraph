# Skill 编辑器 E2E 测试

## 概述

本目录包含 Skill 编辑器的端到端集成测试，使用 Playwright + TypeScript 实现。

## 测试覆盖范围

### 1. 基础功能测试 (`skill-editor.spec.ts`)

- ✅ 页面加载和初始化
- ✅ 文本编辑模式
  - 文件切换
  - 文件修改指示
  - 添加/删除文件
- ✅ 工作流模式切换
- ✅ 保存功能
- ✅ 测试功能
- ✅ 兼容性检查
- ✅ 返回导航

### 2. 工作流设计器测试 (`skill-editor-workflow.spec.ts`)

- ✅ 工作流节点操作
  - 显示节点
  - 选择节点
  - 添加节点
  - 删除节点
  - 编辑节点属性
  - 拖拽节点
- ✅ 工作流边操作
  - 显示边
  - 创建边
  - 删除边
- ✅ 工作流保存
- ✅ 工作流验证
- ✅ 工作流控制（缩放、适应视图、小地图）
- ✅ 工作流导出和导入

## 安装依赖

```bash
cd packages/web
bun install
```

## 安装 Playwright 浏览器

```bash
bunx playwright install
```

## 运行测试

### 运行所有测试

```bash
bun run test:e2e
```

### 使用 UI 模式运行（推荐）

```bash
bun run test:e2e:ui
```

### 调试模式

```bash
bun run test:e2e:debug
```

### 查看测试报告

```bash
bun run test:e2e:report
```

### 运行特定测试文件

```bash
bunx playwright test skill-editor.spec.ts
```

### 运行特定测试用例

```bash
bunx playwright test -g "should load skill editor page successfully"
```

## 测试结构

```
tests/e2e/
├── helpers/
│   └── test-utils.ts          # 测试辅助工具
├── skill-editor.spec.ts       # 基础功能测试
├── skill-editor-workflow.spec.ts  # 工作流设计器测试
├── .gitignore
└── README.md
```

## 测试最佳实践

### 1. 使用语义化选择器

```typescript
// ✅ 推荐
await page.getByRole("button", { name: "保存" });
await page.getByLabel("文件名");
await page.getByPlaceholder("输入内容");
await page.getByText("测试技能");

// ❌ 避免
await page.locator("div > button.save-btn");
```

### 2. 等待网络空闲

```typescript
await page.goto("/skills/test-skill-001/edit", {
  waitUntil: "networkidle",
});
```

### 3. 使用辅助工具类

```typescript
const utils = new TestUtils(page);
await utils.waitForToast("保存成功", "success");
await utils.waitForLoadingToDisappear();
```

### 4. Mock API 响应

```typescript
await utils.mockApiResponse(/\/api\/skills\/.*/, mockData);
```

### 5. 完整的断言

```typescript
// 验证可见性
await expect(page.getByRole("button")).toBeVisible();

// 验证文本内容
await expect(page.getByText("测试技能")).toBeVisible();

// 验证 URL
await expect(page).toHaveURL(/\/skills\/.*\/edit/);

// 验证 CSS 类
await expect(element).toHaveClass(/active/);
```

## 调试技巧

### 1. 使用 UI 模式

UI 模式提供可视化界面，可以逐步执行测试、查看 DOM、网络请求等。

```bash
bun run test:e2e:ui
```

### 2. 使用调试模式

调试模式会打开浏览器开发者工具，可以设置断点。

```bash
bun run test:e2e:debug
```

### 3. 添加调试语句

```typescript
await page.pause(); // 暂停执行，打开 Playwright Inspector
await utils.screenshot("debug-screenshot"); // 截图
console.log(await page.content()); // 打印页面内容
```

### 4. 查看 Trace

测试失败时会自动生成 trace 文件，可以回放整个测试过程。

```bash
bunx playwright show-trace test-results/xxx/trace.zip
```

## CI/CD 集成

### GitHub Actions 示例

```yaml
name: E2E Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: oven-sh/setup-bun@v1

      - name: Install dependencies
        run: bun install

      - name: Install Playwright Browsers
        run: bunx playwright install --with-deps

      - name: Run E2E tests
        run: bun run test:e2e

      - name: Upload test results
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: playwright-report
          path: playwright-report/
```

## 常见问题

### 1. 测试超时

如果测试经常超时，可以增加超时时间：

```typescript
test("slow test", async ({ page }) => {
  test.setTimeout(60000); // 60 秒
  // ...
});
```

### 2. 元素找不到

确保使用正确的选择器，并添加适当的等待：

```typescript
await page.waitForSelector('[data-testid="my-element"]');
await expect(page.getByTestId("my-element")).toBeVisible();
```

### 3. 网络请求失败

确保 Mock API 响应正确设置：

```typescript
await page.route(/\/api\/.*/, async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true }),
  });
});
```

## 扩展测试

### 添加新测试文件

1. 在 `tests/e2e/` 目录创建 `*.spec.ts` 文件
2. 导入测试工具和 Mock 数据
3. 编写测试用例
4. 运行测试验证

### 添加新的测试辅助函数

在 `helpers/test-utils.ts` 中添加通用的辅助函数，供所有测试使用。

## 参考资料

- [Playwright 官方文档](https://playwright.dev/)
- [Playwright 最佳实践](https://playwright.dev/docs/best-practices)
- [Vue Test Utils](https://test-utils.vuejs.org/)
- [Element Plus 测试](https://element-plus.org/zh-CN/guide/dev-guide.html#testing)
