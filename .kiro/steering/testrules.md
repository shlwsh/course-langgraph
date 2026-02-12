---
inclusion: always
---

<!------------------------------------------------------------------------------------
   E2E 测试规则 - Playwright + TypeScript

   本规则定义了项目中所有 E2E 测试的编写规范和最佳实践。

   Learn about inclusion modes: https://kiro.dev/docs/steering/#inclusion-modes
------------------------------------------------------------------------------------->

# E2E 测试规则

## 核心原则

当你要为前端功能编写集成测试 / E2E 测试时，必须遵守以下规则：

## 1. 技术栈

- **测试框架**: Playwright + TypeScript
- **测试位置**: `packages/web/tests/e2e/` 目录
- **文件命名**: `*.spec.ts` 格式
- **配置文件**: `playwright.config.ts`
- **全局设置**: `global-setup.ts` (服务检查)

## 2. 测试结构

### 文件组织

```
tests/e2e/
├── docs/                      # 测试文档
├── helpers/                   # 辅助工具
│   ├── service-manager.ts     # 服务管理
│   └── test-utils.ts          # 测试工具函数
├── scripts/                   # 测试脚本
│   ├── check-services.ts      # 检查服务
│   ├── cleanup-ports.ts       # 清理端口
│   └── verify-setup.ts        # 验证环境
├── *.spec.ts                  # 测试文件
└── global-setup.ts            # 全局设置
```

### 测试文件结构

```typescript
import { test, expect } from "@playwright/test";
import { mockApiResponse, waitForElement } from "./helpers/test-utils";

test.describe("功能模块名称", () => {
  test.beforeEach(async ({ page }) => {
    // 准备工作：导航、Mock 数据、登录态等
    await page.goto("/path");
    await mockApiResponse(page, "/api/endpoint", { data: [] });
  });

  test.describe("子功能组", () => {
    test("should do something when condition", async ({ page }) => {
      // 测试步骤
      // 断言
    });
  });
});
```

## 3. 选择器规范

### 优先级顺序（从高到低）

1. **语义化选择器**（推荐）

   ```typescript
   // ✅ 好的做法
   page.getByRole("button", { name: "提交" });
   page.getByLabel("用户名");
   page.getByPlaceholder("请输入邮箱");
   page.getByText("欢迎回来");
   page.getByTestId("submit-button");
   ```

2. **避免使用的选择器**
   ```typescript
   // ❌ 不好的做法
   page.locator("div > button"); // 脆弱，依赖 DOM 结构
   page.locator(".btn-primary"); // 依赖 CSS 类名
   page.locator("button:nth-child(2)"); // 依赖元素顺序
   ```

### 选择器最佳实践

- 使用 `getByRole` 时指定 `name` 选项提高精确度
- 为关键交互元素添加 `data-testid` 属性
- 避免依赖 CSS 类名和 DOM 结构
- 使用文本内容时考虑国际化影响

## 4. 测试用例规范

### 测试标题

使用清晰的 BDD 风格标题：

```typescript
// ✅ 好的标题
test("should display error message when form validation fails");
test("should navigate to detail page when clicking card");
test("should disable submit button while saving");

// ❌ 不好的标题
test("test form");
test("button click");
test("error");
```

### 测试准备

```typescript
test.beforeEach(async ({ page }) => {
  // 1. 导航到页面
  await page.goto("/skills", { waitUntil: "networkidle" });

  // 2. Mock API 响应
  await page.route("/api/skills", async (route) => {
    await route.fulfill({
      status: 200,
      body: JSON.stringify({ skills: [] }),
    });
  });

  // 3. 设置登录态（如需要）
  await page
    .context()
    .addCookies([
      { name: "token", value: "test-token", domain: "localhost", path: "/" },
    ]);
});
```

### 断言覆盖

每个测试用例应包含多种类型的断言：

```typescript
test("should create skill successfully", async ({ page }) => {
  // 1. 可见性断言
  await expect(page.getByRole("dialog")).toBeVisible();

  // 2. 文本内容断言
  await expect(page.getByRole("heading")).toHaveText("新建技能");

  // 3. URL 断言
  await expect(page).toHaveURL(/\/skills\/\d+/);

  // 4. 网络请求断言
  const responsePromise = page.waitForResponse("/api/skills");
  await page.getByRole("button", { name: "创建" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(201);

  // 5. Toast/通知断言
  await expect(page.getByRole("alert")).toContainText("创建成功");

  // 6. 元素状态断言
  await expect(page.getByRole("button", { name: "保存" })).toBeDisabled();
});
```

## 5. 错误处理和调试

### 自动截图和 Trace

配置已自动启用：

- 失败时截图：`screenshot: "only-on-failure"`
- 失败时 Trace：`trace: "retain-on-failure"`
- 失败时视频：`video: "retain-on-failure"`

### 调试技巧

```typescript
// 1. 使用 page.pause() 暂停执行
await page.pause();

// 2. 打印页面内容
console.log(await page.content());

// 3. 截图调试
await page.screenshot({ path: "debug.png" });

// 4. 等待特定状态
await page.waitForLoadState("networkidle");
await page.waitForTimeout(1000); // 仅用于调试

// 5. 查看元素信息
const element = page.getByRole("button");
console.log(await element.textContent());
console.log(await element.isVisible());
```

## 6. 服务依赖管理

### 必需服务

测试运行前会自动检查以下服务：

- Agent 服务 (8910) - 必需
- 前端服务 (8911) - 必需
- 知识库服务 (8912) - 必需
- 文件服务 (8914) - 必需

### 服务检查

```bash
# 验证测试环境
bun run test:verify-setup

# 检查服务状态
bun run test:check-services

# 清理端口（如遇冲突）
bun run test:cleanup-ports
```

### 在测试中处理服务依赖

```typescript
test.beforeAll(async () => {
  // 测试前确保服务就绪
  // globalSetup 已自动处理，无需手动检查
});

test("should handle service timeout", async ({ page }) => {
  // Mock 服务超时
  await page.route("/api/endpoint", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    await route.abort();
  });

  // 验证超时处理
  await expect(page.getByText("请求超时")).toBeVisible();
});
```

## 7. 性能和并发

### 测试超时配置

```typescript
// 全局超时（playwright.config.ts）
timeout: 30 * 1000,        // 30秒
expect: { timeout: 5000 }, // 5秒

// 单个测试超时
test("slow operation", async ({ page }) => {
  test.setTimeout(60000); // 60秒
  // ...
});
```

### 并发执行

```typescript
// 串行执行（有依赖关系）
test.describe.serial("dependent tests", () => {
  test("step 1", async ({ page }) => {
    /* ... */
  });
  test("step 2", async ({ page }) => {
    /* ... */
  });
});

// 并行执行（默认）
test.describe("independent tests", () => {
  test("test 1", async ({ page }) => {
    /* ... */
  });
  test("test 2", async ({ page }) => {
    /* ... */
  });
});
```

## 8. Mock 数据和 API

### Mock API 响应

```typescript
// 简单 Mock
await page.route("/api/skills", async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ skills: [] }),
  });
});

// 条件 Mock
await page.route("/api/skills/*", async (route) => {
  const url = route.request().url();
  if (url.includes("?search=")) {
    await route.fulfill({ body: JSON.stringify({ results: [] }) });
  } else {
    await route.continue();
  }
});

// Mock 错误响应
await page.route("/api/skills", async (route) => {
  await route.fulfill({
    status: 500,
    body: JSON.stringify({ error: "服务器错误" }),
  });
});
```

### 使用辅助函数

```typescript
import { mockApiResponse } from "./helpers/test-utils";

test("should handle api error", async ({ page }) => {
  await mockApiResponse(page, "/api/skills", { error: "错误" }, 500);
  // ...
});
```

## 9. 常用测试模式

### 表单测试

```typescript
test("should validate form fields", async ({ page }) => {
  // 填写表单
  await page.getByLabel("技能名称").fill("测试技能");
  await page.getByLabel("描述").fill("这是一个测试");

  // 验证必填字段
  await page.getByLabel("技能名称").clear();
  await page.getByRole("button", { name: "提交" }).click();
  await expect(page.getByText("请输入技能名称")).toBeVisible();

  // 验证格式
  await page.getByLabel("邮箱").fill("invalid-email");
  await expect(page.getByText("邮箱格式不正确")).toBeVisible();
});
```

### 列表和搜索测试

```typescript
test("should filter list by search query", async ({ page }) => {
  // 等待列表加载
  await expect(page.getByRole("list")).toBeVisible();

  // 执行搜索
  await page.getByPlaceholder("搜索技能").fill("测试");
  await page.getByRole("button", { name: "搜索" }).click();

  // 验证结果
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("测试技能")).toBeVisible();
});
```

### 对话框测试

```typescript
test("should open and close dialog", async ({ page }) => {
  // 打开对话框
  await page.getByRole("button", { name: "新建" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  // 关闭对话框（多种方式）
  await page.getByRole("button", { name: "取消" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();

  // 点击遮罩关闭
  await page.getByRole("button", { name: "新建" }).click();
  await page.locator(".el-overlay").click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
```

### 导航测试

```typescript
test("should navigate between pages", async ({ page }) => {
  // 点击导航
  await page.getByRole("link", { name: "技能管理" }).click();

  // 验证 URL
  await expect(page).toHaveURL("/skills");

  // 验证页面内容
  await expect(page.getByRole("heading", { name: "技能管理" })).toBeVisible();

  // 返回导航
  await page.goBack();
  await expect(page).toHaveURL("/");
});
```

## 10. 测试数据管理

### 测试数据原则

- 每个测试独立准备数据
- 测试后清理数据（如需要）
- 使用 Mock 数据而非真实数据
- 避免测试间共享状态

### 数据准备示例

```typescript
const testData = {
  skill: {
    name: "测试技能",
    description: "测试描述",
    version: "1.0.0",
  },
  user: {
    username: "testuser",
    email: "test@example.com",
  },
};

test.beforeEach(async ({ page }) => {
  await mockApiResponse(page, "/api/skills", [testData.skill]);
});
```

## 11. 运行测试

### 基本命令

```bash
# 运行所有测试
bun run test:e2e

# UI 模式（推荐）
bun run test:e2e:ui

# 调试模式
bun run test:e2e:debug

# 查看报告
bun run test:e2e:report
```

### 运行特定测试

```bash
# 运行特定文件
bun run test:e2e tests/e2e/skill-editor.spec.ts

# 运行匹配的测试
bun run test:e2e --grep "should create skill"

# 跳过特定测试
bun run test:e2e --grep-invert "slow test"
```

## 12. 持续集成

### CI 配置建议

```yaml
# .github/workflows/e2e-tests.yml
name: E2E Tests
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: oven-sh/setup-bun@v1
      - run: bun install
      - run: bun playwright install --with-deps
      - run: start-all.bat & # 启动服务
      - run: sleep 15 # 等待服务就绪
      - run: bun run test:e2e
      - uses: actions/upload-artifact@v3
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/
```

## 13. 最佳实践总结

### ✅ 应该做的

1. 使用语义化选择器
2. 编写清晰的测试标题
3. 每个测试独立且可重复
4. Mock 外部依赖
5. 包含多种类型的断言
6. 测试关键用户流程
7. 失败时提供足够的调试信息
8. 保持测试简洁和专注

### ❌ 不应该做的

1. 使用脆弱的 CSS 选择器
2. 测试间共享状态
3. 依赖测试执行顺序
4. 使用固定的 sleep 等待
5. 测试实现细节而非行为
6. 编写过于复杂的测试
7. 忽略测试失败
8. 不清理测试数据

## 14. 故障排查

### 常见问题

1. **服务未启动**

   ```bash
   bun run test:check-services
   start-all.bat
   ```

2. **端口被占用**

   ```bash
   bun run test:cleanup-ports
   ```

3. **元素找不到**
   - 检查选择器是否正确
   - 添加适当的等待
   - 使用 `page.pause()` 调试

4. **测试不稳定**
   - 避免使用固定延迟
   - 使用 `waitFor` 系列方法
   - 增加超时时间

## 15. 测试执行规则

### AI 代理执行测试的规范

当 AI 代理执行测试用例时，必须遵守以下规则：

#### 执行模式

1. **静默执行**
   - 不显示 HTML 报告服务器信息（`Serving HTML report at http://localhost:9323`）
   - 使用 `--reporter=list` 或 `--reporter=json` 替代默认的 HTML 报告
   - 执行命令示例：`bun run test:e2e --reporter=list`

2. **快速失败（Fail Fast）**
   - 用例执行出错立即退出，不继续执行后续用例
   - 使用 `-x` 或 `--max-failures=1` 参数
   - 执行命令示例：`bun run test:e2e -x`

3. **步骤验证**
   - 每个测试步骤必须验证是否成功
   - 使用 `expect` 断言确保每步操作的结果正确
   - 失败时立即抛出错误，不继续执行

#### 错误处理流程

```typescript
test("示例测试用例", async ({ page }) => {
  try {
    // 步骤 1：导航
    await page.goto("/skills");
    await expect(page).toHaveURL(/\/skills/);
    console.log("✓ 步骤 1：导航成功");

    // 步骤 2：点击按钮
    const button = page.getByRole("button", { name: "新建" });
    await expect(button).toBeVisible();
    await button.click();
    console.log("✓ 步骤 2：点击按钮成功");

    // 步骤 3：验证对话框
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    console.log("✓ 步骤 3：对话框显示成功");

    // 如果任何步骤失败，会自动抛出错误并退出
  } catch (error) {
    console.error("✗ 测试失败:", error.message);
    throw error; // 重新抛出错误，确保测试标记为失败
  }
});
```

#### AI 代理执行流程

1. **执行前检查**

   ```bash
   # 检查服务状态
   bun run test:check-services

   # 如果服务未启动，先启动服务
   start-all.bat
   ```

2. **执行测试**

   ```bash
   # 使用快速失败模式和列表报告
   bun run test:e2e -x --reporter=list
   ```

3. **处理结果**
   - 如果测试通过：简短报告结果，不生成额外文档
   - 如果测试失败：
     1. 立即停止执行
     2. 分析失败原因
     3. 修复代码
     4. 重新执行测试
     5. 重复直到所有测试通过

4. **输出格式**

   ```
   ✓ 测试套件 1
     ✓ 测试用例 1 (1.2s)
     ✓ 测试用例 2 (0.8s)

   ✗ 测试套件 2
     ✗ 测试用例 3 (0.5s)
       错误: 元素未找到

   测试失败，进入修复流程...
   ```

#### 配置建议

在 `playwright.config.ts` 中添加以下配置：

```typescript
export default defineConfig({
  // 快速失败模式
  maxFailures: process.env.CI ? undefined : 1,

  // 默认使用列表报告器
  reporter: process.env.CI ? [["html"], ["github"]] : [["list"]],

  // 失败时不打开报告
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
});
```

#### 最佳实践

1. **每步验证**

   ```typescript
   // ✅ 好的做法 - 每步都验证
   await page.goto("/skills");
   await expect(page).toHaveURL(/\/skills/);

   await page.getByRole("button", { name: "新建" }).click();
   await expect(page.getByRole("dialog")).toBeVisible();
   ```

2. **避免盲目操作**

   ```typescript
   // ❌ 不好的做法 - 没有验证
   await page.goto("/skills");
   await page.getByRole("button", { name: "新建" }).click();
   // 如果按钮不存在，会在这里失败，但不知道是哪一步出错
   ```

3. **清晰的错误信息**

   ```typescript
   // ✅ 好的做法 - 提供上下文
   await expect(page.getByRole("dialog"), "新建对话框应该显示").toBeVisible();

   // ❌ 不好的做法 - 没有上下文
   await expect(page.getByRole("dialog")).toBeVisible();
   ```

#### 自动修复策略

当测试失败时，AI 代理应该：

1. **分析错误类型**
   - 选择器错误：检查元素是否存在，调整选择器
   - 超时错误：增加等待时间或检查服务状态
   - 断言错误：检查预期值是否正确

2. **定位问题代码**
   - 查看失败的测试步骤
   - 检查相关的前端代码
   - 验证 API 响应

3. **修复并验证**
   - 修改代码
   - 重新运行失败的测试
   - 确保修复不影响其他测试

4. **完整回归**
   - 修复后运行完整测试套件
   - 确保所有测试通过
   - 简短报告结果

## 16. 参考资源

- [Playwright 官方文档](https://playwright.dev/)
- [E2E 测试快速开始](../../packages/web/tests/e2e/README.md)
- [服务管理指南](../../packages/web/tests/e2e/docs/service-management-guide.md)
- [测试执行指南](../../packages/web/tests/e2e/docs/test-execution-guide.md)
