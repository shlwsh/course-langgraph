/**
 * Playwright 全局设置
 * 在所有测试前检查服务状态
 */

import { serviceManager } from "./helpers/service-manager";

async function globalSetup() {
  console.log("\n" + "=".repeat(60));
  console.log("🚀 Playwright 测试环境初始化");
  console.log("=".repeat(60) + "\n");

  // 检查所有服务状态
  const validation = await serviceManager.validateRequiredServices();

  if (!validation.valid) {
    console.error("\n❌ 服务检查失败！\n");

    if (validation.missingServices.length > 0) {
      console.error("未运行的必需服务:");
      validation.missingServices.forEach((service) => {
        console.error(`  - ${service}`);
      });
    }

    if (validation.unhealthyServices.length > 0) {
      console.error("\n不健康的必需服务:");
      validation.unhealthyServices.forEach((service) => {
        console.error(`  - ${service}`);
      });
    }

    console.error("\n💡 解决方案:");
    console.error("  1. 运行 start-all.bat 启动所有服务");
    console.error("  2. 或者手动启动缺失的服务");
    console.error("  3. 如需清理端口，可以运行清理脚本\n");

    throw new Error("必需服务未就绪，无法运行测试");
  }

  console.log("✅ 所有必需服务运行正常，可以开始测试\n");
  console.log("=".repeat(60) + "\n");
}

export default globalSetup;
