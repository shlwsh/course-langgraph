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
            // 根据技能 ID 定义不同的 schema
            let schema: z.ZodObject<any>;
            
            if (skill.id === 'file-manager') {
                schema = z.object({
                    action: z.enum(['ls', 'read', 'create', 'delete', 'mkdir', 'find', 'tree'])
                        .describe("操作类型: ls(列出目录), tree(树形展示), read(读取文件), create(创建文件), delete(删除), mkdir(创建目录), find(查找文件)"),
                    path: z.string().describe("目标路径，相对于项目根目录"),
                    content: z.string().optional().describe("文件内容（仅 create 操作需要）"),
                    recursive: z.boolean().optional().describe("是否递归（用于 ls 和 find）"),
                    detailed: z.boolean().optional().describe("是否显示详细信息（用于 ls）"),
                    maxDepth: z.number().optional().describe("最大递归深度，默认 3"),
                });
            } else if (skill.id === 'log-viewer') {
                schema = z.object({
                    lines: z.number().optional().describe("要读取的日志行数，默认 50"),
                    filter: z.string().optional().describe("过滤关键词"),
                });
            } else if (skill.id === 'system-monitor') {
                schema = z.object({
                    metric: z.enum(['cpu', 'memory', 'disk', 'all']).optional()
                        .describe("要查询的指标类型"),
                });
            } else {
                // 默认 schema
                schema = z.object({
                    input: z.any().optional().describe("输入参数"),
                });
            }

            return tool(
                async (params: any, config: any) => {
                    logger.debug("调用技能", {
                        name: skill.metadata.name,
                        params
                    });

                    const result = await executeSkill(skill, params, config);

                    if (result.success) {
                        // 如果返回的是对象，格式化输出
                        if (typeof result.output === 'object' && result.output !== null) {
                            // 检查是否有 data 字段且包含树形结构
                            if (result.output.data && typeof result.output.data === 'string') {
                                const dataStr = result.output.data;
                                // 检测树形结构特征
                                if (dataStr.includes('├──') || dataStr.includes('└──')) {
                                    // 包装在代码块中以保持格式
                                    return '```\n' + dataStr + '\n```';
                                }
                                return dataStr;
                            }
                            return JSON.stringify(result.output, null, 2);
                        }
                        // 如果是字符串且包含树形结构，包装在代码块中
                        const outputStr = String(result.output);
                        if (outputStr.includes('├──') || outputStr.includes('└──')) {
                            return '```\n' + outputStr + '\n```';
                        }
                        return outputStr;
                    } else {
                        return `技能执行失败: ${result.error}`;
                    }
                },
                {
                    name: skill.id.replace(/-/g, "_"),
                    description: skill.metadata.description,
                    schema,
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
