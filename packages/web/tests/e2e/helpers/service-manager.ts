/**
 * 服务管理器
 * 用于检测和管理项目所需的所有服务
 */

import { execSync } from "child_process";

/**
 * 服务配置接口
 */
interface ServiceConfig {
  name: string;
  port: number;
  healthCheckUrl: string;
  required: boolean; // 是否为必需服务
}

/**
 * 服务状态
 */
interface ServiceStatus {
  name: string;
  port: number;
  running: boolean;
  healthy: boolean;
  error?: string;
}

/**
 * 服务管理器
 * 用于检测和管理项目所需的所有服务
 */
export class ServiceManager {
  private services: ServiceConfig[] = [
    {
      name: "Agent 服务",
      port: 8910,
      healthCheckUrl: "http://localhost:8910/health",
      required: false, // 改为可选，前端测试不强制依赖
    },
    {
      name: "前端服务",
      port: 8911,
      healthCheckUrl: "http://localhost:8911",
      required: true,
    },
    {
      name: "知识库服务",
      port: 8912,
      healthCheckUrl: "http://localhost:8912/health",
      required: false, // 改为可选
    },
    {
      name: "MCP Personnel 服务",
      port: 8913,
      healthCheckUrl: "http://localhost:8913",
      required: false, // 可选服务
    },
    {
      name: "文件服务",
      port: 8914,
      healthCheckUrl: "http://localhost:8914/health",
      required: false, // 改为可选
    },
    {
      name: "向量存储服务",
      port: 8915,
      healthCheckUrl: "http://localhost:8915/health",
      required: false, // 可选服务
    },
  ];

  /**
   * 检查端口是否被占用
   */
  private isPortInUse(port: number): boolean {
    try {
      // Windows 使用 cmd /c 执行 netstat 和 findstr
      const output = execSync(`netstat -ano | findstr :${port}`, {
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "ignore"],
      });

      // 只要输出包含端口号就认为端口被占用
      return output.trim().length > 0 && output.includes(`:${port}`);
    } catch (error) {
      // findstr 没有找到匹配时会返回非零退出码
      // 这种情况下端口未被占用
      return false;
    }
  }

  /**
   * 检查服务健康状态
   */
  private async checkServiceHealth(
    url: string,
    timeout = 3000,
  ): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(url, {
        signal: controller.signal,
        method: "GET",
      });

      clearTimeout(timeoutId);
      return response.ok;
    } catch (error) {
      return false;
    }
  }

  /**
   * 检查单个服务状态
   */
  private async checkServiceStatus(
    service: ServiceConfig,
  ): Promise<ServiceStatus> {
    const status: ServiceStatus = {
      name: service.name,
      port: service.port,
      running: false,
      healthy: false,
    };

    // 检查端口是否被占用
    status.running = this.isPortInUse(service.port);

    if (!status.running) {
      status.error = `端口 ${service.port} 未被占用，服务未运行`;
      return status;
    }

    // 检查服务健康状态
    status.healthy = await this.checkServiceHealth(service.healthCheckUrl);

    if (!status.healthy) {
      status.error = `服务运行中但健康检查失败 (${service.healthCheckUrl})`;
    }

    return status;
  }

  /**
   * 检查所有服务状态
   */
  async checkAllServices(): Promise<ServiceStatus[]> {
    console.log("🔍 检查服务状态...\n");

    const statusList: ServiceStatus[] = [];

    for (const service of this.services) {
      const status = await this.checkServiceStatus(service);
      statusList.push(status);

      // 输出状态
      const icon = status.healthy ? "✅" : status.running ? "⚠️" : "❌";
      const statusText = status.healthy
        ? "运行正常"
        : status.running
          ? "运行中但不健康"
          : "未运行";

      console.log(
        `${icon} ${service.name.padEnd(20)} [端口 ${service.port}] - ${statusText}`,
      );

      if (status.error) {
        console.log(`   ⮡ ${status.error}`);
      }
    }

    console.log("");
    return statusList;
  }

  /**
   * 验证必需服务是否都在运行
   */
  async validateRequiredServices(): Promise<{
    valid: boolean;
    missingServices: string[];
    unhealthyServices: string[];
  }> {
    const statusList = await this.checkAllServices();

    const missingServices: string[] = [];
    const unhealthyServices: string[] = [];

    for (let i = 0; i < this.services.length; i++) {
      const service = this.services[i];
      const status = statusList[i];

      if (!service.required) continue;

      if (!status.running) {
        missingServices.push(service.name);
      } else if (!status.healthy) {
        unhealthyServices.push(service.name);
      }
    }

    const valid =
      missingServices.length === 0 && unhealthyServices.length === 0;

    return {
      valid,
      missingServices,
      unhealthyServices,
    };
  }

  /**
   * 清理指定端口的进程
   */
  private killProcessOnPort(port: number): boolean {
    try {
      console.log(`🔄 清理端口 ${port}...`);

      // 查找占用端口的进程
      let output: string;
      try {
        output = execSync(`netstat -ano | findstr :${port}`, {
          encoding: "utf-8",
          stdio: ["pipe", "pipe", "ignore"],
        });
      } catch (error) {
        console.log(`   ⮡ 端口 ${port} 未被占用`);
        return true;
      }

      if (!output.trim()) {
        console.log(`   ⮡ 端口 ${port} 未被占用`);
        return true;
      }

      // 提取 PID
      const lines = output.trim().split("\n");
      const pids = new Set<string>();

      for (const line of lines) {
        if (line.includes(`:${port}`) && line.includes("LISTENING")) {
          const match = line.trim().match(/\s+(\d+)\s*$/);
          if (match) {
            pids.add(match[1]);
          }
        }
      }

      // 终止进程
      for (const pid of pids) {
        try {
          execSync(`taskkill /F /PID ${pid}`, {
            stdio: ["pipe", "pipe", "ignore"],
          });
          console.log(`   ⮡ 已终止进程 PID ${pid}`);
        } catch (error) {
          console.log(`   ⮡ 无法终止进程 PID ${pid}`);
        }
      }

      // 等待端口释放
      let attempts = 0;
      while (this.isPortInUse(port) && attempts < 10) {
        // 使用 setTimeout 的同步版本
        const start = Date.now();
        while (Date.now() - start < 1000) {
          // 等待 1 秒
        }
        attempts++;
      }

      const cleared = !this.isPortInUse(port);
      if (cleared) {
        console.log(`   ✅ 端口 ${port} 已清理`);
      } else {
        console.log(`   ⚠️ 端口 ${port} 清理失败`);
      }

      return cleared;
    } catch (error) {
      console.log(`   ⚠️ 清理端口 ${port} 时出错: ${error}`);
      return false;
    }
  }

  /**
   * 清理所有服务端口
   */
  async cleanupAllPorts(): Promise<void> {
    console.log("🧹 清理所有服务端口...\n");

    for (const service of this.services) {
      this.killProcessOnPort(service.port);
    }

    console.log("\n✅ 端口清理完成\n");
  }

  /**
   * 等待服务就绪
   */
  async waitForService(
    service: ServiceConfig,
    timeout = 60000,
    interval = 2000,
  ): Promise<boolean> {
    console.log(`⏳ 等待 ${service.name} 就绪...`);

    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const status = await this.checkServiceStatus(service);

      if (status.healthy) {
        console.log(`   ✅ ${service.name} 已就绪`);
        return true;
      }

      await new Promise((resolve) => setTimeout(resolve, interval));
    }

    console.log(`   ❌ ${service.name} 启动超时`);
    return false;
  }

  /**
   * 等待所有必需服务就绪
   */
  async waitForAllRequiredServices(timeout = 120000): Promise<boolean> {
    console.log("⏳ 等待所有必需服务就绪...\n");

    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const validation = await this.validateRequiredServices();

      if (validation.valid) {
        console.log("✅ 所有必需服务已就绪\n");
        return true;
      }

      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    console.log("❌ 等待服务就绪超时\n");
    return false;
  }

  /**
   * 生成服务状态报告
   */
  async generateStatusReport(): Promise<string> {
    const statusList = await this.checkAllServices();
    const validation = await this.validateRequiredServices();

    let report = "📊 服务状态报告\n";
    report += "=".repeat(60) + "\n\n";

    // 服务状态
    for (const status of statusList) {
      const icon = status.healthy ? "✅" : status.running ? "⚠️" : "❌";
      report += `${icon} ${status.name} (端口 ${status.port})\n`;
      if (status.error) {
        report += `   错误: ${status.error}\n`;
      }
    }

    report += "\n" + "=".repeat(60) + "\n";

    // 验证结果
    if (validation.valid) {
      report += "✅ 所有必需服务运行正常\n";
    } else {
      report += "❌ 存在服务问题:\n";
      if (validation.missingServices.length > 0) {
        report += `   未运行: ${validation.missingServices.join(", ")}\n`;
      }
      if (validation.unhealthyServices.length > 0) {
        report += `   不健康: ${validation.unhealthyServices.join(", ")}\n`;
      }
    }

    report += "=".repeat(60) + "\n";

    return report;
  }
}

/**
 * 导出单例实例
 */
export const serviceManager = new ServiceManager();
