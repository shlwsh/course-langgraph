# Playwright 测试执行机制详解

## 执行命令解析

### 命令：`bun run test:e2e`

当你运行 `bun run test:e2e` 时，实际执行的是：

```bash
playwright test
```

这个命令会触发以下完整流程。

## 执行流程详解

### 第一步：读取配置文件

Playwright 会自动查找并读取 `playwright.config.ts` 配置文件：

```typescript
export default defineConfig({
  testDir: "./tests/e2e", // 👈 关键配置：测试目录
  // ... 其他配置
});
```

**关键配置项：**

#### 1. testDir（测试目录）

```typescript
testDir: "./tests/e2e";
```

**作用：**

- 指定测试文件所在的目录
- Playwright 会递归扫描这个目录下的所有 `.spec.ts` 或 `.spec.js` 文件

**当前会扫描到的文件：**

```
packages/web/tests/e2e/
├── skill-editor.spec.ts           ✅ 会执行
├── skill-editor-workflow.spec.ts  ✅ 会执行
└── skill-management.spec.ts       ✅ 会执行
```

**不会扫描的文件：**

```
packages/web/tests/e2e/
├── helpers/
│   └── test-utils.ts              ❌ 不会执行（不是 .spec.ts）
├── docs/
│   └── *.md                       ❌ 不会执行（不是测试文件）
└── README.md                      ❌ 不会执行（不是测试文件）
```

#### 2. 测试文件命名规则

Playwright 默认会执行以下命名模式的文件：

- `*.spec.ts`
- `*.spec.js`
- `*.test.ts`
- `*.test.js`

**示例：**

```
✅ skill-editor.spec.ts        // 会执行
✅ skill-management.test.ts    // 会执行
❌ test-utils.ts               // 不会执行
❌ helpers.ts                  // 不会执行
```

### 第二步：启动 Web 服务器

```typescript
webServer: {
  command: "bun run dev",              // 启动命令
  url: "http://localhost:8911",        // 服务器 URL
  reuseExistingServer: !process.env.CI, // 是否复用已有服务器
  timeout: 120 * 1000,                 // 启动超时（2分钟）
}
```

**执行过程：**

1. **检查服务器是否已运行**

   ```
   检查 http://localhost:8911 是否可访问
   ```

2. **如果服务器未运行**

   ```bash
   # 执行启动命令
   bun run dev

   # 等待服务器就绪
   # 每隔一段时间检查 http://localhost:8911
   # 直到服务器响应或超时（120秒）
   ```

3. **如果服务器已运行**

   ```
   reuseExistingServer: true (本地开发)
   → 直接使用现有服务器，不重新启动

   reuseExistingServer: false (CI 环境)
   → 强制重新启动服务器
   ```

**为什么需要启动服务器？**

- E2E 测试需要真实的 Web 应用运行
- 测试会在浏览器中访问实际的页面
- 需要完整的前端资源（HTML、CSS、JS）

### 第三步：启动浏览器

```typescript
projects: [
  {
    name: "chromium",
    use: { ...devices["Desktop Chrome"] },
  },
];
```

**执行过程：**

1. **启动 Chromium 浏览器**

   ```
   Playwright 使用内置的 Chromium 浏览器
   不是你系统安装的 Chrome
   ```

2. **配置浏览器环境**

   ```typescript
   use: {
     baseURL: "http://localhost:8911",  // 基础 URL
     screenshot: "only-on-failure",     // 失败时截图
     trace: "retain-on-failure",        // 失败时录制 trace
     video: "retain-on-failure",        // 失败时录制视频
   }
   ```

3. **创建浏览器上下文**
   ```
   每个测试文件会创建独立的浏览器上下文
   类似于浏览器的隐私模式
   测试之间互不影响
   ```

### 第四步：执行测试文件

Playwright 会按照以下顺序执行测试：

#### 4.1 扫描测试文件

```
扫描 tests/e2e/ 目录
找到所有 *.spec.ts 文件：
  1. skill-editor.spec.ts
  2. skill-editor-workflow.spec.ts
  3. skill-management.spec.ts
```

#### 4.2 并行执行配置

```typescript
workers: process.env.CI ? 1 : undefined;
```

**本地开发环境：**

```
workers: undefined
→ 使用默认值（CPU 核心数的一半）
→ 例如：8 核 CPU = 4 个 worker
→ 多个测试文件并行执行
```

**CI 环境：**

```
workers: 1
→ 单线程执行
→ 避免资源竞争
→ 更稳定但更慢
```

#### 4.3 测试文件执行顺序

**并行执行示例（本地）：**

```
Worker 1: skill-editor.spec.ts
Worker 2: skill-editor-workflow.spec.ts
Worker 3: skill-management.spec.ts

同时运行，互不影响
```

**串行执行示例（CI）：**

```
1. skill-editor.spec.ts          ✅ 完成
2. skill-editor-workflow.spec.ts ✅ 完成
3. skill-management.spec.ts      ✅ 完成

按顺序执行
```

### 第五步：单个测试文件执行流程

以 `skill-management.spec.ts` 为例：

```typescript
test.describe("技能管理页面", () => {
  // 1. 执行 beforeEach
  test.beforeEach(async ({ page }) => {
    // 准备测试环境
  });

  // 2. 执行测试用例
  test("should open create dialog", async ({ page }) => {
    // 测试逻辑
  });

  test("should close dialog", async ({ page }) => {
    // 测试逻辑
  });
});
```

**执行顺序：**

```
1. beforeEach 钩子
   ├─ 创建 TestUtils 实例
   ├─ Mock API 响应
   ├─ 访问页面 (/skills)
   └─ 等待页面加载

2. 测试用例 1: should open create dialog
   ├─ 点击新建技能按钮
   ├─ 验证对话框打开
   └─ 断言通过 ✅

3. beforeEach 钩子（重新执行）
   ├─ 重置环境
   └─ 准备新的测试

4. 测试用例 2: should close dialog
   ├─ 打开对话框
   ├─ 点击关闭按钮
   └─ 验证对话框关闭 ✅

5. ... 继续执行其他测试用例
```

**关键点：**

- 每个测试用例执行前都会运行 `beforeEach`
- 测试用例之间完全独立
- 失败的测试不影响后续测试

### 第六步：测试结果收集

#### 6.1 实时输出

```bash
Running 40 tests using 2 workers

  ✓ skill-management.spec.ts:15:5 › should load page (2.3s)
  ✓ skill-management.spec.ts:25:5 › should open dialog (1.8s)
  ✗ skill-management.spec.ts:35:5 › should validate ID (3.2s)
```

**输出信息：**

- ✓ 通过的测试
- ✗ 失败的测试
- 执行时间
- 测试文件和行号

#### 6.2 失败处理

当测试失败时：

```typescript
screenshot: "only-on-failure",  // 截图
trace: "retain-on-failure",     // 录制 trace
video: "retain-on-failure",     // 录制视频
```

**生成的文件：**

```
test-results/
├── skill-management-should-validate-ID-chromium/
│   ├── test-failed-1.png           // 失败时的截图
│   ├── trace.zip                   // 完整的操作记录
│   └── video.webm                  // 视频录制
```

**查看失败详情：**

```bash
# 查看 trace（推荐）
bunx playwright show-trace test-results/.../trace.zip

# 查看截图
打开 test-results/.../test-failed-1.png

# 查看视频
打开 test-results/.../video.webm
```

#### 6.3 重试机制

```typescript
retries: process.env.CI ? 2 : 0;
```

**本地开发：**

```
retries: 0
→ 失败后不重试
→ 快速反馈问题
```

**CI 环境：**

```
retries: 2
→ 失败后最多重试 2 次
→ 减少偶发性失败的影响
```

**重试示例：**

```
第 1 次尝试: ✗ 失败（网络超时）
第 2 次尝试: ✗ 失败（元素未找到）
第 3 次尝试: ✓ 成功

最终结果: ✓ 通过（经过 2 次重试）
```

### 第七步：生成测试报告

```typescript
reporter: [["html", { outputFolder: "playwright-report" }], ["list"]];
```

**报告类型：**

#### 1. HTML 报告

```bash
# 自动生成
playwright-report/
├── index.html          // 主报告页面
├── data/              // 测试数据
└── trace/             // Trace 文件
```

**查看报告：**

```bash
bun run test:e2e:report
# 或
bunx playwright show-report
```

**报告内容：**

- 测试通过率
- 执行时间统计
- 失败测试详情
- 截图和 trace
- 可以筛选和搜索

#### 2. List 报告（控制台）

```
Running 40 tests using 2 workers

  ✓ [chromium] › skill-management.spec.ts:15:5 › should load page
  ✓ [chromium] › skill-management.spec.ts:25:5 › should open dialog
  ✗ [chromium] › skill-management.spec.ts:35:5 › should validate ID

  1 failed
    [chromium] › skill-management.spec.ts:35:5 › should validate ID

  39 passed (45.2s)
```

## 如何配置执行哪些测试

### 方法 1：修改 testDir

```typescript
// playwright.config.ts
export default defineConfig({
  testDir: "./tests/e2e", // 只执行 e2e 目录下的测试
});
```

### 方法 2：使用命令行参数

```bash
# 执行所有测试
bun run test:e2e

# 执行特定文件
bunx playwright test skill-management.spec.ts

# 执行特定测试用例（通过名称匹配）
bunx playwright test -g "should open dialog"

# 执行特定目录
bunx playwright test tests/e2e/

# 执行多个文件
bunx playwright test skill-editor.spec.ts skill-management.spec.ts
```

### 方法 3：使用 testMatch 配置

```typescript
// playwright.config.ts
export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts", // 只执行 .spec.ts 文件
  // 或
  testMatch: ["**/skill-*.spec.ts"], // 只执行 skill- 开头的文件
});
```

### 方法 4：使用 testIgnore 配置

```typescript
// playwright.config.ts
export default defineConfig({
  testDir: "./tests/e2e",
  testIgnore: "**/skill-editor-workflow.spec.ts", // 忽略工作流测试
});
```

### 方法 5：使用 test.skip 跳过测试

```typescript
// 跳过整个测试套件
test.describe.skip("技能管理页面", () => {
  // 这些测试不会执行
});

// 跳过单个测试
test.skip("should open dialog", async ({ page }) => {
  // 这个测试不会执行
});

// 条件跳过
test.skip(
  process.env.SKIP_SLOW_TESTS === "true",
  "slow test",
  async ({ page }) => {
    // 根据环境变量决定是否跳过
  },
);
```

### 方法 6：使用 test.only 只执行特定测试

```typescript
// 只执行这个测试套件
test.describe.only("技能管理页面", () => {
  // 只有这些测试会执行
});

// 只执行这个测试
test.only("should open dialog", async ({ page }) => {
  // 只有这个测试会执行
});
```

## 完整执行流程图

```
bun run test:e2e
    ↓
读取 playwright.config.ts
    ↓
启动 Web 服务器 (bun run dev)
    ├─ 检查 http://localhost:8911
    ├─ 如果未运行，执行启动命令
    └─ 等待服务器就绪
    ↓
启动浏览器 (Chromium)
    ├─ 配置浏览器环境
    └─ 创建浏览器上下文
    ↓
扫描测试文件 (tests/e2e/*.spec.ts)
    ├─ skill-editor.spec.ts
    ├─ skill-editor-workflow.spec.ts
    └─ skill-management.spec.ts
    ↓
并行执行测试文件 (使用 workers)
    ├─ Worker 1: skill-editor.spec.ts
    │   ├─ beforeEach
    │   ├─ test 1 ✓
    │   ├─ beforeEach
    │   ├─ test 2 ✓
    │   └─ ...
    ├─ Worker 2: skill-editor-workflow.spec.ts
    │   └─ ...
    └─ Worker 3: skill-management.spec.ts
        └─ ...
    ↓
收集测试结果
    ├─ 通过的测试
    ├─ 失败的测试
    ├─ 截图和 trace
    └─ 执行时间
    ↓
生成测试报告
    ├─ HTML 报告 (playwright-report/)
    └─ 控制台输出
    ↓
关闭浏览器
    ↓
关闭 Web 服务器 (如果是自动启动的)
    ↓
退出测试进程
```

## 常用测试命令

```bash
# 执行所有测试
bun run test:e2e

# UI 模式（推荐用于开发）
bun run test:e2e:ui

# 调试模式
bun run test:e2e:debug

# 查看测试报告
bun run test:e2e:report

# 执行特定文件
bunx playwright test skill-management.spec.ts

# 执行特定测试（通过名称）
bunx playwright test -g "should open dialog"

# 只执行失败的测试
bunx playwright test --last-failed

# 更新快照
bunx playwright test --update-snapshots

# 显示浏览器窗口（非 headless 模式）
bunx playwright test --headed

# 指定浏览器
bunx playwright test --project=chromium
bunx playwright test --project=firefox
bunx playwright test --project=webkit
```

## 总结

当你运行 `bun run test:e2e` 时：

1. **会执行的测试：**
   - `tests/e2e/skill-editor.spec.ts`（约 20 个测试用例）
   - `tests/e2e/skill-editor-workflow.spec.ts`（约 15 个测试用例）
   - `tests/e2e/skill-management.spec.ts`（约 15 个测试用例）
   - **总计约 50 个测试用例**

2. **配置位置：**
   - 测试目录：`playwright.config.ts` 中的 `testDir: "./tests/e2e"`
   - 测试命令：`package.json` 中的 `"test:e2e": "playwright test"`

3. **执行方式：**
   - 自动启动 Web 服务器（端口 8911）
   - 并行执行测试文件（本地使用多个 worker）
   - 失败时自动截图和录制 trace
   - 生成 HTML 测试报告

4. **自定义执行：**
   - 可以通过命令行参数指定文件或测试用例
   - 可以使用 `test.only` 或 `test.skip` 控制执行
   - 可以修改配置文件改变默认行为
