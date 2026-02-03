import { tool } from "@langchain/core/tools";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { logger } from "../config/index";
import { loadSkills, loadFullSkill } from "../skills/loader";
import { executeSkill } from "../skills/executor";

/**
 * 获取技能完整手册的助手工具
 */
export const getSkillManualTool = tool(
    async ({ skill_id }) => {
        logger.debug("按需加载技能手册", { skill_id });
        try {
            let skill = await loadFullSkill(skill_id);
            // 尝试将下划线替换回中驱线（兼容逻辑）
            if (!skill && skill_id.includes('_')) {
                const hyphenatedId = skill_id.replace(/_/g, '-');
                skill = await loadFullSkill(hyphenatedId);
            }

            if (!skill) {
                return `错误：未找到 ID 为 "${skill_id}" 的技能。`;
            }
            return `[技能手册: ${skill.metadata.name}]\n\n${skill.content}`;
        } catch (error: any) {
            logger.error("加载技能手册失败", { skill_id, error: error.message });
            return `加载手册失败: ${error.message}`;
        }
    },
    {
        name: "get_skill_manual",
        description: "获取特定技能的完整使用说明手册。当你从元数据列表中找到了相关技能，但不确定具体参数或逻辑细节时，请调用此工具查看完整文档。输入参数为技能的 ID（即 ID 列表中的 key）。",
        schema: z.object({
            skill_id: z.string().describe("技能的唯一标识 ID"),
        }),
    }
);

/**
 * 读取日志文件的最后 N 行
 */
export const readLogsTool = tool(
    async ({ lines = 10 }) => {
        logger.debug("尝试读取日志文件", { requestedLines: lines });
        try {
            // 这里的 CWD 应该是 packages/agent-service 文件夹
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
            } else if (skill.id === 'db-departments') {
                schema = z.object({
                    action: z.enum(['list', 'get', 'create', 'update', 'delete', 'init'])
                        .optional()
                        .describe("操作类型: list(查询所有部门), get(查询单个部门), create(创建部门), update(更新部门), delete(删除部门), init(初始化数据库)"),
                    id: z.number().optional().describe("部门ID（用于 get/update/delete 操作）"),
                    name: z.string().optional().describe("部门名称"),
                    code: z.string().optional().describe("部门代码"),
                    description: z.string().optional().describe("部门描述"),
                    parent_id: z.number().optional().describe("上级部门ID"),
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

                    logger.debug("技能执行结果", {
                        name: skill.metadata.name,
                        success: result.success,
                        outputType: typeof result.output,
                        hasData: result.output?.data !== undefined,
                        hasSuccess: result.output?.success !== undefined
                    });

                    if (result.success) {
                        // 如果返回的是对象，格式化输出
                        if (typeof result.output === 'object' && result.output !== null) {
                            // 检查是否是技能返回的标准格式 { success, data }
                            if (result.output.success && result.output.data !== undefined) {
                                const dataStr = String(result.output.data);
                                logger.debug("检测到标准格式返回", {
                                    dataLength: dataStr.length,
                                    hasTable: dataStr.includes('|---|'),
                                    hasTree: dataStr.includes('├──'),
                                    hasCodeBlock: dataStr.includes('```')
                                });
                                
                                // 如果已经包含代码块标记，直接返回
                                if (dataStr.includes('```')) {
                                    return dataStr;
                                }
                                
                                // 检测树形结构特征 - 包装在代码块中
                                if (dataStr.includes('├──') || dataStr.includes('└──')) {
                                    return '```\n' + dataStr + '\n```';
                                }
                                // 检测表格或预格式化内容 - 直接返回
                                if (dataStr.includes('|---|') || dataStr.includes('共找到')) {
                                    return dataStr;
                                }
                                return dataStr;
                            }
                            // 检查是否有 data 字段
                            if (result.output.data && typeof result.output.data === 'string') {
                                const dataStr = result.output.data;
                                
                                // 如果已经包含代码块标记，直接返回
                                if (dataStr.includes('```')) {
                                    return dataStr;
                                }
                                
                                // 检测树形结构特征 - 包装在代码块中
                                if (dataStr.includes('├──') || dataStr.includes('└──')) {
                                    return '```\n' + dataStr + '\n```';
                                }
                                // 检测表格或预格式化内容 - 直接返回
                                if (dataStr.includes('|---|') || dataStr.includes('共找到')) {
                                    return dataStr;
                                }
                                return dataStr;
                            }
                            return JSON.stringify(result.output, null, 2);
                        }
                        // 如果是字符串，检查格式
                        const outputStr = String(result.output);
                        
                        // 如果已经包含代码块标记，直接返回
                        if (outputStr.includes('```')) {
                            return outputStr;
                        }
                        
                        // 树形结构 - 包装在代码块中
                        if (outputStr.includes('├──') || outputStr.includes('└──')) {
                            return '```\n' + outputStr + '\n```';
                        }
                        // 表格或预格式化内容 - 直接返回
                        if (outputStr.includes('|---|') || outputStr.includes('共找到')) {
                            return outputStr;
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
        return [getSkillManualTool, ...skillTools];
    } catch (error: any) {
        logger.error("加载技能工具失败", { error: error.message });
        return [];
    }
}
