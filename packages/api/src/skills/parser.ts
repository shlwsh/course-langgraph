/**
 * 技能解析器
 * 负责解析技能定义文件（SKILL.md）的 YAML frontmatter
 */

import * as fs from "fs";
import { logger } from "../config/index";

export interface SkillMetadata {
    name: string;
    description: string;
    version?: string;
    author?: string;
}

export interface ParsedSkill {
    metadata: SkillMetadata;
    content: string;
    scriptPath?: string;
}

/**
 * 解析 YAML frontmatter
 */
function parseFrontmatter(content: string): { metadata: any; body: string } {
    const frontmatterRegex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
    const match = content.match(frontmatterRegex);

    if (!match) {
        throw new Error("无法解析 SKILL.md 的 frontmatter");
    }

    const [, yamlContent, body] = match;
    const metadata: any = {};

    // 简单的 YAML 解析（仅支持键值对）
    yamlContent.split("\n").forEach((line) => {
        const [key, ...valueParts] = line.split(":");
        if (key && valueParts.length > 0) {
            const value = valueParts.join(":").trim().replace(/^["']|["']$/g, "");
            metadata[key.trim()] = value;
        }
    });

    return { metadata, body };
}

/**
 * 解析技能定义文件
 */
export function parseSkillDefinition(skillPath: string): ParsedSkill {
    try {
        const skillFilePath = `${skillPath}/SKILL.md`;

        if (!fs.existsSync(skillFilePath)) {
            throw new Error(`技能定义文件不存在: ${skillFilePath}`);
        }

        const content = fs.readFileSync(skillFilePath, "utf-8");
        const { metadata, body } = parseFrontmatter(content);

        // 验证必需字段
        if (!metadata.name || !metadata.description) {
            throw new Error("技能定义缺少必需字段: name, description");
        }

        // 检查脚本文件
        const scriptPath = `${skillPath}/scripts/process.ts`;
        const hasScript = fs.existsSync(scriptPath);

        logger.debug("解析技能定义成功", {
            name: metadata.name,
            hasScript
        });

        return {
            metadata: metadata as SkillMetadata,
            content: body.trim(),
            scriptPath: hasScript ? scriptPath : undefined,
        };
    } catch (error: any) {
        logger.error("解析技能定义失败", {
            skillPath,
            error: error.message
        });
        throw error;
    }
}
