/**
 * 技能执行器
 * 负责动态导入并执行技能脚本
 */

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
    params: any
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

        // 执行技能
        const result = await module.execute(params);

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
