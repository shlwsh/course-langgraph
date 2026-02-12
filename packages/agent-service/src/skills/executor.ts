/**
 * 技能执行器
 * 负责动态导入并执行技能脚本或工作流
 */

import type { RunnableConfig } from "@langchain/core/runnables";
import * as yaml from "yaml";
import { logger } from "../config/index";
import type { WorkflowDSL } from "../types/workflow";
import { WorkflowExecutor } from "../workflow/executor";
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
      hasWorkflow: !!skill.workflow,
      hasScript: !!skill.scriptPath,
      params,
    });

    // 如果有工作流定义，使用工作流执行
    if (skill.workflow) {
      logCollector.addLog("info", "使用工作流模式执行", { skillId: skill.id });

      try {
        // 解析工作流 YAML
        let workflowDSL: WorkflowDSL;

        if (typeof skill.workflow === "string") {
          logCollector.addLog("debug", "解析工作流 YAML", {
            contentLength: skill.workflow.length,
          });

          workflowDSL = yaml.parse(skill.workflow);

          logCollector.addLog("debug", "工作流 YAML 解析成功", {
            nodeCount: workflowDSL.nodes?.length || 0,
            edgeCount: workflowDSL.edges?.length || 0,
          });
        } else {
          workflowDSL = skill.workflow;
        }

        // 验证工作流结构
        if (!workflowDSL.nodes || !Array.isArray(workflowDSL.nodes)) {
          throw new Error("工作流定义缺少 nodes 字段");
        }

        if (!workflowDSL.edges || !Array.isArray(workflowDSL.edges)) {
          throw new Error("工作流定义缺少 edges 字段");
        }

        // 创建工作流执行器
        const executor = new WorkflowExecutor(workflowDSL);

        // 执行工作流
        const result = await executor.execute(params);

        logCollector.addLog("info", "工作流执行完成", {
          success: result.success,
          hasOutput: !!result.output,
        });

        // 合并日志
        const allLogs = [...logCollector.getLogs(), ...(result.logs || [])];

        return {
          success: result.success,
          output: result.output,
          error: result.error,
          logs: allLogs,
        };
      } catch (error: any) {
        logCollector.addLog("error", "工作流执行失败", {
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

    // 否则使用脚本执行（原有逻辑）
    if (skill.scriptPath) {
      logCollector.addLog("info", "使用脚本模式执行", { skillId: skill.id });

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
    }

    // 既没有工作流也没有脚本
    logCollector.addLog("error", "技能既没有工作流定义也没有脚本文件", {
      skillId: skill.id,
    });

    throw new Error(
      `技能 ${skill.metadata.name} 既没有工作流定义也没有脚本文件`,
    );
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
