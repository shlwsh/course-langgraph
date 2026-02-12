# 技能管理页面测试实现原理与过程

## 概述

本文档详细说明技能管理页面中"新建技能"按钮的 E2E 测试实现原理、测试流程和关键技术点。

## 测试目标

验证技能管理页面的"新建技能"按钮能够正常打开创建技能对话框，并确保对话框的各项功能正常工作。

## 核心测试用例

### 1. 基础功能测试：打开对话框

```typescript
test("should open create dialog when clicking new skill button", async ({
  page,
}) => {
  // 点击新建技能按钮
  const createButton = page.getByRole("button", { name: /新建技能/ });
  await createButton.click();

  // 验证对话框出现
  await expect(page.getByRole("heading", { name: "创建新技能" })).toBeVisible();

  // 验证对话框内容
  await expect(page.getByLabel("技能 ID *")).toBeVisible();
  await expect(page.getByLabel("技能名称 *")).toBeVisible();
  await expect(page.getByLabel("创建方式 *")).toBeVisible();
  await expect(page.getByLabel("描述")).toBeVisible();
});
```

## 实现原理详解

### 第一步：测试环境准备

#### 1.1 初始化测试工具

```typescript
test.beforeEach(async ({ page }) => {
  utils = new TestUtils(page);

  // Mock 技能列表 API
  await utils.mockApiResponse(/\/api\/skills$/, {
    status: "success",
    data: mockSkills,
    total: mockSkills.length,
  });

  // 访问技能管理页面
  await page.goto("/skills", { waitUntil: "networkidle" });
  await utils.waitForLoadingToDisappear();
});
```

**原理说明：**

- `beforeEach` 在每个测试用例执行前运行，确保测试环境一致
- `TestUtils` 是自定义的测试辅助类，封装了常用操作
- `mockApiResponse` 拦截 API 请求并返回模拟数据，避免依赖真实后端
- `waitUntil: 'networkidle'` 等待网络请求完成，确保页面完全加载
- `waitForLoadingToDisappear` 等待加载动画消失，确保页面可交互

#### 1.2 Mock 数据准备

```typescript
const mockSkills = [
  {
    id: "test-skill-001",
    name: "测试技能1",
    description: "这是第一个测试技能",
    metadata: {
      version: "1.0.0",
      author: "test-user",
    },
    updatedAt: "2024-02-11T10:00:00Z",
  },
  // ...更多技能数据
];
```

**原理说明：**

- Mock 数据模拟真实的技能列表响应
- 包含完整的数据结构，确保页面能正常渲染
- 使用固定数据保证测试结果可预测和可重复

### 第二步：定位和点击按钮

#### 2.1 使用语义化选择器

```typescript
const createButton = page.getByRole("button", { name: /新建技能/ });
await createButton.click();
```

**原理说明：**

- `getByRole('button')` 通过 ARIA 角色定位元素，这是最推荐的方式
- `name: /新建技能/` 使用正则表达式匹配按钮文本，支持模糊匹配
- 这种方式比 CSS 选择器更稳定，不受 DOM 结构变化影响

**为什么不用 CSS 选择器？**

```typescript
// ❌ 不推荐：脆弱的选择器
await page.locator(".toolbar-actions .btn-primary").click();

// ✅ 推荐：语义化选择器
await page.getByRole("button", { name: /新建技能/ }).click();
```

CSS 选择器的问题：

- 依赖 DOM 结构和 CSS 类名
- 样式重构时容易失效
- 不符合用户实际操作方式

### 第三步：验证对话框打开

#### 3.1 验证对话框标题

```typescript
await expect(page.getByRole("heading", { name: "创建新技能" })).toBeVisible();
```

**原理说明：**

- `getByRole('heading')` 定位标题元素（h1-h6）
- `toBeVisible()` 断言元素在视口中可见
- Playwright 会自动等待元素出现（默认超时 5 秒）

#### 3.2 验证表单字段

```typescript
await expect(page.getByLabel("技能 ID *")).toBeVisible();
await expect(page.getByLabel("技能名称 *")).toBeVisible();
await expect(page.getByLabel("创建方式 *")).toBeVisible();
await expect(page.getByLabel("描述")).toBeVisible();
```

**原理说明：**

- `getByLabel()` 通过 label 标签文本定位输入框
- 这是表单测试的最佳实践，符合无障碍标准
- 验证所有必要字段都正确渲染

### 第四步：测试对话框交互

#### 4.1 测试关闭功能

```typescript
test("should close dialog when clicking cancel button", async ({ page }) => {
  // 打开对话框
  await page.getByRole("button", { name: /新建技能/ }).click();
  await expect(page.getByRole("heading", { name: "创建新技能" })).toBeVisible();

  // 点击取消按钮
  await page.getByRole("button", { name: "取消" }).click();

  // 验证对话框关闭
  await expect(
    page.getByRole("heading", { name: "创建新技能" }),
  ).not.toBeVisible();
});
```

**原理说明：**

- 测试用户取消操作的场景
- `not.toBeVisible()` 断言元素不可见或不存在
- 确保对话框正确关闭，没有残留

#### 4.2 测试点击遮罩层关闭

```typescript
test("should close dialog when clicking overlay", async ({ page }) => {
  await page.getByRole("button", { name: /新建技能/ }).click();
  await expect(page.getByRole("heading", { name: "创建新技能" })).toBeVisible();

  // 点击遮罩层（避开对话框内容）
  await page.locator(".dialog-overlay").click({ position: { x: 10, y: 10 } });

  await expect(
    page.getByRole("heading", { name: "创建新技能" }),
  ).not.toBeVisible();
});
```

**原理说明：**

- `position: { x: 10, y: 10 }` 指定点击位置，确保点击在遮罩层上
- 测试常见的 UX 模式：点击外部关闭对话框
- 这里使用 CSS 选择器是合理的，因为遮罩层没有语义化角色

### 第五步：测试表单验证

#### 5.1 测试 ID 格式验证

```typescript
test("should validate skill ID format", async ({ page }) => {
  await page.getByRole("button", { name: /新建技能/ }).click();

  // 输入无效的 ID
  const idInput = page.getByLabel("技能 ID *");
  await idInput.fill("InvalidID");
  await idInput.blur(); // 触发失焦事件

  // 验证错误提示
  await expect(page.getByText(/使用 kebab-case 格式/)).toBeVisible();

  // 输入有效的 ID
  await idInput.fill("valid-skill-id");
  await idInput.blur();

  // 验证错误消失
  await expect(page.locator(".form-error")).not.toBeVisible();
});
```

**原理说明：**

- `fill()` 填充输入框内容
- `blur()` 触发失焦事件，模拟用户离开输入框
- 验证前端表单验证逻辑是否正确工作
- 测试正向和负向两种情况

### 第六步：测试创建流程

#### 6.1 完整的创建流程测试

```typescript
test("should create skill successfully with text editor method", async ({
  page,
}) => {
  // 1. Mock 创建 API
  await utils.mockApiResponse(/\/api\/skills$/, {
    status: "success",
    data: {
      id: "new-test-skill",
      name: "新测试技能",
      description: "这是一个新创建的技能",
    },
  });

  // 2. 打开对话框
  await page.getByRole("button", { name: /新建技能/ }).click();

  // 3. 填写表单
  await page.getByLabel("技能 ID *").fill("new-test-skill");
  await page.getByLabel("技能名称 *").fill("新测试技能");
  await page.getByLabel("描述").fill("这是一个新创建的技能");
  await page.getByLabel("创建方式 *").selectOption("text-editor");

  // 4. 提交表单
  await page.getByRole("button", { name: "创建" }).click();

  // 5. 验证 API 请求
  const createRequest = await utils.waitForApiRequest(/\/api\/skills$/);
  expect(createRequest.method()).toBe("POST");

  // 6. 验证成功提示
  await utils.waitForToast("创建成功", "success");

  // 7. 验证对话框关闭
  await expect(
    page.getByRole("heading", { name: "创建新技能" }),
  ).not.toBeVisible();

  // 8. 验证页面跳转
  await expect(page).toHaveURL(/\/skills\/new-test-skill\/edit/);
});
```

**原理说明：**

**步骤 1：Mock API 响应**

- 拦截创建技能的 POST 请求
- 返回预定义的成功响应
- 避免依赖真实后端，测试更快更稳定

**步骤 2-3：用户操作模拟**

- 按照真实用户操作顺序执行
- 填写所有必填字段
- 选择创建方式

**步骤 4：提交表单**

- 点击创建按钮触发提交
- Playwright 会自动等待按钮可点击

**步骤 5：验证 API 请求**

- `waitForApiRequest` 等待并捕获 API 请求
- 验证请求方法是 POST
- 可以进一步验证请求体内容

**步骤 6：验证用户反馈**

- `waitForToast` 等待 Toast 消息出现
- 验证消息类型（success）
- 确保用户得到正确的反馈

**步骤 7-8：验证后续行为**

- 对话框应该关闭
- 页面应该跳转到编辑器
- 验证完整的用户流程

## 测试辅助工具类

### TestUtils 类实现

```typescript
export class TestUtils {
  constructor(private page: Page) {}

  /**
   * 等待 Toast 消息出现
   */
  async waitForToast(
    text: string,
    type?: "success" | "error" | "warning" | "info",
  ) {
    const toast = this.page.getByRole("alert").filter({ hasText: text });
    await expect(toast).toBeVisible({ timeout: 5000 });

    if (type) {
      await expect(toast).toHaveClass(new RegExp(`el-message--${type}`));
    }

    return toast;
  }

  /**
   * Mock API 响应
   */
  async mockApiResponse(url: string | RegExp, response: any, status = 200) {
    await this.page.route(url, async (route) => {
      await route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(response),
      });
    });
  }

  /**
   * 等待 API 请求
   */
  async waitForApiRequest(url: string | RegExp) {
    return this.page.waitForRequest(url);
  }
}
```

**原理说明：**

**waitForToast 方法：**

- 使用 `getByRole('alert')` 定位 Toast 消息（Element Plus 的 Message 组件）
- `filter({ hasText: text })` 过滤包含特定文本的消息
- 支持验证消息类型（通过 CSS 类名）
- 设置 5 秒超时，给消息足够的出现时间

**mockApiResponse 方法：**

- `page.route()` 拦截匹配的网络请求
- `route.fulfill()` 返回自定义响应
- 支持自定义状态码和响应体
- 完全控制 API 行为，不依赖后端

**waitForApiRequest 方法：**

- `page.waitForRequest()` 等待并捕获请求
- 返回 Request 对象，可以检查请求详情
- 用于验证前端是否正确发送请求

## 测试执行流程

### 1. 测试启动

```bash
bun run test:e2e
```

**执行过程：**

1. Playwright 读取配置文件 `playwright.config.ts`
2. 启动 Web 服务器（`bun run dev`）
3. 等待服务器就绪（监听 8911 端口）
4. 启动 Chromium 浏览器
5. 执行测试用例

### 2. 单个测试执行流程

```
开始测试
  ↓
beforeEach 钩子
  ├─ 创建 TestUtils 实例
  ├─ Mock API 响应
  ├─ 访问页面 (/skills)
  └─ 等待页面加载完成
  ↓
执行测试用例
  ├─ 定位元素
  ├─ 执行操作（点击、输入等）
  ├─ 等待响应
  └─ 验证结果（断言）
  ↓
测试结束
  ├─ 成功：标记为通过
  └─ 失败：截图 + 录制 trace
```

### 3. 失败处理

当测试失败时，Playwright 自动：

1. 截取失败时的页面截图
2. 录制完整的 trace 文件（包含所有操作）
3. 保存到 `test-results/` 目录
4. 可以使用 `bunx playwright show-trace` 回放

## 最佳实践总结

### 1. 选择器优先级

```typescript
// 优先级从高到低：
1. getByRole()        // 最推荐，基于 ARIA 角色
2. getByLabel()       // 表单字段首选
3. getByPlaceholder() // 输入框备选
4. getByText()        // 文本内容定位
5. getByTestId()      // 需要添加 data-testid 属性
6. locator()          // 最后选择，仅用于特殊情况
```

### 2. 等待策略

```typescript
// ✅ 推荐：自动等待
await expect(element).toBeVisible();

// ❌ 避免：手动延迟
await page.waitForTimeout(1000);
```

Playwright 的自动等待机制：

- 自动等待元素出现
- 自动等待元素可交互
- 自动重试断言（默认 5 秒）
- 更智能，更可靠

### 3. 测试独立性

```typescript
// ✅ 每个测试独立
test.beforeEach(async ({ page }) => {
  // 重置状态
  await page.goto("/skills");
});

// ❌ 测试之间有依赖
test("test 1", async () => {
  /* 创建数据 */
});
test("test 2", async () => {
  /* 使用 test 1 的数据 */
});
```

测试独立性原则：

- 每个测试可以单独运行
- 测试顺序不影响结果
- 失败不会影响其他测试

### 4. 断言完整性

```typescript
// ✅ 完整验证
await expect(dialog).toBeVisible(); // 可见性
await expect(dialog).toContainText("创建"); // 内容
await expect(page).toHaveURL(/\/edit/); // URL
await utils.waitForToast("成功", "success"); // 反馈

// ❌ 不充分
await expect(dialog).toBeVisible(); // 仅验证可见
```

完整的断言应该覆盖：

- 视觉反馈（元素可见）
- 内容正确（文本匹配）
- 状态变化（URL、数据）
- 用户反馈（Toast、提示）

## 常见问题和解决方案

### 问题 1：元素找不到

```typescript
// 错误信息：Timeout 5000ms exceeded waiting for element

// 解决方案：
1. 检查选择器是否正确
2. 增加等待时间
3. 检查元素是否真的存在
4. 使用 page.pause() 调试
```

### 问题 2：测试不稳定

```typescript
// 症状：有时通过，有时失败

// 解决方案：
1. 避免使用 waitForTimeout
2. 使用自动等待机制
3. 确保 Mock 数据一致
4. 检查网络请求时序
```

### 问题 3：对话框未关闭

```typescript
// 症状：对话框仍然可见

// 解决方案：
1. 检查关闭逻辑是否正确
2. 验证事件是否触发
3. 检查动画是否完成
4. 使用 waitForSelector 等待消失
```

## 运行和调试

### 运行所有测试

```bash
cd packages/web
bun run test:e2e
```

### 运行特定测试

```bash
bunx playwright test skill-management.spec.ts
```

### UI 模式（推荐）

```bash
bun run test:e2e:ui
```

UI 模式提供：

- 可视化测试执行
- 逐步调试
- DOM 快照查看
- 网络请求监控

### 调试模式

```bash
bun run test:e2e:debug
```

调试模式特性：

- 自动打开浏览器开发者工具
- 可以设置断点
- 查看控制台输出
- 检查元素状态

### 查看测试报告

```bash
bun run test:e2e:report
```

## 总结

通过这个测试用例，我们实现了：

1. **完整的功能验证**：从按钮点击到对话框打开的完整流程
2. **用户体验测试**：验证各种交互方式（按钮、遮罩、关闭图标）
3. **表单验证测试**：确保输入验证逻辑正确
4. **端到端流程**：测试完整的创建技能流程
5. **错误处理**：验证失败场景的处理

测试的核心价值：

- **自动化**：无需手动测试，节省时间
- **可靠性**：每次代码变更后自动验证
- **文档化**：测试即文档，说明功能如何工作
- **回归防护**：防止新代码破坏现有功能

这套测试方案遵循了 Playwright 和 E2E 测试的最佳实践，确保了测试的稳定性、可维护性和可读性。
