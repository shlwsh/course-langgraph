/**
 * 技能执行器
 * 负责动态导入并执行技能脚本
 */

import { dispatchCustomEvent } from "@langchain/core/callbacks/dispatch";
import type { RunnableConfig } from "@langchain/core/runnables";
import { logger } from "../config/index";
import type { Skill } from "./loader";

export interface ExecutionResult {
    success: boolean;
    output: any;
    error?: string;
}

/**
 * 执行技能
 */
export async function executeSkill(
    skill: Skill,
    params: any,
    config?: RunnableConfig
): Promise<ExecutionResult> {
    try {
        if (!skill.scriptPath) {
            throw new Error(`技能 ${skill.metadata.name} 没有可执行脚本`);
        }

        logger.info("开始执行技能", {
            name: skill.metadata.name,
            params
        });

        // 动态导入技能脚本
        const module = await import(skill.scriptPath);

        if (typeof module.execute !== "function") {
            throw new Error("技能脚本缺少 execute 导出函数");
        }

        // 尝试分发自定义事件（如果支持）
        if (config) {
            // 可以在这里分发通用的技能开始事件，或者在 module.execute 内部传递 config 让技能自己分发
            // 目前仅仅传递 config 给 execute 函数（如果它接受的话）
        }

        // 执行技能 - 尝试传递 config
        const result = await module.execute(params, config);

        logger.info("技能执行完成", {
            name: skill.metadata.name,
            success: true
        });

        return {
            success: true,
            output: result,
        };
    } catch (error: any) {
        logger.error("技能执行失败", {
            name: skill.metadata.name,
            error: error.message,
            stack: error.stack,
        });

        return {
            success: false,
            output: null,
            error: error.message,
        };
    }
}
