import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright 配置文件
 * 用于 Skill 编辑器的集成测试
 */
export default defineConfig({
  testDir: "./tests/e2e",

  // 测试超时配置
  timeout: 30 * 1000,
  expect: {
    timeout: 5000,
  },

  // 失败时自动重试
  retries: process.env.CI ? 2 : 0,

  // 并行执行
  workers: process.env.CI ? 1 : undefined,

  // 报告配置
  reporter: [["html", { outputFolder: "playwright-report" }], ["list"]],

  use: {
    // 基础 URL
    baseURL: "http://localhost:8911",

    // 失败时截图
    screenshot: "only-on-failure",

    // 失败时录制 trace
    trace: "retain-on-failure",

    // 视频录制
    video: "retain-on-failure",

    // 等待网络空闲
    actionTimeout: 10000,
  },

  // 测试项目配置
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    // 可选：添加更多浏览器
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
  ],

  // 开发服务器配置
  webServer: {
    command: "bun run dev",
    url: "http://localhost:8911",
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
