import { tool } from "@langchain/core/tools";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { logger } from "../config/index";
import { loadSkills } from "../skills/loader";
import { executeSkill } from "../skills/executor";

/**
 * 读取日志文件的最后 N 行
 */
export const readLogsTool = tool(
    async ({ lines = 10 }) => {
        logger.debug("尝试读取日志文件", { requestedLines: lines });
        try {
            // 这里的 CWD 应该是 packages/api 文件夹
            const logFilePath = path.join(process.cwd(), "logs", "app.log");

            if (!fs.existsSync(logFilePath)) {
                logger.warn("日志文件未找到", { path: logFilePath });
                return "错误：日志文件不存在。请确保后端服务已启动并产生了日志。";
            }

            const content = fs.readFileSync(logFilePath, "utf-8");
            const allLines = content.trim().split("\n");
            const lastLines = allLines.slice(-lines);

            const result = `[系统日志输出]\n${lastLines.join("\n")}`;
            logger.info("日志读取成功", { linesRead: lastLines.length });
            return result;
        } catch (error: any) {
            logger.error("读取日志工具执行失败", { error: error.message });
            return `读取日志失败: ${error.message}`;
        }
    },
    {
        name: "read_project_logs",
        description: "读取项目的运行日志。当用户问及系统状态、日志、错误或运行情况时使用此工具。你可以指定读取最后多少行，默认是 10 行。",
        schema: z.object({
            lines: z.number().optional().describe("要读取的日志行数"),
        }),
    }
);

/**
 * 从技能系统加载并转换为 LangChain 工具
 */
export async function loadSkillTools() {
    try {
        const skills = await loadSkills();

        const skillTools = skills.map((skill) => {
            return tool(
                async (params: any, config: any) => {
                    logger.debug("调用技能", {
                        name: skill.metadata.name,
                        params
                    });

                    const result = await executeSkill(skill, params, config);

                    if (result.success) {
                        return JSON.stringify(result.output, null, 2);
                    } else {
                        return `技能执行失败: ${result.error}`;
                    }
                },
                {
                    name: skill.id.replace(/-/g, "_"),
                    description: skill.metadata.description,
                    schema: z.object({
                        input: z.any().optional().describe("输入参数"),
                    }),
                }
            );
        });

        logger.info("技能工具加载完成", { count: skillTools.length });
        return skillTools;
    } catch (error: any) {
        logger.error("加载技能工具失败", { error: error.message });
        return [];
    }
}
