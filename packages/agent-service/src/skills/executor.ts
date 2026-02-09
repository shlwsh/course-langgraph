/**
 * 技能执行器
 * 负责动态导入并执行技能脚本
 */

import type { RunnableConfig } from "@langchain/core/runnables";
import { logger } from "../config/index";
import type { Skill } from "./loader";

/**
 * 执行日志项
 */
export interface ExecutionLog {
  timestamp: number;
  level: "info" | "warn" | "error" | "debug";
  message: string;
  data?: any;
}

export interface ExecutionResult {
  success: boolean;
  output: any;
  error?: string;
  stack?: string;
  logs: ExecutionLog[];
}

/**
 * 日志收集器
 */
class LogCollector {
  private logs: ExecutionLog[] = [];

  addLog(level: ExecutionLog["level"], message: string, data?: any) {
    this.logs.push({
      timestamp: Date.now(),
      level,
      message,
      data,
    });

    // 同时输出到控制台，使用箭头函数保持 this 上下文
    if (level === "error") {
      logger.error(message, data || {});
    } else if (level === "warn") {
      logger.warn(message, data || {});
    } else if (level === "debug") {
      logger.debug(message, data || {});
    } else {
      logger.info(message, data || {});
    }
  }

  getLogs(): ExecutionLog[] {
    return this.logs;
  }

  clear() {
    this.logs = [];
  }
}

/**
 * 执行技能
 */
export async function executeSkill(
  skill: Skill,
  params: any,
  config?: RunnableConfig,
): Promise<ExecutionResult> {
  const logCollector = new LogCollector();

  try {
    logCollector.addLog("info", "开始执行技能", {
      skillId: skill.id,
      skillName: skill.metadata.name,
      params,
    });

    if (!skill.scriptPath) {
      logCollector.addLog("error", "技能没有可执行脚本", {
        skillId: skill.id,
      });
      throw new Error(`技能 ${skill.metadata.name} 没有可执行脚本`);
    }

    logCollector.addLog("debug", "技能脚本路径", {
      scriptPath: skill.scriptPath,
    });

    logCollector.addLog("info", "动态导入技能脚本");

    // 动态导入技能脚本
    const module = await import(skill.scriptPath);

    logCollector.addLog("debug", "技能脚本导入成功", {
      exports: Object.keys(module),
    });

    if (typeof module.execute !== "function") {
      logCollector.addLog("error", "技能脚本缺少 execute 导出函数");
      throw new Error("技能脚本缺少 execute 导出函数");
    }

    logCollector.addLog("info", "调用技能 execute 函数");

    // 执行技能 - 尝试传递 config
    const startTime = Date.now();
    const result = await module.execute(params, config);
    const duration = Date.now() - startTime;

    logCollector.addLog("info", "技能执行完成", {
      duration: `${duration}ms`,
      resultType: typeof result,
    });

    logCollector.addLog("debug", "执行结果", {
      result,
    });

    return {
      success: true,
      output: result,
      logs: logCollector.getLogs(),
    };
  } catch (error: any) {
    logCollector.addLog("error", "技能执行失败", {
      error: error.message,
      stack: error.stack,
    });

    return {
      success: false,
      output: null,
      error: error.message,
      stack: error.stack,
      logs: logCollector.getLogs(),
    };
  }
}
