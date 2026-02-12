#!/usr/bin/env bun

/**
 * 服务状态检查脚本
 * 用于检查所有必需服务是否正常运行
 */

import { serviceManager } from "../helpers/service-manager";

async function main() {
  console.log("\n" + "=".repeat(60));
  console.log("🔍 检查服务状态");
  console.log("=".repeat(60) + "\n");

  // 生成并显示状态报告
  const report = await serviceManager.generateStatusReport();
  console.log(report);

  // 验证必需服务
  const validation = await serviceManager.validateRequiredServices();

  if (!validation.valid) {
    console.error("❌ 存在服务问题，无法运行测试\n");
    process.exit(1);
  }

  console.log("✅ 所有服务运行正常，可以开始测试\n");
  process.exit(0);
}

main().catch((error) => {
  console.error("❌ 检查服务时出错:", error);
  process.exit(1);
});
