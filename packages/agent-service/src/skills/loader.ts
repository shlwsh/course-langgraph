/**
 * 技能加载器
 * 负责扫描和加载所有可用的技能
 */

import * as fs from "fs";
import * as path from "path";
import { logger } from "../config/index";
import { parseSkillDefinition, parseSkillMetadata } from "./parser";
import type { ParsedSkill, SkillMetadata } from "./parser";

export interface Skill extends ParsedSkill {
    id: string;
    path: string;
}

export interface SkillBrief {
    id: string;
    name: string;
    description: string;
}

/**
 * 获取技能目录的绝对路径
 */
function getSkillsDirectory(): string {
    // 优先使用环境变量（绝对路径）
    if (process.env.SKILLS_DIR && path.isAbsolute(process.env.SKILLS_DIR)) {
        return process.env.SKILLS_DIR;
    }

    // 默认：从 packages/agent-service 向上查找 skills 目录
    const cwd = process.cwd();

    // 尝试多个可能的位置
    const possiblePaths = [
        path.join(cwd, "../../skills"),           // 从 packages/agent-service 运行时
        path.join(cwd, "skills"),                  // 从项目根目录运行时
        "/Users/smz/trae_work/my-langgraph-app/skills"  // 绝对路径回退
    ];

    for (const p of possiblePaths) {
        const absPath = path.resolve(p);
        if (fs.existsSync(absPath)) {
            return absPath;
        }
    }

    // 返回默认路径
    return path.resolve(cwd, "../../skills");
}

/**
 * 扫描技能目录
 */
function scanSkillsDirectory(skillsDir: string): string[] {
    if (!fs.existsSync(skillsDir)) {
        logger.warn("技能目录不存在", { skillsDir });
        return [];
    }

    const entries = fs.readdirSync(skillsDir, { withFileTypes: true });

    return entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(skillsDir, entry.name));
}

/**
 * 仅加载所有技能的元数据（极速模式）
 */
export async function loadSkillsMetadata(): Promise<SkillBrief[]> {
    try {
        const skillsDir = getSkillsDirectory();
        const skillPaths = scanSkillsDirectory(skillsDir);
        const briefs: SkillBrief[] = [];

        for (const skillPath of skillPaths) {
            try {
                const metadata = parseSkillMetadata(skillPath);
                briefs.push({
                    id: path.basename(skillPath),
                    name: metadata.name,
                    description: metadata.description
                });
            } catch (error: any) {
                logger.debug("跳过无效技能目录", { skillPath, error: error.message });
            }
        }
        return briefs;
    } catch (error: any) {
        logger.error("加载技能元数据失败", { error: error.message });
        return [];
    }
}

/**
 * 加载特定技能的详细信息
 */
export async function loadFullSkill(skillId: string): Promise<Skill | null> {
    try {
        const skillsDir = getSkillsDirectory();
        const skillPath = path.join(skillsDir, skillId);

        if (!fs.existsSync(skillPath)) {
            logger.warn("请求的技能不存在", { skillId });
            return null;
        }

        const parsed = parseSkillDefinition(skillPath);
        const absoluteScriptPath = parsed.scriptPath ? path.resolve(parsed.scriptPath) : undefined;

        return {
            id: skillId,
            path: skillPath,
            ...parsed,
            scriptPath: absoluteScriptPath,
        };
    } catch (error: any) {
        logger.error("加载完整技能失败", { skillId, error: error.message });
        return null;
    }
}

/**
 * 加载所有技能 (全量加载 - 保持兼容)
 */
export async function loadSkills(): Promise<Skill[]> {
    try {
        const enabled = process.env.SKILLS_ENABLED !== "false";

        if (!enabled) {
            logger.info("技能系统已禁用");
            return [];
        }

        // 获取绝对路径
        const skillsDir = getSkillsDirectory();

        logger.info("开始加载技能", { skillsDir });

        const skillPaths = scanSkillsDirectory(skillsDir);
        const skills: Skill[] = [];

        for (const skillPath of skillPaths) {
            try {
                const parsed = parseSkillDefinition(skillPath);
                const skillId = path.basename(skillPath);

                // 确保 scriptPath 是绝对路径
                const absoluteScriptPath = parsed.scriptPath
                    ? path.resolve(parsed.scriptPath)
                    : undefined;

                skills.push({
                    id: skillId,
                    path: skillPath,
                    ...parsed,
                    scriptPath: absoluteScriptPath,
                });

                logger.debug("技能加载成功", {
                    id: skillId,
                    name: parsed.metadata.name,
                    scriptPath: absoluteScriptPath
                });
            } catch (error: any) {
                logger.error("加载技能失败", {
                    skillPath,
                    error: error.message
                });
            }
        }

        logger.info("技能加载完成", { count: skills.length });
        return skills;
    } catch (error: any) {
        logger.error("技能系统初始化失败", { error: error.message });
        return [];
    }
}
