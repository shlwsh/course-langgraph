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
    // 处理不同的换行符格式
    const normalizedContent = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const frontmatterRegex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
    const match = normalizedContent.match(frontmatterRegex);

    if (!match) {
        throw new Error("无法解析 SKILL.md 的 frontmatter");
    }

    const [, yamlContent, body] = match;
    const metadata: any = {};

    // 简单的 YAML 解析（仅支持键值对）
    yamlContent.split("\n").forEach((line) => {
        const trimmedLine = line.trim();
        if (trimmedLine && !trimmedLine.startsWith('#')) {
            const colonIndex = trimmedLine.indexOf(':');
            if (colonIndex > 0) {
                const key = trimmedLine.substring(0, colonIndex).trim();
                const value = trimmedLine.substring(colonIndex + 1).trim().replace(/^["']|["']$/g, "");
                if (key && value) {
                    metadata[key] = value;
                }
            }
        }
    });

    return { metadata, body };
}

/**
 * 仅解析技能的元数据（轻量化加载）
 */
export function parseSkillMetadata(skillPath: string): SkillMetadata {
    const skillFilePath = `${skillPath}/SKILL.md`;
    if (!fs.existsSync(skillFilePath)) {
        throw new Error(`技能定义文件不存在: ${skillFilePath}`);
    }

    // 仅读取文件开头的一部分，通常前 1000 字符足够包含 frontmatter
    const stream = fs.openSync(skillFilePath, 'r');
    const buffer = Buffer.alloc(1000);
    const bytesRead = fs.readSync(stream, buffer, 0, 1000, 0);
    fs.closeSync(stream);

    const content = buffer.toString('utf8', 0, bytesRead);
    // 处理不同的换行符格式
    const normalizedContent = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const frontmatterRegex = /^---\n([\s\S]*?)\n---\n/;
    const match = normalizedContent.match(frontmatterRegex);

    if (!match) {
        // 如果截取部分没匹配到，尝试读取全文解析（容错）
        const fullContent = fs.readFileSync(skillFilePath, "utf-8");
        const { metadata } = parseFrontmatter(fullContent);
        return metadata;
    }

    const yamlContent = match[1];
    const metadata: any = {};
    yamlContent.split("\n").forEach((line) => {
        const trimmedLine = line.trim();
        if (trimmedLine && !trimmedLine.startsWith('#')) {
            const colonIndex = trimmedLine.indexOf(':');
            if (colonIndex > 0) {
                const key = trimmedLine.substring(0, colonIndex).trim();
                const value = trimmedLine.substring(colonIndex + 1).trim().replace(/^["']|["']$/g, "");
                if (key && value) {
                    metadata[key] = value;
                }
            }
        }
    });

    if (!metadata.name || !metadata.description) {
        throw new Error("技能元数据缺少必需字段: name, description");
    }

    return metadata as SkillMetadata;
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
