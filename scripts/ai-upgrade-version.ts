#!/usr/bin/env bun
/**
 * AI 智能版本升级脚本
 * 自动升级版本并使用 AI 生成变更描述
 */

import { $ } from "bun";

interface UpgradeOptions {
  apiUrl?: string;
  aiModel?: string;
}

/**
 * 获取 Git 变更内容
 */
async function getGitChanges(): Promise<string> {
  try {
    // 获取未提交的变更
    const status = await $`git status --short`.text();

    // 获取最近的提交日志（最多 5 条）
    const log = await $`git log --oneline -5`.text();

    // 获取变更的文件差异（简化版）
    let diff = "";
    try {
      diff = await $`git diff --stat`.text();
    } catch {
      // 如果没有差异，忽略错误
    }

    return `
## Git 状态
${status || "无未提交的变更"}

## 最近提交
${log}

## 变更统计
${diff || "无变更"}
`.trim();
  } catch (error: any) {
    console.warn(`⚠️  获取 Git 变更失败: ${error.message}`);
    return "无法获取 Git 变更信息";
  }
}

/**
 * 使用 AI 生成版本变更描述
 */
async function generateChangeDescription(
  changes: string,
  apiUrl: string,
  aiModel: string,
): Promise<string> {
  console.log("🤖 使用 AI 生成变更描述...");

  try {
    const response = await fetch(`${apiUrl}/api/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: aiModel,
        messages: [
          {
            role: "system",
            content: `你是一个专业的版本管理助手。根据提供的 Git 变更信息，生成简洁的版本变更描述。

要求：
1. 使用中文
2. 一句话概括主要变更（不超过 50 字）
3. 突出重点功能或修复
4. 使用专业术语
5. 格式：类型: 简短描述（例如：新增: Markdown 编辑器预览功能）

类型包括：新增、修复、优化、重构、文档、样式、测试、配置等。`,
          },
          {
            role: "user",
            content: `请根据以下 Git 变更信息生成版本变更描述：

${changes}

只返回一句话的变更描述，不要其他内容。`,
          },
        ],
        temperature: 0.7,
        max_tokens: 100,
      }),
    });

    if (!response.ok) {
      throw new Error(`AI 请求失败: ${response.statusText}`);
    }

    const result = await response.json();

    if (
      result.status !== "success" ||
      !result.data?.choices?.[0]?.message?.content
    ) {
      throw new Error("AI 响应格式错误");
    }

    const description = result.data.choices[0].message.content.trim();
    console.log(`   生成描述: ${description}`);

    return description;
  } catch (error: any) {
    console.warn(`⚠️  AI 生成失败: ${error.message}`);
    return "版本更新";
  }
}

/**
 * 升级版本
 */
async function upgradeVersion(options: UpgradeOptions = {}) {
  const { apiUrl = "http://localhost:8910", aiModel = "qwen2.5:14b" } = options;

  console.log("🚀 开始智能版本升级...\n");

  try {
    // 1. 获取 Git 变更
    console.log("📋 分析代码变更...");
    const changes = await getGitChanges();

    // 2. 使用 AI 生成描述
    const description = await generateChangeDescription(
      changes,
      apiUrl,
      aiModel,
    );

    // 3. 获取当前版本
    console.log("\n📋 获取当前版本信息...");
    const currentResponse = await fetch(`${apiUrl}/api/version`);

    if (!currentResponse.ok) {
      throw new Error(`获取当前版本失败: ${currentResponse.statusText}`);
    }

    const currentResult = await currentResponse.json();
    if (currentResult.status !== "success") {
      throw new Error(`获取当前版本失败: ${currentResult.message}`);
    }

    const currentVersion = currentResult.data.version;
    console.log(`   当前版本: ${currentVersion}`);

    // 4. 执行版本升级
    console.log("\n⬆️  执行版本升级...");
    const upgradeResponse = await fetch(`${apiUrl}/api/version/upgrade`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        description,
        force: false,
      }),
    });

    if (!upgradeResponse.ok) {
      throw new Error(`版本升级请求失败: ${upgradeResponse.statusText}`);
    }

    const upgradeResult = await upgradeResponse.json();

    if (upgradeResult.status !== "success") {
      throw new Error(`版本升级失败: ${upgradeResult.message}`);
    }

    const upgradeData = upgradeResult.data;

    if (!upgradeData.upgraded) {
      console.log("\nℹ️  版本未发生变化");
      console.log(`   当前版本: ${upgradeData.oldVersion}`);
      console.log(`   原因: ${upgradeResult.message || "版本已是最新"}`);
      return { upgraded: false, version: upgradeData.oldVersion, description };
    }

    // 5. 升级成功
    console.log("\n🎉 版本升级成功！");
    console.log(`   旧版本: ${upgradeData.oldVersion}`);
    console.log(`   新版本: ${upgradeData.newVersion}`);
    console.log(`   变更描述: ${description}`);
    console.log(
      `   升级时间: ${new Date(upgradeData.timestamp).toLocaleString("zh-CN")}`,
    );

    return {
      upgraded: true,
      oldVersion: upgradeData.oldVersion,
      newVersion: upgradeData.newVersion,
      description,
      timestamp: upgradeData.timestamp,
    };
  } catch (error: any) {
    console.error(`\n❌ 版本升级失败: ${error.message}`);
    throw error;
  }
}

/**
 * 显示使用帮助
 */
function showHelp() {
  console.log(`
📖 AI 智能版本升级脚本使用说明

用法:
  bun run scripts/ai-upgrade-version.ts [选项]

选项:
  --help, -h              显示帮助信息
  --api-url URL           Agent服务地址 (默认: http://localhost:8910)
  --ai-model MODEL        AI 模型名称 (默认: qwen2.5:14b)

示例:
  # 基本升级（自动生成描述）
  bun run scripts/ai-upgrade-version.ts

  # 指定 AI 模型
  bun run scripts/ai-upgrade-version.ts --ai-model "qwen2.5:32b"

  # 指定 API 地址
  bun run scripts/ai-upgrade-version.ts --api-url "http://localhost:8080"

功能说明:
  1. 自动分析 Git 变更内容
  2. 使用 AI 生成简洁的变更描述
  3. 自动升级版本号
  4. 记录变更历史

版本升级规则:
  - 同日升级: 序号递增 (10.20260126.001 → 10.20260126.002)
  - 跨日升级: 序号重置 (10.20260126.005 → 10.20260127.001)
  - 最大序号: 999
`);
}

/**
 * 解析命令行参数
 */
function parseArgs(args: string[]): UpgradeOptions & { help?: boolean } {
  const options: UpgradeOptions & { help?: boolean } = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    switch (arg) {
      case "--help":
      case "-h":
        options.help = true;
        break;

      case "--api-url":
        if (i + 1 < args.length) {
          options.apiUrl = args[++i];
        }
        break;

      case "--ai-model":
        if (i + 1 < args.length) {
          options.aiModel = args[++i];
        }
        break;

      default:
        // 忽略未知参数
        break;
    }
  }

  return options;
}

// 主程序
async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  if (options.help || args.includes("--help") || args.includes("-h")) {
    showHelp();
    return;
  }

  const result = await upgradeVersion(options);

  // 导出结果供其他脚本使用
  if (typeof module !== "undefined" && module.exports) {
    module.exports = result;
  }

  return result;
}

// 如果直接运行，执行主程序
if (import.meta.main) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

// 导出函数供其他脚本使用
export { upgradeVersion, getGitChanges, generateChangeDescription };
