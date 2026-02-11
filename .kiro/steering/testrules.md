---
inclusion: always
---

<!------------------------------------------------------------------------------------
   Add rules to this file or a short description and have Kiro refine them for you.

   Learn about inclusion modes: https://kiro.dev/docs/steering/#inclusion-modes
------------------------------------------------------------------------------------->

当你要为前端功能写集成测试 / E2E 测试时，必须遵守以下规则：

1. 统一使用 Playwright + TypeScript
2. 测试文件统一放在 tests/e2e/ 目录，命名 \*.spec.ts
3. 优先使用 page.goto() + 等待网络空闲的方式进入页面
4. 强烈推荐使用角色定位：getByRole, getByTestId, getByLabel, getByPlaceholder, getByText
5. 禁止大量使用 page.locator('div > button') 这种脆弱选择器
6. 每个测试用例要包含：
   - 测试标题清晰（should xxx when yyy）
   - beforeEach / test.beforeAll 准备登录态 / mock 数据
   - 断言要覆盖：可见性、文本内容、URL、请求是否发出、toast 出现等
   - 失败时自动截图 + trace
7. 集成测试关注：组件组合是否正常、交互流程是否通畅、关键业务规则是否生效
   （区别于单元测试的单个组件逻辑）
8. 常用断言模式示例：
   await expect(page.getByRole('alert')).toBeVisible();
   await expect(page).toHaveURL(/\/dashboard/);
   await expect(page.getByTestId('balance')).toHaveText('1,234.56');
