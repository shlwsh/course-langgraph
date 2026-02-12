#!/usr/bin/env bun

/**
 * 端口清理脚本
 * 用于清理所有服务占用的端口
 */

import { serviceManager } from "../helpers/service-manager";

async function main() {
  console.log("\n" + "=".repeat(60));
  console.log("🧹 清理服务端口");
  console.log("=".repeat(60) + "\n");

  console.log("⚠️  警告: 此操作将终止所有服务进程！\n");

  // 清理所有端口
  await serviceManager.cleanupAllPorts();

  console.log("✅ 端口清理完成\n");
  console.log("💡 提示: 现在可以重新启动服务");
  console.log("   运行: start-all.bat\n");

  process.exit(0);
}

main().catch((error) => {
  console.error("❌ 清理端口时出错:", error);
  process.exit(1);
});
