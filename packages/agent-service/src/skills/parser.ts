/**
 * 技能解析器
 * 负责解析技能定义文件（SKILL.md）的 YAML frontmatter
 */

import * as fs from "fs";
import { logger } from "../config/index";

/**
 * 参数 Schema 定义（基于 JSON Schema）
 */
export interface PropertySchema {
    type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'enum';
    title?: string;
    description?: string;
    default?: any;
    // 字符串类型约束
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    format?: 'email' | 'uri' | 'date' | 'date-time' | 'uuid';
    // 数字类型约束
    minimum?: number;
    maximum?: number;
    multipleOf?: number;
    // 数组类型约束
    items?: PropertySchema;
    minItems?: number;
    maxItems?: number;
    uniqueItems?: boolean;
    // 枚举值
    enum?: any[];
    // 对象类型嵌套属性
    properties?: Record<string, PropertySchema>;
    // 条件 Schema
    oneOf?: PropertySchema[];
    anyOf?: PropertySchema[];
    allOf?: PropertySchema[];
}

export interface ParameterSchema {
    type: 'object';
    properties: Record<string, PropertySchema>;
    required?: string[];
}

export interface SkillMetadata {
    name: string;
    description: string;
    version?: string;
    author?: string;
    params?: ParameterSchema;
    workflow?: any; // WorkflowDSL 对象（可选）
}

export interface ParsedSkill {
    metadata: SkillMetadata;
    content: string;
    scriptPath?: string;
}

/**
 * 解析 YAML 值（支持嵌套对象和数组）
 */
function parseYamlValue(value: string, indentLevel: number, lines: string[], currentIndex: number): { parsed: any; nextIndex: number } {
    const trimmedValue = value.trim();
    
    // 布尔值
    if (trimmedValue === 'true') return { parsed: true, nextIndex: currentIndex };
    if (trimmedValue === 'false') return { parsed: false, nextIndex: currentIndex };
    
    // null
    if (trimmedValue === 'null' || trimmedValue === '~') return { parsed: null, nextIndex: currentIndex };
    
    // 数字
    if (/^-?\d+(\.\d+)?$/.test(trimmedValue)) {
        return { parsed: parseFloat(trimmedValue), nextIndex: currentIndex };
    }
    
    // 字符串（去除引号）
    if (trimmedValue.startsWith('"') || trimmedValue.startsWith("'")) {
        return { parsed: trimmedValue.slice(1, -1), nextIndex: currentIndex };
    }
    
    // 数组（行内格式）
    if (trimmedValue.startsWith('[') && trimmedValue.endsWith(']')) {
        const arrayContent = trimmedValue.slice(1, -1);
        if (!arrayContent.trim()) return { parsed: [], nextIndex: currentIndex };
        const items = arrayContent.split(',').map(item => item.trim().replace(/^["']|["']$/g, ''));
        return { parsed: items, nextIndex: currentIndex };
    }
    
    // 对象（行内格式）
    if (trimmedValue.startsWith('{') && trimmedValue.endsWith('}')) {
        const objContent = trimmedValue.slice(1, -1);
        const obj: any = {};
        if (objContent.trim()) {
            objContent.split(',').forEach(pair => {
                const [k, v] = pair.split(':').map(s => s.trim());
                if (k && v) {
                    obj[k.replace(/^["']|["']$/g, '')] = v.replace(/^["']|["']$/g, '');
                }
            });
        }
        return { parsed: obj, nextIndex: currentIndex };
    }
    
    // 空值表示嵌套对象或数组
    if (!trimmedValue) {
        // 检查下一行的缩进
        if (currentIndex + 1 < lines.length) {
            const nextLine = lines[currentIndex + 1];
            const nextIndent = nextLine.search(/\S/);
            
            if (nextIndent > indentLevel) {
                // 嵌套对象
                const { parsed: nestedObj, nextIndex } = parseYamlObject(lines, currentIndex + 1, nextIndent);
                return { parsed: nestedObj, nextIndex };
            }
        }
    }
    
    // 默认返回字符串
    return { parsed: trimmedValue, nextIndex: currentIndex };
}

/**
 * 解析 YAML 对象（支持嵌套）
 */
function parseYamlObject(lines: string[], startIndex: number, baseIndent: number): { parsed: any; nextIndex: number } {
    const obj: any = {};
    let i = startIndex;
    
    while (i < lines.length) {
        const line = lines[i];
        const trimmedLine = line.trim();
        
        // 跳过空行和注释
        if (!trimmedLine || trimmedLine.startsWith('#')) {
            i++;
            continue;
        }
        
        const currentIndent = line.search(/\S/);
        
        // 如果缩进减少，说明当前对象结束
        if (currentIndent < baseIndent) {
            break;
        }
        
        // 只处理当前层级的键值对
        if (currentIndent === baseIndent) {
            const colonIndex = trimmedLine.indexOf(':');
            if (colonIndex > 0) {
                const key = trimmedLine.substring(0, colonIndex).trim();
                const valueStr = trimmedLine.substring(colonIndex + 1).trim();
                
                if (key) {
                    const { parsed: value, nextIndex } = parseYamlValue(valueStr, currentIndent, lines, i);
                    obj[key] = value;
                    i = nextIndex + 1;
                    continue;
                }
            }
        }
        
        i++;
    }
    
    return { parsed: obj, nextIndex: i - 1 };
}

/**
 * 解析 YAML frontmatter（增强版，支持嵌套结构）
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
    const lines = yamlContent.split('\n');
    const { parsed: metadata } = parseYamlObject(lines, 0, 0);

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

    // 读取完整文件以支持嵌套 params 解析
    const fullContent = fs.readFileSync(skillFilePath, "utf-8");
    const { metadata } = parseFrontmatter(fullContent);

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
            hasScript,
            hasWorkflow: !!metadata.workflow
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
